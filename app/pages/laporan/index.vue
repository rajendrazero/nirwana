<script setup lang="ts">
useSeoMeta({ title: 'Laporan kegiatan - NIRWANA' })
interface ReportItem {
  id: number
  title: string
  summary: string
  eventId: number | null
  activityDate: string
}

const api = useApi()
const { refresh, can } = useAuth()
const reportsResponse = await useFetch<{ ok: boolean; data: ReportItem[] }>('/api/reports')
const reports = computed(() => reportsResponse.data.value?.ok ? reportsResponse.data.value.data : [])
const canCreate = computed(() => can('LAP-01'))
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

onMounted(refresh)
</script>
<template>
  <section class="stack">
    <h1>Laporan kegiatan</h1>
    <p v-if="reportsResponse.pending.value">Memuat laporan...</p>
    <p v-else-if="reportsResponse.error.value" role="alert">Laporan gagal dimuat.</p>
    <p v-else-if="reports.length === 0">Belum ada laporan kegiatan terbit.</p>
    <article v-for="report in reports" :key="report.id">
      <h2><NuxtLink :to="`/konten/${report.id}`">{{ report.title }}</NuxtLink></h2>
      <p>{{ report.summary }}</p>
      <p>{{ new Date(report.activityDate).toLocaleDateString() }}</p>
    </article>
  </section>

  <form v-if="canCreate" class="stack" @submit.prevent="submit">
    <h2>Buat laporan kegiatan</h2>
    <label>Judul<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Event terkait (ID)<input v-model="form.eventId" type="number" min="1"></label>
    <label>Tanggal kegiatan<input v-model="form.activityDate" type="datetime-local" required></label>
    <label>Ringkasan<textarea v-model="form.summary" minlength="50" maxlength="500" required /></label>
    <label>Isi laporan<textarea v-model="form.body" minlength="100" maxlength="50000" required /></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Simpan draf</button>
  </form>
</template>
