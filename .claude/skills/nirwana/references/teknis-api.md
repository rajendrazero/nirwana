Teknologi, SEO, masalah, UX, folder, variabel, API

Daftar isi:
- 10. Teknologi dan Data
- 14. SEO dan GEO
- 15. Antisipasi Masalah
- 18. Data dan API
- 24. Pengalaman Pengguna, Kinerja, dan Peramban
- Standar UX dan UI
- Kecepatan dan akses tinggi
- Dukungan peramban
- 27. Struktur Folder, Berkas, dan Fungsi
- Pohon folder
- Berkas yang tersedia
- Fungsi yang tersedia
- Berkas dan fungsi yang direncanakan
- 28. Variabel Program
- Lingkungan dan konfigurasi
- Konstanta
- Variabel saat berjalan
- Skema validasi
- 29. Standar Permintaan dan Respons
- Ketentuan umum
- Amplop respons
- Contoh permintaan dan respons
- Endpoint tersedia [ada]
- Akun dan profil [rencana]
- Konten [rencana]
- Pengelolaan dan pencarian [rencana]

# 10. Teknologi dan Data

NIRWANA dibangun dengan Nuxt 4 (Vue dan TypeScript) memakai rendering di server (SSR) agar cepat dan mudah diindeks. Akun, izin, dan log tetap membutuhkan server dan basis data.

| **Bagian**       | **Pilihan**                                                               |
|------------------|---------------------------------------------------------------------------|
| Kerangka         | Nuxt 4, server bawaan Nitro untuk API                                     |
| Basis data       | PostgreSQL                                                                |
| Bahasa antarmuka | @nuxtjs/i18n, alamat /id dan /en                                          |
| Tema             | @nuxtjs/color-mode dan variabel CSS                                       |
| SEO              | @nuxtjs/seo                                                               |
| Keamanan         | nuxt-security dan Web Crypto API                                          |
| Aplikasi Android | PWA, tanpa CDN luar; halaman publik yang pernah dibuka tersedia offline   |
| Peta             | Google Maps JavaScript API, hanya dimuat di halaman alamat dan peta admin |

Struktur basis data lengkap dan resmi ada di Bab 26.

# 14. SEO dan GEO

GEO di sini berarti Generative Engine Optimization: konten mudah dipahami dan dikutip oleh mesin jawaban berbasis AI. Peringkat atau kutipan tidak dapat dijamin.

| **Bidang**       | **Penerapan**                                                                                        |
|------------------|------------------------------------------------------------------------------------------------------|
| Teknis           | SSR, sitemap.xml, robots.txt, URL singkat, canonical, hreflang id dan en                             |
| Meta             | Judul, deskripsi, Open Graph, gambar bagikan per halaman                                             |
| Data terstruktur | JSON-LD: Article, Event, DiscussionForumPosting, BreadcrumbList, Organization                        |
| Performa         | LCP di bawah 2,5 detik, INP di bawah 200 ms, CLS di bawah 0,1                                        |
| GEO              | Ringkasan di awal artikel, subjudul jelas, nama penulis, tanggal terbit dan perbarui, sumber rujukan |
| Akses perayap    | Hanya konten terbit; draf, akun, dan panel admin diberi noindex                                      |
| Konten dihapus   | Status 410 dan dikeluarkan dari sitemap                                                              |

# 15. Antisipasi Masalah

| **Masalah**                  | **Pencegahan**                               | **Penanganan**                                                |
|------------------------------|----------------------------------------------|---------------------------------------------------------------|
| Lupa kata sandi              | Email terverifikasi                          | Tautan reset sekali gunakan, berlaku 15 menit                 |
| Kunci pemulihan hilang       | Peringatan saat daftar, ajakan menyimpan     | Buat kunci baru selagi masih dapat masuk                      |
| Akun dibajak                 | Dua langkah, batas percobaan                 | Kunci akun, cabut semua sesi, beri tahu pemilik               |
| Admin kehilangan akses       | Kode cadangan disimpan offline               | Pemulihan melalui perintah di server, tercatat di log         |
| Izin dicabut saat digunakan  | Cek izin di setiap permintaan                | Tolak dengan pesan jelas, draf tetap aman                     |
| Internet putus saat menulis  | Simpan otomatis di perangkat (terenkripsi)   | Sinkron saat daring kembali                                   |
| Draf diubah di dua perangkat | Nomor versi                                  | Pengguna memilih versi yang digunakan                         |
| Pengiriman ganda             | Tombol nonaktif saat proses, kunci idempoten | Permintaan ganda diabaikan                                    |
| Kekeliruan pembuatan voting  | Pratinjau dan konfirmasi sebelum terbit      | Hapus kemudian buat baru                                      |
| Suara ganda                  | Satu suara per akun di basis data            | Tolak dan catat                                               |
| Spam atau konten melanggar   | Batas kirim, verifikasi email, tombol lapor  | Antrean moderasi dan takedown                                 |
| Kekeliruan penghapusan       | Konfirmasi dengan nama konten                | Hapus bersifat permanen; jelaskan sebelum lanjut              |
| Berkas berbahaya atau besar  | Batas ukuran dan pemindaian                  | Tolak dengan alasan                                           |
| Server mati                  | Pemantauan dan pemeriksaan kesehatan         | Halaman gangguan, mulai ulang otomatis, beri tahu admin       |
| Basis data rusak             | Cadangan harian dan uji pemulihan bulanan    | Pulihkan; target kehilangan data maksimal 24 jam, pulih 4 jam |
| Lonjakan pengunjung          | Cache halaman publik, batas permintaan       | Tambah kapasitas                                              |
| Celah pada pustaka           | Pemindaian otomatis                          | Tambal kritis dalam 48 jam                                    |
| Terjemahan hilang            | Uji kelengkapan kunci bahasa                 | Tampilkan teks Indonesia                                      |
| Email gagal terkirim         | Antrean kirim ulang                          | Tombol kirim ulang dan log kesalahan                          |

Daftar ini diperbarui setiap ada insiden atau fitur baru.

# 18. Data dan API

Kolom tiap tabel dijelaskan di Bab 26.

Daftar lengkap endpoint beserta format permintaan dan respons terdapat pada Bab 29.

# 24. Pengalaman Pengguna, Kinerja, dan Peramban

## Standar UX dan UI

| **Acuan**           | **Penerapan**                                                                     |
|---------------------|-----------------------------------------------------------------------------------|
| WCAG 2.2 tingkat AA | Kontras, fokus terlihat, navigasi keyboard, label isian, target sentuh            |
| Heuristik Nielsen   | Status selalu terlihat, bahasa sederhana, dapat batal, cegah kesalahan, konsisten |
| ISO 9241-210        | Rancang, uji dengan minimal 5 pengguna, perbaiki, ulangi                          |
| Keadaan layar       | Setiap layar punya keadaan memuat, kosong, gagal, berhasil, dan luring            |

## Kecepatan dan akses tinggi

| **Ukuran**      | **Target**                                                              |
|-----------------|-------------------------------------------------------------------------|
| LCP / INP / CLS | Di bawah 2,5 detik / 200 ms / 0,1 pada persentil ke-75                  |
| Waktu API       | p95 di bawah 300 ms                                                     |
| Berat awal      | JavaScript di bawah 170 KB (gzip), huruf di bawah 180 KB                |
| Gambar          | AVIF atau WebP, ukuran menyesuaikan layar, dimuat saat dibutuhkan       |
| Cache           | Halaman publik di-cache singkat di server; halaman pribadi tidak pernah |
| Beban           | Lulus uji 1.000 pengguna bersamaan (angka awal, disesuaikan)            |
| Ketersediaan    | 99,9% per bulan, dua instans aplikasi, cadangan basis data siaga        |

## Dukungan peramban

| **Peramban**                      | **Versi**               |
|-----------------------------------|-------------------------|
| Chrome, Edge, Firefox             | Dua versi mayor terbaru |
| Safari (macOS, iOS)               | Dua versi mayor terbaru |
| Samsung Internet, Android WebView | Dua versi mayor terbaru |

Mendukung semua peramban tanpa batas tidak mungkin; Internet Explorer dan versi usang tidak didukung dan diberi pesan untuk memperbarui. Konten terbit tetap terbaca tanpa JavaScript berkat SSR. Setiap rilis diuji otomatis di mesin Chromium, Firefox, dan WebKit.

# 27. Struktur Folder, Berkas, dan Fungsi

Struktur mengikuti konvensi Nuxt 4: kode antarmuka di app/, kode server di server/, dan kode bersama di shared/. Tanda \[ada\] berarti berkas tersedia dalam NIRWANA_fondasi_kode.zip; tanda \[rencana\] berarti nama, lokasi, dan kontraknya sudah ditetapkan tetapi kodenya belum ditulis.

## Pohon folder

nirwana/

├── app/

│ ├── assets/

│ │ └── css/

│ │ └── tokens.css

│ ├── composables/

│ │ ├── useApi.ts

│ │ ├── useAuth.ts

│ │ └── useDraftCrypto.ts

│ ├── layouts/

│ │ └── default.vue

│ ├── middleware/

│ │ └── auth.ts

│ ├── pages/

│ │ ├── index.vue

│ │ └── masuk.vue

│ └── app.vue

├── scripts/

│ └── create-admin.mjs

├── server/

│ ├── api/

│ │ ├── admin/

│ │ │ ├── users/

│ │ │ │ └── \[id\]/

│ │ │ │ └── permissions.put.ts

│ │ │ └── members.get.ts

│ │ ├── auth/

│ │ │ ├── login.post.ts

│ │ │ ├── logout.post.ts

│ │ │ ├── me.get.ts

│ │ │ └── register.post.ts

│ │ ├── comments/

│ │ │ ├── \[id\].delete.ts

│ │ │ └── index.post.ts

│ │ ├── contents/

│ │ │ ├── \[id\]/

│ │ │ │ ├── draft.put.ts

│ │ │ │ ├── index.delete.ts

│ │ │ │ ├── review.post.ts

│ │ │ │ └── submit.post.ts

│ │ │ ├── index.get.ts

│ │ │ └── index.post.ts

│ │ ├── me/

│ │ │ ├── address.delete.ts

│ │ │ ├── address.put.ts

│ │ │ └── index.delete.ts

│ │ └── polls/

│ │ ├── \[id\]/

│ │ │ └── vote.post.ts

│ │ └── index.post.ts

│ ├── database/

│ │ ├── schema.sql

│ │ └── seed.sql

│ ├── middleware/

│ │ ├── 01.security.ts

│ │ └── 02.session.ts

│ ├── services/

│ │ ├── account.service.ts

│ │ ├── auth.service.ts

│ │ ├── content.service.ts

│ │ └── interaction.service.ts

│ ├── tasks/

│ │ └── retention.ts

│ └── utils/

│ ├── api.ts

│ ├── audit.ts

│ ├── crypto.ts

│ ├── db.ts

│ ├── guard.ts

│ └── rateLimit.ts

├── shared/

│ ├── constants/

│ │ ├── content.ts

│ │ ├── errors.ts

│ │ └── limits.ts

│ ├── schemas/

│ │ └── index.ts

│ └── types/

│ └── api.ts

├── .env.example

├── .gitignore

├── README.md

├── nuxt.config.ts

├── package.json

└── tsconfig.json

├── public/ \[rencana\] manifest, ikon, service worker, huruf

└── tests/ \[rencana\] unit, integrasi, e2e

## Berkas yang tersedia

| **Berkas \[ada\]**                     | **Fungsi**                                                             |
|----------------------------------------|------------------------------------------------------------------------|
| .env.example                           | Contoh variabel lingkungan                                             |
| .gitignore                             | Berkas yang tidak masuk repositori                                     |
| README.md                              | Cara menjalankan                                                       |
| nuxt.config.ts                         | Konfigurasi Nuxt, runtimeConfig, auto-import service, dan jadwal tugas |
| package.json                           | Dependensi berversi tetap dan skrip                                    |
| tsconfig.json                          | Referensi konfigurasi TypeScript                                       |
| app/app.vue                            | Akar aplikasi                                                          |
| app/assets/css/tokens.css              | Variabel desain dan gaya dasar                                         |
| app/composables/useApi.ts              | Pemanggil API bertipe                                                  |
| app/composables/useAuth.ts             | Status pengguna dan pemeriksaan izin tampilan                          |
| app/composables/useDraftCrypto.ts      | Enkripsi dan dekripsi draf di perangkat                                |
| app/layouts/default.vue                | Kerangka halaman dan navigasi                                          |
| app/middleware/auth.ts                 | Pengalihan bila belum masuk                                            |
| app/pages/index.vue                    | Beranda berisi artikel terbit                                          |
| app/pages/masuk.vue                    | Halaman masuk                                                          |
| scripts/create-admin.mjs               | Pembuatan admin bawaan                                                 |
| server/database/schema.sql             | Skema PostgreSQL (BCNF) dan trigger                                    |
| server/database/seed.sql               | Daftar izin tetap                                                      |
| server/middleware/01.security.ts       | ID permintaan, header keamanan, penolakan asal asing                   |
| server/middleware/02.session.ts        | Pemuatan sesi dan izin terbaru                                         |
| server/services/account.service.ts     | Izin, alamat, anggota, hapus akun                                      |
| server/services/auth.service.ts        | Daftar, masuk, keluar, cek sandi                                       |
| server/services/content.service.ts     | Daur hidup konten                                                      |
| server/services/interaction.service.ts | Voting dan komentar                                                    |
| server/tasks/retention.ts              | Penghapusan data melewati masa simpan                                  |
| server/utils/api.ts                    | Amplop respons, galat, validasi masukan                                |
| server/utils/audit.ts                  | Log berantai hash                                                      |
| server/utils/crypto.ts                 | Hash, token, AES-256-GCM, TOTP                                         |
| server/utils/db.ts                     | Koneksi, kueri, dan transaksi                                          |
| server/utils/guard.ts                  | Penjaga autentikasi dan izin                                           |
| server/utils/rateLimit.ts              | Pembatasan laju                                                        |
| shared/constants/content.ts            | Jenis konten dan izinnya                                               |
| shared/constants/errors.ts             | Kode dan pesan galat                                                   |
| shared/constants/limits.ts             | Batas nilai                                                            |
| shared/schemas/index.ts                | Skema validasi Zod                                                     |
| shared/types/api.ts                    | Tipe respons API                                                       |

## Fungsi yang tersedia

| **Fungsi**                                                             | **Berkas**             | **Kegunaan**                                          |
|------------------------------------------------------------------------|------------------------|-------------------------------------------------------|
| useApi()                                                               | useApi.ts              | Fungsi request bertipe                                |
| useAuth()                                                              | useAuth.ts             | me, refresh, can                                      |
| useDraftCrypto(key: CryptoKey)                                         | useDraftCrypto.ts      | encrypt dan decrypt                                   |
| changePermissions(...)                                                 | account.service.ts     | Memberi dan mencabut izin                             |
| saveAddress(event: H3Event, input: z.output\<typeof addressSchema\>)   | account.service.ts     | Menyimpan alamat dan keanggotaan                      |
| withdrawMembership(event: H3Event)                                     | account.service.ts     | Menarik persetujuan dan menghapus alamat              |
| listMembers(event: H3Event)                                            | account.service.ts     | Daftar anggota untuk peta admin                       |
| deleteAccount(event: H3Event, password: string)                        | account.service.ts     | Menghapus akun permanen                               |
| registerUser(event: H3Event, input: z.output\<typeof registerSchema\>) | auth.service.ts        | Membuat akun, izin default, antrean verifikasi        |
| login(event: H3Event, input: z.output\<typeof loginSchema\>)           | auth.service.ts        | Memeriksa kredensial dan membuat sesi                 |
| logout(event: H3Event)                                                 | auth.service.ts        | Mengakhiri sesi                                       |
| assertPassword(userId: number, password: string)                       | auth.service.ts        | Konfirmasi kata sandi                                 |
| listPublished(kind: string, page: number)                              | content.service.ts     | Daftar konten terbit berhalaman                       |
| createContent(...)                                                     | content.service.ts     | Membuat draf atau diskusi                             |
| saveDraft(...)                                                         | content.service.ts     | Menyimpan draf terenkripsi berversi                   |
| submitContent(...)                                                     | content.service.ts     | Mengajukan revisi                                     |
| reviewContent(...)                                                     | content.service.ts     | Menyetujui atau menolak revisi                        |
| removeContent(event: H3Event, id: number)                              | content.service.ts     | Menghapus konten sesuai kepemilikan                   |
| createPoll(event: H3Event, input: z.output\<typeof pollSchema\>)       | interaction.service.ts | Membuat voting terkunci                               |
| castVote(event: H3Event, pollId: number, optionNo: number)             | interaction.service.ts | Menyimpan satu suara                                  |
| createComment(event: H3Event, input: z.output\<typeof commentSchema\>) | interaction.service.ts | Komentar atau balasan                                 |
| removeComment(event: H3Event, id: number)                              | interaction.service.ts | Menghapus komentar sendiri                            |
| AppError                                                               | api.ts                 | Galat aplikasi berkode                                |
| defineApi(handler: (event: H3Event)                                    | api.ts                 | Membungkus handler: amplop respons dan pemetaan galat |
| readInput(event: H3Event, schema: S)                                   | api.ts                 | Memvalidasi isi permintaan dengan Zod                 |
| paramId(event: H3Event, name = 'id')                                   | api.ts                 | Mengambil ID positif dari URL                         |
| writeAudit(db: Db, event: H3Event, input: AuditInput)                  | audit.ts               | Menulis log dalam transaksi                           |
| encryptField(plain: string)                                            | crypto.ts              | Enkripsi satu nilai                                   |
| decryptField(data: Buffer)                                             | crypto.ts              | Dekripsi satu nilai                                   |
| verifyTotp(secret: Buffer, code: string, now = Date.now()              | crypto.ts              | Memeriksa kode dua langkah                            |
| sha256()                                                               | crypto.ts              | Hash SHA-256                                          |
| randomToken()                                                          | crypto.ts              | Token acak 256 bit                                    |
| getPool()                                                              | db.ts                  | Membuat kumpulan koneksi sekali                       |
| query(sql: string, params: unknown\[\] = \[\])                         | db.ts                  | Kueri berparameter                                    |
| transaction(fn: (db: Db)                                               | db.ts                  | Transaksi dengan rollback                             |
| requireUser(event: H3Event)                                            | guard.ts               | Wajib masuk                                           |
| requirePermission(event: H3Event, code: string)                        | guard.ts               | Wajib aktif dan berizin                               |
| requireAdmin(event: H3Event)                                           | guard.ts               | Wajib admin                                           |
| deny(event: H3Event, userId: number, target: string)                   | guard.ts               | Mencatat penolakan dan melempar 403                   |
| rateLimit(bucket: string, max: number, windowSec: number)              | rateLimit.ts           | Menolak bila melampaui batas                          |

## Berkas dan fungsi yang direncanakan

| **Lokasi \[rencana\]**                                                              | **Fungsi atau isi**                                                                                                                                                                             | **Kegunaan**                                      |
|-------------------------------------------------------------------------------------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|---------------------------------------------------|
| services/auth.service.ts                                                            | verifyEmail(token), approveGuardian(token), requestReset(email), resetPassword(token, password), setupTotp(userId)                                                                              | Verifikasi, wali, pemulihan sandi, dua langkah    |
| services/profile.service.ts                                                         | getPublicProfile(username), updateProfile(input), setAvatar(fileId), updateSettings(input), requestExport(password)                                                                             | Profil, pengaturan, unduh data                    |
| services/content.service.ts                                                         | getContent(id), getDraft(id), withdrawSubmission(id), takeDown(id, reason), countView(id)                                                                                                       | Melengkapi daur hidup konten                      |
| services/chapter.service.ts                                                         | addChapter(id), saveChapterDraft(id, no, input), submitChapter(id, no), reviewChapter(id, no, input)                                                                                            | Bab novel                                         |
| services/event.service.ts                                                           | saveEventDetails, saveCollabDetails, saveReportDetails                                                                                                                                          | Detail event, kerja sama, laporan                 |
| services/upload.service.ts                                                          | uploadFile(file), scanFile(path), deleteFile(id)                                                                                                                                                | Unggahan privat, sanitasi gambar, pemindaian, dan penghapusan berkas |
| services/topic.service.ts                                                           | listTopics(), createTopic(input), updateTopic(id, input), deleteTopic(id)                                                                                                                       | Tema dan subtema                                  |
| services/moderation.service.ts                                                      | createReport(target, input), listReports(), decideReport(id, input)                                                                                                                             | Laporan dan moderasi                              |
| services/admin.service.ts                                                           | listUsers(q), listRoles(), saveRole(input), assignRole(userId, roleId), reapplyRole(roleId), listAudit(filter)                                                                                  | Pengguna, level operator, log                     |
| services/search.service.ts                                                          | search(q, filters)                                                                                                                                                                              | Pencarian teks penuh                              |
| tasks/email.ts, tasks/purge-files.ts, tasks/backup-check.ts                         | run()                                                                                                                                                                                           | Antrean email, berkas yatim, pemeriksaan cadangan |
| app/composables/usePermission.ts, useSettings.ts, useOfflineDraft.ts                | can(code), setTheme(t), setLocale(l), queueDraft(d)                                                                                                                                             | Izin tampilan, preferensi, mode luring            |
| app/components/                                                                     | AppHeader, BottomNav, ContentCard, RichEditor, PollBar, CommentList, PermissionSwitch, MapPicker, ConfirmDialog, EmptyState, NightSky                                                           | Komponen antarmuka                                |
| app/pages/                                                                          | daftar, lupa-sandi, artikel/\[id\], karya/\[id\], diskusi, voting, event, kerjasama, laporan, akun, pengaturan, anggota, admin/{pengguna,izin,level,moderasi,tema,log,peta}, kebijakan/\[kode\] | Halaman                                           |
| app/error.vue, public/sw.js, public/manifest.webmanifest, i18n/locales/{id,en}.json | \-                                                                                                                                                                                              | Galat, luring, PWA, dua bahasa                    |

# 28. Variabel Program

Penamaan: camelCase untuk variabel dan fungsi, PascalCase untuk tipe dan komponen, UPPER_SNAKE_CASE untuk konstanta, snake_case untuk kolom basis data. Variabel warna tercantum pada Bab 25.

## Lingkungan dan konfigurasi

| **Variabel lingkungan** | **Akses dalam kode**         | **Fungsi**                             |
|-------------------------|------------------------------|----------------------------------------|
| NUXT_DATABASE_URL       | runtimeConfig.databaseUrl    | Alamat PostgreSQL (rahasia)            |
| NUXT_DATA_KEY           | runtimeConfig.dataKey        | Kunci AES-256 (rahasia)                |
| NUXT_PUBLIC_SITE_URL    | runtimeConfig.public.siteUrl | Alamat situs                           |
| NUXT_PUBLIC_MAPS_KEY    | runtimeConfig.public.mapsKey | Kunci Google Maps, dibatasi per domain |
| ADMIN_EMAIL             | create-admin.mjs             | Email admin bawaan                     |

## Konstanta

| **Nama**                                        | **Fungsi**                                   |
|-------------------------------------------------|----------------------------------------------|
| LIMITS.username, passwordMin                    | Pola nama pengguna dan panjang minimal sandi |
| LIMITS.title, summary, body, comment            | Batas panjang teks                           |
| LIMITS.poll                                     | Jumlah pilihan dan batas waktu               |
| LIMITS.login, commentsPerMinute, contentsPerDay | Batas laju                                   |
| LIMITS.sessionDays, adminSessionMinutes         | Umur sesi                                    |
| LIMITS.pageSize                                 | Jumlah butir per halaman                     |
| ERRORS                                          | Peta kode galat ke status HTTP dan pesan     |
| CONTENT_PERMS                                   | Peta jenis konten ke kode izin               |

## Variabel saat berjalan

| **Nama**                | **Lokasi**          | **Fungsi**                                         |
|-------------------------|---------------------|----------------------------------------------------|
| event.context.requestId | middleware 01       | Penelusuran satu permintaan                        |
| event.context.user      | middleware 02       | { id, isAdmin, status, permissions }               |
| sid                     | Cookie              | Token sesi, HttpOnly; yang disimpan hanya hash-nya |
| pool                    | utils/db.ts         | Kumpulan koneksi, maksimal 20                      |
| me                      | useState di useAuth | Pengguna yang sedang masuk                         |
| form, message, busy     | pages/masuk.vue     | Isian, pesan galat, status proses                  |
| token, seconds          | auth.service.ts     | Token sesi baru dan masa berlakunya                |
| passwordHash            | auth.service.ts     | Hash Argon2id                                      |
| revisionNo              | content.service.ts  | Nomor revisi berikutnya                            |
| hash, prev              | utils/audit.ts      | Hash entri baru dan sebelumnya                     |

## Skema validasi

| **Skema**              | **Isian**                                                                                       |
|------------------------|-------------------------------------------------------------------------------------------------|
| registerSchema         | displayName, username, email, birthDate, password, guardianName, guardianEmail, privacyAccepted |
| loginSchema            | login, password, otp                                                                            |
| createContentSchema    | kind, topicId, title, body                                                                      |
| draftSchema            | partNo, version, ciphertext, iv                                                                 |
| submitSchema           | title, summary, body, sources                                                                   |
| reviewSchema           | revisionNo, approve, reason                                                                     |
| pollSchema, voteSchema | question, description, options, endsAt; optionNo                                                |
| commentSchema          | contentId atau parentId, body                                                                   |
| permissionChangeSchema | grant, revoke                                                                                   |
| addressSchema          | regionCode, postalCode, street, rt, rw, landmark, lat, lng, consent, password                   |
| deleteAccountSchema    | password, confirm                                                                               |

# 29. Standar Permintaan dan Respons

## Ketentuan umum

- Format JSON UTF-8; tanggal dan waktu menggunakan ISO 8601.

- Autentikasi menggunakan cookie sid (HttpOnly, Secure, SameSite=Lax). Permintaan yang mengubah data wajib berasal dari origin situs.

- GET membaca, POST membuat atau menjalankan tindakan, PUT mengganti, DELETE menghapus.

- Penomoran halaman menggunakan ?page=, 20 butir per halaman.

- Pengiriman ulang tindakan pembuatan menggunakan header Idempotency-Key berupa UUID \[rencana\].

- Setiap respons memuat meta.requestId untuk penelusuran.

## Amplop respons

// Berhasil

{ "ok": true, "data": { ... }, "meta": { "requestId": "uuid" } }

// Gagal

{ "ok": false,

"error": { "code": "VALIDATION",

"message": "Periksa kembali isian Anda.",

"fields": { "username": "..." } },

"meta": { "requestId": "uuid" } }

| **Kode galat**  | **HTTP** | **Pesan baku**                                      |
|-----------------|----------|-----------------------------------------------------|
| BAD_REQUEST     | 400      | Permintaan tidak dapat diproses.                    |
| UNAUTHENTICATED | 401      | Silakan masuk terlebih dahulu.                      |
| FORBIDDEN       | 403      | Anda tidak memiliki izin untuk tindakan ini.        |
| NOT_FOUND       | 404      | Data tidak ditemukan.                               |
| CONFLICT        | 409      | Data berubah atau sudah ada.                        |
| VALIDATION      | 422      | Periksa kembali isian Anda.                         |
| RATE_LIMITED    | 429      | Terlalu banyak permintaan. Coba beberapa saat lagi. |
| INTERNAL        | 500      | Terjadi gangguan pada sistem.                       |

## Contoh permintaan dan respons

POST /api/auth/login

{ "login": "ana", "password": "\*\*\*\*\*\*\*\*", "otp": "123456" }

200 -\> { "ok": true, "data": { "userId": 2, "isAdmin": false }, "meta": {...} }

401 -\> { "ok": false, "error": { "code": "UNAUTHENTICATED", ... } }

POST /api/contents

{ "kind": "article", "topicId": 1 }

200 -\> { "ok": true, "data": { "id": 10, "status": "draft" }, "meta": {...} }

PUT /api/contents/10/draft

{ "partNo": 0, "version": 0, "ciphertext": "base64", "iv": "base64" }

200 -\> data: { "version": 1 } 409 -\> draf diubah di perangkat lain

POST /api/contents/10/submit

{ "title": "...", "summary": "50-200 karakter", "body": "...", "sources": \[\] }

200 -\> data: { "revisionNo": 1, "state": "pending" }

POST /api/contents/10/review

{ "revisionNo": 1, "approve": false, "reason": "minimal 10 karakter" }

200 -\> data: { "state": "rejected" }

## Endpoint tersedia \[ada\]

| **Metode dan alamat**                | **Akses**      | **Permintaan**      | **data pada respons**                         |
|--------------------------------------|----------------|---------------------|-----------------------------------------------|
| POST /api/auth/register              | Publik         | registerSchema      | userId, status                                |
| POST /api/auth/login                 | Publik         | loginSchema         | userId, isAdmin                               |
| POST /api/auth/logout                | Masuk          | \-                  | loggedOut                                     |
| GET /api/auth/me                     | Masuk          | \-                  | id, isAdmin, status, permissions              |
| GET /api/contents?kind=&page=        | Publik         | \-                  | id, kind, title, summary, author, publishedAt |
| POST /api/contents                   | Izin buat      | createContentSchema | id, status                                    |
| PUT /api/contents/:id/draft          | Pemilik        | draftSchema         | version                                       |
| POST /api/contents/:id/submit        | Pemilik        | submitSchema        | revisionNo, state                             |
| POST /api/contents/:id/review        | Izin publish   | reviewSchema        | state                                         |
| DELETE /api/contents/:id             | Pemilik / izin | \-                  | deleted                                       |
| POST /api/polls                      | VOT-01         | pollSchema          | id                                            |
| POST /api/polls/:id/vote             | Akun aktif     | voteSchema          | voted                                         |
| POST /api/comments                   | Izin komentar  | commentSchema       | id                                            |
| DELETE /api/comments/:id             | Pemilik        | \-                  | deleted                                       |
| PUT /api/me/address                  | Pemilik        | addressSchema       | member                                        |
| DELETE /api/me/address               | Pemilik        | \-                  | member                                        |
| DELETE /api/me                       | Pemilik        | deleteAccountSchema | deleted                                       |
| GET /api/admin/members               | Admin          | \-                  | userId, name, street, lat, lng                |
| PUT /api/admin/users/:id/permissions | Admin          | grant, revoke       | permissions                                   |

## Akun dan profil \[rencana\]

| **Metode dan alamat**           | **Akses** | **Permintaan**          | **data pada respons** |
|---------------------------------|-----------|-------------------------|-----------------------|
| POST /api/auth/verify-email     | Publik    | token                   | status                |
| POST /api/auth/guardian-consent | Wali      | token                   | status                |
| POST /api/auth/forgot           | Publik    | email                   | sent                  |
| POST /api/auth/reset            | Publik    | token, password         | reset                 |
| POST /api/auth/totp             | Masuk     | otp                     | enabled               |
| GET, DELETE /api/me/sessions    | Pemilik   | id                      | device, createdAt     |
| GET /api/users/:username        | Publik    | \-                      | profil publik         |
| PUT /api/me                     | AKN-02    | profil                  | profil                |
| PUT /api/me/settings            | Pemilik   | theme, locale, fontSize | settings              |
| POST /api/me/export             | Pemilik   | password                | expiresAt             |
| POST /api/uploads               | Masuk     | multipart file (JPG/PNG/WebP maks. 5 MB; PDF maks. 10 MB) | id, path |
| GET /api/uploads/:id            | Pemilik/konten terbit | -                       | Berkas terverifikasi |

## Konten \[rencana\]

| **Metode dan alamat**                      | **Akses**           | **Permintaan**                    | **data pada respons** |
|--------------------------------------------|---------------------|-----------------------------------|-----------------------|
| GET /api/contents/:id                      | Sesuai hak baca     | \-                                | detail                |
| GET /api/contents/:id/draft                | Pemilik             | \-                                | bagian terenkripsi    |
| POST /api/contents/:id/withdraw            | Pemilik             | revisionNo                        | state                 |
| POST /api/contents/:id/takedown            | Izin takedown       | reason                            | status                |
| POST /api/contents/:id/chapters            | Pemilik             | \-                                | chapterNo             |
| PUT /api/contents/:id/chapters/:no/draft   | Pemilik             | draftSchema                       | version               |
| POST /api/contents/:id/chapters/:no/submit | Pemilik             | title, body                       | revisionNo            |
| POST /api/contents/:id/chapters/:no/review | SEN-06              | reviewSchema                      | state                 |
| PUT /api/contents/:id/details              | Pemilik             | detail event, kerja sama, laporan | detail                |
| GET /api/polls/:id                         | Sesuai aturan hasil | \-                                | options, counts       |
| GET /api/contents/:id/comments             | Publik              | page                              | komentar              |
| PUT /api/comments/:id                      | Pemilik             | body                              | id                    |

## Pengelolaan dan pencarian \[rencana\]

| **Metode dan alamat**                | **Akses**       | **Permintaan**             | **data pada respons** |
|--------------------------------------|-----------------|----------------------------|-----------------------|
| POST /api/reports                    | Masuk           | target, reason, note       | id                    |
| GET /api/admin/reports               | Izin takedown   | status                     | laporan               |
| POST /api/admin/reports/:id/decision | Izin takedown   | action, reason             | status                |
| GET /api/topics                      | Publik          | \-                         | tema                  |
| POST, PUT, DELETE /api/topics        | ART-09 / DSK-06 | data tema                  | id                    |
| GET /api/admin/users                 | Admin           | q, page                    | pengguna              |
| GET, POST, PUT /api/admin/roles      | Admin           | name, codes                | level                 |
| PUT /api/admin/users/:id/roles       | Admin           | roleId                     | permissions           |
| GET /api/admin/audit                 | Admin           | filter                     | log                   |
| GET /api/search                      | Publik          | q, kind, topic, sort, page | hasil                 |
| GET /api/policies/:code              | Publik          | locale                     | version, body         |
