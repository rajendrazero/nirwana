<script setup lang="ts">
useSeoMeta({ title: 'Persetujuan wali - NIRWANA', robots: 'noindex, nofollow' })
const route = useRoute()
const api = useApi()
const message = ref('Memproses persetujuan...')
const success = ref(false)

onMounted(async () => {
  const response = await api<{ status: string }>('/api/auth/guardian-consent', {
    method: 'POST',
    body: { token: String(route.query.token || '') }
  })
  success.value = response.ok
  message.value = response.ok
    ? 'Persetujuan wali tercatat. Akun aktif jika alamat email pengguna juga sudah diverifikasi.'
    : response.error.message
})
</script>

<template>
  <section class="stack">
    <h1>Persetujuan wali</h1>
    <p :role="success ? 'status' : 'alert'">{{ message }}</p>
  </section>
</template>
