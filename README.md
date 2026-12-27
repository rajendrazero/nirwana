# Nuxt Minimal Starter

Look at the [Nuxt documentation](https://nuxt.com/docs/getting-started/introduction) to learn more.

## Setup

Make sure to install dependencies:

```bash
# npm
npm install

# pnpm
pnpm install

# yarn
yarn install

# bun
bun install
```

## Development Server

Start the development server on `http://localhost:3000`:

```bash
# npm
npm run dev

# pnpm
pnpm dev

# yarn
yarn dev

# bun
bun run dev
```

## Production

Build the application for production:

```bash
# npm
npm run build

# pnpm
pnpm build

# yarn
yarn build

# bun
bun run build
```

Locally preview production build:

```bash
# npm
npm run preview

# pnpm
pnpm preview

# yarn
yarn preview

# bun
bun run preview
```

## Unggahan aman

Endpoint unggahan memerlukan sesi masuk dan menyimpan gambar serta PDF baru di Cloudinary dengan delivery `authenticated`. Isi `NUXT_CLOUDINARY_CLOUD_NAME`, `NUXT_CLOUDINARY_API_KEY`, dan `NUXT_CLOUDINARY_API_SECRET` pada lingkungan server; rahasia tidak boleh diletakkan di `runtimeConfig.public` atau dikirim ke klien. Tanpa konfigurasi Cloudinary, unggahan baru gagal tertutup dan tidak dialihkan ke penyimpanan lokal. Unduhan tetap melewati endpoint NIRWANA yang memeriksa pemilik atau status terbit sebelum mengambil berkas dari Cloudinary.

Unggahan lama yang provider-nya `local` tetap dapat dibaca dan dihapus. Atur `NUXT_UPLOADS_DIRECTORY` ke direktori privat persisten yang berisi berkas-berkas lama sampai semuanya dimigrasikan atau dihapus. Unggahan baru hanya memakai direktori sementara privat lokal untuk pemindaian; tidak perlu berbagi direktori sementara antarinstans.

Unggahan ditolak jika ClamAV `clamscan` tidak tersedia atau pemindai gagal. Pasang ClamAV dan perbarui basis data virus secara rutin pada host, atau atur `NUXT_CLAMSCAN_PATH` ke executable `clamscan` yang dipercaya. Tidak ada fallback yang melewati pemindaian. Gambar JPG, PNG, dan WebP dibatasi 5 MB dan ditulis ulang untuk membuang metadata; PDF dibatasi 10 MB.

## Cadangan dan pemulihan

Cadangan database dibuat dengan `pnpm db:backup-check`. Perintah ini mewajibkan `BACKUP_DATABASE_URL` dan `NUXT_BACKUP_ENCRYPTION_KEY` secara eksplisit; cadangan dienkripsi AES-256-GCM sebelum disimpan di direktori `backups/` (atau `BACKUP_DIRECTORY`). Kunci cadangan harus berupa base64 dari 32 byte acak, disimpan terpisah dari cadangan, dan jangan gunakan `NUXT_DATA_KEY` sebagai penggantinya. File plaintext sementara hanya berada pada direktori sementara privat dan dibersihkan setelah proses. File cadangan valid yang lebih tua dari 30 hari otomatis dirotasi setelah backup baru berhasil dibuat.

Daftar penghapusan akun disimpan pada PostgreSQL terpisah dari database aplikasi. Siapkan database khusus dan jalankan `psql "$NUXT_TOMBSTONE_DATABASE_URL" -v ON_ERROR_STOP=1 -f server/database/tombstone-ledger.sql`. Atur `NUXT_TOMBSTONE_DATABASE_URL` hanya pada server aplikasi dan alat pemulihan, dengan kredensial terpisah serta TLS. Ledger hanya menyimpan UUID samaran, status, dan waktu; jangan masukkan PII. Jangan hapus entri completed: ledger diperlukan untuk mencegah akun muncul kembali dari backup lama. Penghapusan akun gagal tertutup bila ledger tidak dapat diakses.

Penghapusan mencatat tombstone `pending` pada ledger sebelum transaksi penghapusan akun, lalu menandainya `completed` setelah transaksi utama berhasil. Pemulihan menahan advisory lock ledger, menyinkronkan tombstone lokal sumber, menolak tombstone yang masih `pending`, menerapkan semua tombstone `completed` ke target, mengantrekan penghapusan berkas, dan baru kemudian mencatat audit pemulihan. Setelah ledger disiapkan, jalankan `pnpm db:tombstone-reconcile` dengan `NUXT_DATABASE_URL` menunjuk database utama untuk mengimpor daftar penghapusan yang sudah ada dan menyelesaikan operasi tertunda yang dapat diverifikasi. Jika proses terhenti dan menyisakan `pending`, jalankan perintah itu lagi. Entri yang tidak dapat dipastikan tetap `pending` dan perlu peninjauan manual; pemulihan menolak melanjutkan selama status tersebut ada.

Uji pemulihan dengan `pnpm db:restore-check <backup.dump.enc>`. `BACKUP_DATABASE_URL` harus menunjuk database aplikasi terkini (bukan target restore) agar tombstone terbaru dapat disinkronkan; `RESTORE_DATABASE_URL` wajib menunjuk PostgreSQL lokal dan database khusus yang namanya berakhir `_restore_check`, berbeda dari sumber. Skrip memeriksa database kosong dan menolak target yang sudah memiliki tabel, fungsi, tipe, schema tambahan, atau extension selain bawaan; skrip tidak memakai opsi pembersihan objek. Gunakan database uji terpisah yang memang dibuat khusus untuk pemulihan. Dekripsi dan validasi autentikasi dilakukan sebelum `pg_restore`, pemulihan dibungkus satu transaksi, dan replay tombstone diuji pada target terisolasi. Skrip ini belum merupakan prosedur pemulihan produksi.

Jalankan `pnpm test:backup` untuk menguji enkripsi, deteksi perubahan cadangan, rotasi, pembatasan target, rekonsiliasi status ledger, penolakan status unresolved, replay tombstone dan antrean file, audit hash-chain backup/restore berhasil maupun gagal, serta dump/restore PostgreSQL sungguhan pada database lokal sementara. Audit backup dicatat pada database sumber; audit restore berhasil dicatat pada target yang dipulihkan, sedangkan kegagalannya dicatat pada sumber. Karena audit dan data operasional berada di database yang sama, ekspor audit independen tetap prasyarat sebelum layanan produksi.

Sebelum mengerjakan apa pun, gunakan skill nirwana di .claude/skills/nirwana/SKILL.md.

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

Aturan commit selalu pstikan tidak ada kata copilot / ai lainnya, commit wajib dengan conventional commit yang teratur semua, setiap perubahan di commit.