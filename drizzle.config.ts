import fs from 'node:fs'
import { defineConfig } from 'drizzle-kit'

function readEnvFile(path: string) {
  if (!fs.existsSync(path)) return {}
  return Object.fromEntries(
    fs.readFileSync(path, 'utf8')
      .split(/\r?\n/)
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => {
        const separator = line.indexOf('=')
        return [line.slice(0, separator), line.slice(separator + 1)]
      })
  )
}

const env = readEnvFile('.env')
const databaseUrl = process.env.NUXT_DATABASE_URL || env.NUXT_DATABASE_URL

if (!databaseUrl) throw new Error('NUXT_DATABASE_URL is required')

export default defineConfig({
  out: './drizzle',
  schema: './server/database/schema.ts',
  dialect: 'postgresql',
  dbCredentials: { url: databaseUrl },
  migrations: { table: '__nirwana_migrations', schema: 'public' }
})
