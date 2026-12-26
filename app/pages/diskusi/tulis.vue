<script setup lang="ts">
import type { ApiResponse } from '../../../shared/types/api'

interface Topic {
  id: number
  nameId: string
  nameEn: string
  parentId: number | null
}

definePageMeta({ middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({ title: computed(() => `${t('discussion.createTitle')} - NIRWANA`) })

const api = useApi()
const form = reactive({ title: '', topicId: 0, subtopicId: 0, body: '' })
const message = ref('')
const createdId = ref<number | null>(null)
const { data: topicResponse, pending, error, refresh } = await useFetch<ApiResponse<Topic[]>>('/api/topics?kind=discussion')
const topics = computed(() => topicResponse.value?.ok ? topicResponse.value.data : [])
const roots = computed(() => topics.value.filter((topic) => topic.parentId === null))
const subtopics = computed(() => topics.value.filter((topic) => topic.parentId === form.topicId))

watch(() => form.topicId, () => { form.subtopicId = 0 })

async function submit() {
  message.value = ''
  createdId.value = null
  const response = await api<{ id: number }>('/api/discussions', {
    method: 'POST',
    body: {
      title: form.title,
      topicId: Number(form.topicId),
      ...(form.subtopicId ? { subtopicId: Number(form.subtopicId) } : {}),
      body: form.body
    }
  })
  message.value = response.ok ? t('discussion.published') : response.error.message
  if (response.ok) createdId.value = response.data.id
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>{{ t('discussion.createTitle') }}</h1>
    <label>{{ t('discussion.titleField') }}<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>
      {{ t('discussion.topic') }}
      <select v-model.number="form.topicId" required>
        <option :value="0" disabled>{{ t('discussion.selectTopic') }}</option>
        <option v-for="topic in roots" :key="topic.id" :value="topic.id">
          {{ locale === 'en' ? topic.nameEn : topic.nameId }}
        </option>
      </select>
    </label>
    <label v-if="subtopics.length">
      {{ t('discussion.subtopic') }}
      <select v-model.number="form.subtopicId">
        <option :value="0">{{ t('topics.root') }}</option>
        <option v-for="topic in subtopics" :key="topic.id" :value="topic.id">
          {{ locale === 'en' ? topic.nameEn : topic.nameId }}
        </option>
      </select>
    </label>
    <p v-if="pending" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-else-if="error" role="alert">{{ t('discussion.loadError') }} <button type="button" @click="refresh()">{{ t('topics.refresh') }}</button></p>
    <p v-else-if="roots.length === 0" role="alert">{{ t('discussion.noTopics') }}</p>
    <label>{{ t('discussion.body') }}<textarea v-model="form.body" minlength="20" maxlength="5000" required /></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit" :disabled="pending || roots.length === 0">{{ t('discussion.publish') }}</button>
    <NuxtLink v-if="createdId" :to="`/diskusi/${createdId}`">{{ t('discussion.viewPublished') }}</NuxtLink>
  </form>
</template>
