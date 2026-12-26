<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Tulis artikel - NIRWANA' })

interface Topic {
  id: number
  nameId: string
  nameEn: string
  parentId: number | null
}

const api = useApi()
const topicsResponse = await api<Topic[]>('/api/topics?kind=article')
const topics = computed(() => topicsResponse.ok ? topicsResponse.data : [])

const form = reactive({
  title: '',
  topicId: 0,
  summary: '',
  body: '',
  sources: ''
})
const busy = ref(false)
const message = ref('')
const draftId = ref<number | null>(null)

async function submit() {
  busy.value = true
  message.value = ''
  const response = await api<{ id: number }>('/api/contents', {
    method: 'POST',
    body: {
      title: form.title,
      topicId: Number(form.topicId),
      summary: form.summary,
      body: form.body,
      sources: form.sources.split('\n').map((url) => url.trim()).filter(Boolean)
    }
  })
  busy.value = false

  if (response.ok) {
    draftId.value = response.data.id
    message.value = 'Draf artikel tersimpan.'
  } else {
    message.value = response.error.message
  }
}
async function submitForReview() {
  if (!draftId.value) return
  busy.value = true
  message.value = ''
  const response = await api<{ revisionNo: number }>(`/api/contents/${draftId.value}/submit`, {
    method: 'POST',
    body: {
      title: form.title,
      summary: form.summary,
      body: form.body,
      sources: form.sources.split('\n').map((url) => url.trim()).filter(Boolean)
    }
  })
  busy.value = false

  if (response.ok) {
    message.value = 'Artikel diajukan untuk ditinjau.'
  } else {
    message.value = response.error.message
  }
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Tulis artikel</h1>

    <label>
      Judul
      <input v-model="form.title" minlength="5" maxlength="150" required>
    </label>

    <label>
      Tema
      <select v-model="form.topicId" required>
        <option :value="0" disabled>Pilih tema</option>
        <option v-for="topic in topics" :key="topic.id" :value="topic.id">
          {{ topic.nameId }}
        </option>
      </select>
    </label>

    <label>
      Ringkasan
      <textarea v-model="form.summary" minlength="50" maxlength="200" required />
    </label>

    <label>
      Isi
      <textarea v-model="form.body" minlength="100" maxlength="50000" required />
    </label>

    <label>
      Sumber rujukan HTTPS (satu per baris)
      <textarea v-model="form.sources" />
    </label>

    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit" :disabled="busy">Simpan draf</button>
    <button type="button" :disabled="busy || !draftId" @click="submitForReview">Ajukan tinjau</button>
  </form>
</template>
