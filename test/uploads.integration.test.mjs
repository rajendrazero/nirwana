import assert from 'node:assert/strict'
import { createHash, randomBytes, randomUUID } from 'node:crypto'
import fs from 'node:fs/promises'
import http from 'node:http'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import pg from 'pg'
import sharp from 'sharp'
import { hash as hashPassword } from '@node-rs/argon2'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envText = await fs.readFile(path.join(root, '.env'), 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return ''
  throw error
})
const env = Object.fromEntries(envText.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
  return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, '$2')]] : []
}))
const baseUrl = process.env.TEST_NUXT_DATABASE_URL || env.TEST_NUXT_DATABASE_URL
assert.ok(baseUrl, 'TEST_NUXT_DATABASE_URL is required in .env')
const base = new URL(baseUrl)
assert.ok(['localhost', '127.0.0.1', '::1'].includes(base.hostname), 'Integration tests only run against a local PostgreSQL server')

const databaseName = `nirwana_uploads_test_${process.pid}`
const ledgerDatabaseName = `nirwana_uploads_ledger_${process.pid}`
const databaseUrl = new URL(baseUrl)
databaseUrl.pathname = `/${databaseName}`
const ledgerDatabaseUrl = new URL(baseUrl)
ledgerDatabaseUrl.pathname = `/${ledgerDatabaseName}`
const sessionCookies = new Map()
const userIds = new Map()
const dataKey = randomBytes(32)
let client
let server
let cloudinaryServer
let origin
let cloudinaryOrigin
const cloudinaryAssets = new Map()
const cloudinaryDeletionRequests = []
let scannerFailureMarker
let tempRoot
let serverOutput = ''

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    throw new Error(
      `${command} failed (status ${result.status}, signal ${result.signal}):\n` +
      `stdout=${JSON.stringify(result.stdout)}\nstderr=${JSON.stringify(result.stderr)}`
    )
  }
}

async function reservePort() {
  const listener = net.createServer()
  await new Promise((resolve, reject) => {
    listener.once('error', reject)
    listener.listen(0, '127.0.0.1', resolve)
  })
  const address = listener.address()
  await new Promise((resolve, reject) => listener.close((error) => error ? reject(error) : resolve()))
  assert.ok(address && typeof address !== 'string')
  return address.port
}

async function createUser(username, password = 'not-a-real-password') {
  const result = await client.query(
    `INSERT INTO users(username,email,password_hash,display_name,birth_date,status)
     VALUES($1,$2,$3,$1,'1990-01-01','active') RETURNING id`,
    [username, `${username}@example.test`, password]
  )
  const id = Number(result.rows[0].id)
  await client.query(
    `INSERT INTO user_permissions(user_id,code)
     SELECT $1,code FROM permissions WHERE lock_state='always_on'
     ON CONFLICT DO NOTHING`,
    [id]
  )
  const token = randomBytes(32).toString('base64url')
  await client.query(
    `INSERT INTO sessions(token_hash,user_id,expires_at)
     VALUES($1,$2,now()+interval '1 hour')`,
    [createHash('sha256').update(token).digest('hex'), id]
  )
  sessionCookies.set(username, `nirwana_session=${token}`)
  userIds.set(username, id)
  return id
}

async function requestUpload(username, buffer, filename = 'upload.bin') {
  const form = new FormData()
  form.append('file', new Blob([buffer]), filename)
  return fetch(`${origin}/api/uploads`, {
    method: 'POST',
    headers: username ? { cookie: sessionCookies.get(username) } : {},
    body: form
  })
}

async function handleCloudinaryRequest(request, response) {
  const chunks = []
  for await (const chunk of request) chunks.push(chunk)
  const body = Buffer.concat(chunks)
  const url = new URL(request.url, cloudinaryOrigin)
  const segments = url.pathname.split('/')
  const resourceType = segments[3]
  const action = segments[4]
  const respond = (status, data, contentType = 'application/json') => {
    response.writeHead(status, { 'content-type': contentType })
    response.end(data)
  }

  if (action === 'upload' && request.method === 'POST') {
    const publicId = body.toString('latin1').match(/name="public_id"\r\n\r\n([^\r\n]+)/)?.[1]
    const boundary = request.headers['content-type']?.match(/boundary=([^;]+)/)?.[1]
    const fileMarker = body.indexOf(Buffer.from('name="file"'))
    const contentStart = body.indexOf(Buffer.from('\r\n\r\n'), fileMarker) + 4
    const contentEnd = boundary ? body.indexOf(Buffer.from(`\r\n--${boundary}`), contentStart) : -1
    if (!publicId || !boundary || fileMarker < 0 || contentStart < 4 || contentEnd < 0) {
      respond(400, JSON.stringify({ error: { message: 'Invalid mock upload request' } }))
      return
    }
    const file = body.subarray(contentStart, contentEnd)
    if (file.includes(Buffer.from('CLOUDINARY_FAIL'))) {
      respond(500, JSON.stringify({ error: { message: 'Mock provider failure' } }))
      return
    }
    cloudinaryAssets.set(`${resourceType}/${publicId}`, file)
    respond(200, JSON.stringify({ public_id: publicId, resource_type: resourceType, version: 1 }))
    return
  }

  if (action === 'download' && request.method === 'GET') {
    const publicId = url.searchParams.get('public_id')
    const asset = publicId && cloudinaryAssets.get(`${resourceType}/${publicId}`)
    if (
      url.searchParams.get('type') !== 'authenticated' ||
      !url.searchParams.get('signature') ||
      !url.searchParams.get('expires_at') ||
      !asset
    ) {
      respond(404, JSON.stringify({ error: { message: 'Asset unavailable' } }))
      return
    }
    respond(200, asset, 'application/octet-stream')
    return
  }

  if (action === 'destroy' && request.method === 'POST') {
    const publicId = body.toString('latin1').match(/name="public_id"\r\n\r\n([^\r\n]+)/)?.[1]
    if (!publicId) {
      respond(400, JSON.stringify({ error: { message: 'Missing public ID' } }))
      return
    }
    const key = `${resourceType}/${publicId}`
    const result = cloudinaryAssets.delete(key) ? 'ok' : 'not found'
    cloudinaryDeletionRequests.push({ key, result })
    respond(200, JSON.stringify({ result }))
    return
  }

  respond(404, JSON.stringify({ error: { message: 'Unknown mock endpoint' } }))
}

test('secure uploads validate, scan, sanitize, authorize, and purge account files', async (t) => {
  const admin = new pg.Client({ connectionString: baseUrl, connectionTimeoutMillis: 5000 })
  let createdDatabase = false
  let createdLedgerDatabase = false

  try {
    tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'nirwana-uploads-'))
    const uploadDirectory = path.join(tempRoot, 'private-uploads')
    const scannerPath = path.join(tempRoot, 'fake-clamscan')
    scannerFailureMarker = path.join(tempRoot, 'scanner-failure')
    await fs.writeFile(scannerPath, `#!/usr/bin/env node
import fs from 'node:fs'
const file = process.argv.at(-1)
if (process.env.TEST_SCANNER_FAILURE_MARKER && fs.existsSync(process.env.TEST_SCANNER_FAILURE_MARKER)) process.exit(2)
if (fs.readFileSync(file).includes(Buffer.from('EICAR'))) process.exit(1)
process.exit(0)
`)
    await fs.chmod(scannerPath, 0o700)

    cloudinaryServer = http.createServer((request, response) => {
      handleCloudinaryRequest(request, response).catch(() => {
        response.writeHead(500, { 'content-type': 'application/json' })
        response.end(JSON.stringify({ error: { message: 'Mock provider failure' } }))
      })
    })
    await new Promise((resolve, reject) => {
      cloudinaryServer.once('error', reject)
      cloudinaryServer.listen(0, '127.0.0.1', resolve)
    })
    const cloudinaryAddress = cloudinaryServer.address()
    assert.ok(cloudinaryAddress && typeof cloudinaryAddress !== 'string')
    cloudinaryOrigin = `http://127.0.0.1:${cloudinaryAddress.port}`

    await admin.connect()
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])
    assert.equal(exists.rowCount, 0, 'Refusing to reuse an existing integration database')
    const ledgerExists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [ledgerDatabaseName])
    assert.equal(ledgerExists.rowCount, 0, 'Refusing to reuse an existing tombstone ledger database')
    await admin.query(`CREATE DATABASE "${databaseName}"`)
    createdDatabase = true
    await admin.query(`CREATE DATABASE "${ledgerDatabaseName}"`)
    createdLedgerDatabase = true
    await admin.end()

    const ledgerClient = new pg.Client({ connectionString: ledgerDatabaseUrl.toString() })
    await ledgerClient.connect()
    await ledgerClient.query(await fs.readFile(path.join(root, 'server/database/tombstone-ledger.sql'), 'utf8'))
    await ledgerClient.end()

    run(path.join(root, 'node_modules/.bin/drizzle-kit'), ['migrate'], {
      NUXT_DATABASE_URL: databaseUrl.toString()
    })
    client = new pg.Client({ connectionString: databaseUrl.toString() })
    await client.connect()
    await client.query(
      `INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state)
       VALUES('AKN-02','account','Ubah atau hapus akun milik sendiri','Edit or delete own account',true,'always_on')`
    )

    const uploadOwnerId = await createUser('upload_owner')
    await createUser('upload_viewer')
    const password = 'account-delete-password'
    await createUser('upload_delete_owner', await hashPassword(password))
    const unavailableLedgerPassword = 'ledger-unavailable-password'
    const unavailableLedgerUserId = await createUser(
      'ledger_delete_owner',
      await hashPassword(unavailableLedgerPassword)
    )

    const port = await reservePort()
    origin = `http://127.0.0.1:${port}`
    server = spawn(process.execPath, [path.join(root, '.output/server/index.mjs')], {
      cwd: root,
      env: {
        ...process.env,
        NUXT_DATABASE_URL: databaseUrl.toString(),
        NUXT_TOMBSTONE_DATABASE_URL: ledgerDatabaseUrl.toString(),
        NUXT_DATA_KEY: dataKey.toString('base64'),
        NUXT_PUBLIC_SITE_URL: origin,
        NUXT_UPLOADS_DIRECTORY: uploadDirectory,
        NUXT_CLAMSCAN_PATH: scannerPath,
        NUXT_CLOUDINARY_CLOUD_NAME: 'nirwana-test',
        NUXT_CLOUDINARY_API_KEY: 'test-key',
        NUXT_CLOUDINARY_API_SECRET: 'test-secret',
        CLOUDINARY_URL: `cloudinary://test-key:test-secret@nirwana-test?upload_prefix=${encodeURIComponent(cloudinaryOrigin)}`,
        TEST_SCANNER_FAILURE_MARKER: scannerFailureMarker,
        HOST: '127.0.0.1',
        NITRO_HOST: '127.0.0.1',
        PORT: String(port),
        NITRO_PORT: String(port)
      },
      stdio: ['ignore', 'pipe', 'pipe']
    })
    server.stdout.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk })
    server.stderr.setEncoding('utf8').on('data', (chunk) => { serverOutput += chunk })

    let ready = false
    for (let attempt = 0; attempt < 60; attempt += 1) {
      if (server.exitCode !== null) throw new Error(`Nuxt server stopped early:\n${serverOutput}`)
      try {
        const response = await fetch(`${origin}/manifest.webmanifest`)
        if (response.ok) {
          ready = true
          break
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }
    assert.ok(ready, `Nuxt server did not start:\n${serverOutput}`)

    await t.test('rejects anonymous, disguised, oversized, infected, and unscannable files', async () => {
      const anonymous = await requestUpload(undefined, Buffer.from('%PDF-1.7\n%%EOF'))
      assert.equal(anonymous.status, 401, `${await anonymous.text()}\n${serverOutput}`)

      const disguised = await requestUpload('upload_owner', Buffer.from('not an image'))
      assert.equal(disguised.status, 422, `${await disguised.text()}\n${serverOutput}`)

      const validJpeg = await sharp({
        create: { width: 8, height: 8, channels: 3, background: '#123456' }
      }).jpeg().toBuffer()
      const oversizedJpeg = Buffer.concat([
        validJpeg,
        Buffer.alloc(5 * 1024 * 1024 + 1 - validJpeg.length)
      ])
      const oversized = await requestUpload('upload_owner', oversizedJpeg, 'small.jpg')
      assert.equal(oversized.status, 422)

      const infected = await requestUpload('upload_owner', Buffer.from('%PDF-1.7\nEICAR test\n%%EOF'), 'document.pdf')
      assert.equal(infected.status, 422)

      const extraParts = new FormData()
      extraParts.append('file', new Blob([Buffer.from('%PDF-1.7\n%%EOF')]), 'document.pdf')
      extraParts.append('caption', 'unexpected field')
      const extraPartResponse = await fetch(`${origin}/api/uploads`, {
        method: 'POST',
        headers: { cookie: sessionCookies.get('upload_owner') },
        body: extraParts
      })
      assert.equal(extraPartResponse.status, 422)

      await fs.writeFile(scannerFailureMarker, '')
      try {
        const scannerFailure = await requestUpload('upload_owner', Buffer.from('%PDF-1.7\n%%EOF'), 'document.pdf')
        assert.equal(scannerFailure.status, 503, `${await scannerFailure.clone().text()}\n${serverOutput}`)
      } finally {
        await fs.rm(scannerFailureMarker, { force: true })
      }

      const cleanPdf = Buffer.from('%PDF-1.7\n%%EOF')
      const cleanPdfResponse = await requestUpload('upload_owner', cleanPdf, 'misleading.jpg')
      assert.equal(cleanPdfResponse.status, 200, `${await cleanPdfResponse.clone().text()}\n${serverOutput}`)
      const cleanPdfBody = await cleanPdfResponse.json()
      const cleanPdfRow = await client.query('SELECT mime,storage_provider,path FROM files WHERE id=$1', [cleanPdfBody.data.id])
      assert.equal(cleanPdfRow.rows[0].mime, 'application/pdf')
      assert.equal(cleanPdfRow.rows[0].storage_provider, 'cloudinary')
      assert.match(cleanPdfRow.rows[0].path, /^nirwana\/[0-9a-f-]{36}\.pdf$/)
      const servedPdf = await fetch(`${origin}${cleanPdfBody.data.path}`, {
        headers: { cookie: sessionCookies.get('upload_owner') }
      })
      assert.equal(servedPdf.status, 200)
      assert.equal(servedPdf.headers.get('content-disposition'), 'attachment')
      assert.deepEqual(Buffer.from(await servedPdf.arrayBuffer()), cleanPdf)

      const failedCloudUpload = await requestUpload(
        'upload_owner',
        Buffer.from('%PDF-1.7\nCLOUDINARY_FAIL\n%%EOF'),
        'provider-failure.pdf'
      )
      assert.equal(failedCloudUpload.status, 503)
      assert.equal(
        (await client.query('SELECT 1 FROM files WHERE mime=$1', ['application/pdf'])).rowCount,
        1
      )
    })

    let uploadedFileId
    let uploadedPath
    await t.test('rewrites image metadata, serves only to the owner or published content, and deletes files with the account', async () => {
      const imageWithExif = await sharp({
        create: { width: 12, height: 8, channels: 3, background: '#654321' }
      })
        .jpeg()
        .withExif({ IFD0: { ImageDescription: 'location: test coordinate' } })
        .toBuffer()
      const before = await sharp(imageWithExif).metadata()
      assert.ok(before.exif)

      const response = await requestUpload('upload_owner', imageWithExif, 'untrusted-name.txt')
      assert.equal(response.status, 200, `${await response.clone().text()}\n${serverOutput}`)
      const responseBody = await response.json()
      uploadedFileId = responseBody.data.id
      uploadedPath = responseBody.data.path
      assert.match(uploadedFileId, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)

      const row = await client.query('SELECT path,storage_provider,mime,size_bytes FROM files WHERE id=$1', [uploadedFileId])
      assert.equal(row.rows[0].mime, 'image/jpeg')
      assert.equal(row.rows[0].storage_provider, 'cloudinary')
      assert.match(row.rows[0].path, /^nirwana\/[0-9a-f-]{36}$/)
      assert.ok(Number(row.rows[0].size_bytes) > 0)

      const ownerResponse = await fetch(`${origin}${uploadedPath}`, {
        headers: { cookie: sessionCookies.get('upload_owner') }
      })
      assert.equal(ownerResponse.status, 200)
      const sanitizedImage = Buffer.from(await ownerResponse.arrayBuffer())
      const after = await sharp(sanitizedImage).metadata()
      assert.equal(after.exif, undefined)
      assert.equal(after.width, 12)

      const privateResponse = await fetch(`${origin}${uploadedPath}`, {
        headers: { cookie: sessionCookies.get('upload_viewer') }
      })
      assert.equal(privateResponse.status, 404)

      const publishedContent = await client.query(
        `INSERT INTO contents(owner_id,kind,status,published_at)
         VALUES($1,'article','published',now()) RETURNING id`,
        [uploadOwnerId]
      )
      const contentId = Number(publishedContent.rows[0].id)
      await client.query(
        `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
         VALUES($1,1,'Uploaded image','Test summary','Test body','published')`,
        [contentId]
      )
      await client.query(
        'INSERT INTO content_files(content_id,file_id,role,alt_text) VALUES($1,$2,$3,$4)',
        [contentId, uploadedFileId, 'image', 'Test image']
      )
      const publishedResponse = await fetch(`${origin}${uploadedPath}`, {
        headers: { cookie: sessionCookies.get('upload_viewer') }
      })
      assert.equal(publishedResponse.status, 200)
      await publishedResponse.arrayBuffer()

      const deleteOwnerImage = await sharp({
        create: { width: 4, height: 4, channels: 3, background: '#abcdef' }
      }).png().toBuffer()
      const accountImage = await requestUpload('upload_delete_owner', deleteOwnerImage)
      assert.equal(accountImage.status, 200, `${await accountImage.clone().text()}\n${serverOutput}`)
      const accountImageBody = await accountImage.json()
      const accountFile = await client.query('SELECT path FROM files WHERE id=$1', [accountImageBody.data.id])
      const cloudAssetPath = `image/${accountFile.rows[0].path}`
      assert.equal(cloudinaryAssets.has(cloudAssetPath), true)

      const legacyUploadDirectory = path.join(uploadDirectory)
      await fs.mkdir(legacyUploadDirectory, { recursive: true, mode: 0o700 })
      const legacyFileId = randomUUID()
      const legacyFilePath = `${legacyFileId}.png`
      const legacyDiskPath = path.join(legacyUploadDirectory, legacyFilePath)
      await fs.writeFile(legacyDiskPath, Buffer.from('old local upload'))
      await client.query(
        `INSERT INTO files(id,owner_id,path,mime,size_bytes)
         VALUES($1,$2,$3,'image/png',16)`,
        [legacyFileId, userIds.get('upload_delete_owner'), legacyFilePath]
      )

      const deleteResponse = await fetch(`${origin}/api/me`, {
        method: 'DELETE',
        headers: {
          cookie: sessionCookies.get('upload_delete_owner'),
          'content-type': 'application/json'
        },
        body: JSON.stringify({ password, confirmation: 'HAPUS' })
      })
      assert.equal(deleteResponse.status, 200, `${await deleteResponse.clone().text()}\n${serverOutput}`)
      const deletionBody = await deleteResponse.json()
      assert.equal(deletionBody.data.deleted, true)
      assert.equal(deletionBody.data.tombstoneLedgerPending, false)
      assert.equal(
        deletionBody.data.uploadsCleanupPending,
        false,
        `${JSON.stringify(cloudinaryDeletionRequests)}\n${serverOutput}`
      )
      assert.equal((await client.query('SELECT 1 FROM files WHERE id=$1', [accountImageBody.data.id])).rowCount, 0)
      assert.equal(cloudinaryAssets.has(cloudAssetPath), false, JSON.stringify(cloudinaryDeletionRequests))
      await assert.rejects(fs.stat(legacyDiskPath), { code: 'ENOENT' })
      const localTombstone = await client.query(
        `SELECT actor_ref FROM deleted_actors
         WHERE actor_ref IN (
           SELECT actor_ref FROM audit_entries WHERE action_code='ACCOUNT_DELETE'
         )`
      )
      assert.equal(localTombstone.rowCount, 1)
      const ledgerClient = new pg.Client({ connectionString: ledgerDatabaseUrl.toString() })
      await ledgerClient.connect()
      try {
        const externalTombstone = await ledgerClient.query(
          'SELECT state FROM deleted_actors WHERE actor_ref=$1',
          [localTombstone.rows[0].actor_ref]
        )
        assert.deepEqual(externalTombstone.rows, [{ state: 'completed' }])
      } finally {
        await ledgerClient.end()
      }

      const unavailableLedger = new pg.Client({ connectionString: ledgerDatabaseUrl.toString() })
      await unavailableLedger.connect()
      await unavailableLedger.query('ALTER TABLE deleted_actors RENAME TO deleted_actors_offline')
      try {
        const rejectedDeletion = await fetch(`${origin}/api/me`, {
          method: 'DELETE',
          headers: {
            cookie: sessionCookies.get('ledger_delete_owner'),
            'content-type': 'application/json'
          },
          body: JSON.stringify({
            password: unavailableLedgerPassword,
            confirmation: 'HAPUS'
          })
        })
        assert.equal(rejectedDeletion.status, 503, `${await rejectedDeletion.text()}\n${serverOutput}`)
        assert.equal(
          (await client.query('SELECT 1 FROM users WHERE id=$1', [unavailableLedgerUserId])).rowCount,
          1
        )
      } finally {
        await unavailableLedger.query('ALTER TABLE deleted_actors_offline RENAME TO deleted_actors')
        await unavailableLedger.end()
      }
    })
  } finally {
    if (server && server.exitCode === null) {
      server.kill('SIGTERM')
      let timeout
      const stopped = await Promise.race([
        once(server, 'exit').then(() => true),
        new Promise((resolve) => { timeout = setTimeout(() => resolve(false), 5000) })
      ])
      clearTimeout(timeout)
      if (!stopped) {
        server.kill('SIGKILL')
        await once(server, 'exit')
      }
    }
    if (client) await client.end().catch(() => {})
    if (cloudinaryServer?.listening) {
      await new Promise((resolve, reject) => {
        cloudinaryServer.close((error) => error ? reject(error) : resolve())
      })
    }
    if (createdDatabase) {
      const cleanup = new pg.Client({ connectionString: baseUrl, connectionTimeoutMillis: 5000 })
      try {
        await cleanup.connect()
        await cleanup.query(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',
          [databaseName]
        )
        await cleanup.query(`DROP DATABASE "${databaseName}"`)
      } finally {
        await cleanup.end().catch(() => {})
      }
    }
    if (createdLedgerDatabase) {
      const cleanup = new pg.Client({ connectionString: baseUrl, connectionTimeoutMillis: 5000 })
      try {
        await cleanup.connect()
        await cleanup.query(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',
          [ledgerDatabaseName]
        )
        await cleanup.query(`DROP DATABASE "${ledgerDatabaseName}"`)
      } finally {
        await cleanup.end().catch(() => {})
      }
    }
    if (tempRoot) await fs.rm(tempRoot, { recursive: true, force: true })
  }
})
