import fs from 'node:fs/promises'
import { resolve, join } from 'node:path'
import {
  decodeBackupKey,
  encryptBackup,
  parseDatabaseUrl,
  readEnvFile,
  rotateBackups,
  runPgTool,
  withPrivateTempDirectory
} from './backup-security.mjs'

try {
  const env = await readEnvFile()
  const databaseUrlValue = process.env.BACKUP_DATABASE_URL || env.BACKUP_DATABASE_URL
  if (!databaseUrlValue) throw new Error('BACKUP_DATABASE_URL is required')
  const encryptionKey = decodeBackupKey(
    process.env.NUXT_BACKUP_ENCRYPTION_KEY || env.NUXT_BACKUP_ENCRYPTION_KEY
  )
  const databaseUrl = parseDatabaseUrl(databaseUrlValue, 'BACKUP_DATABASE_URL')

  const backupDirectory = resolve(process.env.BACKUP_DIRECTORY || 'backups')
  await fs.mkdir(backupDirectory, { recursive: true, mode: 0o700 })
  await fs.chmod(backupDirectory, 0o700)

  const timestamp = new Date().toISOString().replace(/[:.]/g, '-')
  const encryptedBackupPath = join(backupDirectory, `nirwana-backup-${timestamp}.dump.enc`)
  await withPrivateTempDirectory('nirwana-backup-', async (temporaryDirectory) => {
    const dumpPath = join(temporaryDirectory, 'database.dump')
    await runPgTool('pg_dump', [
      '--format=custom',
      '--no-owner',
      '--no-acl',
      '--file',
      dumpPath
    ], databaseUrl, temporaryDirectory)

    const dumpStats = await fs.stat(dumpPath)
    if (dumpStats.size < 1024) throw new Error('Backup is unexpectedly small')
    await encryptBackup(dumpPath, encryptedBackupPath, encryptionKey)
    const encryptedStats = await fs.stat(encryptedBackupPath)
    console.log(`Encrypted backup valid: ${encryptedBackupPath} (${encryptedStats.size} bytes)`)
  })
  const removedBackups = await rotateBackups(backupDirectory)
  console.log(`Expired backups removed: ${removedBackups}`)
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Backup failed')
  process.exitCode = 1
}
