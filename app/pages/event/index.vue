<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Event - NIRWANA' })
const api = useApi()
const form = reactive({ title: '', description: '', startsAt: '', endsAt: '', mode: 'tatap_muka', location: '', onlineUrl: '' })
const message = ref('')
async function submit() {
  const response = await api<{ id: number }>('/api/events', {
    method: 'POST',
    body: {
      title: form.title,
      description: form.description,
      startsAt: new Date(form.startsAt).toISOString(),
      endsAt: new Date(form.endsAt).toISOString(),
      mode: form.mode,
      location: form.location || undefined,
      onlineUrl: form.onlineUrl || undefined
    }
  })
  message.value = response.ok ? 'Draf event tersimpan.' : response.error.message
}
</script>
<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Buat event</h1>
    <label>Nama event<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Deskripsi<textarea v-model="form.description" minlength="50" maxlength="10000" required /></label>
    <label>Mulai<input v-model="form.startsAt" type="datetime-local" required></label>
    <label>Selesai<input v-model="form.endsAt" type="datetime-local" required></label>
    <label>Mode<select v-model="form.mode"><option value="tatap_muka">Tatap muka</option><option value="daring">Daring</option><option value="campuran">Campuran</option></select></label>
    <label>Lokasi<input v-model="form.location" maxlength="200"></label>
    <label>Tautan daring<input v-model="form.onlineUrl" type="url" placeholder="https://"></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Simpan draf</button>
  </form>
</template>
