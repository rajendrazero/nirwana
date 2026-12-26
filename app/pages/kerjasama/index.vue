<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Kerjasama - NIRWANA' })
const api = useApi()
const form = reactive({ title: '', collabType: 'bantuan', description: '', organizer: '', publicContact: '', validUntil: '' })
const message = ref('')
async function submit() {
  const response = await api<{ id: number }>('/api/collaboration', {
    method: 'POST',
    body: { ...form, validUntil: form.validUntil ? new Date(form.validUntil).toISOString() : undefined }
  })
  message.value = response.ok ? 'Draf kerjasama tersimpan.' : response.error.message
}
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Bantuan atau kerjasama</h1>
    <label>Judul<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Jenis<select v-model="form.collabType"><option value="bantuan">Bantuan</option><option value="kerjasama">Kerjasama</option></select></label>
    <label>Uraian<textarea v-model="form.description" minlength="50" maxlength="10000" required /></label>
    <label>Penyelenggara<input v-model="form.organizer" minlength="2" maxlength="100" required></label>
    <label>Kontak publik<input v-model="form.publicContact" maxlength="254" required></label>
    <label>Berlaku sampai<input v-model="form.validUntil" type="datetime-local"></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Simpan draf</button>
  </form>
</template>
