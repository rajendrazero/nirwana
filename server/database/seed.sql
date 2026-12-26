BEGIN;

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
  ('VOT-06','vote','Bagikan voting','Share vote',true,'editable')
ON CONFLICT (code) DO UPDATE SET
  module = EXCLUDED.module,
  name_id = EXCLUDED.name_id,
  name_en = EXCLUDED.name_en,
  is_default = EXCLUDED.is_default,
  lock_state = EXCLUDED.lock_state;

INSERT INTO actions (code, category) VALUES
  ('AUTH_REGISTER','auth'),
  ('AUTH_LOGIN','auth'),
  ('AUTH_LOGOUT','auth'),
  ('ACCOUNT_DELETE','account'),
  ('PERMISSION_CHANGE','admin'),
  ('ADDRESS_OPEN','security'),
  ('DATA_EXPORT','privacy'),
  ('CONTENT_REPORT','moderation'),
  ('COMMENT_REPORT','moderation'),
  ('MODERATION_DISMISS','moderation'),
  ('MODERATION_TAKEDOWN','moderation')
ON CONFLICT (code) DO UPDATE SET category = EXCLUDED.category;

COMMIT;
