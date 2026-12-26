import assert from 'node:assert/strict'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import pg from 'pg'
import test from 'node:test'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const env = Object.fromEntries(fs.readFileSync(path.join(root, '.env'), 'utf8').split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
  return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, '$2')]] : []
}))

const baseUrl = env.TEST_NUXT_DATABASE_URL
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
let articleId
let commentArticleId
let commentId

function run(command, args, extraEnv = {}) {
  const result = spawnSync(command, args, {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8'
  })
  if (result.status !== 0) {
    throw new Error(`${command} failed:\n${result.stdout}\n${result.stderr}`)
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

async function createUser(username, isAdmin = false) {
  const result = await client.query(
    `INSERT INTO users(username,email,password_hash,display_name,birth_date,status,is_admin)
     VALUES($1,$2,'test-password-hash',$3,'1990-01-01','active',$4)
     RETURNING id`,
    [username, `${username}@example.test`, username, isAdmin]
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
  return id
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

async function request(pathname, { method = 'GET', user, body } = {}) {
  const response = await fetch(`${baseOrigin}${pathname}`, {
    method,
    headers: {
      ...(user ? { cookie: cookie[user] } : {}),
      ...(body ? { 'content-type': 'application/json' } : {})
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  })
  return { status: response.status, body: await response.json() }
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
        NUXT_DATA_KEY: randomBytes(32).toString('base64'),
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
      assert.equal(anonymous.status, 401)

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
        `SELECT a.action_code,c.entry_hash,c.prev_hash
         FROM audit_entries a JOIN audit_chain c ON c.seq=a.seq
         WHERE a.target_type='content' AND a.target_id=$1
         ORDER BY a.seq`,
        [String(articleId)]
      )
      assert.deepEqual(audit.rows.map((row) => row.action_code), ['CONTENT_REPORT', 'MODERATION_TAKEDOWN'])
      assert.equal(audit.rows.every((row) => row.entry_hash.length === 64), true)
      assert.equal(audit.rows[1].prev_hash, audit.rows[0].entry_hash)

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
