Produk, peran, modul, alasan fitur

Daftar isi:
- 1. Ringkasan
- Tujuan
- 2. Peran Pengguna
- 5. Rincian Modul
- 6. Struktur Halaman
- 23. Penjelasan Fitur dan Alasannya
- Akun, daftar, dan masuk
- Izin, operator, dan admin
- Artikel dan seni tulis
- Diskusi, komentar, dan bagikan
- Voting dan survei
- Bantuan dan kerjasama
- Event dan laporan kegiatan
- Laporan pelanggaran dan moderasi
- Anggota tetap dan alamat
- Pengaturan, pencarian, dan email
- Log, keamanan, hapus akun, SEO dan GEO
- Unduh data dan halaman kebijakan

# 1. Ringkasan

NIRWANA merupakan sistem informasi berbasis web bagi komunitas literasi untuk kegiatan membaca, menulis, berdiskusi, dan berkegiatan. Sistem memfasilitasi penerbitan artikel dan karya sastra, forum diskusi, voting atau survei, serta publikasi informasi kerja sama, event, dan laporan kegiatan. Setiap tindakan dikendalikan oleh mekanisme hak akses yang dapat diberikan atau dicabut oleh administrator. Dokumen ini berstatus final dan menjadi acuan pembangunan serta pengujian.

## Tujuan

- Menyediakan wadah publikasi tulisan yang tertata dan termoderasi.

- Mendorong diskusi dan partisipasi anggota.

- Memberi pengelola kendali hak akses yang jelas, aman, dan mudah digunakan.

# 2. Peran Pengguna

| **Peran**     | **Penjelasan**                                                                                                        |
|---------------|-----------------------------------------------------------------------------------------------------------------------|
| Pengunjung    | Belum masuk. Hanya membaca konten berstatus terbit.                                                                   |
| Pengguna      | Akun terdaftar. Otomatis menerima izin default.                                                                       |
| Operator      | Pengguna dengan izin tambahan, misalnya moderator atau pengelola event. Tingkatannya tidak tetap dan diatur kemudian. |
| Admin         | Satu akun bawaan. Memberikan dan mencabut izin pengguna.                                                              |
| Anggota Tetap | Status keanggotaan sukarela bagi Pengguna yang bersedia mengisi alamat rumah. Tidak menambah izin.                    |

# 5. Rincian Modul

| **Modul**           | **Isi dan fungsi**                                                               |
|---------------------|----------------------------------------------------------------------------------|
| Beranda             | Sorotan artikel, karya pilihan, diskusi ramai, voting aktif, dan event terdekat. |
| Artikel             | Editor teks, gambar sampul, tema dan subtema, pencarian, komentar, bagikan.      |
| Seni Tulis          | Jenis karya (novel, cerpen, puisi), bab untuk novel, mode baca yang nyaman.      |
| Diskusi             | Topik per tema, balasan satu tingkat, tombol lapor.                              |
| Voting / Survei     | Pilihan jawaban, batas waktu, satu suara per akun, grafik hasil.                 |
| Bantuan / Kerjasama | Informasi ajakan kerjasama atau bantuan, kontak, dan komentar.                   |
| Event               | Jadwal, lokasi, poster, dan deskripsi kegiatan.                                  |
| Laporan Kegiatan    | Judul, tanggal, ringkasan, dokumentasi foto, dan lampiran.                       |
| Akun                | Daftar, masuk, profil publik, ubah data, hapus akun, keluar.                     |
| Panel Admin         | Daftar pengguna, sakelar izin, level operator, moderasi, tema, log aktivitas.    |
| Pengaturan          | Tema, bahasa, data akun, hapus akun.                                             |

# 6. Struktur Halaman

- Publik: Beranda, Artikel, Karya, Diskusi, Voting, Event, Kerjasama, Laporan, Detail konten, Profil publik.

- Akun: Daftar, Masuk, Profil saya, Tulisan saya, Pengaturan.

- Pengelola: Moderasi, Pengguna, Izin, Level operator, Tema dan subtema, Log aktivitas. Menu hanya tampil sesuai izin.

- Pengaturan: Tema, Bahasa, Akun, Hapus akun. Pengunjung juga dapat memilih tema dan bahasa.

# 23. Penjelasan Fitur dan Alasannya

Rancangan NIRWANA bertumpu pada satu tesis: karya tulis berkembang apabila memiliki ruang terbit, ruang tanggapan, dan kegiatan nyata. Setiap fitur dipertahankan karena melayani salah satu dari ketiga fungsi tersebut atau menjaga keamanan penyelenggaraannya.

## Akun, daftar, dan masuk

Akun adalah identitas penulis. Dari sinilah sistem mengenali pemilik tulisan, izinnya, dan pilihannya. Persetujuan wali disertakan karena komunitas literasi sangat mungkin diikuti pelajar.

Dasar keberadaan: tanpa identitas tidak ada kepemilikan, sehingga aturan edit dan hapus milik sendiri tidak dapat ditegakkan.

Konsekuensi peniadaan: siapa pun dapat menulis atas nama siapa pun dan spam tidak terkendali.

## Izin, operator, dan admin

Izin memisahkan apa yang boleh dilakukan setiap orang. Daftar izinnya tetap, admin hanya menyalakan atau mematikan, dan level operator adalah paket izin untuk mempercepat pengaturan.

Dasar keberadaan: tugas moderasi tidak dapat ditanggung satu admin, tetapi kuasa yang dibagikan harus terukur.

Konsekuensi peniadaan: semua orang setara berkuasa, atau seluruh pekerjaan menumpuk di admin.

## Artikel dan seni tulis

Artikel menampung gagasan dan informasi. Seni tulis menampung novel, cerpen, dan puisi dengan mode baca serta bab. Keduanya melalui peninjauan sebelum terbit.

Dasar keberadaan: inilah inti website literasi. Keduanya dipisah karena cara menulis dan membacanya berbeda.

Konsekuensi peniadaan: NIRWANA hanya menjadi forum obrolan tanpa karya yang bertahan.

## Diskusi, komentar, dan bagikan

Diskusi membuka percakapan tanpa harus menulis karya, komentar menanggapi karya tertentu, dan bagikan membawa pembaca baru.

Dasar keberadaan: penulis bertumbuh karena tanggapan.

Konsekuensi peniadaan: tulisan terbit kemudian sunyi.

## Voting dan survei

Cara cepat mengumpulkan pendapat anggota, misalnya memilih tema bulanan. Isi dan suara tidak dapat diubah.

Dasar keberadaan: keputusan komunitas menjadi terbuka dan hasilnya dapat dipercaya.

Konsekuensi peniadaan: jajak pendapat tercecer di komentar dan sulit dihitung.

## Bantuan dan kerjasama

Tempat resmi menyampaikan ajakan kolaborasi atau kebutuhan bantuan, dengan penyelenggara dan kontak yang jelas. Terbit setelah ditinjau.

Dasar keberadaan: komunitas butuh jembatan ke pihak luar, dan ajakan palsu harus tersaring.

Konsekuensi peniadaan: ajakan bercampur dengan diskusi biasa dan rawan penipuan.

## Event dan laporan kegiatan

Event mengumumkan yang akan terjadi, laporan mencatat yang sudah terjadi. Laporan dapat ditautkan ke eventnya.

Dasar keberadaan: keduanya menjadi arsip dan bukti bahwa komunitas hidup, berguna saat mencari mitra.

Konsekuensi peniadaan: jejak kegiatan hilang di pesan pribadi.

## Laporan pelanggaran dan moderasi

Anggota menandai konten bermasalah, moderator memutuskan, pemilik diberi alasan.

Dasar keberadaan: ruang terbuka pasti menerima penyalahgunaan.

Konsekuensi peniadaan: satu konten buruk dapat merusak kepercayaan pada seluruh situs.

## Anggota tetap dan alamat

Keanggotaan sukarela bagi yang bersedia alamatnya dilihat admin di peta. Ini bagian paling sensitif, sehingga terpisah dari akun biasa dan dapat dicabut.

Dasar keberadaan: pengelola memerlukan data domisili anggota tetap. Tujuan pemrosesan wajib dicantumkan pada lembar persetujuan sebelum fitur diaktifkan.

Konsekuensi peniadaan: risiko privasi berkurang banyak. Karena itu fitur ini hanya layak dibuka bila tujuannya nyata.

## Pengaturan, pencarian, dan email

Tema dan bahasa membuat situs nyaman, pencarian menemukan karya lama, email mengurus verifikasi dan pemulihan.

Dasar keberadaan: kenyamanan dan kemudahan ditemukan menentukan apakah orang kembali.

Konsekuensi peniadaan: pengguna terkunci saat lupa sandi dan karya lama tidak pernah terbaca lagi.

## Log, keamanan, hapus akun, SEO dan GEO

Log menjawab siapa melakukan apa, hapus akun memberi pengguna kendali atas datanya, SEO dan GEO membuat karya ditemukan dari luar.

Dasar keberadaan: ketiganya menjaga tanggung jawab, hak pengguna, dan jangkauan.

Konsekuensi peniadaan: sengketa tidak dapat diselesaikan dan karya tidak pernah ditemukan.

## Unduh data dan halaman kebijakan

Unduh data saya: tombol di Pengaturan, meminta kata sandi, menghasilkan arsip ZIP berisi profil, tulisan, komentar, suara, dan alamat, dengan tautan berlaku 24 jam. Halaman kebijakan dapat dibaca tanpa akun, berbahasa Indonesia dan Inggris, bernomor versi; perubahan isi meminta persetujuan ulang.

