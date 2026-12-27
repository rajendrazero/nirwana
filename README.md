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

Sebelum mengerjakan apa pun, gunakan skill nirwana di .claude/skills/nirwana/SKILL.md.

Check out the [deployment documentation](https://nuxt.com/docs/getting-started/deployment) for more information.

Aturan commit selalu pstikan tidak ada kata copilot / ai lainnya, commit wajib dengan conventional commit yang teratur semua, setiap perubahan di commit.