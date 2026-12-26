<script setup lang="ts">
interface PublishedContent {
  id: number
  kind: string
  isMine: boolean
  topicId: number | null
  subtopicId: number | null
  title: string
  summary: string
  body: string
  author: string
  publishedAt: string
  startsAt: string | null
  endsAt: string | null
  eventMode: string | null
  location: string | null
  onlineUrl: string | null
  collabType: string | null
  organizer: string | null
  publicContact: string | null
  validUntil: string | null
  activityDate: string | null
  eventId: number | null
  workType: string | null
  contentWarning: string | null
  pollEndsAt: string | null
  pollDescription: string | null
  options: Array<{ optionNo: number; label: string; votes: number }>
  chapters: Array<{ chapterNo: number; title: string; body: string }>
}

const route = useRoute()
const id = computed(() => String(route.params.id))
const { data, pending, error, refresh } = await useFetch<{ ok: boolean; data: PublishedContent }>(
  () => `/api/contents/${id.value}`
)
const content = computed(() => data.value?.ok ? data.value.data : null)
const title = computed(() => content.value ? `${content.value.title} - NIRWANA` : 'Konten - NIRWANA')

useSeoMeta({
  title,
  description: () => content.value?.summary || 'Konten terbit NIRWANA'
})
</script>

<template>
  <article v-if="content" class="stack">
    <p>{{ content.kind }}</p>
    <h1>{{ content.title }}</h1>
    <p>{{ content.summary }}</p>
    <p><small>{{ content.author }} · {{ new Date(content.publishedAt).toLocaleDateString() }}</small></p>

    <section v-if="content.kind === 'event'" class="stack">
      <h2>Informasi event</h2>
      <p v-if="content.startsAt">Mulai: {{ new Date(content.startsAt).toLocaleString() }}</p>
      <p v-if="content.endsAt">Selesai: {{ new Date(content.endsAt).toLocaleString() }}</p>
      <p v-if="content.eventMode">Mode: {{ content.eventMode }}</p>
      <p v-if="content.location">Lokasi: {{ content.location }}</p>
      <a v-if="content.onlineUrl" :href="content.onlineUrl" target="_blank" rel="noopener noreferrer">Buka tautan event</a>
    </section>

    <section v-if="content.kind === 'collaboration'" class="stack">
      <h2>Informasi kerjasama</h2>
      <p v-if="content.collabType">Jenis: {{ content.collabType }}</p>
      <p v-if="content.organizer">Penyelenggara: {{ content.organizer }}</p>
      <p v-if="content.validUntil">Berlaku sampai: {{ new Date(content.validUntil).toLocaleDateString() }}</p>
      <a v-if="content.publicContact?.includes('@')" :href="`mailto:${content.publicContact}`">Hubungi penyelenggara</a>
      <p v-else-if="content.publicContact">Kontak: {{ content.publicContact }}</p>
    </section>

    <section v-if="content.kind === 'report'" class="stack">
      <h2>Laporan kegiatan</h2>
      <p v-if="content.activityDate">Tanggal kegiatan: {{ new Date(content.activityDate).toLocaleDateString() }}</p>
      <NuxtLink v-if="content.eventId" :to="`/konten/${content.eventId}`">Lihat event terkait</NuxtLink>
    </section>

    <p v-if="content.contentWarning" role="note">Peringatan isi: {{ content.contentWarning }}</p>
    <p v-if="content.kind !== 'literary' || content.workType !== 'novel'">{{ content.body }}</p>
    <AbuseReportForm target-type="content" :target-id="content.id" />
    <ContentComments
      v-if="['article', 'discussion', 'poll', 'literary', 'collaboration'].includes(content.kind)"
      :content-id="content.id"
      :kind="content.kind"
    />

    <section v-if="content.chapters.length" class="stack">
      <h2>Bab</h2>
      <article v-for="chapter in content.chapters" :key="chapter.chapterNo">
        <h3>{{ chapter.title }}</h3>
        <p>{{ chapter.body }}</p>
      </article>
    </section>

    <section v-if="content.kind === 'poll'" class="stack">
      <h2>{{ content.pollDescription || 'Pilihan voting' }}</h2>
      <p v-if="content.pollEndsAt">Voting berakhir {{ new Date(content.pollEndsAt).toLocaleString() }}</p>
      <ul>
        <li v-for="option in content.options" :key="option.optionNo">{{ option.label }} — {{ option.votes }} suara</li>
      </ul>
      <NuxtLink :to="`/voting/${content.id}`">Berikan suara</NuxtLink>
    </section>
  </article>

  <section v-else-if="pending" class="stack" aria-live="polite">
    <h1>Memuat konten...</h1>
  </section>

  <section v-else-if="error" class="stack">
    <h1>Konten tidak dapat dimuat</h1>
    <p role="alert">Periksa koneksi lalu coba lagi.</p>
    <button type="button" @click="refresh()">Coba lagi</button>
  </section>

  <section v-else class="stack">
    <h1>Konten tidak ditemukan</h1>
    <NuxtLink to="/">Kembali ke beranda</NuxtLink>
  </section>
</template>
