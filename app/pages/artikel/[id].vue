<script setup lang="ts">
interface ArticleDetail {
  id: number
  title: string
  summary: string
  body: string
  author: string
  publishedAt: string
}

interface CommentItem {
  id: number
  body: string
  createdAt: string
  author: string
  parentId: number | null
}

const route = useRoute()
const { data } = await useFetch<{ ok: boolean; data: ArticleDetail }>(`/api/contents/${route.params.id}`, {
  headers: useRequestHeaders(['accept-language'])
})

const article = computed(() => data.value?.ok ? data.value.data : null)

const commentsResponse = await useFetch<{ ok: boolean; data: CommentItem[] }>(
  () => `/api/comments?contentId=${route.params.id}`
)
const comments = computed(() => commentsResponse.data.value?.ok ? commentsResponse.data.value.data : [])

const api = useApi()
const commentBody = ref('')
const commentMessage = ref('')

async function submitComment() {
  commentMessage.value = ''
  const response = await api<{ id: number }>('/api/comments', {
    method: 'POST',
    body: { contentId: Number(route.params.id), body: commentBody.value }
  })

  if (response.ok) {
    commentBody.value = ''
    await commentsResponse.refresh()
  } else {
    commentMessage.value = response.error.message
  }
}

useSeoMeta({
  title: () => article.value ? `${article.value.title} - NIRWANA` : 'Artikel - NIRWANA',
  description: () => article.value?.summary || 'Artikel NIRWANA'
})
</script>

<template>
  <article v-if="article">
    <h1>{{ article.title }}</h1>
    <p>{{ article.summary }}</p>
    <small>{{ article.author }}</small>
    <p>{{ article.body }}</p>

    <section>
      <h2>Komentar</h2>
      <p v-if="comments.length === 0">Belum ada komentar.</p>
      <article v-for="comment in comments" :key="comment.id">
        <strong>{{ comment.author }}</strong>
        <p>{{ comment.body }}</p>
        <AbuseReportForm target-type="comment" :target-id="comment.id" />
      </article>

      <form class="stack" @submit.prevent="submitComment">
        <label>
          Tulis komentar
          <textarea v-model="commentBody" minlength="1" maxlength="2000" required />
        </label>
        <p v-if="commentMessage" role="alert">{{ commentMessage }}</p>
        <button type="submit">Kirim</button>
      </form>
    </section>
  </article>
  <p v-else>Artikel tidak ditemukan.</p>
</template>
