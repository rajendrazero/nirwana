<script setup lang="ts">
useSeoMeta({ title: 'Event - NIRWANA' })
interface EventItem {
  id: number
  title: string
  summary: string
  startsAt: string
  endsAt: string
  mode: string
  location: string | null
  onlineUrl: string | null
}

const api = useApi()
const { refresh, can } = useAuth()
const eventsResponse = await useFetch<{ ok: boolean; data: EventItem[] }>('/api/events')
const events = computed(() => eventsResponse.data.value?.ok ? eventsResponse.data.value.data : [])
const canCreate = computed(() => can('EVT-01'))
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

onMounted(refresh)
</script>
<template>
  <section class="stack">
    <h1>Event mendatang</h1>
    <p v-if="eventsResponse.pending.value">Memuat event...</p>
    <p v-else-if="eventsResponse.error.value" role="alert">Event gagal dimuat.</p>
    <p v-else-if="events.length === 0">Belum ada event terbit.</p>
    <article v-for="event in events" :key="event.id">
      <h2><NuxtLink :to="`/konten/${event.id}`">{{ event.title }}</NuxtLink></h2>
      <p>{{ event.summary }}</p>
      <p>{{ new Date(event.startsAt).toLocaleString() }} – {{ new Date(event.endsAt).toLocaleString() }}</p>
      <p>{{ event.mode }}<span v-if="event.location"> · {{ event.location }}</span></p>
    </article>
  </section>

  <form v-if="canCreate" class="stack" @submit.prevent="submit">
    <h2>Buat event</h2>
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
