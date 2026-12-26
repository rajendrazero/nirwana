Kode izin, alur status, validasi

Daftar isi:
- 3. Sistem Hak Akses (Pra-Izin Administrator)
- Aturan utama
- Aturan milik sendiri dan orang lain
- Izin terkunci
- 3.1 Artikel
- 3.2 Akun
- 3.3 Diskusi
- 3.4 Voting / Survei
- 3.5 Seni Tulis (novel, cerpen, puisi, dan sejenisnya)
- 3.6 Bantuan / Kerjasama
- 3.7 Event
- 3.8 Laporan Kegiatan
- 4. Alur Status Konten
- 17. Aturan Rinci
- Validasi dan batas
- Kasus khusus
- Perpindahan status konten

# 3. Sistem Hak Akses (Pra-Izin Administrator)

## Aturan utama

- Sistem memiliki 1 akun admin default.

- Daftar izin sudah ditetapkan di dalam sistem. Admin hanya dapat memberikan atau mencabut, tidak dapat membuat izin baru.

- Setiap akun yang baru dibuat langsung memperoleh izin default pada tabel di bawah.

- Level operator adalah kumpulan dari izin yang sudah ada, sehingga dapat disusun belakangan tanpa mengubah aturan di atas.

- Admin bawaan tidak dapat dihapus atau dicabut hak adminnya, dan wajib mengganti kata sandi saat pertama kali masuk.

- Izin diperiksa di server pada setiap permintaan, bukan sekadar menyembunyikan tombol.

## Aturan milik sendiri dan orang lain

| **Tindakan** | **Ketentuan**                                                                                                             |
|--------------|---------------------------------------------------------------------------------------------------------------------------|
| Edit         | Hanya pemilik konten. Tidak ada akun lain, termasuk admin, yang dapat mengubah isi tulisan orang lain.                    |
| Hapus        | Hanya milik sendiri, kecuali akun diberi izin khusus yang menyebut "milik orang lain" (default Tidak).                    |
| Takedown     | Menyembunyikan konten orang lain tanpa menghapus atau mengubah isinya. Wajib disertai alasan.                             |
| Komentar     | Izin komentar mencakup edit dan hapus komentar milik sendiri. Komentar orang lain ditangani melalui laporan dan moderasi. |
| Voting       | Pertanyaan, pilihan, dan batas waktu tidak dapat diubah setelah dibuat. Suara yang sudah dikirim juga tidak dapat diubah. |

## Izin terkunci

Untuk menutup celah, izin berikut tidak dapat diubah dari panel admin. ART-02 selalu aktif karena konten terbit juga dapat dibaca tanpa akun. AKN-01 dan AKN-02 selalu aktif agar pemilik selalu dapat keluar dan menghapus datanya. VOT-02 selalu nonaktif.

## 3.1 Artikel

| **Kode** | **Izin**                                                | **Default**  |
|----------|---------------------------------------------------------|--------------|
| ART-01   | Baca artikel milik sendiri                              | Ya           |
| ART-02   | Baca artikel siapa saja berstatus terbit                | Terkunci: Ya |
| ART-03   | Buat artikel                                            | Ya           |
| ART-04   | Edit artikel milik sendiri                              | Ya           |
| ART-05   | Komentar                                                | Ya           |
| ART-06   | Hapus artikel milik sendiri                             | Ya           |
| ART-07   | Baca artikel non-terbit milik orang lain (kecuali Draf) | Tidak        |
| ART-08   | Hapus artikel milik orang lain (semua status)           | Tidak        |
| ART-09   | Buat, edit, hapus tema dan subtema                      | Tidak        |
| ART-10   | Bagikan                                                 | Ya           |
| ART-11   | Publish / reject                                        | Tidak        |

## 3.2 Akun

| **Kode** | **Izin**                         | **Default**  |
|----------|----------------------------------|--------------|
| AKN-01   | Logout sendiri                   | Terkunci: Ya |
| AKN-02   | Ubah / hapus akun milik sendiri  | Terkunci: Ya |
| AKN-03   | Baca info publik akun orang lain | Ya           |
| AKN-04   | Hapus akun orang lain            | Tidak        |

## 3.3 Diskusi

| **Kode** | **Izin**                          | **Default** |
|----------|-----------------------------------|-------------|
| DSK-01   | Buat dan publish diskusi          | Ya          |
| DSK-02   | Edit diskusi milik sendiri        | Ya          |
| DSK-03   | Hapus diskusi milik sendiri       | Ya          |
| DSK-04   | Takedown diskusi orang lain       | Tidak       |
| DSK-05   | Lihat info detail diskusi sendiri | Ya          |
| DSK-06   | Buat, edit, hapus tema / subtema  | Tidak       |
| DSK-07   | Komentar                          | Ya          |

## 3.4 Voting / Survei

| **Kode** | **Izin**                                                              | **Default** |
|----------|-----------------------------------------------------------------------|-------------|
| VOT-01   | Buat dan publish                                                      | Ya          |
| VOT-02   | Edit voting setelah dibuat (dikunci untuk semua akun, termasuk admin) | Terkunci    |
| VOT-03   | Hapus voting milik sendiri                                            | Ya          |
| VOT-04   | Takedown milik orang lain                                             | Tidak       |
| VOT-05   | Komentar                                                              | Ya          |
| VOT-06   | Bagikan                                                               | Ya          |

## 3.5 Seni Tulis (novel, cerpen, puisi, dan sejenisnya)

| **Kode** | **Izin**                                   | **Default** |
|----------|--------------------------------------------|-------------|
| SEN-01   | Buat                                       | Ya          |
| SEN-02   | Edit karya milik sendiri yang belum terbit | Ya          |
| SEN-03   | Hapus karya milik sendiri                  | Ya          |
| SEN-04   | Bagikan                                    | Ya          |
| SEN-05   | Komentar                                   | Ya          |
| SEN-06   | Publish / takedown                         | Tidak       |

## 3.6 Bantuan / Kerjasama

| **Kode** | **Izin**            | **Default** |
|----------|---------------------|-------------|
| BKS-01   | Buat                | Tidak       |
| BKS-02   | Publish / takedown  | Tidak       |
| BKS-03   | Hapus milik sendiri | Tidak       |
| BKS-04   | Komentar            | Ya          |
| BKS-05   | Edit milik sendiri  | Tidak       |

## 3.7 Event

| **Kode** | **Izin**                  | **Default** |
|----------|---------------------------|-------------|
| EVT-01   | Buat                      | Tidak       |
| EVT-02   | Edit event milik sendiri  | Tidak       |
| EVT-03   | Hapus event milik sendiri | Tidak       |
| EVT-04   | Publish / takedown        | Tidak       |

## 3.8 Laporan Kegiatan

| **Kode** | **Izin**                    | **Default** |
|----------|-----------------------------|-------------|
| LAP-01   | Buat                        | Tidak       |
| LAP-02   | Edit laporan milik sendiri  | Tidak       |
| LAP-03   | Hapus laporan milik sendiri | Tidak       |
| LAP-04   | Publish / takedown          | Tidak       |

# 4. Alur Status Konten

| **Status** | **Arti**                                                                |
|------------|-------------------------------------------------------------------------|
| Draf       | Sedang ditulis, hanya terlihat oleh penulis (dan pemegang izin khusus). |
| Menunggu   | Diajukan untuk ditinjau.                                                |
| Terbit     | Disetujui pemegang izin publish; terlihat oleh publik.                  |
| Ditolak    | Dikembalikan kepada penulis beserta alasan, dapat diperbaiki.           |
| Diturunkan | Konten terbit yang di-takedown; tidak lagi tampil.                      |

Revisi atas artikel terbit berstatus Menunggu, sedangkan versi terbit tetap ditayangkan sampai revisi disetujui.

# 17. Aturan Rinci

## Validasi dan batas

| **Hal**         | **Aturan**                                                       |
|-----------------|------------------------------------------------------------------|
| Nama pengguna   | 3 sampai 30 karakter; huruf kecil, angka, garis bawah; unik      |
| Email           | Format sah, unik, wajib diverifikasi sebelum menulis             |
| Tanggal lahir   | Wajib, untuk menentukan perlu tidaknya persetujuan wali          |
| Kata sandi      | Minimal 12 karakter, ditolak bila pernah bocor                   |
| Admin bawaan    | Kata sandi acak saat instalasi, wajib diganti, wajib dua langkah |
| Judul           | 5 sampai 150 karakter                                            |
| Isi artikel     | 100 sampai 50.000 karakter                                       |
| Komentar        | 1 sampai 2.000 karakter                                          |
| Voting          | 2 sampai 10 pilihan unik; batas waktu 1 jam sampai 90 hari       |
| Unggahan        | Gambar JPG, PNG, WebP maksimal 5 MB; lampiran PDF maksimal 10 MB |
| Percobaan masuk | 5 gagal dalam 15 menit: tunda 15 menit                           |
| Laju kirim      | Maks. 10 komentar per menit, 20 konten per hari                  |
| Sesi            | Berakhir setelah 30 hari tidak aktif; admin 30 menit             |

## Kasus khusus

- Izin dan status akun dibaca ulang di setiap permintaan, sehingga pencabutan langsung berlaku.

- Penerbit tidak boleh menyetujui tulisannya sendiri, kecuali admin.

- Saat artikel terbit diedit, versi lama tetap tampil sampai revisi disetujui.

- Yang sudah diajukan tidak dapat diedit kecuali ditarik kembali menjadi Draf.

- Dua peninjau menindak bersamaan: keputusan pertama berlaku, yang kedua diberi tahu.

- Voting yang berakhir menolak suara baru memakai waktu server. Hasil terlihat setelah memilih atau setelah berakhir; pengunjung melihat hasil akhir.

- Pengunjung hanya membaca; komentar, memilih, dan melapor memerlukan akun.

- Event dan Laporan Kegiatan tidak memiliki komentar karena tidak ada izinnya dalam ketentuan awal.

- Nama pengguna akun terhapus tidak dapat digunakan lagi selama 6 bulan.

## Perpindahan status konten

| **Dari ke**            | **Oleh**               | **Syarat**                   |
|------------------------|------------------------|------------------------------|
| Draf ke Menunggu       | Pemilik                | Isian wajib lengkap          |
| Menunggu ke Draf       | Pemilik                | Belum ditindak               |
| Menunggu ke Terbit     | Pemegang izin publish  | Bukan pemilik, kecuali admin |
| Menunggu ke Ditolak    | Pemegang izin reject   | Alasan wajib                 |
| Ditolak ke Menunggu    | Pemilik                | Sudah diperbaiki             |
| Terbit ke Diturunkan   | Pemegang izin takedown | Alasan wajib                 |
| Diturunkan ke Menunggu | Pemilik                | Sudah diperbaiki             |

Diskusi dan voting terbit langsung sesuai DSK-01 dan VOT-01. Artikel dan seni tulis melalui peninjauan.

