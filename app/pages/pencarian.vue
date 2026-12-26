<script setup lang="ts">
useSeoMeta({ title: 'Pencarian - NIRWANA', description: 'Cari artikel, karya, diskusi, dan konten NIRWANA.' })

interface SearchItem {
  id: number
  kind: string
  title: string
  summary: string
  author: string
  publishedAt: string
}

const route = useRoute()
const q = ref(typeof route.query.q === 'string' ? route.query.q : '')
const kind = ref(typeof route.query.kind === 'string' ? route.query.kind : '')
const searching = ref(false)
const items = ref<SearchItem[]>([])
const message = ref('')

async function search() {
  searching.value = true
  message.value = ''
  const response = await $fetch<{ ok: boolean; data: SearchItem[]; error?: { message: string } }>('/api/search', {
    query: { q: q.value, kind: kind.value || undefined },
    ignoreResponseError: true
  })
  searching.value = false
  if (response.ok) items.value = response.data
  else message.value = response.error?.message || 'Pencarian gagal.'
}

watch(() => route.query.q, (value) => {
  if (typeof value === 'string') {
    q.value = value
  }
})

if (q.value) await search()
</script>

<template>
  <section>
    <h1>Pencarian</h1>
    <form class="stack" @submit.prevent="search">
      <label>Kata kunci<input v-model="q" minlength="2" maxlength="100" required></label>
      <label>Jenis
        <select v-model="kind">
          <option value="">Semua</option>
          <option value="article">Artikel</option>
          <option value="literary">Seni tulis</option>
          <option value="discussion">Diskusi</option>
          <option value="event">Event</option>
          <option value="collaboration">Kerja sama</option>
          <option value="report">Laporan</option>
        </select>
      </label>
      <button type="submit" :disabled="searching">{{ searching ? 'Mencari...' : 'Cari' }}</button>
    </form>

    <p v-if="message" role="alert">{{ message }}</p>
    <p v-else-if="q && items.length === 0">Tidak ada hasil.</p>
    <article v-for="item in items" :key="item.id">
      <h2><NuxtLink :to="`/konten/${item.id}`">{{ item.title }}</NuxtLink></h2>
      <p>{{ item.summary }}</p>
      <small>{{ item.author }}</small>
    </article>
  </section>
</template>
