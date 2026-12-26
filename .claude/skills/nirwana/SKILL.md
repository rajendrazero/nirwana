---
name: nirwana
description: Acuan utama proyek NIRWANA (website komunitas literasi, Nuxt 4). Gunakan untuk SETIAP pekerjaan di repositori ini, termasuk halaman, komponen, API, basis data, izin, autentikasi, enkripsi, tema, bahasa, SEO, PWA, pengujian, dan perbaikan bug, walaupun NIRWANA tidak disebut.
---

# NIRWANA

Website literasi: artikel, seni tulis, diskusi, voting, kerja sama, event, laporan.
Sumber kebenaran adalah spesifikasi final di `references/`. Bila kode dan spesifikasi berbeda, spesifikasi yang berlaku; beri tahu pengguna.

## Alur kerja

1. Tentukan modul dan tahap (Bab 31). Jangan mengerjakan tahap lain tanpa diminta.
2. Baca referensi yang relevan saja (tabel di bawah). Cari dengan nomor bab atau kode izin.
3. Urutan membangun: skema DB, skema Zod di `shared/`, service, endpoint, composable, halaman.
4. Uji terhadap skenario Bab 19, termasuk jalur penolakan (403, 404, 409, 422).
5. Laporkan apa yang sudah diuji dan apa yang belum.

| Perlu tahu tentang | Baca |
|---|---|
| Peran, modul, halaman, alasan fitur | `references/produk.md` |
| Kode izin, status konten, batas isian | `references/izin-status.md` |
| Isian dan alur per fitur | `references/fitur.md` |
| Tampilan, 6 tema, huruf, gerak | `references/desain.md` |
| Enkripsi, hapus akun, log, alamat | `references/keamanan-data.md` |
| Struktur folder, API, amplop respons, SEO | `references/teknis-api.md` |
| 57 tabel dan relasi | `references/basis-data.md` |
| Uji terima, status kode, tahapan | `references/uji-tahapan.md` |
| Kode fondasi yang sudah ada | `references/kode-fondasi.md` |

Gambar ada di `references/media/`, dirujuk dari berkas referensi. Buka gambar terkait sebelum membuat halaman, alur, atau tabel: rancangan antarmuka di `desain.md`, diagram alur di `fitur.md`, ERD di `basis-data.md`.

## Aturan yang tidak boleh dilanggar

- Izin dan kepemilikan diperiksa di server pada setiap permintaan. `can()` di klien hanya untuk tampilan.
- Daftar izin tetap. ART-02, AKN-01, AKN-02 selalu aktif; VOT-02 selalu nonaktif.
- Tidak ada akun, termasuk admin, yang mengubah tulisan orang lain.
- Voting dan suara tidak dapat diubah; pilihan suara tidak masuk log.
- Draf dienkripsi end-to-end di perangkat. Sandi di-hash Argon2id. Alamat AES-256-GCM, hanya admin dan pemilik, setiap pembukaan dicatat.
- Tindakan sensitif dan lognya berada dalam satu transaksi. Jangan mencatat sandi, kunci, atau isi draf.
- Kueri selalu berparameter; semua masukan divalidasi Zod di server.
- Respons: `{ ok, data | error, meta.requestId }` lewat `defineApi`.

## Konvensi

- Nuxt 4: antarmuka di `app/`, server di `server/`, bersama di `shared/`.
- TypeScript. camelCase, PascalCase (tipe, komponen), UPPER_SNAKE_CASE (konstanta), snake_case (kolom).
- Ikon SVG, tanpa emoji. Tanpa CDN luar (kecuali Google Maps di halaman alamat dan peta admin).
- Warna hanya dari variabel CSS. Mobile dulu, 360 px tanpa geser mendatar, sentuh minimal 44 px, WCAG 2.2 AA, gerak mati bila `prefers-reduced-motion`.
- Setiap layar punya keadaan memuat, kosong, gagal, berhasil, luring.
- Teks antarmuka dua bahasa (id bawaan, en).

## Sebelum menulis kode pertama

Pengguna memasang Nuxt sendiri. Baca `package.json`, `nuxt.config.ts`, dan isi `app/` serta `server/` dulu. Lanjutkan yang sudah ada; jangan membuat proyek baru atau menimpa berkas tanpa bertanya.

- Pasang dependensi hanya saat tahapnya membutuhkan: `pg`, `zod`, `@node-rs/argon2` (server); `@nuxtjs/i18n`, `@nuxtjs/color-mode`, `@nuxtjs/seo`, `nuxt-security`.
- Variabel lingkungan: `NUXT_DATABASE_URL`, `NUXT_DATA_KEY` (32 byte, base64), `NUXT_PUBLIC_SITE_URL`, `NUXT_PUBLIC_MAPS_KEY`, `ADMIN_EMAIL`. Rahasia tidak masuk `runtimeConfig.public` atau repositori.
- `schema.sql`, `seed.sql`, dan `package.json` fondasi tidak ada di spesifikasi. Minta `NIRWANA_fondasi_kode.zip`; bila tidak tersedia, susun skema dari `basis-data.md` dan katakan bahwa itu susunan ulang.
- `kode-fondasi.md` adalah titik awal tahap 1 sampai 3, bukan aplikasi lengkap (lihat Bab 30).

## Jebakan yang sering terjadi

- `tokens.css` memakai `[data-theme='terang']`, sedangkan `@nuxtjs/color-mode` bawaannya memakai class. Setel `colorMode: { dataValue: 'theme' }` dan jadikan Malam Mimpi bawaan.
- Fondasi hanya punya 2 dari 6 tema; ambil nilai empat lainnya dari `desain.md`.
- Admin dan operator wajib dua langkah. Jalur operator belum ditulis di fondasi.
- Artikel terbit yang direvisi tetap tayang versi lamanya sampai revisi disetujui.
- Penerbit tidak boleh menyetujui tulisan sendiri, kecuali admin.
- Pengunjung yang membuka draf mendapat 404, bukan 403.

## Ketidaksesuaian yang diketahui (konfirmasi sebelum menerapkan)

- Bab 21.15: waktu mulai event "tidak boleh di masa kemudian". Kemungkinan maksudnya tidak boleh di masa lampau.
- Bab 17: 5 percobaan masuk **gagal** ditunda, tetapi `login()` menghitung semua percobaan termasuk yang berhasil.
- Bab 21.2 dan kode memakai pesan galat masuk yang berbeda.
