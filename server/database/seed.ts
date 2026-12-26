import dns from 'node:dns'
import fs from 'node:fs'
import pg from 'pg'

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

const client = new pg.Client({
  connectionString: databaseUrl,
  ssl: { rejectUnauthorized: false },
  connectionTimeoutMillis: 15000,
  lookup: (hostname, options, callback) => {
    dns.lookup(hostname, { family: 4, all: false }, (error, address, family) => {
      callback(error, address, family)
    })
  }
})

await client.connect()

try {
  await client.query('BEGIN')
  await client.query(`
    INSERT INTO permissions (code, module, name_id, name_en, is_default, lock_state) VALUES
      ('ART-01','article','Baca artikel milik sendiri','Read own articles',true,'editable'),
      ('ART-02','article','Baca artikel siapa saja berstatus terbit','Read published articles',true,'always_on'),
      ('ART-03','article','Buat artikel','Create article',true,'editable'),
      ('ART-04','article','Edit artikel milik sendiri','Edit own article',true,'editable'),
      ('ART-05','article','Komentar','Comment',true,'editable'),
      ('ART-06','article','Hapus artikel milik sendiri','Delete own article',true,'editable'),
      ('ART-07','article','Baca artikel non-terbit milik orang lain','Read unpublished others articles',false,'editable'),
      ('ART-08','article','Hapus artikel milik orang lain','Delete others articles',false,'editable'),
      ('ART-09','article','Buat, edit, hapus tema dan subtema','Manage themes and subthemes',false,'editable'),
      ('ART-10','article','Bagikan','Share',true,'editable'),
      ('ART-11','article','Publish atau reject','Publish or reject',false,'editable'),
      ('AKN-01','account','Logout sendiri','Logout self',true,'always_on'),
      ('AKN-02','account','Ubah atau hapus akun milik sendiri','Edit or delete own account',true,'always_on'),
      ('AKN-03','account','Baca info publik akun orang lain','Read public account info',true,'editable'),
      ('AKN-04','account','Hapus akun orang lain','Delete others account',false,'editable'),
      ('VOT-01','vote','Buat dan publish voting','Create and publish vote',true,'editable'),
      ('VOT-02','vote','Edit voting setelah dibuat','Edit vote after creation',false,'always_off'),
      ('VOT-03','vote','Hapus voting milik sendiri','Delete own vote',true,'editable'),
      ('VOT-04','vote','Takedown voting milik orang lain','Takedown others vote',false,'editable'),
      ('VOT-05','vote','Komentar voting','Comment on vote',true,'editable'),
      ('VOT-06','vote','Bagikan voting','Share vote',true,'editable')
    ON CONFLICT (code) DO UPDATE SET
      module = EXCLUDED.module,
      name_id = EXCLUDED.name_id,
      name_en = EXCLUDED.name_en,
      is_default = EXCLUDED.is_default,
      lock_state = EXCLUDED.lock_state
  `)

  await client.query(`
    INSERT INTO topics (name_id, name_en) VALUES
      ('Sastra','Literature'),
      ('Budaya','Culture'),
      ('Pendidikan','Education'),
      ('Lingkungan','Environment')
    ON CONFLICT (name_id) DO UPDATE SET name_en = EXCLUDED.name_en
  `)

  await client.query(`
    INSERT INTO topic_scopes(topic_id, kind)
    SELECT id, 'article' FROM topics
    ON CONFLICT DO NOTHING
  `)

  await client.query(`
    INSERT INTO actions (code, category) VALUES
      ('AUTH_REGISTER','auth'), ('AUTH_LOGIN','auth'), ('AUTH_LOGOUT','auth'),
      ('ACCOUNT_DELETE','account'), ('PERMISSION_CHANGE','admin'),
      ('ADDRESS_OPEN','security'), ('DATA_EXPORT','privacy')
    ON CONFLICT (code) DO UPDATE SET category = EXCLUDED.category
  `)
  await client.query('COMMIT')
  console.log('Seed NIRWANA selesai.')
} catch (error) {
  await client.query('ROLLBACK')
  throw error
} finally {
  await client.end()
}
