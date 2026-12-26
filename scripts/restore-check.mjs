import fs from 'node:fs'
import { spawnSync } from 'node:child_process'

function readEnvFile(path) {
  if (!fs.existsSync(path)) return {}
  return Object.fromEntries(fs.readFileSync(path, 'utf8').split(/\r?\n/).filter((line) => line && !line.startsWith('#')).map((line) => {
    const separator = line.indexOf('=')
    return [line.slice(0, separator), line.slice(separator + 1)]
  }))
}

const env = readEnvFile('.env')
const databaseUrl = process.env.RESTORE_DATABASE_URL || env.RESTORE_DATABASE_URL
if (!databaseUrl) throw new Error('RESTORE_DATABASE_URL is required')

const backup = process.argv[2]
if (!backup || !fs.existsSync(backup)) throw new Error('Usage: pnpm db:restore-check <backup.dump>')

const result = spawnSync('pg_restore', ['--clean', '--if-exists', '--no-owner', '--no-acl', '--dbname', databaseUrl, backup], { stdio: 'inherit' })
if (result.status !== 0) process.exit(result.status || 1)
console.log(`Restore test selesai pada database terpisah: ${databaseUrl.replace(/:\/\/[^@]+@/, '://[credential]@')}`)
