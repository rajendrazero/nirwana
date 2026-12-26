<script setup lang="ts">
useSeoMeta({ title: 'Verifikasi email - NIRWANA', robots: 'noindex, nofollow' })
const route = useRoute()
const api = useApi()
const message = ref('Memverifikasi alamat email...')
const success = ref(false)

onMounted(async () => {
  const response = await api<{ status: string }>('/api/auth/verify-email', {
    method: 'POST',
    body: { token: String(route.query.token || '') }
  })
  success.value = response.ok
  message.value = response.ok
    ? response.data.status === 'active'
      ? 'Email terverifikasi. Akun Anda sudah aktif.'
      : 'Email terverifikasi. Akun menunggu persetujuan wali.'
    : response.error.message
})
</script>

<template>
  <section class="stack">
    <h1>Verifikasi email</h1>
    <p :role="success ? 'status' : 'alert'">{{ message }}</p>
    <NuxtLink v-if="success" to="/masuk">Masuk</NuxtLink>
  </section>
</template>
