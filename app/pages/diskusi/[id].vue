<script setup lang="ts">
import type { ApiResponse } from '../../../shared/types/api'

interface Discussion {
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
  status: string
}

interface Topic {
  id: number
  nameId: string
  nameEn: string
  parentId: number | null
}

interface DiscussionStats {
  viewCount: number | string
  replyCount: number
  lastActivity: string
  status: string
}

const route = useRoute()
const { t, locale } = useI18n()
const api = useApi()
const editOpen = ref(false)
const deleting = ref(false)
const busy = ref(false)
const message = ref('')
const successMessage = ref('')
const stats = ref<DiscussionStats | null>(null)
const form = reactive({ title: '', topicId: 0, subtopicId: 0, body: '' })
const { data, pending, error, refresh } = await useFetch<ApiResponse<Discussion>>(
  () => `/api/contents/${route.params.id}`
)
const discussion = computed(() => data.value?.ok && data.value.data.kind === 'discussion' ? data.value.data : null)
const { data: topicResponse } = await useFetch<ApiResponse<Topic[]>>('/api/topics?kind=discussion')
const topics = computed(() => topicResponse.value?.ok ? topicResponse.value.data : [])
const roots = computed(() => topics.value.filter((topic) => topic.parentId === null))
const subtopics = computed(() => topics.value.filter((topic) => topic.parentId === form.topicId))

if (discussion.value?.isMine) {
  const { data: statsData } = await useFetch<ApiResponse<DiscussionStats>>(
    () => `/api/discussions/${discussion.value?.id}/stats`
  )
  stats.value = statsData.value?.ok ? statsData.value.data : null
}

watch(discussion, (value) => {
  if (!value) return
  form.title = value.title
  form.topicId = value.topicId || 0
  form.subtopicId = value.subtopicId || 0
  form.body = value.body
}, { immediate: true })
watch(() => form.topicId, () => { form.subtopicId = 0 })

useSeoMeta({
  title: () => discussion.value ? `${discussion.value.title} - NIRWANA` : `${t('discussion.title')} - NIRWANA`,
  description: () => discussion.value?.summary || t('discussion.title')
})

async function saveDiscussion() {
  if (!discussion.value || busy.value) return
  busy.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api(`/api/discussions/${discussion.value.id}`, {
      method: 'PUT',
      body: {
        title: form.title,
        topicId: Number(form.topicId),
        ...(form.subtopicId ? { subtopicId: Number(form.subtopicId) } : {}),
        body: form.body
      }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    editOpen.value = false
    successMessage.value = t('discussion.saved')
    await refresh()
  } catch (caught) {
    console.error('Unable to update a discussion', caught)
    message.value = t('common.error')
  } finally {
    busy.value = false
  }
}

async function deleteDiscussion() {
  if (!discussion.value || busy.value) return
  if (!deleting.value) {
    deleting.value = true
    return
  }
  busy.value = true
  message.value = ''
  try {
    const response = await api(`/api/discussions/${discussion.value.id}`, { method: 'DELETE' })
    if (!response.ok) {
      message.value = response.error.message
      deleting.value = false
      return
    }
    await navigateTo('/diskusi')
  } catch (caught) {
    console.error('Unable to delete a discussion', caught)
    message.value = t('common.error')
    deleting.value = false
  } finally {
    busy.value = false
  }
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}
</script>

<template>
  <article v-if="discussion" class="stack">
    <h1>{{ discussion.title }}</h1>
    <p>{{ discussion.author }} · {{ formatDate(discussion.publishedAt) }}</p>
    <p>{{ discussion.body }}</p>
    <AbuseReportForm target-type="content" :target-id="discussion.id" />

    <section v-if="discussion.isMine && stats" class="stack">
      <h2>{{ t('discussion.stats.title') }}</h2>
      <p>{{ t('discussion.stats.views') }}: {{ stats.viewCount }}</p>
      <p>{{ t('discussion.stats.replies') }}: {{ stats.replyCount }}</p>
      <p>{{ t('discussion.stats.activity') }}: {{ formatDate(stats.lastActivity) }}</p>
      <p>{{ t('discussion.stats.status') }}: {{ stats.status }}</p>
    </section>

    <section v-if="discussion.isMine" class="stack">
      <button type="button" @click="editOpen = !editOpen">{{ t('discussion.edit') }}</button>
      <form v-if="editOpen" class="stack" @submit.prevent="saveDiscussion">
        <label>{{ t('discussion.titleField') }}<input v-model="form.title" minlength="5" maxlength="150" required></label>
        <label>
          {{ t('discussion.topic') }}
          <select v-model.number="form.topicId" required>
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
        <label>{{ t('discussion.body') }}<textarea v-model="form.body" minlength="20" maxlength="5000" required /></label>
        <button type="submit" :disabled="busy">{{ t('discussion.save') }}</button>
      </form>
      <button type="button" :disabled="busy" @click="deleteDiscussion">
        {{ deleting ? t('discussion.confirmDelete') : t('discussion.delete') }}
      </button>
      <button v-if="deleting" type="button" :disabled="busy" @click="deleting = false">{{ t('comments.cancel') }}</button>
    </section>

    <ContentComments :content-id="discussion.id" kind="discussion" />
    <p v-if="message" role="alert">{{ message }}</p>
    <p v-if="successMessage" role="status">{{ successMessage }}</p>
  </article>
  <section v-else-if="pending" class="stack" aria-live="polite">
    <h1>{{ t('common.loading') }}</h1>
  </section>
  <section v-else-if="error" class="stack">
    <p role="alert">{{ t('discussion.loadError') }}</p>
    <button type="button" @click="refresh()">{{ t('topics.refresh') }}</button>
  </section>
  <section v-else class="stack">
    <p>{{ t('discussion.empty') }}</p>
    <NuxtLink to="/diskusi">{{ t('discussion.title') }}</NuxtLink>
  </section>
</template>
