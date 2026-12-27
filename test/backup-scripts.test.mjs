import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import pg from 'pg'
import test from 'node:test'
import { fileURLToPath } from 'node:url'
import { rotateBackups } from '../scripts/backup-security.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const pgModulePath = fileURLToPath(import.meta.resolve('pg'))
const backupScript = path.join(root, 'scripts/backup-check.mjs')
const restoreScript = path.join(root, 'scripts/restore-check.mjs')
const key = randomBytes(32).toString('base64')
const dumpContents = Buffer.from(`NIRWANA_TEST_BACKUP:${'private-data-'.repeat(200)}`)

const envText = await fs.readFile(path.join(root, '.env'), 'utf8').catch((error) => {
  if (error.code === 'ENOENT') return ''
  throw error
})
const env = Object.fromEntries(envText.split(/\r?\n/).flatMap((line) => {
  const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/)
  return match ? [[match[1], match[2].replace(/^(["'])(.*)\1$/, '$2')]] : []
}))
const localPostgresUrl = process.env.TEST_NUXT_DATABASE_URL || env.TEST_NUXT_DATABASE_URL
assert.ok(localPostgresUrl, 'TEST_NUXT_DATABASE_URL is required in .env')
const localPostgres = new URL(localPostgresUrl)
assert.ok(
  ['localhost', '127.0.0.1', '::1'].includes(localPostgres.hostname),
  'Backup integration tests only create databases on local PostgreSQL'
)

function runScript(script, args, extraEnv = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    env: { ...process.env, ...extraEnv },
    encoding: 'utf8'
  })
}

async function writeExecutable(directory, name, contents) {
  const executable = path.join(directory, name)
  await fs.writeFile(executable, `#!/usr/bin/env node\n${contents}\n`, { mode: 0o700 })
  return executable
}

async function createAuditSchema(client) {
  await client.query('CREATE TABLE actions(code varchar(20) PRIMARY KEY, category varchar(30) NOT NULL)')
  await client.query(`
    CREATE TABLE audit_chain(
      seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
      entry_hash text NOT NULL UNIQUE,
      prev_hash text
    )
  `)
  await client.query(`
    CREATE TABLE audit_entries(
      seq bigint PRIMARY KEY REFERENCES audit_chain(seq) ON DELETE RESTRICT,
      at timestamptz NOT NULL DEFAULT now(),
      actor_ref uuid NOT NULL,
      action_code varchar(20) NOT NULL REFERENCES actions(code),
      target_type varchar(40) NOT NULL,
      target_id text,
      success boolean NOT NULL
    )
  `)
  await client.query(`
    CREATE TABLE audit_contexts(
      seq bigint PRIMARY KEY REFERENCES audit_entries(seq) ON DELETE RESTRICT,
      ip inet,
      device text
    )
  `)
}

async function assertValidAuditChain(client) {
  const result = await client.query(`
    SELECT c.seq,c.entry_hash,c.prev_hash,e.at,e.actor_ref,e.action_code,
           e.target_type,e.target_id,e.success,context.ip::text AS ip,context.device
      FROM audit_chain c
      JOIN audit_entries e ON e.seq=c.seq
      JOIN audit_contexts context ON context.seq=e.seq
     ORDER BY c.seq
  `)
  let previousHash = null
  for (const row of result.rows) {
    assert.equal(row.prev_hash, previousHash)
    const expectedHash = createHash('sha256').update(JSON.stringify({
      previousHash,
      sequence: row.seq,
      timestamp: row.at,
      actorRef: row.actor_ref,
      actionCode: row.action_code,
      targetType: row.target_type,
      targetId: row.target_id,
      success: row.success,
      ip: row.ip,
      device: row.device
    })).digest('hex')
    assert.equal(row.entry_hash, expectedHash, `Invalid audit hash at sequence ${row.seq}`)
    previousHash = row.entry_hash
  }
  return result.rows
}

test('backup encrypts dump output and restore refuses remote or non-empty targets', async (t) => {
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'nirwana-backup-test-'))
  const binaryDirectory = path.join(temporaryDirectory, 'bin')
  const backupDirectory = path.join(temporaryDirectory, 'backups')
  const restoreMarker = path.join(temporaryDirectory, 'restore-marker')
  const sourceName = `nirwana_backup_audit_${process.pid}`
  const targetName = `nirwana_backup_test_${process.pid}_restore_check`
  const admin = new pg.Client({ connectionString: localPostgresUrl, connectionTimeoutMillis: 5000 })
  let createdSource = false
  let createdTarget = false
  await fs.mkdir(binaryDirectory)
  const fakePgDump = await writeExecutable(binaryDirectory, 'pg_dump', `
import fs from 'node:fs'
const outputFlag = process.argv.indexOf('--file')
if (outputFlag < 0) process.exit(2)
fs.writeFileSync(process.argv[outputFlag + 1], Buffer.from(${JSON.stringify(dumpContents.toString())}))
`)
  const fakePgRestore = await writeExecutable(binaryDirectory, 'pg_restore', `
import fs from 'node:fs'
  const { default: pg } = await import(process.env.PG_MODULE_PATH)
  const dump = process.argv.find((argument) => argument.endsWith('/database.dump'))
  if (!dump || !process.argv.includes('--single-transaction') || process.argv.includes('--clean')) process.exit(3)
  const client = new pg.Client({ connectionString: process.env.TEST_RESTORE_URL })
  await client.connect()
  try {
    await client.query('CREATE TABLE actions(code varchar(20) PRIMARY KEY, category varchar(30) NOT NULL)')
    await client.query('CREATE TABLE audit_chain(seq bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, entry_hash text NOT NULL UNIQUE, prev_hash text)')
    await client.query('CREATE TABLE audit_entries(seq bigint PRIMARY KEY REFERENCES audit_chain(seq), at timestamptz NOT NULL DEFAULT now(), actor_ref uuid NOT NULL, action_code varchar(20) NOT NULL REFERENCES actions(code), target_type varchar(40) NOT NULL, target_id text, success boolean NOT NULL)')
    await client.query('CREATE TABLE audit_contexts(seq bigint PRIMARY KEY REFERENCES audit_entries(seq), ip inet, device text)')
  } finally {
    await client.end()
  }
  fs.writeFileSync(process.env.RESTORE_MARKER, fs.readFileSync(dump))
  `)
  assert.ok(fakePgDump)
  assert.ok(fakePgRestore)

  t.after(async () => {
    for (const [databaseName, created] of [[sourceName, createdSource], [targetName, createdTarget]]) {
      if (!created) continue
      await admin.query(
        'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',
        [databaseName]
      )
      await admin.query(`DROP DATABASE "${databaseName}"`)
    }
    await admin.end()
    await fs.rm(temporaryDirectory, { recursive: true, force: true })
  })

  await admin.connect()
  for (const databaseName of [sourceName, targetName]) {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])
    assert.equal(exists.rowCount, 0, `Refusing to reuse database ${databaseName}`)
  }
  await admin.query(`CREATE DATABASE "${sourceName}"`)
  createdSource = true
  await admin.query(`CREATE DATABASE "${targetName}"`)
  createdTarget = true
  const sourceUrl = new URL(localPostgresUrl)
  sourceUrl.pathname = `/${sourceName}`
  const restoreUrl = new URL(localPostgresUrl)
  restoreUrl.pathname = `/${targetName}`
  const sourceAudit = new pg.Client({ connectionString: sourceUrl.toString() })
  await sourceAudit.connect()
  await createAuditSchema(sourceAudit)
  await sourceAudit.end()

  const baseEnv = {
    PATH: `${binaryDirectory}:${process.env.PATH}`,
    NUXT_BACKUP_ENCRYPTION_KEY: key,
    BACKUP_DATABASE_URL: localPostgresUrl,
    PG_MODULE_PATH: pgModulePath
  }
  const backup = runScript(backupScript, [], {
    ...baseEnv,
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    BACKUP_DIRECTORY: backupDirectory
  })
  assert.equal(backup.status, 0, backup.stderr)
  const backupFilename = (await fs.readdir(backupDirectory))[0]
  assert.match(backupFilename, /^nirwana-backup-.*\.dump\.enc$/)
  const encrypted = await fs.readFile(path.join(backupDirectory, backupFilename))
  assert.match(encrypted.toString('utf8', 0, 18), /^NIRWANA_BACKUP_V1\n/)
  assert.equal(encrypted.includes(Buffer.from('NIRWANA_TEST_BACKUP')), false)
  assert.equal((await fs.stat(path.join(backupDirectory, backupFilename))).mode & 0o777, 0o600)
  assert.equal((await fs.stat(backupDirectory)).mode & 0o777, 0o700)
  const sourceAuditCheck = new pg.Client({ connectionString: sourceUrl.toString() })
  await sourceAuditCheck.connect()
  try {
    const chain = await assertValidAuditChain(sourceAuditCheck)
    const audit = await sourceAuditCheck.query(
      `SELECT action_code,target_id,success FROM audit_entries WHERE action_code='SYSTEM_BACKUP'`
    )
    assert.equal(chain.length, 1)
    assert.equal(audit.rowCount, 1)
    assert.equal(audit.rows[0].target_id, sourceName)
    assert.equal(audit.rows[0].success, true)
  } finally {
    await sourceAuditCheck.end()
  }

  const backupPath = path.join(backupDirectory, backupFilename)
  const unsafeRestore = runScript(restoreScript, [backupPath], {
    ...baseEnv,
    RESTORE_DATABASE_URL: 'postgresql://restore@db.example.test:5432/literacy_restore_check',
    RESTORE_MARKER: restoreMarker
  })
  assert.notEqual(unsafeRestore.status, 0)
  assert.match(unsafeRestore.stderr, /must point to a local PostgreSQL server/)
  await assert.rejects(fs.access(restoreMarker), { code: 'ENOENT' })

  const invalidDatabaseName = runScript(restoreScript, [backupPath], {
    ...baseEnv,
    RESTORE_DATABASE_URL: 'postgresql://localhost:5432/postgres',
    RESTORE_MARKER: restoreMarker
  })
  assert.notEqual(invalidDatabaseName.status, 0)
  assert.match(invalidDatabaseName.stderr, /dedicated database ending in _restore_check/)
  await assert.rejects(fs.access(restoreMarker), { code: 'ENOENT' })

  const restored = runScript(restoreScript, [backupPath], {
    ...baseEnv,
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    RESTORE_DATABASE_URL: restoreUrl.toString(),
    RESTORE_MARKER: restoreMarker,
    TEST_RESTORE_URL: restoreUrl.toString()
  })
  assert.equal(restored.status, 0, restored.stderr)
  assert.match(restored.stdout, new RegExp(`local isolated database ${targetName}`))
  assert.deepEqual(await fs.readFile(restoreMarker), dumpContents)
  const restoreAuditCheck = new pg.Client({ connectionString: restoreUrl.toString() })
  await restoreAuditCheck.connect()
  try {
    const chain = await assertValidAuditChain(restoreAuditCheck)
    const audit = await restoreAuditCheck.query(
      `SELECT action_code,target_id,success FROM audit_entries WHERE action_code='SYSTEM_RESTORE'`
    )
    assert.equal(chain.length, 1)
    assert.equal(audit.rowCount, 1)
    assert.equal(audit.rows[0].target_id, targetName)
    assert.equal(audit.rows[0].success, true)
  } finally {
    await restoreAuditCheck.end()
  }

  const damagedBackup = path.join(temporaryDirectory, 'damaged.dump.enc')
  const corrupted = Buffer.from(encrypted)
  corrupted[corrupted.length - 1] ^= 0x01
  await fs.writeFile(damagedBackup, corrupted)
  await fs.rm(restoreMarker, { force: true })
  const tampered = runScript(restoreScript, [damagedBackup], {
    ...baseEnv,
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    RESTORE_DATABASE_URL: restoreUrl.toString(),
    RESTORE_MARKER: restoreMarker
  })
  assert.notEqual(tampered.status, 0)
  await assert.rejects(fs.access(restoreMarker), { code: 'ENOENT' })

  const targetClient = new pg.Client({ connectionString: restoreUrl.toString() })
  await targetClient.connect()
  try {
    await targetClient.query('CREATE TABLE restore_guard_fixture(id integer)')
  } finally {
    await targetClient.end()
  }
  await fs.rm(restoreMarker, { force: true })
  const nonEmptyTarget = runScript(restoreScript, [backupPath], {
    ...baseEnv,
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    RESTORE_DATABASE_URL: restoreUrl.toString(),
    RESTORE_MARKER: restoreMarker
  })
  assert.notEqual(nonEmptyTarget.status, 0)
  assert.match(nonEmptyTarget.stderr, /Restore target is not empty/)
  await assert.rejects(fs.access(restoreMarker), { code: 'ENOENT' })
  const failedRestoreAudit = new pg.Client({ connectionString: sourceUrl.toString() })
  await failedRestoreAudit.connect()
  try {
    const chain = await assertValidAuditChain(failedRestoreAudit)
    const entries = await failedRestoreAudit.query(
      `SELECT action_code,target_id,success FROM audit_entries
        WHERE action_code='SYSTEM_RESTORE' AND target_id=$1`,
      [targetName]
    )
    assert.equal(chain.length, 3)
    assert.equal(entries.rowCount, 2)
    assert.ok(entries.rows.every((row) => row.success === false))
  } finally {
    await failedRestoreAudit.end()
  }
})

test('real PostgreSQL dump restores into an empty isolated database', async (t) => {
  const temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'nirwana-backup-e2e-'))
  const backupDirectory = path.join(temporaryDirectory, 'backups')
  const suffix = `${process.pid}_${randomBytes(4).toString('hex')}`
  const sourceName = `nirwana_backup_source_${suffix}`
  const targetName = `nirwana_backup_${suffix}_restore_check`
  const admin = new pg.Client({ connectionString: localPostgresUrl, connectionTimeoutMillis: 5000 })
  let createdSource = false
  let createdTarget = false

  t.after(async () => {
    if (createdSource || createdTarget) {
      for (const databaseName of [sourceName, targetName]) {
        await admin.query(
          'SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname=$1 AND pid<>pg_backend_pid()',
          [databaseName]
        )
        if ((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])).rowCount) {
          await admin.query(`DROP DATABASE "${databaseName}"`)
        }
      }
    }
    await admin.end()
    await fs.rm(temporaryDirectory, { recursive: true, force: true })
  })

  await admin.connect()
  for (const databaseName of [sourceName, targetName]) {
    const exists = await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [databaseName])
    assert.equal(exists.rowCount, 0, `Refusing to reuse database ${databaseName}`)
  }
  await admin.query(`CREATE DATABASE "${sourceName}"`)
  createdSource = true
  await admin.query(`CREATE DATABASE "${targetName}"`)
  createdTarget = true

  const sourceUrl = new URL(localPostgresUrl)
  sourceUrl.pathname = `/${sourceName}`
  const targetUrl = new URL(localPostgresUrl)
  targetUrl.pathname = `/${targetName}`
  const source = new pg.Client({ connectionString: sourceUrl.toString() })
  await source.connect()
  try {
    await createAuditSchema(source)
    await source.query('CREATE TABLE backup_fixture(id integer PRIMARY KEY, payload text NOT NULL)')
    await source.query(
      'INSERT INTO backup_fixture(id,payload) VALUES(1,$1)',
      ['restore-validation-'.repeat(300)]
    )
  } finally {
    await source.end()
  }

  const key = randomBytes(32).toString('base64')
  const backup = runScript(backupScript, [], {
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    BACKUP_DIRECTORY: backupDirectory,
    NUXT_BACKUP_ENCRYPTION_KEY: key
  })
  assert.equal(backup.status, 0, backup.stderr)
  const [backupFilename] = await fs.readdir(backupDirectory)
  const restored = runScript(restoreScript, [path.join(backupDirectory, backupFilename)], {
    BACKUP_DATABASE_URL: sourceUrl.toString(),
    RESTORE_DATABASE_URL: targetUrl.toString(),
    NUXT_BACKUP_ENCRYPTION_KEY: key
  })
  assert.equal(restored.status, 0, restored.stderr)

  const target = new pg.Client({ connectionString: targetUrl.toString() })
  await target.connect()
  try {
    const result = await target.query('SELECT payload FROM backup_fixture WHERE id=1')
    assert.equal(result.rows[0].payload, 'restore-validation-'.repeat(300))
    const chain = await assertValidAuditChain(target)
    assert.deepEqual(chain.map((row) => row.action_code), ['SYSTEM_RESTORE'])
  } finally {
    await target.end()
  }
})

test('backup rotation only deletes recognized files older than 30 days', async (t) => {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'nirwana-backup-rotation-'))
  const now = Date.parse('2026-12-27T10:00:00.000Z')
  const expiredName = 'nirwana-backup-2026-11-26T09-59-59-999Z.dump.enc'
  const retainedName = 'nirwana-backup-2026-11-27T10-00-00-001Z.dump.enc'
  const unrecognizedName = 'database.dump.enc'
  await Promise.all([expiredName, retainedName, unrecognizedName].map((name) =>
    fs.writeFile(path.join(directory, name), 'backup')
  ))
  const linkedName = 'nirwana-backup-2026-11-20T00-00-00-000Z.dump.enc'
  await fs.symlink(path.join(directory, unrecognizedName), path.join(directory, linkedName))
  t.after(async () => fs.rm(directory, { recursive: true, force: true }))

  assert.equal(await rotateBackups(directory, now), 1)
  await assert.rejects(fs.access(path.join(directory, expiredName)), { code: 'ENOENT' })
  await fs.access(path.join(directory, retainedName))
  await fs.access(path.join(directory, unrecognizedName))
  await fs.access(path.join(directory, linkedName))
})
