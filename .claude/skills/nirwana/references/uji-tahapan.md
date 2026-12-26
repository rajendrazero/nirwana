Kriteria uji, status kode, tahapan, ketetapan

Daftar isi:
- 19. Kriteria Uji Terima
- 30. Status Fondasi Kode
- 31. Tahapan Pengerjaan
- 32. Ketetapan Final

# 19. Kriteria Uji Terima

Rilis diterima bila seluruh skenario berikut lulus:

| **Skenario**                             | **Hasil yang diharapkan**                             |
|------------------------------------------|-------------------------------------------------------|
| Akun baru dibuat                         | Izin sama persis dengan tabel default                 |
| Pengguna A mengedit konten B melalui API | Ditolak (403) dan tercatat                            |
| Izin dicabut saat pengguna masih masuk   | Permintaan berikutnya ditolak                         |
| Admin mencoba memberi VOT-02             | Ditolak                                               |
| Edit voting atau ganti suara             | Ditolak                                               |
| Pengunjung membuka draf melalui URL      | 404                                                   |
| Operator membuka alamat anggota          | Ditolak dan tercatat                                  |
| Anggota menarik persetujuan              | Alamat hilang dari peta admin                         |
| Akun dihapus                             | Tidak ada data tersisa selain log anonim              |
| Log berumur 6 bulan setelah hapus akun   | Terhapus otomatis                                     |
| Ganti bahasa dan tema                    | Semua halaman mengikuti, tersimpan                    |
| Layar 360 px                             | Tidak ada geser mendatar, semua fitur dapat digunakan |
| Pemulihan dari cadangan                  | Sesuai target; akun terhapus tidak muncul lagi        |

# 30. Status Fondasi Kode

Fondasi kode dibangun dengan Nuxt 4.7.1. Pemeriksaan tipe dan build berhasil. Sebanyak 35 skenario uji asap terhadap PostgreSQL lulus, antara lain pendaftaran, masuk admin dengan kode dua langkah, alur ajukan dan publish, penolakan akses, izin terkunci, suara ganda, alamat anggota, dan penghapusan akun. Hasil ini belum merupakan uji penetrasi maupun uji beban.

| **Sudah berjalan**                                                 | **Belum ditulis**                                                                |
|--------------------------------------------------------------------|----------------------------------------------------------------------------------|
| Akun: daftar, masuk, keluar, dua langkah admin                     | Verifikasi email, persetujuan wali, lupa sandi, pendaftaran dua langkah operator |
| Draf, ajukan, publish, reject, hapus; diskusi dan voting; komentar | Tampil detail, takedown, bab novel, detail event, kerja sama, laporan; unggahan  |
| Izin, alamat, daftar anggota, hapus akun, log, retensi             | Level operator, moderasi, tema, peta, pencarian, unduh data                      |
| Halaman beranda dan masuk, variabel warna Malam Mimpi dan Terang   | Halaman lain, empat tema lain, dua bahasa, PWA, SEO                              |

Akun baru berstatus belum terverifikasi sampai fitur verifikasi email ditulis; pada pengujian, status diaktifkan langsung di basis data.

# 31. Tahapan Pengerjaan

| **Tahap** | **Hasil**                                                                         |
|-----------|-----------------------------------------------------------------------------------|
| 1         | Akun, masuk, izin, panel admin, enkripsi, log, tema dan bahasa                    |
| 2         | Artikel, tema, alur publish / reject, komentar                                    |
| 3         | Seni tulis, diskusi, voting                                                       |
| 4         | Bantuan / kerjasama, event, laporan kegiatan                                      |
| 5         | Anggota tetap, alamat, dan peta admin; diuji terpisah sebelum dibuka              |
| 6         | Pengujian hak akses, penetrasi, pemulihan cadangan, SEO, PWA, kemudian peluncuran |

# 32. Ketetapan Final

Ketetapan berikut berlaku final. Perubahannya dicatat sebagai revisi dokumen.

| **Pokok**        | **Ketetapan**                                                                            |
|------------------|------------------------------------------------------------------------------------------|
| Kepemilikan      | Edit dan hapus berlaku untuk milik sendiri, kecuali izin yang menyebut milik orang lain. |
| Penghapusan akun | Seluruh data terkait dihapus, termasuk balasan pihak lain; log anonim disimpan 6 bulan.  |
| Akses publik     | Pengunjung membaca konten terbit tanpa akun.                                             |
| Voting           | Isi dan suara tidak dapat diubah.                                                        |
| Enkripsi         | Draf end-to-end; koneksi dan data tersimpan dienkripsi.                                  |
| Izin terkunci    | ART-02, AKN-01, AKN-02 aktif; VOT-02 nonaktif. BKS-05 default Tidak.                     |
| Anggota tetap    | Berlaku setelah persetujuan; usia di bawah 18 tahun memerlukan wali.                     |
| GEO              | Generative Engine Optimization.                                                          |

Data yang wajib dilengkapi pemilik sebelum peluncuran: tujuan pemrosesan alamat, nama domain, email pengirim, kontak pengelola, serta teks Kebijakan Privasi, Syarat Layanan, dan Pedoman Komunitas yang telah ditinjau ahli hukum.

