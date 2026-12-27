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
      ('DSK-01','discussion','Buat dan publish diskusi','Create and publish discussion',true,'editable'),
      ('DSK-02','discussion','Edit diskusi milik sendiri','Edit own discussion',true,'editable'),
      ('DSK-03','discussion','Hapus diskusi milik sendiri','Delete own discussion',true,'editable'),
      ('DSK-04','discussion','Takedown diskusi orang lain','Takedown others discussion',false,'editable'),
      ('DSK-05','discussion','Lihat detail diskusi sendiri','View own discussion details',true,'editable'),
      ('DSK-06','discussion','Kelola tema diskusi','Manage discussion themes',false,'editable'),
      ('DSK-07','discussion','Komentar diskusi','Comment on discussion',true,'editable'),
      ('SEN-01','literary','Buat karya','Create literary work',true,'editable'),
      ('SEN-02','literary','Edit karya milik sendiri yang belum terbit','Edit own unpublished work',true,'editable'),
      ('SEN-03','literary','Hapus karya milik sendiri','Delete own literary work',true,'editable'),
      ('SEN-04','literary','Bagikan karya','Share literary work',true,'editable'),
      ('SEN-05','literary','Komentar karya','Comment on literary work',true,'editable'),
      ('SEN-06','literary','Publish atau takedown karya','Publish or takedown literary work',false,'editable'),
      ('VOT-01','vote','Buat dan publish voting','Create and publish vote',true,'editable'),
      ('VOT-02','vote','Edit voting setelah dibuat','Edit vote after creation',false,'always_off'),
      ('VOT-03','vote','Hapus voting milik sendiri','Delete own vote',true,'editable'),
      ('VOT-04','vote','Takedown voting milik orang lain','Takedown others vote',false,'editable'),
      ('VOT-05','vote','Komentar voting','Comment on vote',true,'editable'),
      ('VOT-06','vote','Bagikan voting','Share vote',true,'editable'),
      ('BKS-01','collab','Buat bantuan atau kerjasama','Create collaboration',false,'editable'),
      ('BKS-02','collab','Publish atau takedown kerjasama','Publish or takedown collaboration',false,'editable'),
      ('BKS-03','collab','Hapus kerjasama milik sendiri','Delete own collaboration',false,'editable'),
      ('BKS-04','collab','Komentar kerjasama','Comment on collaboration',true,'editable'),
      ('BKS-05','collab','Edit kerjasama milik sendiri','Edit own collaboration',false,'editable'),
      ('EVT-01','event','Buat event','Create event',false,'editable'),
      ('EVT-02','event','Edit event milik sendiri','Edit own event',false,'editable'),
      ('EVT-03','event','Hapus event milik sendiri','Delete own event',false,'editable'),
      ('EVT-04','event','Publish atau takedown event','Publish or takedown event',false,'editable'),
      ('LAP-01','report','Buat laporan kegiatan','Create activity report',false,'editable'),
      ('LAP-02','report','Edit laporan milik sendiri','Edit own activity report',false,'editable'),
      ('LAP-03','report','Hapus laporan milik sendiri','Delete own activity report',false,'editable'),
      ('LAP-04','report','Publish atau takedown laporan','Publish or takedown report',false,'editable')
    ON CONFLICT (code) DO UPDATE SET
      module = EXCLUDED.module,
      name_id = EXCLUDED.name_id,
      name_en = EXCLUDED.name_en,
      is_default = EXCLUDED.is_default,
      lock_state = EXCLUDED.lock_state
  `)

  await client.query(`
    INSERT INTO regions (code, name, parent_code) VALUES
      ('ID','Indonesia',NULL)
    ON CONFLICT (code) DO UPDATE SET name=EXCLUDED.name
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
    SELECT id, scope FROM topics
    CROSS JOIN (VALUES ('article'), ('discussion')) AS scopes(scope)
    WHERE name_id=ANY(ARRAY['Sastra','Budaya','Pendidikan','Lingkungan']::varchar[])
      AND parent_id IS NULL
    ON CONFLICT DO NOTHING
  `)

  await client.query(`
    INSERT INTO actions (code, category) VALUES
      ('AUTH_REGISTER','auth'), ('AUTH_LOGIN','auth'), ('AUTH_LOGOUT','auth'),
      ('EMAIL_VERIFY','auth'), ('EMAIL_VERIFY_RESEND','auth'), ('GUARDIAN_APPROVAL','auth'),
      ('PW_RESET_REQUEST','auth'), ('PW_RESET','auth'), ('TOTP_SETUP','security'),
      ('TOTP_ENABLE','security'), ('SESSION_REVOKE','security'),
      ('ACCOUNT_DELETE','account'), ('PERMISSION_CHANGE','admin'),
      ('ADDRESS_OPEN','security'), ('DATA_EXPORT','privacy'),
      ('CONTENT_REPORT','moderation'), ('COMMENT_REPORT','moderation'),
      ('MODERATION_DISMISS','moderation'), ('MODERATION_TAKEDOWN','moderation'),
      ('ACCESS_DENIED','security'), ('PROFILE_UPDATE','account'), ('SETTING_CHANGE','system'),
      ('ADDRESS_UPDATE','security'), ('ADDRESS_WITHDRAW','security'),
      ('SYSTEM_BACKUP','system'), ('SYSTEM_RESTORE','system'),
      ('CONTENT_CREATE','content'), ('CONTENT_SUBMIT','content'), ('CONTENT_REVIEW','content'),
      ('CHAPTER_CREATE','content'), ('CHAPTER_UPDATE','content'),
      ('CHAPTER_SUBMIT','content'), ('CHAPTER_REVIEW','content'),
      ('CONTENT_DELETE','content'), ('COMMENT_CREATE','interaction'), ('COMMENT_UPDATE','interaction'),
      ('COMMENT_DELETE','interaction'),
      ('DISCUSSION_CREATE','interaction'), ('DISCUSSION_UPDATE','interaction'),
      ('DISCUSSION_DELETE','interaction'), ('POLL_CREATE','interaction'), ('POLL_VOTE','interaction'),
      ('COLLAB_CREATE','content'), ('EVENT_CREATE','content'), ('REPORT_CREATE','content'),
      ('TOPIC_CREATE','content'), ('TOPIC_UPDATE','content'), ('TOPIC_DELETE','content')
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
