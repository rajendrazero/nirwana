Keamanan, hapus akun, log, alamat

Daftar isi:
- 9. Keamanan
- Enkripsi wajib
- Perlindungan aplikasi
- 12. Penghapusan Akun
- 13. Log Aktivitas
- 16. Anggota Tetap dan Alamat Rumah
- Tampilan admin
- Perlindungan data

# 9. Keamanan

Sasaran keamanan ditetapkan pada OWASP ASVS Level 2, dengan Level 3 untuk akun, hak akses, dan enkripsi. Keamanan mutlak tidak dapat dijamin oleh sistem mana pun; oleh karena itu, kriteria penerimaan dirumuskan secara terukur: tidak terdapat temuan kritis atau tinggi yang terbuka saat peluncuran, setiap kerentanan baru memiliki tenggat perbaikan, dan data dapat dipulihkan.

## Enkripsi wajib

| **Data**                    | **Perlindungan**                                                                                                          |
|-----------------------------|---------------------------------------------------------------------------------------------------------------------------|
| Semua koneksi               | TLS 1.3 dan HSTS dari perangkat sampai server, termasuk koneksi server ke basis data.                                     |
| Draf tulisan                | End-to-end: dienkripsi di perangkat penulis; server dan admin tidak dapat membacanya.                                     |
| Data pribadi dan cadangan   | Dienkripsi saat disimpan (AES-256), kunci dipisahkan dari data.                                                           |
| Konten diajukan atau terbit | Tidak end-to-end, karena harus dibaca peninjau, publik, dan mesin pencari.                                                |
| Kata sandi                  | Hash Argon2id, tidak pernah disimpan sebagai teks asli.                                                                   |
| Alamat rumah                | Dienkripsi AES-256 di server; hanya dibuka untuk admin dan pemilik. Bukan end-to-end karena admin harus dapat membacanya. |

Konsekuensi end-to-end: saat mendaftar, pengguna menerima kunci pemulihan. Jika kata sandi dan kunci pemulihan sama-sama hilang, draf tidak dapat dipulihkan.

## Perlindungan aplikasi

- Pemeriksaan izin dan kepemilikan di server pada setiap permintaan.

- Perlindungan XSS, CSRF, SQL injection, dan SSRF; validasi semua masukan; Content Security Policy ketat.

- Verifikasi email, verifikasi dua langkah (wajib untuk admin dan operator), pembatasan percobaan masuk.

- Sesi dengan cookie HttpOnly, Secure, SameSite; daftar perangkat dan keluar dari semua perangkat.

- Unggahan diverifikasi berdasarkan signature konten, dibatasi ukurannya, dipindai ClamAV tanpa fallback saat scanner gagal, serta gambar ditulis ulang agar metadata lokasi terhapus.

- Pemindaian dependensi otomatis, uji penetrasi sebelum peluncuran kemudian minimal setahun sekali.

# 12. Penghapusan Akun

Saat akun dihapus, semua yang berkaitan dengannya ikut dihapus permanen:

- Profil, sesi, kunci enkripsi, izin, dan pengaturan.

- Artikel, karya, draf, event, kerjasama, laporan, beserta berkas unggahannya.

- Diskusi dan voting miliknya, termasuk semua balasan dan suara di dalamnya.

- Komentar dan suara miliknya di konten orang lain; hasil voting dihitung ulang.

Prosedur: tampilkan ringkasan yang akan hilang, tawarkan unduh data, minta kata sandi dan konfirmasi ketik, kemudian proses. Salinan di cadangan hilang mengikuti rotasi (maksimal 30 hari), dan daftar ID terhapus diterapkan ulang bila cadangan dipulihkan. Log yang tersisa dianonimkan dan dihapus setelah 6 bulan. Admin bawaan tidak dapat dihapus.

# 13. Log Aktivitas

Setiap tindakan dicatat: waktu, pelaku, tindakan, sasaran, hasil (berhasil atau ditolak), alamat IP, dan perangkat.

| **Kelompok** | **Yang dicatat**                                                                |
|--------------|---------------------------------------------------------------------------------|
| Akun         | Daftar, masuk, gagal masuk, keluar, ubah sandi, verifikasi, hapus akun          |
| Izin         | Beri, cabut, ubah level operator, akses ditolak                                 |
| Konten       | Buat, edit, hapus, ajukan, publish, reject, takedown, bagikan                   |
| Interaksi    | Komentar, suara voting, laporan pelanggaran                                     |
| Sistem       | Ubah pengaturan, ubah tema/subtema, pencadangan, pemulihan, kesalahan server    |
| Alamat       | Setuju, ubah, tarik persetujuan, dan setiap kali admin membuka alamat atau peta |

- Rantai hash disimpan terpisah dari isi log, sehingga isi dapat dihapus sesuai masa simpan tanpa merusak rantai. Pelaku dicatat dengan kode samaran; kaitannya ke akun, IP, dan perangkat dihapus saat akun dihapus.

- Tidak mencatat kata sandi, kunci, atau isi draf. Pilihan suara tidak disimpan di log.

- Hanya admin yang dapat melihat. Log akun aktif disimpan 12 bulan. Setelah akun dihapus, lognya dianonimkan dan disimpan 6 bulan, kemudian dihapus otomatis. Tersedia filter, ekspor, dan peringatan aktivitas mencurigakan.

# 16. Anggota Tetap dan Alamat Rumah

Akun biasa tidak diminta alamat. Alamat hanya diisi oleh pengguna yang dengan sadar memilih menjadi Anggota Tetap.

- Buka Akun, pilih Jadi Anggota Tetap, baca pemberitahuan tujuan, siapa yang melihat, lama simpan, dan penggunaan Google Maps.

- Isi alamat, geser pin ke titik rumah, kemudian centang persetujuan (tidak tercentang otomatis).

- Masukkan kata sandi untuk konfirmasi. Status langsung menjadi Anggota Tetap.

| **Isian**            | **Aturan**                      | **Wajib** |
|----------------------|---------------------------------|-----------|
| Jalan dan nomor      | 5 sampai 150 karakter           | Ya        |
| RT / RW              | Angka, maksimal 3 digit         | Tidak     |
| Kelurahan, kecamatan | Pilih dari daftar wilayah       | Ya        |
| Kota, provinsi       | Pilih dari daftar wilayah       | Ya        |
| Kode pos             | 5 angka                         | Ya        |
| Titik peta           | Pin diletakkan pengguna sendiri | Ya        |
| Patokan              | Maksimal 100 karakter           | Tidak     |

## Tampilan admin

- Daftar anggota tetap, pencarian menurut wilayah, dan peta dengan pin; tombol Buka di Google Maps untuk rute.

- Hanya admin. Akses ini melekat pada peran admin, bukan izin yang dapat diberikan ke operator. Wajib verifikasi dua langkah.

- Tidak ada ekspor massal. Setiap pembukaan alamat atau peta dicatat.

## Perlindungan data

- Mengacu pada UU 27 Tahun 2022 (Pelindungan Data Pribadi) dan PP 33 Tahun 2026.

- Berhenti jadi anggota tetap: alamat hilang dari tampilan admin saat itu juga dan dihapus dari basis data, paling lambat 3 x 24 jam; cadangan mengikuti rotasi 30 hari.

- Alamat tidak pernah tampil di profil publik, mesin pencari, API publik, atau isi log.

- Usia di bawah 18 tahun: pendaftaran akun dan keanggotaan tetap memerlukan persetujuan orang tua atau wali yang diverifikasi.

- Kebocoran data: pemberitahuan tertulis kepada pemilik data dan lembaga berwenang paling lambat 3 x 24 jam.

- Google Maps menerima data lokasi yang ditampilkan; hal ini disebut dalam persetujuan. Perlu akun penagihan Google Maps Platform, kunci API dibatasi per domain dan diberi batas kuota.

- Peta gagal dimuat: alamat teks tetap dapat disimpan dan dibaca.
