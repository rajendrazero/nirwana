Spesifikasi rinci tiap fitur dan alurnya

Daftar isi:
- 20. Peta dan Hubungan Fitur
- 20.1 Peta fitur
- 20.2 Hubungan antar fitur
- 20.3 Peran dan yang dapat dilakukan
- 20.4 Matriks fitur dan peran
- 20.5 Relasi basis data (ERD)
- 21. Spesifikasi Rinci per Fitur
- 21.1 Daftar akun
- 21.2 Masuk dan keluar
- 21.3 Lupa kata sandi
- 21.4 Profil akun
- 21.5 Anggota tetap dan alamat
- 21.6 Hapus akun
- 21.7 Artikel
- 21.8 Seni tulis
- 21.9 Diskusi
- 21.10 Voting dan survei
- 21.11 Komentar
- 21.12 Bagikan
- 21.13 Laporan pelanggaran dan moderasi
- 21.14 Bantuan dan kerjasama
- 21.15 Event
- 21.16 Laporan kegiatan
- 21.17 Tema dan subtema
- 21.18 Izin dan level operator
- 21.19 Pengaturan tema dan bahasa
- 21.20 Pencarian
- 21.21 Log aktivitas
- 21.22 Pemberitahuan email
- 22. Diagram Alur Sistem
- 22.1 Arsitektur
- 22.2 Pemeriksaan setiap permintaan
- 22.3 Urutan masuk akun
- 22.4 Draf end-to-end sampai terbit
- 22.5 Admin membuka peta anggota
- 22.6 Status konten, akun, keanggotaan, dan voting

# 20. Peta dan Hubungan Fitur

Bab ini menunjukkan seluruh fitur, siapa yang memakainya, dan bagaimana datanya saling terhubung.

## 20.1 Peta fitur

![gambar](media/image7.png)

*Gambar 7. Peta fitur*

## 20.2 Hubungan antar fitur

![gambar](media/image8.png)

*Gambar 8. Hubungan antar fitur. Garis putus-putus: dapat dilaporkan*

| **Hubungan**                | **Aturan**                                     | **Saat induk dihapus**                       |
|-----------------------------|------------------------------------------------|----------------------------------------------|
| Akun ke konten              | Satu akun memiliki banyak konten               | Semua konten ikut terhapus                   |
| Tema ke subtema             | Satu tema memiliki banyak subtema              | Ditolak bila masih digunakan; pindahkan dulu |
| Tema ke artikel, diskusi    | Wajib satu tema, subtema opsional              | Sama seperti di atas                         |
| Konten ke komentar          | Satu konten banyak komentar, balasan 1 tingkat | Komentar terhapus                            |
| Voting ke pilihan dan suara | 2 sampai 10 pilihan; 1 suara per akun          | Semua terhapus                               |
| Event ke laporan kegiatan   | Laporan boleh menunjuk satu event (opsional)   | Laporan tetap ada, tautan dikosongkan        |
| Akun ke alamat              | Maksimal 1, hanya anggota tetap                | Alamat terhapus                              |

## 20.3 Peran dan yang dapat dilakukan

![gambar](media/image9.png)

*Gambar 9. Peran dan kemampuannya*

## 20.4 Matriks fitur dan peran

| **Kemampuan**                  | **Pengunjung** | **Pengguna** | **Operator** | **Admin** |
|--------------------------------|----------------|--------------|--------------|-----------|
| Baca konten terbit             | Ya             | Ya           | Ya           | Ya        |
| Tulis artikel / karya          | Tidak          | Ya           | Ya           | Ya        |
| Publish / reject artikel       | Tidak          | Tidak        | Sesuai izin  | Ya        |
| Diskusi dan voting             | Tidak          | Ya           | Ya           | Ya        |
| Takedown milik orang lain      | Tidak          | Tidak        | Sesuai izin  | Ya        |
| Buat kerjasama, event, laporan | Tidak          | Tidak        | Sesuai izin  | Ya        |
| Beri dan cabut izin            | Tidak          | Tidak        | Tidak        | Ya        |
| Lihat log                      | Tidak          | Tidak        | Tidak        | Ya        |
| Lihat alamat anggota           | Tidak          | Tidak        | Tidak        | Ya        |

## 20.5 Relasi basis data (ERD)

Diagram relasi (ERD) versi BCNF ada di Bab 26.

# 21. Spesifikasi Rinci per Fitur

Setiap fitur memuat pelaku, izin, data, hubungan, penanganan gagal, isian, dan alur kerja. Aturan umum untuk semua isian: diperiksa di perangkat dan diulang di server; pesan kesalahan tampil di bawah isian dalam bahasa yang dipilih; spasi di awal dan akhir dibuang; isian tidak hilang saat terjadi kesalahan.

## 21.1 Daftar akun

| **Aspek**    | **Keterangan**                                                                                    |
|--------------|---------------------------------------------------------------------------------------------------|
| Pelaku       | Pengunjung                                                                                        |
| Izin         | Tidak perlu                                                                                       |
| Data         | users, guardian_consents, user_permissions                                                        |
| Terhubung ke | Verifikasi email, izin default, log                                                               |
| Bila gagal   | Email atau nama sudah digunakan: pesan netral agar akun orang lain tidak terungkap melalui email. |

**Isian**

| **Isian**           | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                                            |
|---------------------|-----------|-----------|---------------------------------------------------------------------------|
| Nama tampilan       | Teks      | Ya        | 2 sampai 50 karakter. "Isi nama Anda."                                    |
| Nama pengguna       | Teks      | Ya        | 3 sampai 30; a-z, 0-9, garis bawah; unik. "Nama pengguna tidak tersedia." |
| Email               | Email     | Ya        | Format sah, unik. "Periksa format email."                                 |
| Tanggal lahir       | Tanggal   | Ya        | Tidak boleh di masa depan. Di bawah 18 tahun memunculkan isian wali.      |
| Nama wali           | Teks      | Bersyarat | Wajib bila di bawah 18.                                                   |
| Email wali          | Email     | Bersyarat | Harus beda dari email anak; wali menyetujui melalui tautan.               |
| Kata sandi          | Sandi     | Ya        | Minimal 12; ditolak bila pernah bocor. Ada tombol tampilkan.              |
| Ulangi kata sandi   | Sandi     | Ya        | Harus sama. "Kata sandi tidak sama."                                      |
| Persetujuan privasi | Centang   | Ya        | Tidak tercentang otomatis.                                                |

**Alur kerja**

![gambar](media/image12.png)

*Gambar 10. Alur Daftar akun*

## 21.2 Masuk dan keluar

| **Aspek**    | **Keterangan**                                                                     |
|--------------|------------------------------------------------------------------------------------|
| Pelaku       | Pemilik akun                                                                       |
| Izin         | AKN-01 (terkunci aktif)                                                            |
| Data         | sessions, audit_logs                                                               |
| Terhubung ke | Semua fitur yang butuh akun                                                        |
| Bila gagal   | 5 kali gagal dalam 15 menit: tunda 15 menit. Pesan tidak menyebut mana yang salah. |

**Isian**

| **Isian**                | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                                 |
|--------------------------|-----------|-----------|----------------------------------------------------------------|
| Email atau nama pengguna | Teks      | Ya        | "Email/nama pengguna atau kata sandi salah."                   |
| Kata sandi               | Sandi     | Ya        | Pesan sama seperti di atas.                                    |
| Kode dua langkah         | 6 angka   | Bersyarat | Wajib untuk admin dan operator. "Kode salah atau kedaluwarsa." |
| Ingat perangkat          | Centang   | Tidak     | Sesi 30 hari; admin tetap 30 menit.                            |

**Alur kerja**

![gambar](media/image13.png)

*Gambar 11. Alur Masuk dan keluar*

Bagi akun yang tidak mengaktifkan verifikasi dua langkah, pemeriksaan kedua dinyatakan terpenuhi.

## 21.3 Lupa kata sandi

| **Aspek**    | **Keterangan**                         |
|--------------|----------------------------------------|
| Pelaku       | Pemilik akun                           |
| Izin         | Tidak perlu                            |
| Data         | reset_tokens, sessions                 |
| Terhubung ke | Email, kunci pemulihan draf            |
| Bila gagal   | Tautan kedaluwarsa: minta tautan baru. |

**Isian**

| **Isian**       | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                       |
|-----------------|-----------|-----------|------------------------------------------------------|
| Email           | Email     | Ya        | Selalu jawab "Jika terdaftar, tautan sudah dikirim." |
| Kata sandi baru | Sandi     | Ya        | Minimal 12, beda dari yang lama.                     |
| Kunci pemulihan | Teks      | Tidak     | Diperlukan agar draf lama tetap terbaca.             |

**Alur kerja**

![gambar](media/image14.png)

*Gambar 12. Alur Lupa kata sandi*

## 21.4 Profil akun

| **Aspek**    | **Keterangan**                             |
|--------------|--------------------------------------------|
| Pelaku       | Pemilik akun; publik hanya membaca         |
| Izin         | AKN-02, AKN-03                             |
| Data         | users                                      |
| Terhubung ke | Halaman profil publik, komentar            |
| Bila gagal   | Unggahan gagal: foto lama tetap digunakan. |

**Isian**

| **Isian**           | **Jenis**    | **Wajib** | **Aturan dan pesan kesalahan**                  |
|---------------------|--------------|-----------|-------------------------------------------------|
| Foto profil         | Gambar       | Tidak     | JPG, PNG, WebP maksimal 5 MB; dipotong persegi. |
| Nama tampilan       | Teks         | Ya        | 2 sampai 50.                                    |
| Bio                 | Teks panjang | Tidak     | Maks. 300.                                      |
| Email baru          | Email        | Tidak     | Perlu kata sandi dan verifikasi ulang.          |
| Sandi lama dan baru | Sandi        | Tidak     | Diisi bersamaan.                                |

**Alur kerja**

![gambar](media/image15.png)

*Gambar 13. Alur Profil akun*

Publik hanya melihat foto, nama, nama pengguna, bio, dan karya terbit. Email, tanggal lahir, dan alamat tidak pernah tampil.

## 21.5 Anggota tetap dan alamat

| **Aspek**    | **Keterangan**                                                                             |
|--------------|--------------------------------------------------------------------------------------------|
| Pelaku       | Pengguna; admin membaca                                                                    |
| Izin         | Pemilik; admin melekat pada peran                                                          |
| Data         | memberships, addresses                                                                     |
| Terhubung ke | Peta admin, log                                                                            |
| Bila gagal   | Peta gagal dimuat: simpan alamat teks, pin dilengkapi nanti; status aktif setelah pin ada. |

**Isian**

| **Isian**                            | **Jenis**          | **Wajib** | **Aturan dan pesan kesalahan**        |
|--------------------------------------|--------------------|-----------|---------------------------------------|
| Jalan dan nomor                      | Teks               | Ya        | 5 sampai 150.                         |
| RT / RW                              | Angka              | Tidak     | Maks. 3 digit.                        |
| Provinsi, kota, kecamatan, kelurahan | Pilihan bertingkat | Ya        | Pilihan bawah mengikuti pilihan atas. |
| Kode pos                             | Angka              | Ya        | 5 angka.                              |
| Titik peta                           | Pin                | Ya        | Digeser sendiri oleh pengguna.        |
| Patokan                              | Teks               | Tidak     | Maks. 100.                            |
| Persetujuan                          | Centang            | Ya        | Tidak tercentang otomatis.            |
| Kata sandi                           | Sandi              | Ya        | Konfirmasi.                           |

**Alur kerja**

![gambar](media/image16.png)

*Gambar 14. Alur Anggota tetap dan alamat*

## 21.6 Hapus akun

| **Aspek**    | **Keterangan**                                                                       |
|--------------|--------------------------------------------------------------------------------------|
| Pelaku       | Pemilik akun                                                                         |
| Izin         | AKN-02 (terkunci aktif)                                                              |
| Data         | Seluruh data milik akun                                                              |
| Terhubung ke | Semua modul                                                                          |
| Bila gagal   | Proses terputus: tugas diulang otomatis sampai tuntas; akun sudah tidak dapat masuk. |

**Isian**

| **Isian**   | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**       |
|-------------|-----------|-----------|--------------------------------------|
| Kata sandi  | Sandi     | Ya        | Konfirmasi identitas.                |
| Ketik HAPUS | Teks      | Ya        | Harus persis; versi Inggris: DELETE. |

**Alur kerja**

![gambar](media/image17.png)

*Gambar 15. Alur Hapus akun*

## 21.7 Artikel

| **Aspek**    | **Keterangan**                                                                         |
|--------------|----------------------------------------------------------------------------------------|
| Pelaku       | Pengguna; peninjau berizin                                                             |
| Izin         | ART-01 sampai ART-11                                                                   |
| Data         | contents, themes, comments                                                             |
| Terhubung ke | Tema, komentar, bagikan, laporan, moderasi, pencarian                                  |
| Bila gagal   | Internet putus: simpan di perangkat kemudian sinkron. Bentrok versi: pengguna memilih. |

**Isian**

| **Isian**              | **Jenis**     | **Wajib** | **Aturan dan pesan kesalahan**                                            |
|------------------------|---------------|-----------|---------------------------------------------------------------------------|
| Judul                  | Teks          | Ya        | 5 sampai 150.                                                             |
| Tema                   | Pilihan       | Ya        | Dari daftar tema.                                                         |
| Subtema                | Pilihan       | Tidak     | Mengikuti tema.                                                           |
| Ringkasan              | Teks          | Ya        | 50 sampai 200; digunakan untuk SEO dan GEO.                               |
| Isi                    | Editor        | Ya        | 100 sampai 50.000; tebal, miring, judul, daftar, kutipan, tautan, gambar. |
| Sampul                 | Gambar        | Tidak     | Maks. 5 MB.                                                               |
| Teks alternatif gambar | Teks          | Bersyarat | Wajib bila ada gambar; maksimal 150.                                      |
| Sumber rujukan         | Daftar tautan | Tidak     | Maks. 20 alamat https.                                                    |

**Alur kerja**

![gambar](media/image18.png)

*Gambar 16. Alur Artikel*

## 21.8 Seni tulis

| **Aspek**    | **Keterangan**                        |
|--------------|---------------------------------------|
| Pelaku       | Pengguna; peninjau berizin            |
| Izin         | SEN-01 sampai SEN-06                  |
| Data         | contents, chapters                    |
| Terhubung ke | Komentar, bagikan, laporan, pencarian |
| Bila gagal   | Sama seperti artikel.                 |

**Isian**

| **Isian**         | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                                |
|-------------------|-----------|-----------|---------------------------------------------------------------|
| Jenis karya       | Pilihan   | Ya        | Novel, cerpen, puisi, lainnya.                                |
| Judul             | Teks      | Ya        | 5 sampai 150.                                                 |
| Sinopsis          | Teks      | Ya        | 20 sampai 500.                                                |
| Isi               | Editor    | Ya        | Cerpen dan lainnya 100 sampai 50.000; puisi 10 sampai 10.000. |
| Judul bab         | Teks      | Bersyarat | Untuk novel; 1 sampai 150.                                    |
| Isi bab           | Editor    | Bersyarat | Untuk novel; 100 sampai 50.000 per bab.                       |
| Sampul            | Gambar    | Tidak     | Maks. 5 MB.                                                   |
| Peringatan konten | Pilihan   | Tidak     | Teks singkat, maksimal 100, tampil sebelum karya dibaca.      |

**Alur kerja**

![gambar](media/image19.png)

*Gambar 17. Alur Seni tulis*

Bab baru novel yang sudah terbit ditinjau sendiri tanpa menurunkan bab lama. Judul bab minimal 1 karakter; judul karya tetap minimal 5.

## 21.9 Diskusi

| **Aspek**    | **Keterangan**                                    |
|--------------|---------------------------------------------------|
| Pelaku       | Pengguna; moderator berizin                       |
| Izin         | DSK-01 sampai DSK-07                              |
| Data         | discussions, comments                             |
| Terhubung ke | Tema, komentar, laporan, moderasi                 |
| Bila gagal   | Spam: dibatasi laju kirim, masuk antrean laporan. |

**Isian**

| **Isian**   | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan** |
|-------------|-----------|-----------|--------------------------------|
| Judul       | Teks      | Ya        | 5 sampai 150.                  |
| Tema        | Pilihan   | Ya        | Dari daftar tema.              |
| Subtema     | Pilihan   | Tidak     | Mengikuti tema.                |
| Isi pembuka | Editor    | Ya        | 20 sampai 5.000.               |

**Alur kerja**

![gambar](media/image20.png)

*Gambar 18. Alur Diskusi*

Info detail diskusi milik sendiri (DSK-05): jumlah dibaca, jumlah balasan, waktu aktivitas terakhir, dan status.

## 21.10 Voting dan survei

| **Aspek**    | **Keterangan**                      |
|--------------|-------------------------------------|
| Pelaku       | Pengguna                            |
| Izin         | VOT-01 sampai VOT-06                |
| Data         | polls, poll_options, votes          |
| Terhubung ke | Komentar, bagikan, beranda, laporan |
| Bila gagal   | Salah buat: hapus dan buat baru.    |

**Isian**

| **Isian**       | **Jenis**       | **Wajib** | **Aturan dan pesan kesalahan**                |
|-----------------|-----------------|-----------|-----------------------------------------------|
| Pertanyaan      | Teks            | Ya        | 5 sampai 150.                                 |
| Keterangan      | Teks            | Tidak     | Maks. 1.000.                                  |
| Pilihan jawaban | Daftar teks     | Ya        | 2 sampai 10, unik, 1 sampai 100 per pilihan.  |
| Batas waktu     | Tanggal dan jam | Ya        | 1 jam sampai 90 hari; zona waktu ditampilkan. |
| Suara           | Pilih satu      | Bersyarat | Saat memilih; sekali per akun.                |

**Alur kerja**

![gambar](media/image21.png)

*Gambar 19. Alur Voting dan survei*

## 21.11 Komentar

| **Aspek**    | **Keterangan**                             |
|--------------|--------------------------------------------|
| Pelaku       | Pengguna                                   |
| Izin         | ART-05, DSK-07, VOT-05, SEN-05, BKS-04     |
| Data         | comments                                   |
| Terhubung ke | Artikel, karya, diskusi, voting, kerjasama |
| Bila gagal   | Konten sudah diturunkan: komentar ditolak. |

**Isian**

| **Isian**    | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan** |
|--------------|-----------|-----------|--------------------------------|
| Isi komentar | Teks      | Ya        | 1 sampai 2.000.                |
| Balas ke     | Otomatis  | Tidak     | Balasan 1 tingkat.             |

**Alur kerja**

![gambar](media/image22.png)

*Gambar 20. Alur Komentar*

## 21.12 Bagikan

| **Aspek**    | **Keterangan**                             |
|--------------|--------------------------------------------|
| Pelaku       | Semua orang untuk konten terbit            |
| Izin         | ART-10, VOT-06, SEN-04 untuk akun          |
| Data         | Tidak menyimpan data pribadi               |
| Terhubung ke | Media sosial, SEO                          |
| Bila gagal   | Menu bagikan tidak didukung: salin tautan. |

**Isian**

| **Isian** | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**            |
|-----------|-----------|-----------|-------------------------------------------|
| Kanal     | Pilihan   | Ya        | Salin tautan atau menu bagikan perangkat. |

**Alur kerja**

![gambar](media/image23.png)

*Gambar 21. Alur Bagikan*

Bagikan diatur pada tombol di aplikasi. Alamat halaman publik tetap dapat disalin siapa saja.

## 21.13 Laporan pelanggaran dan moderasi

| **Aspek**    | **Keterangan**                                         |
|--------------|--------------------------------------------------------|
| Pelaku       | Pelapor: pengguna. Penindak: pemegang takedown         |
| Izin         | DSK-04, VOT-04, SEN-06, BKS-02, EVT-04, LAP-04, ART-11 |
| Data         | reports, audit_logs                                    |
| Terhubung ke | Semua konten dan komentar                              |
| Bila gagal   | Laporan ganda dari akun sama diabaikan.                |

**Isian**

| **Isian**           | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                                          |
|---------------------|-----------|-----------|-------------------------------------------------------------------------|
| Alasan              | Pilihan   | Ya        | Spam, kebencian, pelecehan, pornografi, plagiat, data pribadi, lainnya. |
| Penjelasan          | Teks      | Bersyarat | Wajib bila Lainnya; maksimal 500.                                       |
| Keputusan moderator | Pilihan   | Ya        | Abaikan atau turunkan.                                                  |
| Alasan keputusan    | Teks      | Bersyarat | Wajib bila diturunkan; 10 sampai 500.                                   |

**Alur kerja**

![gambar](media/image24.png)

*Gambar 22. Alur Laporan pelanggaran dan moderasi*

Komentar ditindak pemegang izin takedown pada modul induknya; komentar artikel oleh pemegang ART-11, komentar kerjasama oleh pemegang BKS-02.

## 21.14 Bantuan dan kerjasama

| **Aspek**    | **Keterangan**                        |
|--------------|---------------------------------------|
| Pelaku       | Operator atau admin                   |
| Izin         | BKS-01 sampai BKS-05                  |
| Data         | contents (type kerjasama)             |
| Terhubung ke | Komentar, laporan, beranda            |
| Bila gagal   | Unggahan gagal: draf tetap tersimpan. |

**Isian**

| **Isian**      | **Jenis**       | **Wajib** | **Aturan dan pesan kesalahan**                  |
|----------------|-----------------|-----------|-------------------------------------------------|
| Judul          | Teks            | Ya        | 5 sampai 150.                                   |
| Jenis          | Pilihan         | Ya        | Butuh bantuan atau ajakan kerjasama.            |
| Uraian         | Editor          | Ya        | 50 sampai 10.000.                               |
| Penyelenggara  | Teks            | Ya        | 2 sampai 100.                                   |
| Kontak         | Email / telepon | Ya        | Format sah; ini kontak publik, bukan data akun. |
| Berlaku sampai | Tanggal         | Tidak     | Tidak boleh melalui.                            |
| Lampiran       | PDF             | Tidak     | Maks. 10 MB.                                    |

**Alur kerja**

![gambar](media/image25.png)

*Gambar 23. Alur Bantuan dan kerjasama*

## 21.15 Event

| **Aspek**    | **Keterangan**                        |
|--------------|---------------------------------------|
| Pelaku       | Operator atau admin                   |
| Izin         | EVT-01 sampai EVT-04                  |
| Data         | contents (type event)                 |
| Terhubung ke | Beranda, laporan kegiatan, SEO        |
| Bila gagal   | Unggahan gagal: draf tetap tersimpan. |

**Isian**

| **Isian**     | **Jenis**       | **Wajib** | **Aturan dan pesan kesalahan**            |
|---------------|-----------------|-----------|-------------------------------------------|
| Nama event    | Teks            | Ya        | 5 sampai 150.                             |
| Deskripsi     | Editor          | Ya        | 50 sampai 10.000.                         |
| Mulai         | Tanggal dan jam | Ya        | Tidak boleh di masa kemudian saat dibuat. |
| Selesai       | Tanggal dan jam | Ya        | Setelah waktu mulai.                      |
| Mode          | Pilihan         | Ya        | Tatap muka, daring, campuran.             |
| Lokasi        | Teks            | Bersyarat | Wajib bila ada tatap muka.                |
| Tautan daring | Alamat https    | Bersyarat | Wajib bila daring.                        |
| Poster        | Gambar          | Tidak     | Maks. 5 MB.                               |

**Alur kerja**

![gambar](media/image26.png)

*Gambar 24. Alur Event*

## 21.16 Laporan kegiatan

| **Aspek**    | **Keterangan**                        |
|--------------|---------------------------------------|
| Pelaku       | Operator atau admin                   |
| Izin         | LAP-01 sampai LAP-04                  |
| Data         | contents (type laporan), attachments  |
| Terhubung ke | Event (opsional), beranda             |
| Bila gagal   | Unggahan gagal: draf tetap tersimpan. |

**Isian**

| **Isian**        | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**    |
|------------------|-----------|-----------|-----------------------------------|
| Judul            | Teks      | Ya        | 5 sampai 150.                     |
| Event terkait    | Pilihan   | Tidak     | Event yang pernah terbit.         |
| Tanggal kegiatan | Tanggal   | Ya        | Tidak di masa depan.              |
| Ringkasan        | Teks      | Ya        | 50 sampai 500.                    |
| Isi laporan      | Editor    | Ya        | 100 sampai 50.000.                |
| Dokumentasi      | Gambar    | Tidak     | Maks. 20 foto, 5 MB per foto.     |
| Lampiran         | PDF       | Tidak     | Maks. 5 berkas, 10 MB per berkas. |

**Alur kerja**

![gambar](media/image27.png)

*Gambar 25. Alur Laporan kegiatan*

## 21.17 Tema dan subtema

| **Aspek**    | **Keterangan**                        |
|--------------|---------------------------------------|
| Pelaku       | Operator berizin atau admin           |
| Izin         | ART-09 (artikel), DSK-06 (diskusi)    |
| Data         | themes                                |
| Terhubung ke | Artikel, diskusi, pencarian           |
| Bila gagal   | Masih digunakan: penghapusan ditolak. |

**Isian**

| **Isian**      | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan** |
|----------------|-----------|-----------|--------------------------------|
| Nama Indonesia | Teks      | Ya        | 2 sampai 50, unik.             |
| Nama Inggris   | Teks      | Ya        | 2 sampai 50.                   |
| Induk          | Pilihan   | Tidak     | Kosong berarti tema.           |
| Berlaku untuk  | Pilihan   | Ya        | Artikel, diskusi, keduanya.    |

**Alur kerja**

![gambar](media/image28.png)

*Gambar 26. Alur Tema dan subtema*

Tema yang berlaku untuk keduanya memerlukan ART-09 dan DSK-06.

## 21.18 Izin dan level operator

| **Aspek**    | **Keterangan**                                                          |
|--------------|-------------------------------------------------------------------------|
| Pelaku       | Admin                                                                   |
| Izin         | Melekat pada admin                                                      |
| Data         | permissions, user_permissions, role_templates                           |
| Terhubung ke | Semua modul, log                                                        |
| Bila gagal   | Dua tab admin menyimpan bersamaan: yang usang ditolak dan dimuat ulang. |

**Isian**

| **Isian**        | **Jenis**  | **Wajib** | **Aturan dan pesan kesalahan**    |
|------------------|------------|-----------|-----------------------------------|
| Cari pengguna    | Teks       | Ya        | Nama pengguna atau email.         |
| Sakelar izin     | Ya / tidak | Bersyarat | Izin terkunci tidak dapat diubah. |
| Nama level       | Teks       | Bersyarat | 3 sampai 40, unik.                |
| Isi level        | Pilih izin | Bersyarat | Hanya dari daftar tetap.          |
| Kode dua langkah | 6 angka    | Ya        | Konfirmasi sebelum menyimpan.     |

**Alur kerja**

![gambar](media/image29.png)

*Gambar 27. Alur Izin dan level operator*

Level operator menyalin izin ke pengguna saat dipasang. Mengubah level tidak otomatis mengubah pengguna lama kecuali admin memilih Terapkan ulang.

## 21.19 Pengaturan tema dan bahasa

| **Aspek**    | **Keterangan**                                    |
|--------------|---------------------------------------------------|
| Pelaku       | Semua orang                                       |
| Izin         | Tidak perlu                                       |
| Data         | settings atau cookie                              |
| Terhubung ke | Seluruh tampilan, email                           |
| Bila gagal   | Gagal simpan ke akun: tetap berlaku di perangkat. |

**Isian**

| **Isian**          | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**                                                          |
|--------------------|-----------|-----------|-----------------------------------------------------------------------------------------|
| Tema tampilan      | Pilihan   | Ya        | Malam Mimpi (bawaan), Terang, Gelap, Sepia, Biru Laut, Kontras Tinggi, Ikuti perangkat. |
| Bahasa             | Pilihan   | Ya        | Indonesia atau English.                                                                 |
| Ukuran teks bacaan | Pilihan   | Tidak     | Kecil, sedang, besar.                                                                   |

**Alur kerja**

![gambar](media/image30.png)

*Gambar 28. Alur Pengaturan tema dan bahasa*

## 21.20 Pencarian

| **Aspek**    | **Keterangan**                            |
|--------------|-------------------------------------------|
| Pelaku       | Semua orang                               |
| Izin         | Mengikuti hak baca                        |
| Data         | Indeks konten terbit                      |
| Terhubung ke | Artikel, karya, diskusi, voting, kegiatan |
| Bila gagal   | Tidak ada hasil: tampilkan saran tema.    |

**Isian**

| **Isian**  | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan** |
|------------|-----------|-----------|--------------------------------|
| Kata kunci | Teks      | Ya        | 2 sampai 100.                  |
| Jenis      | Pilihan   | Tidak     | Semua atau satu modul.         |
| Tema       | Pilihan   | Tidak     | Saring tema.                   |
| Urutan     | Pilihan   | Tidak     | Relevan atau terbaru.          |

**Alur kerja**

![gambar](media/image31.png)

*Gambar 29. Alur Pencarian*

## 21.21 Log aktivitas

| **Aspek**    | **Keterangan**                                     |
|--------------|----------------------------------------------------|
| Pelaku       | Sistem menulis; admin membaca                      |
| Izin         | Melekat pada admin                                 |
| Data         | audit_logs                                         |
| Terhubung ke | Semua fitur                                        |
| Bila gagal   | Penulisan log gagal: tindakan sensitif dibatalkan. |

**Isian**

| **Isian**       | **Jenis** | **Wajib** | **Aturan dan pesan kesalahan**         |
|-----------------|-----------|-----------|----------------------------------------|
| Rentang tanggal | Tanggal   | Tidak     | Maks. 12 bulan.                        |
| Pelaku          | Teks      | Tidak     | Nama pengguna.                         |
| Jenis tindakan  | Pilihan   | Tidak     | Akun, izin, konten, interaksi, sistem. |
| Hasil           | Pilihan   | Tidak     | Berhasil atau ditolak.                 |

**Alur kerja**

![gambar](media/image32.png)

*Gambar 30. Alur Log aktivitas*

## 21.22 Pemberitahuan email

| **Pemicu**                     | **Penerima** | **Isi**             |
|--------------------------------|--------------|---------------------|
| Daftar / ganti email           | Pemilik      | Tautan verifikasi   |
| Pendaftar di bawah 18          | Wali         | Tautan persetujuan  |
| Lupa sandi                     | Pemilik      | Tautan reset        |
| Konten diajukan                | Peninjau     | Judul dan tautan    |
| Disetujui, ditolak, diturunkan | Pemilik      | Status dan alasan   |
| Masuk dari perangkat baru      | Pemilik      | Waktu dan perangkat |
| Akun dihapus                   | Pemilik      | Konfirmasi          |

# 22. Diagram Alur Sistem

## 22.1 Arsitektur

![gambar](media/image33.png)

*Gambar 31. Arsitektur sistem*

## 22.2 Pemeriksaan setiap permintaan

![gambar](media/image34.png)

*Gambar 32. Gerbang keamanan di server*

## 22.3 Urutan masuk akun

![gambar](media/image35.png)

*Gambar 33. Urutan masuk*

## 22.4 Draf end-to-end sampai terbit

![gambar](media/image36.png)

*Gambar 34. Perjalanan naskah*

## 22.5 Admin membuka peta anggota

![gambar](media/image37.png)

*Gambar 35. Urutan peta anggota*

## 22.6 Status konten, akun, keanggotaan, dan voting

![gambar](media/image38.png)

*Gambar 36. Status konten*

![gambar](media/image39.png)

*Gambar 37. Status akun*

![gambar](media/image40.png)

*Gambar 38. Status keanggotaan dan voting*

