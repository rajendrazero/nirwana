<script setup lang="ts">
const props = defineProps<{ error: { statusCode?: number; statusMessage?: string } }>()

const statusCode = computed(() => props.error.statusCode || 500)
const heading = computed(() => statusCode.value === 404
  ? 'Halaman tidak ditemukan'
  : statusCode.value === 410
    ? 'Konten telah dihapus'
    : 'Terjadi gangguan')

useSeoMeta({
  title: `${statusCode.value} - NIRWANA`,
  robots: 'noindex, nofollow'
})
</script>

<template>
  <main class="container">
    <section class="stack">
      <h1>{{ statusCode }} — {{ heading }}</h1>
      <p>Permintaan tidak dapat ditampilkan. Kembali ke beranda untuk melanjutkan.</p>
      <NuxtLink to="/">Kembali ke beranda</NuxtLink>
    </section>
  </main>
</template>
