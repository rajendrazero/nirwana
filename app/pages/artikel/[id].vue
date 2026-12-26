<script setup lang="ts">
interface ArticleDetail {
  id: number
  title: string
  summary: string
  body: string
  author: string
  publishedAt: string
}

const route = useRoute()
const { data } = await useFetch<{ ok: boolean; data: ArticleDetail }>(`/api/contents/${route.params.id}`, {
  headers: useRequestHeaders(['accept-language'])
})

const article = computed(() => data.value?.ok ? data.value.data : null)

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

    <ContentComments :content-id="article.id" kind="article" />
  </article>
  <p v-else>Artikel tidak ditemukan.</p>
</template>
