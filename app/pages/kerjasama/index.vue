<script setup lang="ts">
useSeoMeta({ title: 'Kerjasama - NIRWANA' })
interface CollaborationItem {
  id: number
  title: string
  summary: string
  collabType: string
  organizer: string
  publicContact: string
  validUntil: string | null
}

const api = useApi()
const { refresh, can } = useAuth()
const collaborationsResponse = await useFetch<{ ok: boolean; data: CollaborationItem[] }>('/api/collaboration')
const collaborations = computed(() => collaborationsResponse.data.value?.ok ? collaborationsResponse.data.value.data : [])
const canCreate = computed(() => can('BKS-01'))
const form = reactive({ title: '', collabType: 'bantuan', description: '', organizer: '', publicContact: '', validUntil: '' })
const message = ref('')
async function submit() {
  const response = await api<{ id: number }>('/api/collaboration', {
    method: 'POST',
    body: { ...form, validUntil: form.validUntil ? new Date(form.validUntil).toISOString() : undefined }
  })
  message.value = response.ok ? 'Draf kerjasama tersimpan.' : response.error.message
}

onMounted(refresh)
</script>
<template>
  <section class="stack">
    <h1>Bantuan dan kerjasama</h1>
    <p v-if="collaborationsResponse.pending.value">Memuat...</p>
    <p v-else-if="collaborationsResponse.error.value" role="alert">Daftar bantuan dan kerjasama gagal dimuat.</p>
    <p v-else-if="collaborations.length === 0">Belum ada ajakan terbit.</p>
    <article v-for="item in collaborations" :key="item.id">
      <h2><NuxtLink :to="`/konten/${item.id}`">{{ item.title }}</NuxtLink></h2>
      <p>{{ item.summary }}</p>
      <p>{{ item.collabType }} · {{ item.organizer }} · {{ item.publicContact }}</p>
      <p v-if="item.validUntil">Berlaku sampai {{ new Date(item.validUntil).toLocaleDateString() }}</p>
    </article>
  </section>

  <form v-if="canCreate" class="stack" @submit.prevent="submit">
    <h2>Buat bantuan atau kerjasama</h2>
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
