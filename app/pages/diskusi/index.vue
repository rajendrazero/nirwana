<script setup lang="ts">
import type { ApiResponse } from '../../../shared/types/api'

interface Topic {
  id: number
  nameId: string
  nameEn: string
  parentId: number | null
}

interface Discussion {
  id: number
  title: string
  summary: string
  author: string
  publishedAt: string
  topicNameId: string
  topicNameEn: string
  subtopicNameId: string | null
  subtopicNameEn: string | null
  viewCount: number | string
  commentCount: number
}

const { t, locale } = useI18n()
useSeoMeta({ title: computed(() => `${t('discussion.title')} - NIRWANA`) })

const page = ref(1)
const topicId = ref('')
const query = computed(() => {
  const search = new URLSearchParams({ page: String(page.value) })
  if (topicId.value) search.set('topicId', topicId.value)
  return `/api/discussions?${search}`
})
const { data, pending, error, refresh } = await useFetch<ApiResponse<Discussion[]>>(query)
const { data: topicResponse } = await useFetch<ApiResponse<Topic[]>>('/api/topics?kind=discussion')
const discussions = computed(() => data.value?.ok ? data.value.data : [])
const topics = computed(() => topicResponse.value?.ok ? topicResponse.value.data : [])

function topicLabel(discussion: Discussion) {
  const root = locale.value === 'en' ? discussion.topicNameEn : discussion.topicNameId
  const child = locale.value === 'en' ? discussion.subtopicNameEn : discussion.subtopicNameId
  return child ? `${root} · ${child}` : root
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(value))
}

watch(topicId, () => { page.value = 1 })
</script>

<template>
  <section class="stack">
    <h1>{{ t('discussion.title') }}</h1>
    <NuxtLink to="/diskusi/tulis">{{ t('discussion.new') }}</NuxtLink>
    <label>
      {{ t('discussion.topic') }}
      <select v-model="topicId">
        <option value="">{{ t('discussion.allTopics') }}</option>
        <option v-for="topic in topics" :key="topic.id" :value="String(topic.id)">
          {{ locale === 'en' ? topic.nameEn : topic.nameId }}
        </option>
      </select>
    </label>

    <p v-if="pending" aria-live="polite">{{ t('common.loading') }}</p>
    <section v-else-if="error" class="stack">
      <p role="alert">{{ t('discussion.loadError') }}</p>
      <button type="button" @click="refresh()">{{ t('topics.refresh') }}</button>
    </section>
    <p v-else-if="discussions.length === 0">{{ t('discussion.empty') }}</p>

    <article v-for="discussion in discussions" :key="discussion.id" class="stack">
      <h2><NuxtLink :to="`/diskusi/${discussion.id}`">{{ discussion.title }}</NuxtLink></h2>
      <p>{{ discussion.summary }}</p>
      <p>{{ topicLabel(discussion) }} · {{ discussion.author }} · {{ formatDate(discussion.publishedAt) }}</p>
      <p>{{ discussion.commentCount }} {{ t('comments.title') }} · {{ discussion.viewCount }} {{ t('discussion.stats.views') }}</p>
    </article>

    <nav class="stack" :aria-label="t('discussion.title')">
      <button type="button" :disabled="page <= 1 || pending" @click="page--">{{ t('common.previous') }}</button>
      <span>{{ page }}</span>
      <button type="button" :disabled="discussions.length < 20 || pending" @click="page++">{{ t('common.next') }}</button>
    </nav>
  </section>
</template>
