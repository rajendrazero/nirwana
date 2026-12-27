import assert from 'node:assert/strict'
import { createCipheriv, createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import pg from 'pg'
import { hash as hashPassword } from '@node-rs/argon2'
import { generateSecret, generateSync } from 'otplib'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const envText = fs.existsSync(path.join(root, '.env'))
  ? fs.readFileSync(path.join(root, '.env'), 'utf8')
  : ''
const env = Object.fromEntries(envText.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
  return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, '$2')]] : []
}))

const baseUrl = process.env.TEST_NUXT_DATABASE_URL || env.TEST_NUXT_DATABASE_URL
assert.ok(baseUrl, 'TEST_NUXT_DATABASE_URL is required in .env')
const base = new URL(baseUrl)
assert.ok(['localhost', '127.0.0.1', '::1'].includes(base.hostname), 'Integration tests only run against a local PostgreSQL server')

const databaseName = `nirwana_moderation_test_${process.pid}`
const databaseUrl = new URL(baseUrl)
databaseUrl.pathname = `/${databaseName}`
const cookie = {}
let client
let server
let baseOrigin
let ownerId
let reporterId
let moderatorId
let deniedModeratorId
let adminId
let noTotpUserId
let articleId
let commentArticleId
let commentId
let requestCount = 0
const dataKey = randomBytes(32)
const totpSecrets = new Map()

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
  return result.stdout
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

async function createUser(username, isAdmin = false, totpEnabled = false, passwordHash = 'test-password-hash') {
  const result = await client.query(
    `INSERT INTO users(username,email,password_hash,display_name,birth_date,status,is_admin)
     VALUES($1,$2,$3,$1,'1990-01-01','active',$4)
     RETURNING id`,
    [username, `${username}@example.test`, passwordHash, isAdmin]
  )
  const id = Number(result.rows[0].id)
  const token = randomBytes(32).toString('base64url')
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await client.query(
    `INSERT INTO sessions(token_hash,user_id,expires_at)
     VALUES($1,$2,now()+interval '1 hour')`,
    [tokenHash, id]
  )
  cookie[username] = `nirwana_session=${token}`
  if (totpEnabled) await enableTestTotp(id, username)
  return id
}

async function enableTestTotp(userId, username) {
  const secret = generateSecret()
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', dataKey, iv)
  const ciphertext = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  const secretEnc = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString('base64')
  await client.query(
    'INSERT INTO user_totp(user_id,secret_enc,enabled_at) VALUES($1,$2,now())',
    [userId, secretEnc]
  )
  totpSecrets.set(username, secret)
}

function currentOtp(username) {
  return generateSync({ secret: totpSecrets.get(username), period: 30, digits: 6 })
}

async function createPublishedArticle(owner, title) {
  const content = await client.query(
    `INSERT INTO contents(owner_id,kind,status,published_at)
     VALUES($1,'article','published',now()) RETURNING id`,
    [owner]
  )
  const id = Number(content.rows[0].id)
  await client.query(
    `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
     VALUES($1,1,$2,'Test summary','Test article body','published')`,
    [id, title]
  )
  return id
}

async function createPublishedContent(owner, kind, title) {
  const content = await client.query(
    `INSERT INTO contents(owner_id,kind,status,published_at)
     VALUES($1,$2,'published',now()) RETURNING id`,
    [owner, kind]
  )
  const id = Number(content.rows[0].id)
  await client.query(
    `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
     VALUES($1,1,$2,'Test summary','Test published content','published')`,
    [id, title]
  )
  return id
}

async function request(pathname, { method = 'GET', user, body, ip } = {}) {
  requestCount += 1
  const response = await fetch(`${baseOrigin}${pathname}`, {
    method,
    headers: {
      ...(user ? { cookie: cookie[user] } : {}),
      'x-forwarded-for': ip || `198.51.${Math.floor(requestCount / 250) + 1}.${(requestCount % 250) + 1}`,
      ...(body ? { 'content-type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  return {
    status: response.status,
    retryAfter: response.headers.get('retry-after'),
    body: await response.json()
  }
}

test('moderation reports, authorization, takedowns, audit, and comments work end to end', async (t) => {
  const admin = new pg.Client({ connectionString: baseUrl, connectionTimeoutMillis: 5000 })
  let createdDatabase = false
  let serverOutput = ''

  try {
    await admin.connect()
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])
    assert.equal(exists.rowCount, 0, 'Refusing to reuse an existing integration database')
    await admin.query(`CREATE DATABASE "${databaseName}"`)
    createdDatabase = true
    await admin.end()

    run(path.join(root, 'node_modules/.bin/drizzle-kit'), ['migrate'], {
      NUXT_DATABASE_URL: databaseUrl.toString()
    })

    client = new pg.Client({ connectionString: databaseUrl.toString() })
    await client.connect()
    await client.query(`
      INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state) VALUES
        ('ART-05','article','Komentar','Comment',true,'editable'),
        ('ART-11','article','Moderasi artikel','Article moderation',false,'editable')
    `)
    reporterId = await createUser('reporter')
    ownerId = await createUser('content_owner')
    moderatorId = await createUser('article_moderator')
    deniedModeratorId = await createUser('unprivileged_moderator')
    await client.query(
      'INSERT INTO user_permissions(user_id,code) VALUES($1,$2),($3,$2)',
      [reporterId, 'ART-05', ownerId]
    )
    await client.query(
      'INSERT INTO user_permissions(user_id,code) VALUES($1,$2)',
      [moderatorId, 'ART-11']
    )

    articleId = await createPublishedArticle(ownerId, 'Moderation target')
    commentArticleId = await createPublishedArticle(ownerId, 'Comment moderation target')
    const comment = await client.query(
      `INSERT INTO comments(author_id,body) VALUES($1,'Reported comment') RETURNING id`,
      [ownerId]
    )
    commentId = Number(comment.rows[0].id)
    await client.query(
      'INSERT INTO root_comments(comment_id,content_id) VALUES($1,$2)',
      [commentId, commentArticleId]
    )

    const port = await reservePort()
    baseOrigin = `http://127.0.0.1:${port}`
    server = spawn(process.execPath, [path.join(root, '.output/server/index.mjs')], {
      cwd: root,
      env: {
        ...process.env,
        NUXT_DATABASE_URL: databaseUrl.toString(),
        NUXT_DATA_KEY: dataKey.toString('base64'),
        NUXT_PUBLIC_SITE_URL: baseOrigin,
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
        const response = await fetch(`${baseOrigin}/manifest.webmanifest`)
        if (response.ok) {
          ready = true
          break
        }
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 500))
      }
    }
    assert.ok(ready, `Nuxt server did not start:\n${serverOutput}`)

    await t.test('rejects anonymous, invalid, missing, duplicate, and unauthorized reports correctly', async () => {
      const anonymous = await request('/api/moderation/reports', {
        method: 'POST',
        body: { targetType: 'content', targetId: articleId, reason: 'spam' }
      })
      assert.equal(anonymous.status, 401, `${JSON.stringify(anonymous.body)}\n${serverOutput}`)

      const invalid = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'content', targetId: articleId, reason: 'other' }
      })
      assert.equal(invalid.status, 422)

      const missing = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'content', targetId: 999999, reason: 'spam' }
      })
      assert.equal(missing.status, 404)

      const first = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'content', targetId: articleId, reason: 'spam' }
      })
      assert.equal(first.status, 200)
      assert.equal(first.body.data.duplicate, false)

      const duplicate = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'content', targetId: articleId, reason: 'spam' }
      })
      assert.equal(duplicate.status, 200)
      assert.equal(duplicate.body.data.duplicate, true)

      const denied = await request(`/api/admin/moderation/content/${articleId}`, {
        method: 'POST',
        user: 'unprivileged_moderator',
        body: { action: 'takedown', reason: 'Valid moderation reason' }
      })
      assert.equal(denied.status, 403)

      const deniedQueue = await request('/api/admin/moderation', {
        user: 'unprivileged_moderator'
      })
      assert.equal(deniedQueue.status, 403)

      const permittedQueue = await request('/api/admin/moderation', {
        user: 'article_moderator'
      })
      assert.equal(permittedQueue.status, 200)
      assert.equal(permittedQueue.body.data.some((item) => Number(item.targetId) === articleId), true)
    })

    await t.test('takedown closes reports, logs atomically, and hides content', async () => {
      const shortReason = await request(`/api/admin/moderation/content/${articleId}`, {
        method: 'POST',
        user: 'article_moderator',
        body: { action: 'takedown', reason: 'too short' }
      })
      assert.equal(shortReason.status, 422)

      const decision = await request(`/api/admin/moderation/content/${articleId}`, {
        method: 'POST',
        user: 'article_moderator',
        body: { action: 'takedown', reason: 'Verified policy violation' }
      })
      assert.equal(decision.status, 200)

      const result = await client.query('SELECT status FROM contents WHERE id=$1', [articleId])
      assert.equal(result.rows[0].status, 'takedown')
      const reports = await client.query('SELECT status FROM content_reports WHERE content_id=$1', [articleId])
      assert.equal(reports.rows[0].status, 'closed')
      const audit = await client.query(
        `SELECT a.action_code,c.entry_hash,c.prev_hash,previous.entry_hash AS linked_prev_hash
         FROM audit_entries a JOIN audit_chain c ON c.seq=a.seq
         LEFT JOIN audit_chain previous ON previous.entry_hash=c.prev_hash
         WHERE a.target_type='content' AND a.target_id=$1
         ORDER BY a.seq`,
        [String(articleId)]
      )
      assert.deepEqual(audit.rows.map((row) => row.action_code), ['CONTENT_REPORT', 'MODERATION_TAKEDOWN'])
      assert.equal(audit.rows.every((row) => row.entry_hash.length === 64), true)
      assert.deepEqual(audit.rows[1].prev_hash, audit.rows[1].linked_prev_hash)

      const repeated = await request(`/api/admin/moderation/content/${articleId}`, {
        method: 'POST',
        user: 'article_moderator',
        body: { action: 'dismiss' }
      })
      assert.equal(repeated.status, 409)

      const reportedAgain = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'content', targetId: articleId, reason: 'spam' }
      })
      assert.equal(reportedAgain.status, 404)
    })

    await t.test('comment takedown hides it and prevents replies', async () => {
      const report = await request('/api/moderation/reports', {
        method: 'POST',
        user: 'reporter',
        body: { targetType: 'comment', targetId: commentId, reason: 'harassment' }
      })
      assert.equal(report.status, 200)

      const decision = await request(`/api/admin/moderation/comment/${commentId}`, {
        method: 'POST',
        user: 'article_moderator',
        body: { action: 'takedown', reason: 'Verified harmful comment' }
      })
      assert.equal(decision.status, 200)

      const comments = await request(`/api/comments?contentId=${commentArticleId}`)
      assert.equal(comments.status, 200)
      assert.equal(comments.body.data.some((item) => Number(item.id) === commentId), false)

      const reply = await request('/api/comments', {
        method: 'POST',
        user: 'reporter',
        body: { contentId: commentArticleId, parentId: commentId, body: 'Reply to removed comment' }
      })
      assert.equal(reply.status, 404)

      const moderation = await client.query(
        `SELECT action FROM comment_moderations WHERE comment_id=$1`,
        [commentId]
      )
      assert.equal(moderation.rows[0].action, 'takedown')
      const notification = await client.query(
        `SELECT user_id,target_type,target_id,reason,sent_at
         FROM moderation_notifications WHERE target_type='comment' AND target_id=$1`,
        [commentId]
      )
      assert.equal(Number(notification.rows[0].user_id), ownerId)
      assert.equal(notification.rows[0].target_type, 'comment')
      assert.equal(notification.rows[0].reason, 'Verified harmful comment')
      assert.equal(notification.rows[0].sent_at, null)
    })

    await t.test('permission switches and operator packages require OTP and reject stale edits', async () => {
      const adminPassword = 'test-admin-password-for-integration'
      const noTotpPassword = 'test-operator-password-for-integration'
      const adminHash = await hashPassword(adminPassword, {
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
        algorithm: 2
      })
      const noTotpHash = await hashPassword(noTotpPassword, {
        memoryCost: 19456,
        timeCost: 2,
        parallelism: 1,
        algorithm: 2
      })
      adminId = await createUser('test_admin', true, true, adminHash)
      const target = await createUser('permission_target', false, true)
      noTotpUserId = await createUser('no_totp_target', false, false, noTotpHash)
      await client.query(
        `INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state) VALUES
          ('ART-03','article','Buat artikel','Create article',true,'editable'),
          ('DSK-04','discussion','Moderasi diskusi','Moderate discussions',false,'editable'),
          ('VOT-02','vote','Ubah voting','Edit vote',false,'always_off')
         ON CONFLICT (code) DO NOTHING`
      )
      await client.query(
        `INSERT INTO actions(code,category) VALUES('PERMISSION_CHANGE','admin')
         ON CONFLICT (code) DO NOTHING`
      )
      await client.query(
        'INSERT INTO user_permissions(user_id,code) VALUES($1,$2)',
        [target, 'ART-05']
      )

      const anonymous = await request('/api/admin/permissions')
      assert.equal(anonymous.status, 401)
      const denied = await request('/api/admin/permissions?search=permission_target', {
        user: 'reporter'
      })
      assert.equal(denied.status, 403)

      const noSearch = await request('/api/admin/permissions', { user: 'test_admin' })
      assert.equal(noSearch.status, 200)
      assert.equal(noSearch.body.data.users.length, 0)
      assert.equal(noSearch.body.data.permissions.some((item) => item.code === 'VOT-02' && item.lockState === 'always_off'), true)

      const searched = await request('/api/admin/permissions?search=permission_target', { user: 'test_admin' })
      assert.equal(searched.status, 200)
      const initialCodes = searched.body.data.users.find((item) => Number(item.id) === target).codes
      assert.deepEqual(initialCodes, ['ART-05'])

      const badOtp = await request(`/api/admin/users/${target}/permissions`, {
        method: 'PUT',
        user: 'test_admin',
        body: { userId: target, codes: ['ART-05', 'ART-11'], expectedCodes: ['ART-05'], otp: '000000' }
      })
      assert.equal(badOtp.status, 403)

      const lockedPermission = await request(`/api/admin/users/${target}/permissions`, {
        method: 'PUT',
        user: 'test_admin',
        body: { userId: target, codes: ['ART-05', 'VOT-02'], expectedCodes: ['ART-05'], otp: currentOtp('test_admin') }
      })
      assert.equal(lockedPermission.status, 422)

      const noOtpUserGrant = await request(`/api/admin/users/${noTotpUserId}/permissions`, {
        method: 'PUT',
        user: 'test_admin',
        body: { userId: noTotpUserId, codes: ['ART-11'], expectedCodes: [], otp: currentOtp('test_admin') }
      })
      assert.equal(noOtpUserGrant.status, 409)

      await client.query(
        'INSERT INTO user_permissions(user_id,code) VALUES($1,$2)',
        [noTotpUserId, 'DSK-04']
      )
      const operatorLoginWithoutTotp = await request('/api/auth/login', {
        method: 'POST',
        body: { login: 'no_totp_target', password: noTotpPassword }
      })
      assert.equal(operatorLoginWithoutTotp.status, 403)
      await client.query('DELETE FROM user_permissions WHERE user_id=$1 AND code=$2', [noTotpUserId, 'DSK-04'])
      await enableTestTotp(noTotpUserId, 'no_totp_target')
      await client.query(
        'INSERT INTO user_permissions(user_id,code) VALUES($1,$2)',
        [noTotpUserId, 'DSK-04']
      )
      const operatorLoginWithoutCode = await request('/api/auth/login', {
        method: 'POST',
        body: { login: 'no_totp_target', password: noTotpPassword }
      })
      assert.equal(operatorLoginWithoutCode.status, 401)
      const operatorLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { login: 'no_totp_target', password: noTotpPassword, otp: currentOtp('no_totp_target') }
      })
      assert.equal(operatorLogin.status, 200)
      await client.query('DELETE FROM user_permissions WHERE user_id=$1 AND code=$2', [noTotpUserId, 'DSK-04'])

      const adminLoginWithoutOtp = await request('/api/auth/login', {
        method: 'POST',
        body: { login: 'test_admin', password: adminPassword }
      })
      assert.equal(adminLoginWithoutOtp.status, 401)
      const adminLogin = await request('/api/auth/login', {
        method: 'POST',
        body: { login: 'test_admin', password: adminPassword, otp: currentOtp('test_admin') }
      })
      assert.equal(adminLogin.status, 200)

      const saved = await request(`/api/admin/users/${target}/permissions`, {
        method: 'PUT',
        user: 'test_admin',
        body: { userId: target, codes: ['ART-11'], expectedCodes: ['ART-05'], otp: currentOtp('test_admin') }
      })
      assert.equal(saved.status, 200, `${JSON.stringify(saved.body)}\n${serverOutput}`)
      const disabledDefault = await client.query(
        'SELECT 1 FROM user_permissions WHERE user_id=$1 AND code=$2',
        [target, 'ART-05']
      )
      assert.equal(disabledDefault.rowCount, 0)

      const stale = await request(`/api/admin/users/${target}/permissions`, {
        method: 'PUT',
        user: 'test_admin',
        body: { userId: target, codes: ['ART-05', 'DSK-04'], expectedCodes: ['ART-05'], otp: currentOtp('test_admin') }
      })
      assert.equal(stale.status, 409)

      const roleCreated = await request('/api/admin/roles', {
        method: 'POST',
        user: 'test_admin',
        body: { name: 'Moderator', codes: ['ART-11', 'DSK-04'], otp: currentOtp('test_admin') }
      })
      assert.equal(roleCreated.status, 200)
      const roleId = roleCreated.body.data.id
      const roleTargetWithoutTotp = await createUser('role_without_totp_target')

      const applyToUserWithoutTotp = await request(`/api/admin/users/${roleTargetWithoutTotp}/roles`, {
        method: 'POST',
        user: 'test_admin',
        body: { roleId, otp: currentOtp('test_admin') }
      })
      assert.equal(applyToUserWithoutTotp.status, 409)

      const applied = await request(`/api/admin/users/${target}/roles`, {
        method: 'POST',
        user: 'test_admin',
        body: { roleId, otp: currentOtp('test_admin') }
      })
      assert.equal(applied.status, 200)
      assert.deepEqual(applied.body.data.codes, ['ART-11', 'DSK-04'])

      const templateUpdated = await request(`/api/admin/roles/${roleId}`, {
        method: 'PUT',
        user: 'test_admin',
        body: {
          name: 'Moderator',
          codes: ['DSK-04'],
          expectedName: 'Moderator',
          expectedCodes: ['ART-11', 'DSK-04'],
          reapply: false,
          otp: currentOtp('test_admin')
        }
      })
      assert.equal(templateUpdated.status, 200)
      let actual = await client.query('SELECT code FROM user_permissions WHERE user_id=$1 AND code IN ($2,$3) ORDER BY code', [target, 'ART-11', 'DSK-04'])
      assert.deepEqual(actual.rows.map((row) => row.code), ['ART-11', 'DSK-04'])

      const staleRole = await request(`/api/admin/roles/${roleId}`, {
        method: 'PUT',
        user: 'test_admin',
        body: {
          name: 'Moderator old',
          codes: ['ART-11'],
          expectedName: 'Moderator',
          expectedCodes: ['ART-11', 'DSK-04'],
          otp: currentOtp('test_admin')
        }
      })
      assert.equal(staleRole.status, 409)

      const reapplied = await request(`/api/admin/roles/${roleId}`, {
        method: 'PUT',
        user: 'test_admin',
        body: {
          name: 'Moderator',
          codes: ['DSK-04'],
          expectedName: 'Moderator',
          expectedCodes: ['DSK-04'],
          reapply: true,
          otp: currentOtp('test_admin')
        }
      })
      assert.equal(reapplied.status, 200)
      assert.deepEqual(reapplied.body.data.reassigned, [target])
      actual = await client.query(
        `SELECT code FROM user_permissions WHERE user_id=$1 AND code IN ($2,$3)
         ORDER BY code`,
        [target, 'ART-11', 'DSK-04']
      )
      assert.deepEqual(actual.rows.map((row) => row.code), ['DSK-04'])

      const unassigned = await request(`/api/admin/users/${target}/roles/${roleId}`, {
        method: 'DELETE',
        user: 'test_admin',
        body: { otp: currentOtp('test_admin') }
      })
      assert.equal(unassigned.status, 200)
      const deleteRole = await request(`/api/admin/roles/${roleId}`, {
        method: 'DELETE',
        user: 'test_admin',
        body: { otp: currentOtp('test_admin') }
      })
      assert.equal(deleteRole.status, 200)

      const audit = await client.query(
        `SELECT count(*)::int AS count FROM audit_entries
         WHERE action_code='PERMISSION_CHANGE' AND actor_ref IN (
           SELECT actor_ref FROM actor_identities WHERE user_id=$1
         )`,
        [adminId]
      )
      assert.ok(audit.rows[0].count >= 8)
    })

    await t.test('submission and review cover every moderated content kind', async () => {
      const workflowOwnerId = await createUser('workflow_owner')
      const workflowReviewerId = await createUser('workflow_reviewer')
      await client.query(
        `INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state) VALUES
          ('ART-03','article','Buat artikel','Create article',true,'editable'),
          ('ART-04','article','Edit artikel sendiri','Edit own article',true,'editable'),
          ('SEN-01','literary','Buat karya','Create literary work',true,'editable'),
          ('SEN-02','literary','Edit karya sendiri','Edit own literary work',true,'editable'),
          ('SEN-06','literary','Review karya','Review literary work',false,'editable'),
          ('BKS-01','collab','Buat kerjasama','Create collaboration',false,'editable'),
          ('BKS-02','collab','Review kerjasama','Review collaboration',false,'editable'),
          ('BKS-05','collab','Edit kerjasama sendiri','Edit own collaboration',false,'editable'),
          ('EVT-01','event','Buat event','Create event',false,'editable'),
          ('EVT-02','event','Edit event sendiri','Edit own event',false,'editable'),
          ('EVT-04','event','Review event','Review event',false,'editable'),
          ('LAP-01','report','Buat laporan','Create activity report',false,'editable'),
          ('LAP-02','report','Edit laporan sendiri','Edit own activity report',false,'editable'),
          ('LAP-04','report','Review laporan','Review activity report',false,'editable')
         ON CONFLICT (code) DO NOTHING`
      )
      await client.query(
        `INSERT INTO user_permissions(user_id,code) VALUES
          ($1,'SEN-01'),($1,'SEN-02'),($1,'BKS-01'),($1,'BKS-05'),
          ($1,'EVT-01'),($1,'EVT-02'),($1,'EVT-04'),($1,'LAP-01'),($1,'LAP-02'),
          ($1,'ART-03'),($1,'ART-04'),
          ($2,'ART-11'),($2,'SEN-06'),($2,'BKS-02'),($2,'EVT-04'),($2,'LAP-04')`,
        [workflowOwnerId, workflowReviewerId]
      )

      const topic = await client.query(
        `INSERT INTO topics(name_id,name_en) VALUES('Workflow Topic','Workflow Topic') RETURNING id`
      )
      await client.query(
        'INSERT INTO topic_scopes(topic_id,kind) VALUES($1,$2)',
        [topic.rows[0].id, 'article']
      )
      const articleInput = {
        title: 'Workflow Review Article',
        topicId: Number(topic.rows[0].id),
        summary: 'A review workflow article summary that meets the minimum required length.',
        body: 'A'.repeat(120)
      }
      const articleDraft = await request('/api/contents', {
        method: 'POST',
        user: 'workflow_owner',
        body: articleInput
      })
      assert.equal(articleDraft.status, 200, JSON.stringify(articleDraft.body))
      const articleSubmit = await request(`/api/contents/${articleDraft.body.data.id}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: articleInput
      })
      assert.equal(articleSubmit.status, 200, JSON.stringify(articleSubmit.body))
      const articleReview = await request(`/api/contents/${articleDraft.body.data.id}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: articleSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(articleReview.status, 200, JSON.stringify(articleReview.body))

      const collaborationInput = {
        title: 'Volunteer Writing Help',
        collabType: 'bantuan',
        description: 'A collaboration description that is long enough to pass the required minimum.',
        organizer: 'Original Organizer',
        publicContact: 'hello@example.test'
      }
      const collaborationDraft = await request('/api/collaboration', {
        method: 'POST',
        user: 'workflow_owner',
        body: collaborationInput
      })
      assert.equal(collaborationDraft.status, 200, `${JSON.stringify(collaborationDraft.body)}\n${serverOutput}`)
      const collaborationId = collaborationDraft.body.data.id

      const collaborationSubmit = await request(`/api/contents/${collaborationId}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: { ...collaborationInput, organizer: 'Pending Organizer' }
      })
      assert.equal(collaborationSubmit.status, 200, JSON.stringify(collaborationSubmit.body))
      assert.equal(collaborationSubmit.body.data.state, 'waiting')
      const queued = await request('/api/contents/pending', { user: 'workflow_reviewer' })
      assert.equal(queued.status, 200, JSON.stringify(queued.body))
      assert.equal(
        queued.body.data.some((item) => item.kind === 'collaboration' && Number(item.id) === Number(collaborationId)),
        true,
        JSON.stringify(queued.body.data)
      )
      const pendingDetails = await request(
        `/api/contents/${collaborationId}/review?revisionNo=${collaborationSubmit.body.data.revisionNo}`,
        { user: 'workflow_reviewer' }
      )
      assert.equal(pendingDetails.status, 200, JSON.stringify(pendingDetails.body))
      assert.equal(pendingDetails.body.data.metadata.organizer, 'Pending Organizer')
      const notAllowedToReview = await request(`/api/contents/${collaborationId}/review`, {
        method: 'POST',
        user: 'article_moderator',
        body: { revisionNo: collaborationSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(notAllowedToReview.status, 403)
      const rejected = await request(`/api/contents/${collaborationId}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: collaborationSubmit.body.data.revisionNo, approved: false, reason: 'Please clarify the intended audience.' }
      })
      assert.equal(rejected.status, 200, JSON.stringify(rejected.body))
      const rejectedOwnerView = await request(`/api/contents/${collaborationId}/mine`, {
        user: 'workflow_owner'
      })
      assert.equal(rejectedOwnerView.body.data.reviewReason, 'Please clarify the intended audience.')
      const resubmitted = await request(`/api/contents/${collaborationId}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: { ...collaborationInput, organizer: 'Approved Organizer' }
      })
      assert.equal(resubmitted.status, 200, JSON.stringify(resubmitted.body))
      const approved = await request(`/api/contents/${collaborationId}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: resubmitted.body.data.revisionNo, approved: true }
      })
      assert.equal(approved.status, 200, JSON.stringify(approved.body))
      const collabDetails = await client.query(
        'SELECT organizer FROM collab_details WHERE content_id=$1',
        [collaborationId]
      )
      assert.equal(collabDetails.rows[0].organizer, 'Approved Organizer')

      const literaryInput = {
        workType: 'cerpen',
        title: 'A Literary Short Story',
        synopsis: 'A synopsis long enough for this short story.',
        body: 'A'.repeat(120),
        contentWarning: 'Mild peril'
      }
      const literaryDraft = await request('/api/literary', {
        method: 'POST',
        user: 'workflow_owner',
        body: literaryInput
      })
      assert.equal(literaryDraft.status, 200, JSON.stringify(literaryDraft.body))
      const literaryId = literaryDraft.body.data.id
      const literarySubmit = await request(`/api/contents/${literaryId}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: literaryInput
      })
      assert.equal(literarySubmit.status, 200, JSON.stringify(literarySubmit.body))
      const literaryReview = await request(`/api/contents/${literaryId}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: literarySubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(literaryReview.status, 200, JSON.stringify(literaryReview.body))
      const workDetails = await client.query(
        'SELECT content_warning FROM work_details WHERE content_id=$1',
        [literaryId]
      )
      assert.equal(workDetails.rows[0].content_warning, 'Mild peril')

      const eventStartsAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
      const eventEndsAt = new Date(Date.now() + 26 * 60 * 60 * 1000).toISOString()
      const updatedEventStartsAt = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000).toISOString()
      const updatedEventEndsAt = new Date(Date.now() + 8 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString()
      const eventInput = {
        title: 'A Community Reading Event',
        description: 'A detailed event description with enough text to pass validation.',
        startsAt: eventStartsAt,
        endsAt: eventEndsAt,
        mode: 'daring',
        onlineUrl: 'https://example.test/reading'
      }
      const eventDraft = await request('/api/events', {
        method: 'POST',
        user: 'workflow_owner',
        body: eventInput
      })
      assert.equal(eventDraft.status, 200, JSON.stringify(eventDraft.body))
      const eventId = eventDraft.body.data.id
      const changedEvent = {
        ...eventInput,
        startsAt: updatedEventStartsAt,
        endsAt: updatedEventEndsAt
      }
      const eventSubmit = await request(`/api/contents/${eventId}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: changedEvent
      })
      assert.equal(eventSubmit.status, 200, JSON.stringify(eventSubmit.body))
      const beforeApproval = await client.query(
        'SELECT starts_at FROM event_details WHERE content_id=$1',
        [eventId]
      )
      assert.equal(beforeApproval.rows[0].starts_at.toISOString(), eventInput.startsAt)
      const selfApproval = await request(`/api/contents/${eventId}/review`, {
        method: 'POST',
        user: 'workflow_owner',
        body: { revisionNo: eventSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(selfApproval.status, 403)
      const eventApproved = await request(`/api/contents/${eventId}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: eventSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(eventApproved.status, 200, JSON.stringify(eventApproved.body))
      const afterApproval = await client.query(
        'SELECT starts_at FROM event_details WHERE content_id=$1',
        [eventId]
      )
      assert.equal(afterApproval.rows[0].starts_at.toISOString(), changedEvent.startsAt)

      const reportSummary = 'R'.repeat(250)
      const reportInput = {
        title: 'Community Reading Activity Report',
        activityDate: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
        summary: reportSummary,
        body: 'B'.repeat(120)
      }
      const reportDraft = await request('/api/reports', {
        method: 'POST',
        user: 'workflow_owner',
        body: reportInput
      })
      assert.equal(reportDraft.status, 200, JSON.stringify(reportDraft.body))
      const reportId = reportDraft.body.data.id
      const reportSubmit = await request(`/api/contents/${reportId}/submit`, {
        method: 'POST',
        user: 'workflow_owner',
        body: reportInput
      })
      assert.equal(reportSubmit.status, 200, JSON.stringify(reportSubmit.body))
      const reportReview = await request(`/api/contents/${reportId}/review`, {
        method: 'POST',
        user: 'workflow_reviewer',
        body: { revisionNo: reportSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(reportReview.status, 200, JSON.stringify(reportReview.body))
      const savedReport = await client.query(
        `SELECT c.status,r.summary
         FROM contents c JOIN content_revisions r ON r.content_id=c.id AND r.state='published'
         WHERE c.id=$1`,
        [reportId]
      )
      assert.equal(savedReport.rows[0].status, 'published')
      assert.equal(savedReport.rows[0].summary, reportSummary)
    })

    await t.test('novel chapters have independent drafts, reviews, and published versions', async () => {
      const chapterOwnerId = await createUser('chapter_owner')
      const chapterReviewerId = await createUser('chapter_reviewer')
      const noPermissionId = await createUser('chapter_no_permission')
      await client.query(
        `INSERT INTO user_permissions(user_id,code) VALUES
          ($1,'SEN-01'),($1,'SEN-02'),($1,'SEN-06'),($2,'SEN-06')`,
        [chapterOwnerId, chapterReviewerId]
      )

      const novelInput = {
        workType: 'novel',
        title: 'The Separate Chapter Novel',
        synopsis: 'A novel synopsis that meets the minimum required character length.',
        chapterTitle: 'The First Dawn',
        body: 'A'.repeat(120)
      }
      const missingChapterTitle = await request('/api/literary', {
        method: 'POST',
        user: 'chapter_owner',
        body: { ...novelInput, chapterTitle: undefined }
      })
      assert.equal(missingChapterTitle.status, 422)

      const created = await request('/api/literary', {
        method: 'POST',
        user: 'chapter_owner',
        body: novelInput
      })
      assert.equal(created.status, 200, JSON.stringify(created.body))
      const novelId = Number(created.body.data.id)
      const storedDraft = await client.query(
        `SELECT r.body AS work_body,chapter.title,chapter.body AS chapter_body,chapter.state
         FROM content_revisions r
         JOIN chapter_revisions chapter ON chapter.content_id=r.content_id
         WHERE r.content_id=$1 AND r.revision_no=1 AND chapter.revision_no=1`,
        [novelId]
      )
      assert.equal(storedDraft.rows[0].work_body, '')
      assert.equal(storedDraft.rows[0].title, novelInput.chapterTitle)
      assert.equal(storedDraft.rows[0].chapter_body, novelInput.body)
      assert.equal(storedDraft.rows[0].state, 'draft')

      const ownerView = await request(`/api/contents/${novelId}/mine`, { user: 'chapter_owner' })
      assert.equal(ownerView.status, 200, JSON.stringify(ownerView.body))
      assert.equal(ownerView.body.data.chapters.length, 1)
      assert.equal(ownerView.body.data.chapters[0].title, novelInput.chapterTitle)
      const foreignView = await request(`/api/contents/${novelId}/mine`, { user: 'chapter_reviewer' })
      assert.equal(foreignView.status, 404)

      const invalidChapter = await request(`/api/contents/${novelId}/chapters`, {
        method: 'POST',
        user: 'chapter_owner',
        body: { title: '', body: 'Too short' }
      })
      assert.equal(invalidChapter.status, 422)

      const firstSubmit = await request(`/api/contents/${novelId}/chapters/1/submit`, {
        method: 'POST',
        user: 'chapter_owner'
      })
      assert.equal(firstSubmit.status, 200, JSON.stringify(firstSubmit.body))
      const deniedQueue = await request('/api/contents/pending-chapters', { user: 'chapter_no_permission' })
      assert.equal(deniedQueue.status, 403)
      const chapterQueue = await request('/api/contents/pending-chapters', { user: 'chapter_reviewer' })
      assert.equal(chapterQueue.status, 200, JSON.stringify(chapterQueue.body))
      assert.equal(chapterQueue.body.data.some((item) => Number(item.contentId) === novelId), true)

      const selfReview = await request(`/api/contents/${novelId}/chapters/1/review`, {
        method: 'POST',
        user: 'chapter_owner',
        body: { revisionNo: firstSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(selfReview.status, 403)
      const firstRejection = await request(`/api/contents/${novelId}/chapters/1/review`, {
        method: 'POST',
        user: 'chapter_reviewer',
        body: { revisionNo: firstSubmit.body.data.revisionNo, approved: false, reason: 'Please clarify the opening scene.' }
      })
      assert.equal(firstRejection.status, 200, JSON.stringify(firstRejection.body))

      const workSubmit = await request(`/api/contents/${novelId}/submit`, {
        method: 'POST',
        user: 'chapter_owner',
        body: {
          workType: 'novel',
          title: novelInput.title,
          synopsis: novelInput.synopsis
        }
      })
      assert.equal(workSubmit.status, 200, JSON.stringify(workSubmit.body))
      const workReview = await request(`/api/contents/${novelId}/review`, {
        method: 'POST',
        user: 'chapter_reviewer',
        body: { revisionNo: workSubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(workReview.status, 200, JSON.stringify(workReview.body))

      const firstRevisionUpdate = await request(`/api/contents/${novelId}/chapters/1`, {
        method: 'PUT',
        user: 'chapter_owner',
        body: { title: novelInput.chapterTitle, body: 'B'.repeat(140) }
      })
      assert.equal(firstRevisionUpdate.status, 200, JSON.stringify(firstRevisionUpdate.body))
      const firstResubmit = await request(`/api/contents/${novelId}/chapters/1/submit`, {
        method: 'POST',
        user: 'chapter_owner'
      })
      assert.equal(firstResubmit.status, 200, JSON.stringify(firstResubmit.body))
      const firstApproval = await request(`/api/contents/${novelId}/chapters/1/review`, {
        method: 'POST',
        user: 'chapter_reviewer',
        body: { revisionNo: firstResubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(firstApproval.status, 200, JSON.stringify(firstApproval.body))
      const publicNovel = await request(`/api/contents/${novelId}`)
      assert.equal(publicNovel.status, 200, JSON.stringify(publicNovel.body))
      assert.equal(publicNovel.body.data.body, '')
      assert.equal(publicNovel.body.data.chapters.length, 1)
      assert.equal(publicNovel.body.data.chapters[0].body, 'B'.repeat(140))

      const secondChapter = await request(`/api/contents/${novelId}/chapters`, {
        method: 'POST',
        user: 'chapter_owner',
        body: { title: 'The Long Road', body: 'C'.repeat(130) }
      })
      assert.equal(secondChapter.status, 200, JSON.stringify(secondChapter.body))
      assert.equal(secondChapter.body.data.chapterNo, 2)
      const unauthorizedEdit = await request(`/api/contents/${novelId}/chapters/2`, {
        method: 'PUT',
        user: 'chapter_no_permission',
        body: { title: 'Changed by another user', body: 'D'.repeat(120) }
      })
      assert.equal(unauthorizedEdit.status, 403)

      const secondSubmit = await request(`/api/contents/${novelId}/chapters/2/submit`, {
        method: 'POST',
        user: 'chapter_owner'
      })
      assert.equal(secondSubmit.status, 200, JSON.stringify(secondSubmit.body))
      const secondRejection = await request(`/api/contents/${novelId}/chapters/2/review`, {
        method: 'POST',
        user: 'chapter_reviewer',
        body: { revisionNo: secondSubmit.body.data.revisionNo, approved: false, reason: 'Please add more context.' }
      })
      assert.equal(secondRejection.status, 200, JSON.stringify(secondRejection.body))
      const afterRejection = await request(`/api/contents/${novelId}`)
      assert.equal(afterRejection.body.data.chapters.length, 1)
      assert.equal(afterRejection.body.data.chapters[0].body, 'B'.repeat(140))

      const secondRevisionUpdate = await request(`/api/contents/${novelId}/chapters/2`, {
        method: 'PUT',
        user: 'chapter_owner',
        body: { title: 'The Long Road Reworked', body: 'E'.repeat(150) }
      })
      assert.equal(secondRevisionUpdate.status, 200, JSON.stringify(secondRevisionUpdate.body))
      const secondResubmit = await request(`/api/contents/${novelId}/chapters/2/submit`, {
        method: 'POST',
        user: 'chapter_owner'
      })
      assert.equal(secondResubmit.status, 200, JSON.stringify(secondResubmit.body))
      const secondApproval = await request(`/api/contents/${novelId}/chapters/2/review`, {
        method: 'POST',
        user: 'chapter_reviewer',
        body: { revisionNo: secondResubmit.body.data.revisionNo, approved: true }
      })
      assert.equal(secondApproval.status, 200, JSON.stringify(secondApproval.body))
      const finalNovel = await request(`/api/contents/${novelId}`)
      assert.equal(finalNovel.body.data.chapters.length, 2)
      assert.equal(finalNovel.body.data.chapters[0].body, 'B'.repeat(140))
      assert.equal(finalNovel.body.data.chapters[1].title, 'The Long Road Reworked')
      assert.equal(finalNovel.body.data.chapters[1].body, 'E'.repeat(150))

      const takedownChapter = await request(`/api/contents/${novelId}/chapters`, {
        method: 'POST',
        user: 'chapter_owner',
        body: { title: 'The Hidden Road', body: 'F'.repeat(120) }
      })
      assert.equal(takedownChapter.status, 200, JSON.stringify(takedownChapter.body))
      const takedownSubmit = await request(
        `/api/contents/${novelId}/chapters/${takedownChapter.body.data.chapterNo}/submit`,
        { method: 'POST', user: 'chapter_owner' }
      )
      assert.equal(takedownSubmit.status, 200, JSON.stringify(takedownSubmit.body))
      await client.query("UPDATE contents SET status='takedown' WHERE id=$1", [novelId])
      const reviewTakenDownWork = await request(
        `/api/contents/${novelId}/chapters/${takedownChapter.body.data.chapterNo}/review`,
        {
          method: 'POST',
          user: 'chapter_reviewer',
          body: { revisionNo: takedownSubmit.body.data.revisionNo, approved: true }
        }
      )
      assert.equal(reviewTakenDownWork.status, 409)

      const audit = await client.query(
        `SELECT action_code,count(*)::int AS count
         FROM audit_entries
         WHERE target_type='chapter' AND target_id LIKE $1
         GROUP BY action_code`,
        [`${novelId}:%`]
      )
      assert.ok(audit.rows.some((row) => row.action_code === 'CHAPTER_REVIEW' && row.count >= 4))
    })

    await t.test('topic scopes, hierarchy, uniqueness, references, and audit are enforced', async () => {
      const articleManagerId = await createUser('topic_article_manager')
      const discussionManagerId = await createUser('topic_discussion_manager')
      await client.query(
        `INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state) VALUES
          ('ART-09','article','Kelola tema artikel','Manage article topics',false,'editable'),
          ('DSK-06','discussion','Kelola tema diskusi','Manage discussion topics',false,'editable')
         ON CONFLICT (code) DO NOTHING`
      )
      await client.query(
        `INSERT INTO user_permissions(user_id,code) VALUES
          ($1,'ART-09'),($2,'DSK-06'),($1,'ART-03')`,
        [articleManagerId, discussionManagerId]
      )

      const anonymous = await request('/api/admin/topics')
      assert.equal(anonymous.status, 401)
      const denied = await request('/api/admin/topics', { user: 'reporter' })
      assert.equal(denied.status, 403)

      const forbiddenScope = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: { nameId: 'Forbidden Topic', nameEn: 'Forbidden Topic', scopes: ['discussion'] }
      })
      assert.equal(forbiddenScope.status, 403)

      const topicInput = {
        nameId: 'Literasi Komunitas',
        nameEn: 'Community Literacy',
        parentId: null,
        scopes: ['article']
      }
      const created = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: topicInput
      })
      assert.equal(created.status, 200, JSON.stringify(created.body))
      const topicId = Number(created.body.data.id)

      const duplicate = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: { ...topicInput, nameId: topicInput.nameId.toLowerCase() }
      })
      assert.equal(duplicate.status, 409)

      const publicArticleTopics = await request('/api/topics?kind=article')
      assert.equal(publicArticleTopics.status, 200, `${JSON.stringify(publicArticleTopics.body)}\n${serverOutput}`)
      assert.equal(publicArticleTopics.body.data.some((topic) => Number(topic.id) === topicId), true)
      const invalidKind = await request('/api/topics?kind=poll')
      assert.equal(invalidKind.status, 422)

      const childInput = {
        nameId: 'Puisi Komunitas',
        nameEn: 'Community Poetry',
        parentId: topicId,
        scopes: ['article']
      }
      const child = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: childInput
      })
      assert.equal(child.status, 200, JSON.stringify(child.body))
      const childId = Number(child.body.data.id)

      const sharedRoot = await request('/api/admin/topics', {
        method: 'POST',
        user: 'test_admin',
        body: {
          nameId: 'Tema Bersama',
          nameEn: 'Shared Theme',
          parentId: null,
          scopes: ['article', 'discussion']
        }
      })
      assert.equal(sharedRoot.status, 200, JSON.stringify(sharedRoot.body))
      const sharedChild = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: {
          nameId: 'Subtema Artikel',
          nameEn: 'Article Subtopic',
          parentId: Number(sharedRoot.body.data.id),
          scopes: ['article']
        }
      })
      assert.equal(sharedChild.status, 200, JSON.stringify(sharedChild.body))
      const manageableTopics = await request('/api/admin/topics', { user: 'topic_article_manager' })
      const hiddenParent = manageableTopics.body.data.topics.find(
        (item) => Number(item.id) === Number(sharedRoot.body.data.id)
      )
      const manageableChild = manageableTopics.body.data.topics.find(
        (item) => Number(item.id) === Number(sharedChild.body.data.id)
      )
      assert.equal(hiddenParent.editable, false)
      assert.equal(manageableChild.editable, true)

      const mismatchedSubtopic = await request('/api/contents', {
        method: 'POST',
        user: 'topic_article_manager',
        body: {
          title: 'Invalid Topic Pair Article',
          topicId: Number((await client.query(
            `SELECT id FROM topics WHERE name_id='Workflow Topic'`
          )).rows[0].id),
          subtopicId: childId,
          summary: 'A valid summary for an article with mismatched topic hierarchy.',
          body: 'A'.repeat(120)
        }
      })
      assert.equal(mismatchedSubtopic.status, 422)

      const nested = await request('/api/admin/topics', {
        method: 'POST',
        user: 'topic_article_manager',
        body: { ...childInput, nameId: 'Nested Topic', nameEn: 'Nested Topic', parentId: childId }
      })
      assert.equal(nested.status, 404)

      const noDiscussionPermission = await request(`/api/admin/topics/${topicId}`, {
        method: 'PUT',
        user: 'topic_article_manager',
        body: {
          ...topicInput,
          scopes: ['article', 'discussion'],
          expectedNameId: topicInput.nameId,
          expectedNameEn: topicInput.nameEn,
          expectedParentId: null,
          expectedScopes: ['article']
        }
      })
      assert.equal(noDiscussionPermission.status, 403)

      const article = await request('/api/contents', {
        method: 'POST',
        user: 'topic_article_manager',
        body: {
          title: 'Topic Reference Article',
          topicId,
          summary: 'A valid summary for the article attached to a managed topic.',
          body: 'A'.repeat(120)
        }
      })
      assert.equal(article.status, 200, JSON.stringify(article.body))

      const staleUpdate = await request(`/api/admin/topics/${topicId}`, {
        method: 'PUT',
        user: 'test_admin',
        body: {
          ...topicInput,
          nameId: 'Updated Community Literacy',
          expectedNameId: 'Incorrect baseline',
          expectedNameEn: topicInput.nameEn,
          expectedParentId: null,
          expectedScopes: ['article']
        }
      })
      assert.equal(staleUpdate.status, 409)

      const removeUsedScope = await request(`/api/admin/topics/${topicId}`, {
        method: 'PUT',
        user: 'test_admin',
        body: {
          ...topicInput,
          scopes: ['discussion'],
          expectedNameId: topicInput.nameId,
          expectedNameEn: topicInput.nameEn,
          expectedParentId: null,
          expectedScopes: ['article']
        }
      })
      assert.equal(removeUsedScope.status, 409)

      const deleteParent = await request(`/api/admin/topics/${topicId}`, {
        method: 'DELETE',
        user: 'test_admin'
      })
      assert.equal(deleteParent.status, 409)

      const deleteChild = await request(`/api/admin/topics/${childId}`, {
        method: 'DELETE',
        user: 'topic_article_manager'
      })
      assert.equal(deleteChild.status, 200, JSON.stringify(deleteChild.body))

      const audited = await client.query(
        `SELECT count(*)::int AS count
         FROM audit_entries
         WHERE actor_ref=(SELECT actor_ref FROM actor_identities WHERE user_id=$1)
           AND action_code IN ('TOPIC_CREATE','TOPIC_UPDATE','TOPIC_DELETE')`,
        [articleManagerId]
      )
      assert.equal(audited.rows[0].count, 4)
    })

    await t.test('discussions, cross-module comments, statistics, and rate limits work end to end', async () => {
      const discussionOwnerId = await createUser('discussion_owner')
      const commenterId = await createUser('cross_module_commenter')
      const limitedCommenterId = await createUser('limited_commenter')
      const dailyCreatorId = await createUser('daily_creator')
      await client.query(
        `INSERT INTO permissions(code,module,name_id,name_en,is_default,lock_state) VALUES
          ('DSK-01','discussion','Buat diskusi','Create discussion',true,'editable'),
          ('DSK-02','discussion','Edit diskusi sendiri','Edit own discussion',true,'editable'),
          ('DSK-03','discussion','Hapus diskusi sendiri','Delete own discussion',true,'editable'),
          ('DSK-05','discussion','Statistik diskusi sendiri','Own discussion statistics',true,'editable'),
          ('DSK-07','discussion','Komentar diskusi','Comment on discussion',true,'editable'),
          ('VOT-05','vote','Komentar voting','Comment on poll',true,'editable'),
          ('SEN-05','literary','Komentar karya','Comment on literary work',true,'editable'),
          ('BKS-04','collab','Komentar kerjasama','Comment on collaboration',true,'editable')
         ON CONFLICT (code) DO NOTHING`
      )
      await client.query(
        `INSERT INTO user_permissions(user_id,code) VALUES
          ($1,'DSK-01'),($1,'DSK-02'),($1,'DSK-03'),($1,'DSK-05'),($1,'DSK-07'),
          ($2,'ART-05'),($2,'DSK-07'),($2,'VOT-05'),($2,'SEN-05'),($2,'BKS-04'),
          ($3,'DSK-07'),($4,'DSK-01')`,
        [discussionOwnerId, commenterId, limitedCommenterId, dailyCreatorId]
      )

      const topic = await request('/api/admin/topics', {
        method: 'POST',
        user: 'test_admin',
        body: {
          nameId: 'End-to-end Discussion Topic',
          nameEn: 'End-to-end Discussion Topic',
          parentId: null,
          scopes: ['discussion']
        }
      })
      assert.equal(topic.status, 200, JSON.stringify(topic.body))
      const topicId = Number(topic.body.data.id)
      const discussionInput = {
        title: 'End-to-end Discussion',
        topicId,
        body: 'A discussion body that is long enough to satisfy the publication requirements.'
      }
      const created = await request('/api/discussions', {
        method: 'POST',
        user: 'discussion_owner',
        body: discussionInput
      })
      assert.equal(created.status, 200, JSON.stringify(created.body))
      const discussionId = Number(created.body.data.id)

      const listing = await request('/api/discussions')
      assert.equal(listing.status, 200, JSON.stringify(listing.body))
      const listedDiscussion = listing.body.data.find((item) => Number(item.id) === discussionId)
      assert.ok(listedDiscussion)
      assert.equal(listedDiscussion.topicNameId, 'End-to-end Discussion Topic')
      assert.equal(Number(listedDiscussion.viewCount), 0)
      assert.equal(listedDiscussion.commentCount, 0)

      const firstView = await request(`/api/contents/${discussionId}`)
      const secondView = await request(`/api/contents/${discussionId}`)
      assert.equal(firstView.status, 200)
      assert.equal(secondView.status, 200)

      const articleTarget = await createPublishedArticle(discussionOwnerId, 'Cross-module Article')
      const pollTarget = await createPublishedContent(discussionOwnerId, 'poll', 'Cross-module Poll')
      const literaryTarget = await createPublishedContent(discussionOwnerId, 'literary', 'Cross-module Work')
      const collaborationTarget = await createPublishedContent(discussionOwnerId, 'collaboration', 'Cross-module Collaboration')
      const targets = [
        ['article', articleTarget],
        ['discussion', discussionId],
        ['poll', pollTarget],
        ['literary', literaryTarget],
        ['collaboration', collaborationTarget]
      ]
      const createdComments = new Map()
      for (const [kind, contentId] of targets) {
        const comment = await request('/api/comments', {
          method: 'POST',
          user: 'cross_module_commenter',
          body: { contentId, body: `Comment on ${kind} content` }
        })
        assert.equal(comment.status, 200, `${kind}: ${JSON.stringify(comment.body)}`)
        createdComments.set(kind, Number(comment.body.data.id))
      }

      const deniedComment = await request('/api/comments', {
        method: 'POST',
        user: 'workflow_owner',
        body: { contentId: articleTarget, body: 'No permission to comment' }
      })
      assert.equal(deniedComment.status, 403)

      const draft = await client.query(
        `INSERT INTO contents(owner_id,kind,status) VALUES($1,'article','draft') RETURNING id`,
        [discussionOwnerId]
      )
      await client.query(
        `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
         VALUES($1,1,'Private Draft','Draft summary','Draft body','draft')`,
        [draft.rows[0].id]
      )
      const draftComment = await request('/api/comments', {
        method: 'POST',
        user: 'cross_module_commenter',
        body: { contentId: Number(draft.rows[0].id), body: 'Comment on private draft' }
      })
      assert.equal(draftComment.status, 404)

      const comments = await request(`/api/comments?contentId=${discussionId}`, { user: 'cross_module_commenter' })
      assert.equal(comments.status, 200)
      const rootCommentId = createdComments.get('discussion')
      const rootComment = comments.body.data.find((item) => Number(item.id) === rootCommentId)
      assert.equal(rootComment.isMine, true)
      assert.equal(rootComment.parentId, null)

      const reply = await request('/api/comments', {
        method: 'POST',
        user: 'cross_module_commenter',
        body: { contentId: discussionId, parentId: rootCommentId, body: 'One-level reply to discussion' }
      })
      assert.equal(reply.status, 200, JSON.stringify(reply.body))
      const replyToReply = await request('/api/comments', {
        method: 'POST',
        user: 'cross_module_commenter',
        body: { contentId: discussionId, parentId: Number(reply.body.data.id), body: 'Nested reply is disallowed' }
      })
      assert.equal(replyToReply.status, 409)

      const updatedComment = await request(`/api/comments/${createdComments.get('article')}`, {
        method: 'PUT',
        user: 'cross_module_commenter',
        body: { body: 'Edited own article comment' }
      })
      assert.equal(updatedComment.status, 200)
      const editOtherComment = await request(`/api/comments/${rootCommentId}`, {
        method: 'PUT',
        user: 'discussion_owner',
        body: { body: 'Cannot edit another user comment' }
      })
      assert.equal(editOtherComment.status, 403)
      const removedComment = await request(`/api/comments/${createdComments.get('article')}`, {
        method: 'DELETE',
        user: 'cross_module_commenter'
      })
      assert.equal(removedComment.status, 200)

      const ownerStats = await request(`/api/discussions/${discussionId}/stats`, { user: 'discussion_owner' })
      assert.equal(ownerStats.status, 200, JSON.stringify(ownerStats.body))
      assert.equal(ownerStats.body.data.status, 'published')
      assert.equal(Number(ownerStats.body.data.viewCount), 2)
      assert.equal(ownerStats.body.data.replyCount, 1)
      assert.ok(ownerStats.body.data.lastActivity)
      const deniedStats = await request(`/api/discussions/${discussionId}/stats`, { user: 'cross_module_commenter' })
      assert.equal(deniedStats.status, 403)

      const takedownComment = await request('/api/comments', {
        method: 'POST',
        user: 'reporter',
        body: { contentId: articleId, body: 'Comment on content already taken down' }
      })
      assert.equal(takedownComment.status, 409)

      await client.query(
        `INSERT INTO rate_limits(bucket,window_start,hits)
         VALUES($1,date_trunc('minute',now()),9)`,
        [`comment:${limitedCommenterId}`]
      )
      const tenthComment = await request('/api/comments', {
        method: 'POST',
        user: 'limited_commenter',
        body: { contentId: discussionId, body: 'The tenth comment in this minute' }
      })
      assert.equal(tenthComment.status, 200, JSON.stringify(tenthComment.body))
      const limitedComment = await request('/api/comments', {
        method: 'POST',
        user: 'limited_commenter',
        body: { contentId: discussionId, body: 'This is the eleventh comment' }
      })
      assert.equal(limitedComment.status, 429, JSON.stringify(limitedComment.body))
      assert.equal(limitedComment.retryAfter, '60')
      assert.equal(limitedComment.body.ok, false)
      assert.equal(limitedComment.body.error.code, 'RATE_LIMITED')
      assert.ok(limitedComment.body.meta.requestId)
      await client.query(
        `UPDATE rate_limits SET window_start=date_trunc('minute',now())-interval '2 minutes'
         WHERE bucket=$1`,
        [`comment:${limitedCommenterId}`]
      )
      const afterMinute = await request('/api/comments', {
        method: 'POST',
        user: 'limited_commenter',
        body: { contentId: discussionId, body: 'Comment after the previous minute window' }
      })
      assert.equal(afterMinute.status, 200, JSON.stringify(afterMinute.body))

      await client.query(
        `INSERT INTO rate_limits(bucket,window_start,hits)
         VALUES($1,date_trunc('day',now()),19)`,
        [`content:${dailyCreatorId}`]
      )
      const twentiethContent = await request('/api/discussions', {
        method: 'POST',
        user: 'daily_creator',
        body: { ...discussionInput, title: 'Twentieth daily discussion' }
      })
      assert.equal(twentiethContent.status, 200, JSON.stringify(twentiethContent.body))
      const limitedContent = await request('/api/discussions', {
        method: 'POST',
        user: 'daily_creator',
        body: { ...discussionInput, title: 'Twenty-first daily discussion' }
      })
      assert.equal(limitedContent.status, 429, JSON.stringify(limitedContent.body))
      assert.equal(limitedContent.retryAfter, '86400')
      assert.equal(limitedContent.body.ok, false)
      assert.equal(limitedContent.body.error.code, 'RATE_LIMITED')
      assert.ok(limitedContent.body.meta.requestId)
      const contentLimitRow = await client.query(
        'SELECT hits FROM rate_limits WHERE bucket=$1 AND window_start=date_trunc(\'day\',now())',
        [`content:${dailyCreatorId}`]
      )
      assert.equal(contentLimitRow.rows[0].hits, 20)

      const updatedDiscussion = await request(`/api/discussions/${discussionId}`, {
        method: 'PUT',
        user: 'discussion_owner',
        body: { ...discussionInput, title: 'Updated End-to-end Discussion' }
      })
      assert.equal(updatedDiscussion.status, 200, JSON.stringify(updatedDiscussion.body))
      const forbiddenDelete = await request(`/api/discussions/${discussionId}`, {
        method: 'DELETE',
        user: 'cross_module_commenter'
      })
      assert.equal(forbiddenDelete.status, 403)
      const deleted = await request(`/api/discussions/${discussionId}`, {
        method: 'DELETE',
        user: 'discussion_owner'
      })
      assert.equal(deleted.status, 200, JSON.stringify(deleted.body))
      const deletedStats = await request(`/api/discussions/${discussionId}/stats`, { user: 'discussion_owner' })
      assert.equal(deletedStats.status, 404)
    })

    await t.test('search filters published content by topic, type, relevance, and recency', async () => {
      const topic = await client.query(
        `INSERT INTO topics(name_id,name_en) VALUES('Search Topic Alpha','Search Topic Alpha') RETURNING id`
      )
      const otherTopic = await client.query(
        `INSERT INTO topics(name_id,name_en) VALUES('Search Topic Beta','Search Topic Beta') RETURNING id`
      )
      await client.query(
        `INSERT INTO topic_scopes(topic_id,kind) VALUES($1,'article'),($2,'article')`,
        [topic.rows[0].id, otherTopic.rows[0].id]
      )

      const exactTitle = await createPublishedArticle(ownerId, 'Nirwana')
      const titleMatch = await createPublishedArticle(ownerId, 'Nirwana Stories')
      const summaryMatch = await createPublishedArticle(ownerId, 'Stories from the Library')
      const otherTopicMatch = await createPublishedArticle(ownerId, 'Nirwana Community')
      const pollMatch = await createPublishedContent(ownerId, 'poll', 'Nirwana Poll')
      const takenDownMatch = await createPublishedArticle(ownerId, 'Nirwana Taken Down')
      const draftMatch = await client.query(
        `INSERT INTO contents(owner_id,kind,status)
         VALUES($1,'article','draft') RETURNING id`,
        [ownerId]
      )
      await client.query(
        `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
         VALUES($1,1,'Nirwana Private Draft','Nirwana draft summary','Private draft body','published')`,
        [draftMatch.rows[0].id]
      )
      await client.query(
        `UPDATE contents SET status='takedown' WHERE id=$1`,
        [takenDownMatch]
      )
      await client.query(
        `UPDATE content_revisions SET summary='Nirwana appears in this summary'
         WHERE content_id=$1`,
        [summaryMatch]
      )
      await client.query(
        `UPDATE contents
         SET published_at=CASE id
           WHEN $1 THEN now()-interval '5 days'
           WHEN $2 THEN now()-interval '4 days'
           WHEN $3 THEN now()-interval '1 day'
           WHEN $4 THEN now()-interval '3 days'
           WHEN $5 THEN now()
         END
         WHERE id=ANY($6::bigint[])`,
        [exactTitle, titleMatch, summaryMatch, otherTopicMatch, pollMatch,
          [exactTitle, titleMatch, summaryMatch, otherTopicMatch, pollMatch]]
      )
      await client.query(
        `INSERT INTO content_topics(content_id,topic_id) VALUES($1,$3),($2,$4)`,
        [exactTitle, otherTopicMatch, topic.rows[0].id, otherTopic.rows[0].id]
      )

      const relevant = await request('/api/search?q=Nirwana')
      assert.equal(relevant.status, 200, JSON.stringify(relevant.body))
      const relevantIds = relevant.body.data.map((item) => Number(item.id))
      assert.equal(relevantIds[0], exactTitle)
      assert.ok(relevantIds.includes(titleMatch))
      assert.ok(relevantIds.includes(summaryMatch))
      assert.equal(relevantIds.includes(otherTopicMatch), true)
      assert.equal(relevantIds.includes(pollMatch), true)
      assert.equal(relevantIds.includes(Number(draftMatch.rows[0].id)), false)
      assert.equal(relevantIds.includes(takenDownMatch), false)

      const recent = await request('/api/search?q=Nirwana&sort=recent')
      assert.equal(recent.status, 200)
      assert.equal(Number(recent.body.data[0].id), pollMatch)

      const filteredTopic = await request(`/api/search?q=Nirwana&topicId=${topic.rows[0].id}`)
      assert.equal(filteredTopic.status, 200)
      assert.deepEqual(filteredTopic.body.data.map((item) => Number(item.id)), [exactTitle])

      const filteredKind = await request('/api/search?q=Nirwana&kind=poll')
      assert.equal(filteredKind.status, 200)
      assert.deepEqual(filteredKind.body.data.map((item) => Number(item.id)), [pollMatch])

      await client.query(
        `WITH inserted AS (
           INSERT INTO contents(owner_id,kind,status,published_at)
           SELECT $1,'article','published',now()-make_interval(secs=>series.value)
           FROM generate_series(1,21) AS series(value)
           RETURNING id
         )
         INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
         SELECT id,1,'Search Pagination Marker','Pagination test summary','Pagination test body','published'
         FROM inserted`,
        [ownerId]
      )
      const firstPage = await request('/api/search?q=Pagination&page=1')
      const secondPage = await request('/api/search?q=Pagination&page=2')
      assert.equal(firstPage.status, 200)
      assert.equal(firstPage.body.data.length, 20)
      assert.equal(secondPage.status, 200)
      assert.equal(secondPage.body.data.length, 1)
      assert.equal(
        new Set([...firstPage.body.data, ...secondPage.body.data].map((item) => Number(item.id))).size,
        21
      )

      const noResults = await request('/api/search?q=NoMatchingSearchPhrase')
      assert.equal(noResults.status, 200)
      assert.deepEqual(noResults.body.data, [])

      const emptyPage = await fetch(`${baseOrigin}/pencarian?q=NoMatchingSearchPhrase`)
      const emptyPageHtml = await emptyPage.text()
      assert.equal(emptyPage.status, 200)
      assert.match(emptyPageHtml, /Tidak ada hasil untuk kata kunci ini/)
      assert.match(emptyPageHtml, /Coba telusuri berdasarkan tema/)
      assert.match(emptyPageHtml, /Search Topic Alpha/)

      for (const invalidQuery of [
        '/api/search?q=x',
        '/api/search?q=Nirwana&kind=unknown',
        '/api/search?q=Nirwana&topicId=0',
        '/api/search?q=Nirwana&sort=oldest',
        '/api/search?q=Nirwana&page=0'
      ]) {
        const invalid = await request(invalidQuery)
        assert.equal(invalid.status, 422, `${invalidQuery}: ${JSON.stringify(invalid.body)}`)
      }
    })

    await t.test('admin activity log filters, exports, and flags repeated failed sign-ins', async () => {
      const anonymous = await request('/api/admin/audit')
      assert.equal(anonymous.status, 401)

      const forbidden = await request('/api/admin/audit', { user: 'reporter' })
      assert.equal(forbidden.status, 403)

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const failedLogin = await request('/api/auth/login', {
          method: 'POST',
          ip: '203.0.113.10',
          body: { login: `unknown-audit-user-${attempt}`, password: 'valid-length-test-password' }
        })
        assert.equal(failedLogin.status, 401, JSON.stringify(failedLogin.body))
      }

      const currentDate = await client.query('SELECT current_date::text AS today')
      const range = `from=${currentDate.rows[0].today}&to=${currentDate.rows[0].today}`
      const filtered = await request(`/api/admin/audit?${range}&category=account&result=denied`, {
        user: 'test_admin'
      })
      assert.equal(filtered.status, 200, `${JSON.stringify(filtered.body)}\n${serverOutput}`)
      assert.ok(filtered.body.data.total >= 5, JSON.stringify(filtered.body.data))
      assert.ok(filtered.body.data.rows.every((row) => row.category === 'account' && !row.success))
      assert.ok(filtered.body.data.alerts.some((alert) => alert.failures >= 5 && alert.ip))

      const invalidRange = await request('/api/admin/audit?from=2025-01-01&to=2026-12-27', {
        user: 'test_admin'
      })
      assert.equal(invalidRange.status, 422)

      const exportResult = await request(`/api/admin/audit?${range}&category=account&result=denied&export=true`, {
        user: 'test_admin'
      })
      assert.equal(exportResult.status, 200)
      assert.equal(exportResult.body.data.truncated, false)
      assert.ok(exportResult.body.data.rows.length >= 5)

      const loginFailures = await client.query(
        `SELECT entry.target_id,entry.success,context.ip::text AS ip
         FROM audit_entries entry
         JOIN audit_contexts context ON context.seq=entry.seq
         WHERE entry.action_code='AUTH_LOGIN' AND entry.success=false
         ORDER BY entry.seq DESC LIMIT 5`
      )
      assert.equal(loginFailures.rows.every((row) => row.target_id === null && row.ip), true)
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
  }
})
