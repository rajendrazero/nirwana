<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Laporan kegiatan - NIRWANA' })
const api = useApi()
const form = reactive({ title: '', eventId: '', activityDate: '', summary: '', body: '' })
const message = ref('')
async function submit() {
  const response = await api<{ id: number }>('/api/reports', {
    method: 'POST',
    body: {
      title: form.title,
      eventId: form.eventId ? Number(form.eventId) : undefined,
      activityDate: new Date(form.activityDate).toISOString(),
      summary: form.summary,
      body: form.body
    }
  })
  message.value = response.ok ? 'Draf laporan tersimpan.' : response.error.message
}
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Buat laporan kegiatan</h1>
    <label>Judul<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Event terkait (ID)<input v-model="form.eventId" type="number" min="1"></label>
    <label>Tanggal kegiatan<input v-model="form.activityDate" type="datetime-local" required></label>
    <label>Ringkasan<textarea v-model="form.summary" minlength="50" maxlength="500" required /></label>
    <label>Isi laporan<textarea v-model="form.body" minlength="100" maxlength="50000" required /></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Simpan draf</button>
  </form>
</template>
