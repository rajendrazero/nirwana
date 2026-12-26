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

    await t.test('admin activity log filters, exports, and flags repeated failed sign-ins', async () => {
      const anonymous = await request('/api/admin/audit')
      assert.equal(anonymous.status, 401)

      const forbidden = await request('/api/admin/audit', { user: 'reporter' })
      assert.equal(forbidden.status, 403)

      for (let attempt = 0; attempt < 5; attempt += 1) {
        const failedLogin = await request('/api/auth/login', {
          method: 'POST',
          body: { login: `unknown-audit-user-${attempt}`, password: 'valid-length-test-password' }
        })
        assert.equal(failedLogin.status, 401)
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
