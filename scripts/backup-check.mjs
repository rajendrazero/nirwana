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
const databaseUrl = process.env.NUXT_DATABASE_URL || env.NUXT_DATABASE_URL
if (!databaseUrl) throw new Error('NUXT_DATABASE_URL is required')

const output = `nirwana-backup-${new Date().toISOString().replace(/[:.]/g, '-')}.dump`
const result = spawnSync('pg_dump', ['--format=custom', '--no-owner', '--no-acl', '--dbname', databaseUrl, '--file', output], { stdio: 'inherit' })
if (result.status !== 0) process.exit(result.status || 1)

const stat = fs.statSync(output)
if (stat.size < 1024) throw new Error('Backup is unexpectedly small')
console.log(`Backup valid: ${output} (${stat.size} bytes)`)
