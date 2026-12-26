<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Tinjau artikel - NIRWANA' })

interface PendingArticle {
  id: number
  revisionNo: number
  title: string
  summary: string
  author: string
  submittedAt: string
}

const api = useApi()
const pendingResponse = await api<PendingArticle[]>('/api/contents/pending')
const pending = ref<PendingArticle[]>(pendingResponse.ok ? pendingResponse.data : [])
const reason = ref<Record<number, string>>({})
const message = ref('')

async function review(article: PendingArticle, approved: boolean) {
  message.value = ''
  const response = await api<{ state: string }>(`/api/contents/${article.id}/review`, {
    method: 'POST',
    body: {
      revisionNo: article.revisionNo,
      approved,
      reason: approved ? undefined : reason.value[article.id]
    }
  })

  if (response.ok) {
    pending.value = pending.value.filter((item) => item.id !== article.id)
  } else {
    message.value = response.error.message
  }
}
</script>

<template>
  <section>
    <h1>Tinjau artikel</h1>
    <p v-if="pending.length === 0">Tidak ada artikel menunggu tinjauan.</p>

    <article v-for="article in pending" :key="article.id">
      <h2>{{ article.title }}</h2>
      <p>{{ article.summary }}</p>
      <small>{{ article.author }}</small>

      <label>
        Alasan penolakan
        <textarea v-model="reason[article.id]" maxlength="500" />
      </label>

      <button type="button" @click="review(article, true)">Terbitkan</button>
      <button type="button" @click="review(article, false)">Tolak</button>
    </article>

    <p v-if="message" role="alert">{{ message }}</p>
  </section>
</template>
