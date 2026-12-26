Antarmuka, tema, warna, huruf, gerak

Daftar isi:
- 7. Rancangan Tampilan Antarmuka
- 8. Arahan Desain
- Tampilan minimalis dan responsif
- 11. Pengaturan Sistem
- Tema
- Bahasa
- 25. Sistem Desain dan Arah Seni
- Konsep: Langit yang Menulis
- Jenis huruf baku
- Tiga warna dasar
- Variabel warna
- Variabel tata letak dan gerak

# 7. Rancangan Tampilan Antarmuka

![gambar](media/image1.png)

*Gambar 1. Beranda (komputer)*

![gambar](media/image2.png)

*Gambar 2. Halaman tulis artikel*

![gambar](media/image3.png)

*Gambar 3. Panel admin: pengaturan izin*

![gambar](media/image4.png)

*Gambar 4. Tampilan ponsel*

![gambar](media/image5.png)

*Gambar 5. Halaman pengaturan tema, bahasa, dan akun*

![gambar](media/image6.png)

*Gambar 6. Pengisian alamat anggota tetap (sketsa)*

# 8. Arahan Desain

| **Unsur**                | **Ketentuan**                                                                                                                                                                            |
|--------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| Biru malam (tema bawaan) | Latar \#0B1437, permukaan \#16215A, biru mimpi \#3B4CCA                                                                                                                                  |
| Kuning jingga bintang    | \#FFB03A untuk tombol utama (teks biru malam) dan sorotan                                                                                                                                |
| Teks                     | Putih bintang \#F5F4FF, teks redup \#B8BEEA                                                                                                                                              |
| Huruf                    | Fraunces (judul), Inter (antarmuka), Source Serif 4 (bacaan). Rincian di Bab 25.                                                                                                         |
| Ikon                     | SVG, tanpa emoji.                                                                                                                                                                        |
| Kenyamanan               | Kontras cukup, ukuran teks bacaan dapat diatur, navigasi dengan keyboard.                                                                                                                |
| Suasana                  | Langit malam: bintang kecil yang berkelip halus dan bulan sabit, hanya di beranda dan bagian kepala halaman. Area baca tetap polos. Animasi mati bila perangkat meminta gerak dikurangi. |

## Tampilan minimalis dan responsif

- Satu warna utama dan satu aksen per tema, ruang kosong lega, tanpa hiasan berlebihan.

- Satu tombol utama per layar.

- Ponsel (di bawah 640 px): satu kolom, navigasi bawah, tombol minimal 44 px. Tablet (640 sampai 1023 px): dua kolom. Komputer (1024 px ke atas): tata letak penuh.

- Semua fitur, termasuk panel admin, wajib dapat digunakan di ponsel; tabel berubah menjadi kartu.

# 11. Pengaturan Sistem

## Tema

| **Tema**             | **Karakter**                                    |
|----------------------|-------------------------------------------------|
| Malam Mimpi (bawaan) | Biru malam penuh bintang, aksen kuning jingga   |
| Terang               | Putih kebiruan, aksen biru malam dan jingga tua |
| Gelap                | Latar gelap, nyaman di malam hari               |
| Sepia                | Seperti kertas, untuk membaca lama              |
| Biru Laut            | Biru muda yang tenang                           |
| Kontras Tinggi       | Hitam dan kuning, untuk keterbacaan             |
| Ikuti perangkat      | Otomatis terang atau gelap                      |

## Bahasa

- Hanya Indonesia (default) dan Inggris.

- Berlaku untuk menu, tombol, pesan kesalahan, dan email sistem. Tulisan pengguna tidak diterjemahkan otomatis.

- Pilihan tema dan bahasa disimpan di akun; untuk pengunjung disimpan di perangkat.

# 25. Sistem Desain dan Arah Seni

## Konsep: Langit yang Menulis

Setiap tulisan adalah sebuah bintang. Karya seorang penulis, bila dihubungkan, membentuk rasi miliknya sendiri. Seni di NIRWANA hadir sebagai rupa, huruf, gerak, ruang, dan kata, tanpa mengganggu kegiatan membaca.

![gambar](media/image41.png)

*Gambar 39. Visual kunci asli: rasi pena di bawah bulan sabit*

| **Seni**      | **Wujud di NIRWANA**                                                                                                           |
|---------------|--------------------------------------------------------------------------------------------------------------------------------|
| Rupa          | Ilustrasi SVG orisinal bertema langit; sampul otomatis berupa rasi unik tiap karya tanpa gambar                                |
| Huruf         | Judul Fraunces, bacaan lapang 18 px, baris 60 sampai 75 karakter                                                               |
| Gerak         | Bintang berkelip halus, garis rasi tergambar sekali; mati bila gerak dikurangi                                                 |
| Ruang         | Komposisi lega, satu titik perhatian per layar                                                                                 |
| Kata          | Bahasa antarmuka hangat dan jelas, termasuk pada halaman kosong dan galat                                                      |
| Penanda modul | Artikel: bintang. Seni tulis: nebula. Diskusi: rasi. Voting: fase bulan. Event: komet. Kerjasama: orbit. Laporan: jejak cahaya |

## Jenis huruf baku

| **Peran** | **Huruf dan cadangan**         | **Ukuran dan tebal**                    |
|-----------|--------------------------------|-----------------------------------------|
| Judul     | Fraunces, Georgia, serif       | H1 40/48, H2 30/38, H3 24/32; tebal 600 |
| Antarmuka | Inter, system-ui, sans-serif   | 16/24; kecil 14/20; tebal 400 dan 600   |
| Bacaan    | Source Serif 4, Georgia, serif | 18/30; dapat 16 atau 20                 |
| Kode      | ui-monospace, monospace        | 14/22                                   |

Ketiga huruf berlisensi terbuka (OFL), disimpan sendiri dalam WOFF2 dengan font-display: swap. Di ponsel H1 menjadi 30/38.

## Tiga warna dasar

| **Nama**       | **Kode** | **Peran**                                                           |
|----------------|----------|---------------------------------------------------------------------|
| Biru Malam     | \#0B1437 | Latar dan identitas, sekitar 60%                                    |
| Biru Mimpi     | \#3B4CCA | Bidang pendukung dan hiasan, sekitar 30%; bukan teks di latar malam |
| Jingga Bintang | \#FFB03A | Aksi utama dan sorotan, sekitar 10%                                 |

## Variabel warna

| **Variabel**           | **Malam Mimpi** | **Terang** | **Gelap** |
|------------------------|-----------------|------------|-----------|
| --color-bg             | \#0B1437        | \#F7F7FE   | \#121317  |
| --color-surface        | \#16215A        | \#FFFFFF   | \#1B1D23  |
| --color-surface-raised | \#1F2C70        | \#FFFFFF   | \#252830  |
| --color-text           | \#F5F4FF        | \#0B1437   | \#F2F2F5  |
| --color-text-muted     | \#B8BEEA        | \#4A5280   | \#B4B7C2  |
| --color-primary        | \#FFB03A        | \#1E2A78   | \#FFB03A  |
| --color-on-primary     | \#0B1437        | \#FFFFFF   | \#121317  |
| --color-link           | \#A9B8FF        | \#2F3FB0   | \#A9B8FF  |
| --color-border         | \#7480C8        | \#737AA8   | \#747987  |
| --color-focus          | \#FFD27A        | \#9A5200   | \#FFD27A  |
| --color-success        | \#6EE7A8        | \#146C43   | \#6EE7A8  |
| --color-warning        | \#FFD166        | \#855300   | \#FFD166  |
| --color-danger         | \#FF9A9A        | \#B3261E   | \#FF9A9A  |

| **Variabel**           | **Sepia** | **Biru Laut** | **Kontras Tinggi** |
|------------------------|-----------|---------------|--------------------|
| --color-bg             | \#F4ECD8  | \#EAF4FB      | \#000000           |
| --color-surface        | \#FBF5E6  | \#FFFFFF      | \#000000           |
| --color-surface-raised | \#FFFAEE  | \#FFFFFF      | \#141414           |
| --color-text           | \#33261A  | \#0A2A43      | \#FFFFFF           |
| --color-text-muted     | \#645340  | \#40607A      | \#FFFFFF           |
| --color-primary        | \#7A4200  | \#0F5C8C      | \#FFE100           |
| --color-on-primary     | \#FFFFFF  | \#FFFFFF      | \#000000           |
| --color-link           | \#1F4A8A  | \#0B5F99      | \#8FD3FF           |
| --color-border         | \#857255  | \#5F839E      | \#FFFFFF           |
| --color-focus          | \#7A4200  | \#8A4B00      | \#FFE100           |
| --color-success        | \#1F6B3A  | \#146C43      | \#5CFF9D           |
| --color-warning        | \#7A4F00  | \#855300      | \#FFE100           |
| --color-danger         | \#A3231A  | \#B3261E      | \#FF8080           |

Fungsi variabel: --color-bg untuk latar halaman; --color-surface untuk kartu; --color-surface-raised untuk menu dan dialog; --color-text untuk teks utama; --color-text-muted untuk teks sekunder; --color-primary untuk tombol utama; --color-on-primary untuk teks di tombol; --color-link untuk tautan; --color-border untuk garis isian dan batas; --color-focus untuk cincin fokus; --color-success untuk berhasil; --color-warning untuk peringatan; --color-danger untuk galat dan hapus.

Rasio kontras sudah dihitung untuk semua tema: teks, tautan, dan warna status minimal 4,5:1 pada latar dan kartu; garis dan fokus minimal 3:1. Warna tidak pernah menjadi satu-satunya penanda.

| **Tema**       | **Teks / latar** | **Teks redup / kartu** | **Teks / tombol** |
|----------------|------------------|------------------------|-------------------|
| Malam Mimpi    | 16.5 : 1         | 8.3 : 1                | 9.9 : 1           |
| Terang         | 16.8 : 1         | 7.5 : 1                | 12.7 : 1          |
| Gelap          | 16.6 : 1         | 8.4 : 1                | 10.2 : 1          |
| Sepia          | 12.4 : 1         | 6.8 : 1                | 8.1 : 1           |
| Biru Laut      | 13.2 : 1         | 6.6 : 1                | 7.2 : 1           |
| Kontras Tinggi | 21.0 : 1         | 21.0 : 1               | 16.0 : 1          |

## Variabel tata letak dan gerak

| **Variabel**               | **Nilai**                              |
|----------------------------|----------------------------------------|
| --space-1 sampai --space-8 | 4, 8, 12, 16, 24, 32, 48, 64 px        |
| --radius-s, -m, -l         | 6, 10, 16 px                           |
| --shadow-1, -2             | Tipis untuk kartu, sedang untuk dialog |
| --duration-fast, -base     | 120 ms, 220 ms                         |
| --breakpoint-md, -lg       | 640 px, 1024 px                        |
| --content-width            | 1200 px; kolom bacaan 70ch             |

