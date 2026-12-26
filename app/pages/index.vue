<script setup lang="ts">
useSeoMeta({
  title: 'NIRWANA',
  description: 'Ruang membaca, menulis, dan berdiskusi.'
})

interface ArticleItem {
  id: number
  title: string
  summary: string
  author: string
  publishedAt: string
}

const { data } = await useFetch<{ ok: boolean; data: ArticleItem[] }>('/api/contents?kind=article')
const articles = computed(() => data.value?.ok ? data.value.data : [])
</script>

<template>
  <section>
    <h1>Artikel terbaru</h1>
    <p v-if="articles.length === 0">Belum ada artikel terbit.</p>
    <article v-for="article in articles" :key="article.id">
      <NuxtLink :to="`/artikel/${article.id}`">
        <h2>{{ article.title }}</h2>
      </NuxtLink>
      <p>{{ article.summary }}</p>
      <small>{{ article.author }}</small>
    </article>
  </section>
</template>
