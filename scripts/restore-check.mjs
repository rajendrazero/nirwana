import fs from 'node:fs/promises'
import { isAbsolute, resolve } from 'node:path'
import pg from 'pg'
import {
  decodeBackupKey,
  decryptBackup,
  parseDatabaseUrl,
  readEnvFile,
  runPgTool,
  withPrivateTempDirectory
} from './backup-security.mjs'
import { writeBackupAudit } from './backup-audit.mjs'
import {
  getDeletedActorTombstones,
  replayDeletedActorTombstones,
  syncDeletedActorTombstones,
  withDeletedActorLedger
} from '../server/utils/deleted-actor-ledger.mjs'

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1'])
let failureAuditUrl
let restoreTargetName
let restoreDumpLoaded = false
let restoreDataCompleted = false
let restoreAuditWritten = false

function databaseIdentity(databaseUrl) {
  return [
    databaseUrl.hostname.toLowerCase(),
    databaseUrl.port || '5432',
    decodeURIComponent(databaseUrl.pathname.slice(1))
  ].join(':')
}

function validateRestoreTarget(databaseUrl) {
  if (!LOCAL_HOSTS.has(databaseUrl.hostname.toLowerCase())) {
    throw new Error('RESTORE_DATABASE_URL must point to a local PostgreSQL server')
  }
  const databaseName = decodeURIComponent(databaseUrl.pathname.slice(1))
  if (!/^[A-Za-z0-9_]+_restore_check$/.test(databaseName)) {
    throw new Error('RESTORE_DATABASE_URL must use a dedicated database ending in _restore_check')
  }
  return databaseName
}

async function assertEmptyRestoreTarget(databaseUrl) {
  const client = new pg.Client({
    connectionString: databaseUrl.toString(),
    connectionTimeoutMillis: 5000
  })
  try {
    await client.connect()
    const result = await client.query(`
      SELECT EXISTS (
        SELECT 1
        FROM pg_class c
        JOIN pg_namespace n ON n.oid=c.relnamespace
        WHERE n.nspname NOT IN ('pg_catalog','information_schema')
          AND n.nspname NOT LIKE 'pg_toast%'
          AND c.relkind IN ('r','p','v','m','S','f')
        UNION ALL
        SELECT 1
        FROM pg_proc p
        JOIN pg_namespace n ON n.oid=p.pronamespace
        WHERE n.nspname NOT IN ('pg_catalog','information_schema')
          AND n.nspname NOT LIKE 'pg_toast%'
        UNION ALL
        SELECT 1
        FROM pg_type t
        JOIN pg_namespace n ON n.oid=t.typnamespace
        WHERE n.nspname NOT IN ('pg_catalog','information_schema')
          AND n.nspname NOT LIKE 'pg_toast%'
          AND t.typtype IN ('d','e')
        UNION ALL
        SELECT 1
        FROM pg_namespace n
        WHERE n.nspname NOT IN ('pg_catalog','information_schema','public')
          AND n.nspname NOT LIKE 'pg_toast%'
        UNION ALL
        SELECT 1 FROM pg_extension WHERE extname <> 'plpgsql'
      ) AS has_objects
    `)
    if (result.rows[0].has_objects) {
      throw new Error('Restore target is not empty; refusing to overwrite database objects')
    }
  } finally {
    await client.end().catch(() => {})
  }
}

try {
  const backupArgument = process.argv[2]
  if (!backupArgument) throw new Error('Usage: pnpm db:restore-check <backup.dump.enc>')
  const backupPath = isAbsolute(backupArgument) ? backupArgument : resolve(backupArgument)
  await fs.access(backupPath)

  const env = await readEnvFile()
  const targetValue = process.env.RESTORE_DATABASE_URL || env.RESTORE_DATABASE_URL
  if (!targetValue) throw new Error('RESTORE_DATABASE_URL is required')
  const targetUrl = parseDatabaseUrl(targetValue, 'RESTORE_DATABASE_URL')
  const restoreDatabaseName = validateRestoreTarget(targetUrl)

  const sourceValue = process.env.BACKUP_DATABASE_URL || env.BACKUP_DATABASE_URL
  if (!sourceValue) throw new Error('BACKUP_DATABASE_URL is required to verify the restore target')
  const sourceUrl = parseDatabaseUrl(sourceValue, 'BACKUP_DATABASE_URL')
  failureAuditUrl = sourceUrl.toString()
  if (databaseIdentity(sourceUrl) === databaseIdentity(targetUrl)) {
    throw new Error('Restore target must be separate from BACKUP_DATABASE_URL')
  }
  const tombstoneDatabaseUrl = process.env.NUXT_TOMBSTONE_DATABASE_URL || env.NUXT_TOMBSTONE_DATABASE_URL
  if (!tombstoneDatabaseUrl) throw new Error('NUXT_TOMBSTONE_DATABASE_URL is required for tombstone replay')

  const encryptionKey = decodeBackupKey(
    process.env.NUXT_BACKUP_ENCRYPTION_KEY || env.NUXT_BACKUP_ENCRYPTION_KEY
  )
  restoreTargetName = restoreDatabaseName
  let replayedActors = 0
  const sourceClient = new pg.Client({
    connectionString: sourceUrl.toString(),
    connectionTimeoutMillis: 10_000
  })
  await sourceClient.connect()
  try {
    await withDeletedActorLedger(tombstoneDatabaseUrl, async (ledgerClient) => {
      await syncDeletedActorTombstones(sourceClient, ledgerClient)
      const tombstones = await getDeletedActorTombstones(ledgerClient)
      await assertEmptyRestoreTarget(targetUrl)
      await withPrivateTempDirectory('nirwana-restore-', async (temporaryDirectory) => {
        const decryptedPath = resolve(temporaryDirectory, 'database.dump')
        await decryptBackup(backupPath, decryptedPath, encryptionKey)
        await runPgTool('pg_restore', [
          '--no-owner',
          '--no-acl',
          '--exit-on-error',
          '--single-transaction',
          decryptedPath
        ], targetUrl, temporaryDirectory)
      })
      restoreDumpLoaded = true
      const restoreClient = new pg.Client({
        connectionString: targetUrl.toString(),
        connectionTimeoutMillis: 10_000
      })
      await restoreClient.connect()
      try {
        replayedActors = await replayDeletedActorTombstones(restoreClient, tombstones)
        restoreDataCompleted = true
      } finally {
        await restoreClient.end()
      }
      await writeBackupAudit(targetUrl.toString(), 'SYSTEM_RESTORE', restoreDatabaseName)
      restoreAuditWritten = true
    })
  } finally {
    await sourceClient.end()
  }
  console.log(
    `Restore check succeeded in local isolated database ${restoreDatabaseName}; ` +
    `${replayedActors} deleted account(s) replayed`
  )
} catch (error) {
  if (restoreDumpLoaded && !restoreDataCompleted) {
    console.error('Database dump loaded, but tombstone replay did not complete; do not use this target')
  } else if (restoreDataCompleted && !restoreAuditWritten) {
    console.error('Restore data and tombstone replay completed, but its success audit entry is missing')
  } else if (restoreAuditWritten) {
    console.error('Restore data and audit completed, but final ledger lock cleanup failed')
  }
  if (!restoreAuditWritten && failureAuditUrl && restoreTargetName) {
    try {
      await writeBackupAudit(failureAuditUrl, 'SYSTEM_RESTORE', restoreTargetName, false)
    } catch (auditError) {
      console.error(
        `Restore failure audit could not be recorded: ${auditError instanceof Error ? auditError.message : 'unknown error'}`
      )
    }
  }
  console.error(error instanceof Error ? error.message : 'Restore check failed')
  process.exitCode = 1
}
