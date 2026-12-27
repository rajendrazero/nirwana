import { createDecipheriv, createCipheriv, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto'
import fs from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { createReadStream, createWriteStream } from 'node:fs'
import { link, mkdtemp, open, rm, stat, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'

const BACKUP_MAGIC = Buffer.from('NIRWANA_BACKUP_V1\n')
const IV_LENGTH = 12
const TAG_LENGTH = 16

export async function readEnvFile(path = '.env') {
  let contents
  try {
    contents = await fs.readFile(path, 'utf8')
  } catch (error) {
    if (error.code === 'ENOENT') return {}
    throw error
  }
  return Object.fromEntries(contents.split(/\r?\n/).flatMap((line) => {
    const match = line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/)
    if (!match) return []
    const value = match[2].replace(/^(["'])(.*)\1$/, '$2')
    return [[match[1], value]]
  }))
}

export function parseDatabaseUrl(value, label) {
  let databaseUrl
  try {
    databaseUrl = new URL(value)
  } catch {
    throw new Error(`${label} must be a valid PostgreSQL connection URL`)
  }
  if (!['postgres:', 'postgresql:'].includes(databaseUrl.protocol) || !databaseUrl.hostname) {
    throw new Error(`${label} must be a PostgreSQL connection URL`)
  }
  if (!databaseUrl.pathname || databaseUrl.pathname === '/') {
    throw new Error(`${label} must include a database name`)
  }
  return databaseUrl
}

export function decodeBackupKey(value) {
  if (!value || !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(value)) {
    throw new Error('NUXT_BACKUP_ENCRYPTION_KEY must be a base64-encoded 32-byte key')
  }
  const key = Buffer.from(value, 'base64')
  if (key.length !== 32) throw new Error('NUXT_BACKUP_ENCRYPTION_KEY must be a base64-encoded 32-byte key')
  return key
}

function escapePassfileField(value, allowWildcard = false) {
  if (/[\r\n]/.test(value) || (!allowWildcard && value.includes('*'))) {
    throw new Error('Database connection fields cannot be safely written to a PostgreSQL passfile')
  }
  return value.replaceAll('\\', '\\\\').replaceAll(':', '\\:')
}

async function createPassfile(databaseUrl, directory) {
  const password = decodeURIComponent(databaseUrl.password) || databaseUrl.searchParams.get('password') || ''
  if (!password) return undefined

  const host = databaseUrl.hostname
  const port = databaseUrl.port || '5432'
  const database = decodeURIComponent(databaseUrl.pathname.slice(1))
  const username = decodeURIComponent(databaseUrl.username || process.env.PGUSER || process.env.USER || '')
  const path = join(directory, 'pgpass')
  const line = [
    escapePassfileField(host),
    escapePassfileField(port),
    escapePassfileField(database),
    escapePassfileField(username),
    escapePassfileField(password, true)
  ].join(':')
  await fs.writeFile(path, `${line}\n`, { mode: 0o600, flag: 'wx' })
  return path
}

export async function runPgTool(command, args, databaseUrl, directory) {
  const passfile = await createPassfile(databaseUrl, directory)
  const safeUrl = new URL(databaseUrl)
  safeUrl.password = ''
  safeUrl.searchParams.delete('password')
  const childEnv = { ...process.env }
  if (passfile) delete childEnv.PGPASSWORD
  if (passfile) childEnv.PGPASSFILE = passfile
  const result = spawnSync(command, [...args, '--dbname', safeUrl.toString()], {
    stdio: 'inherit',
    env: childEnv
  })
  if (result.error) throw new Error(`${command} could not be started: ${result.error.message}`)
  if (result.status !== 0) throw new Error(`${command} failed with status ${result.status ?? result.signal}`)
}

export async function createPrivateTempDirectory(prefix) {
  const directory = await mkdtemp(join(tmpdir(), prefix))
  await fs.chmod(directory, 0o700)
  return directory
}

export async function encryptBackup(sourcePath, destinationPath, key) {
  const iv = randomBytes(IV_LENGTH)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  const temporaryPath = `${destinationPath}.${randomUUID()}.partial`
  try {
    const output = await open(temporaryPath, 'wx', 0o600)
    try {
      await output.writeFile(Buffer.concat([BACKUP_MAGIC, iv]))
      await output.sync()
    } finally {
      await output.close()
    }

    await pipeline(
      createReadStream(sourcePath),
      cipher,
      createWriteStream(temporaryPath, { flags: 'a', mode: 0o600 })
    )
    const tagFile = await open(temporaryPath, 'a', 0o600)
    try {
      await tagFile.writeFile(cipher.getAuthTag())
      await tagFile.sync()
    } finally {
      await tagFile.close()
    }
    await link(temporaryPath, destinationPath)
  } finally {
    await unlink(temporaryPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error
    })
  }
}

export async function decryptBackup(sourcePath, destinationPath, key) {
  const sourceStats = await stat(sourcePath)
  const minimumLength = BACKUP_MAGIC.length + IV_LENGTH + TAG_LENGTH + 1
  if (sourceStats.size < minimumLength) throw new Error('Backup file is too small to be valid')

  const source = await open(sourcePath, 'r')
  try {
    const prefix = Buffer.alloc(BACKUP_MAGIC.length + IV_LENGTH)
    await source.read(prefix, 0, prefix.length, 0)
    if (!timingSafeEqual(prefix.subarray(0, BACKUP_MAGIC.length), BACKUP_MAGIC)) {
      throw new Error('Unsupported or invalid encrypted backup format')
    }
    const tag = Buffer.alloc(TAG_LENGTH)
    await source.read(tag, 0, tag.length, sourceStats.size - TAG_LENGTH)
    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      prefix.subarray(BACKUP_MAGIC.length)
    )
    decipher.setAuthTag(tag)
    await pipeline(
      createReadStream(sourcePath, {
        start: prefix.length,
        end: sourceStats.size - TAG_LENGTH - 1
      }),
      decipher,
      createWriteStream(destinationPath, { flags: 'wx', mode: 0o600 })
    )
  } finally {
    await source.close()
  }
}

export async function withPrivateTempDirectory(prefix, callback) {
  const directory = await createPrivateTempDirectory(prefix)
  try {
    return await callback(directory)
  } finally {
    await rm(directory, { recursive: true, force: true })
  }
}

export async function rotateBackups(directory, now = Date.now()) {
  const retentionMs = 30 * 24 * 60 * 60 * 1000
  const filenamePattern = /^nirwana-backup-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)\.dump\.enc$/
  const entries = await fs.readdir(directory, { withFileTypes: true })
  let removed = 0
  for (const entry of entries) {
    const match = entry.name.match(filenamePattern)
    if (!match || !entry.isFile()) continue
    const timestamp = match[1].replace(/T(\d{2})-(\d{2})-(\d{2})-(\d{3})Z$/, 'T$1:$2:$3.$4Z')
    const createdAt = Date.parse(timestamp)
    if (!Number.isFinite(createdAt) || now - createdAt < retentionMs) continue
    await unlink(join(directory, entry.name))
    removed += 1
  }
  return removed
}
