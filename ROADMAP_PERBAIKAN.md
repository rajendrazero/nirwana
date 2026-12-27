# Roadmap Perbaikan NIRWANA

Backlog ini disusun dari audit kode terhadap spesifikasi final pada `.claude/skills/nirwana/references/`. Urutan mengikuti prioritas rilis; status diperbarui saat pekerjaan dan validasi selesai.

| Prioritas | Pekerjaan | Status |
|---|---|---|
| P0 | Siapkan koneksi PostgreSQL dan verifikasi endpoint daftar publik | Selesai: koneksi database terverifikasi; daftar konten, event, kerjasama, laporan, voting, dan pencarian merespons 200. Smoke test ditambahkan. |
| P0 | Tambahkan uji integrasi PostgreSQL untuk hak akses dan alur publikasi | Uji integrasi moderasi berjalan pada database lokal sementara dan dibersihkan otomatis; pengujian umum hak akses/publikasi masih menunggu cakupan lanjutan. |
| P1 | Implementasikan laporan pelanggaran dan antrean moderasi | Implementasi dan uji integrasi PostgreSQL terisolasi selesai; migrasi aplikasi belum diterapkan ke `NUXT_DATABASE_URL`. |
| P1 | Lengkapi takedown konten dan komentar lintas modul | Implementasi dan uji integrasi PostgreSQL terisolasi selesai; migrasi aplikasi belum diterapkan ke `NUXT_DATABASE_URL`. |
| P1 | Lengkapi panel izin dan level operator | Selesai: sakelar izin terkunci, pencarian pengguna, level operator dengan pasang/lepas dan Terapkan ulang, OTP admin, TOTP wajib operator, audit transaksi, serta konflik perubahan usang. Uji PostgreSQL terisolasi lulus. |
| P1 | Tambahkan antarmuka log aktivitas admin, filter, ekspor, dan peringatan | Selesai: halaman admin dengan filter rentang tanggal maksimal 12 bulan, pelaku, kategori, hasil, paginasi, ekspor CSV (maks. 5.000 per unduhan), dan peringatan 5 login gagal per IP dalam 15 menit. Login/akses ditolak dan aksi akun, izin, konten, interaksi, alamat, ekspor, serta moderasi dicatat dalam rantai hash dan transaksi; data dipangkas sesuai retensi 12/6 bulan. Build, typecheck, 6 tes integrasi PostgreSQL terisolasi, dan smoke test tahap 6 (19/19) lulus. Migrasi hanya dijalankan pada database tes sementara lokal. |
| P1 | Lengkapi alur pengajuan dan review untuk semua jenis konten | Selesai: antrean admin bilingual dengan detail revisi dan metadata untuk artikel, seni tulis, kerjasama, event, dan laporan; validasi pengajuan per jenis; revisi metadata terisolasi sampai disetujui; penolakan dengan alasan dan pengajuan ulang; larangan menyetujui konten sendiri selain admin. Uji integrasi PostgreSQL terisolasi 7/7 mencakup alur tiap jenis, izin, penolakan, metadata tertunda/terbit, serta ringkasan laporan hingga 500 karakter. Build, typecheck, konsistensi migrasi, dan JSON locale lulus. |
| P1 | Implementasikan pengelolaan tema dan subtema | Selesai: CRUD bilingual Indonesia/Inggris berdasarkan ART-09/DSK-06; tema bersama memerlukan kedua izin; nama unik case-insensitive dengan indeks DB; hierarki dibatasi dua tingkat dan cakupan subtema wajib subset cakupan induk; optimistic concurrency; cakupan topik yang digunakan tidak dapat dicabut; hapus tema yang direferensikan konten atau anak ditolak; pembuatan artikel/diskusi memvalidasi tema, subtema, relasi induk, dan cakupan dalam transaksi. Aksi dicatat di audit berantai. Build, typecheck, migrasi, dan 8 tes integrasi PostgreSQL terisolasi lulus. |
| P1 | Lengkapi alur bab novel dan review bab terpisah | Selesai: draf bab pertama, bab baru, revisi atas bab ditolak, pengajuan, antrean/admin review terpisah, alasan penolakan, audit transaksi, dan endpoint pemilik; hanya bab disetujui yang ditampilkan. Persetujuan bab baru/revisi tidak mengganti bab terbit lain; isi bab tidak diduplikasi sebagai isi karya. Izin SEN-01/SEN-02/SEN-06, penolakan self-review, kepemilikan, status takedown, batas panjang, FK komposit, dan indeks antrean diuji. Build, typecheck, migrasi, serta 9 tes integrasi PostgreSQL terisolasi lulus. |
| P1 | Lengkapi diskusi, komentar lintas modul, statistik, dan pembatasan laju | Selesai: daftar, tulis, detail, edit/hapus diskusi berbasis pemilik dan izin; komentar untuk ART-05/DSK-07/VOT-05/SEN-05/BKS-04, edit/hapus milik sendiri, balasan satu tingkat, laporan komentar, takedown, dan penghitung baca/aktivitas. Batas atomik 10 komentar per menit dan 20 konten per hari mengembalikan 429 dengan Retry-After dan amplop API standar. Aksi dicatat di audit berantai. Build, typecheck, pemeriksaan migrasi, 10 tes integrasi PostgreSQL, serta 19 smoke test tahap 6 lulus pada database sementara terisolasi. |
| P1 | Lengkapi pencarian dengan filter tema, urutan, dan saran hasil kosong | Selesai: pencarian teks penuh hanya pada revisi terbit terbaru dari konten terbit; filter tujuh jenis konten dan tema, urutan relevansi/terbaru, serta 20 hasil per halaman dengan navigasi. Hasil kosong menyajikan tema yang dapat dipilih. Validasi Zod menangani kata kunci 2–100 karakter, jenis, tema, urutan, dan halaman; GIN full-text dan indeks tema mendukung kueri pencarian/filter. Build, typecheck, pemeriksaan migrasi, tes integrasi PostgreSQL termasuk SSR, relevansi, visibilitas, filter, validasi, dan pagination lulus. |
| P1 | Implementasikan unggahan aman, pemindaian malware, dan pembersihan metadata | Menunggu |
| P1 | Verifikasi enkripsi draf end-to-end di perangkat dan kunci pemulihan | Menunggu |
| P1 | Selaraskan penghapusan akun dengan ringkasan, ekspor, dan konfirmasi HAPUS/DELETE | Selesai |
| P1 | Audit privasi anggota tetap, akses alamat, pencatatan, dan pencabutan persetujuan | Menunggu |
| P2 | Lengkapi lokalisasi Indonesia dan Inggris untuk UI, validasi, galat, dan email | Menunggu |
| P2 | Uji tema, aksesibilitas, keyboard, kontras, dan layout layar 360 px | Menunggu |
| P2 | Tambahkan halaman profil publik yang hanya memuat data yang boleh dibuka | Menunggu |
| P2 | Lengkapi SEO/GEO, metadata canonical, pratinjau berbagi, dan salin tautan | Menunggu |
| P2 | Verifikasi backup, restore, rotasi, replay penghapusan, dan retensi log | Menunggu |
| P2 | Verifikasi semua pemberitahuan email dan penanganan kegagalan/pengulangan | Menunggu |
| P2 | Lengkapi kesiapan produksi: domain, pengirim email, kebijakan, dan konfigurasi build | Menunggu |
| P2 | Jalankan validasi rilis Tahap 6: hak akses, keamanan, backup, SEO, dan PWA | Menunggu |

## Aturan pengerjaan

- Ikuti spesifikasi final di `.claude/skills/nirwana/references/`; perubahan yang bertentangan harus dikonfirmasi sebelum diterapkan.
- Jangan menjalankan migrasi atau membuat data uji pada database bersama/produksi. Uji mutasi memerlukan database khusus.
- Setiap perubahan harus melewati validasi yang relevan dan di-commit dengan Conventional Commit sesuai `README.md`.
