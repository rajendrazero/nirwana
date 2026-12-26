import { randomBytes, createCipheriv } from 'node:crypto'
import { hash } from '@node-rs/argon2'
import pg from 'pg'

const databaseUrl = process.env.NUXT_DATABASE_URL
const dataKey = Buffer.from(process.env.NUXT_DATA_KEY || '', 'base64')
const adminEmail = process.env.ADMIN_EMAIL

if (!databaseUrl || dataKey.length !== 32 || !adminEmail) {
  throw new Error('NUXT_DATABASE_URL, NUXT_DATA_KEY, and ADMIN_EMAIL are required')
}

const password = randomBytes(18).toString('base64url')
const totpSecret = randomBytes(20)
const iv = randomBytes(12)
const cipher = createCipheriv('aes-256-gcm', dataKey, iv)
const body = Buffer.concat([cipher.update(totpSecret), cipher.final()])
const ciphertext = Buffer.concat([iv, cipher.getAuthTag(), body])

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: databaseUrl.includes('sslmode=') ? { rejectUnauthorized: false } : undefined
})

await client.connect()
try {
  await client.query('BEGIN')
  const user = await client.query(
    `INSERT INTO users(username,email,password_hash,display_name,birth_date,status,is_admin)
     VALUES('admin',$1,$2,'Administrator','2000-01-01','active',true)
     ON CONFLICT (username) DO UPDATE SET is_admin=true
     RETURNING id`,
    [adminEmail, await hash(password)]
  )

  await client.query(
    'INSERT INTO user_totp(user_id,secret_enc,enabled_at) VALUES($1,$2,now()) ON CONFLICT (user_id) DO UPDATE SET secret_enc=$2,enabled_at=now()',
    [user.rows[0].id, ciphertext]
  )
  await client.query('INSERT INTO user_settings(user_id) VALUES($1) ON CONFLICT DO NOTHING', [user.rows[0].id])
  await client.query(`INSERT INTO user_permissions(user_id, code) SELECT $1, code FROM permissions WHERE is_default=true OR lock_state='always_on' ON CONFLICT DO NOTHING`, [user.rows[0].id])
  await client.query('COMMIT')
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  await client.end()
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
let bits = ''
for (const byte of totpSecret) bits += byte.toString(2).padStart(8, '0')
const base32 = bits.match(/.{5}/g).map((part) => {
  return alphabet[parseInt(part.padEnd(5, '0'), 2)]
}).join('')

console.log('Password awal:', password)
console.log('Kunci TOTP:', base32)
