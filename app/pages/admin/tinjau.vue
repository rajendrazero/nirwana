<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { t, locale } = useI18n()
useSeoMeta({
  title: computed(() => `${t('review.title')} - NIRWANA`),
  robots: 'noindex, nofollow'
})

interface PendingContent {
  id: number | string
  kind: 'article' | 'literary' | 'collaboration' | 'event' | 'report'
  revisionNo: number
  title: string
  summary: string
  author: string
  submittedAt: string
}

interface PendingRevision {
  kind: PendingContent['kind']
  revisionNo: number
  title: string
  summary: string
  body: string
  metadata: Record<string, unknown> | null
  sources: string[]
}

const api = useApi()
const pending = ref<PendingContent[]>([])
const selectedContent = ref<string | null>(null)
const revision = ref<PendingRevision | null>(null)
const reason = ref<Record<number, string>>({})
const message = ref('')
const successMessage = ref('')
const loading = ref(false)
const loadingRevision = ref(false)
const submitting = ref(false)

function contentKey(content: PendingContent) {
  return String(content.id)
}

function kindLabel(kind: PendingContent['kind']) {
  return t(`review.kinds.${kind}`)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

function networkErrorMessage() {
  return import.meta.client && !navigator.onLine ? t('common.offline') : t('common.error')
}

async function loadPending() {
  loading.value = true
  message.value = ''
  try {
    const response = await api<PendingContent[]>('/api/contents/pending')
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    pending.value = response.data
    if (selectedContent.value && !response.data.some((item) => contentKey(item) === selectedContent.value)) {
      selectedContent.value = null
      revision.value = null
    }
  } catch (error) {
    console.error('Unable to load the content review queue', error)
    message.value = networkErrorMessage()
  } finally {
    loading.value = false
  }
}

async function loadRevision(content: PendingContent) {
  selectedContent.value = contentKey(content)
  revision.value = null
  loadingRevision.value = true
  message.value = ''
  try {
    const response = await api<PendingRevision>(
      `/api/contents/${content.id}/review?revisionNo=${content.revisionNo}`
    )
    if (response.ok) revision.value = response.data
    else message.value = response.error.message
  } catch (error) {
    console.error('Unable to load the submitted content revision', error)
    message.value = networkErrorMessage()
  } finally {
    loadingRevision.value = false
  }
}

async function review(content: PendingContent, approved: boolean) {
  if (submitting.value) return
  submitting.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api<{ state: string }>(`/api/contents/${content.id}/review`, {
      method: 'POST',
      body: {
        revisionNo: content.revisionNo,
        approved,
        reason: approved ? undefined : reason.value[Number(content.id)]
      }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }

    pending.value = pending.value.filter((item) => contentKey(item) !== contentKey(content))
    selectedContent.value = null
    revision.value = null
    delete reason.value[Number(content.id)]
    successMessage.value = t('review.decisionSaved')
  } catch (error) {
    console.error('Unable to submit the content review decision', error)
    message.value = networkErrorMessage()
  } finally {
    submitting.value = false
  }
}

await loadPending()
</script>

<template>
  <section class="stack">
    <h1>{{ t('review.title') }}</h1>
    <p v-if="loading" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-else-if="pending.length === 0 && !message">{{ t('review.empty') }}</p>

    <article v-for="content in pending" :key="contentKey(content)" class="stack">
      <h2>{{ content.title }}</h2>
      <p>{{ t('review.kind') }}: {{ kindLabel(content.kind) }}</p>
      <p>{{ t('review.summary') }}: {{ content.summary }}</p>
      <p>{{ t('review.author') }}: {{ content.author }}</p>
      <p>{{ t('review.submitted') }}: {{ formatDate(content.submittedAt) }}</p>

      <button
        type="button"
        :aria-expanded="selectedContent === contentKey(content)"
        @click="selectedContent === contentKey(content) ? selectedContent = null : loadRevision(content)"
      >
        {{ selectedContent === contentKey(content) ? t('review.hideDetails') : t('review.viewDetails') }}
      </button>

      <div v-if="selectedContent === contentKey(content)" class="stack">
        <p v-if="loadingRevision" aria-live="polite">{{ t('common.loading') }}</p>
        <template v-else-if="revision">
          <h3>{{ t('review.revision', { number: revision.revisionNo }) }}</h3>
          <p class="review-body">{{ revision.body }}</p>
          <div v-if="revision.metadata">
            <h4>{{ t('review.metadata') }}</h4>
            <pre>{{ JSON.stringify(revision.metadata, null, 2) }}</pre>
          </div>
          <div v-if="revision.sources.length">
            <h4>{{ t('review.sources') }}</h4>
            <ul>
              <li v-for="source in revision.sources" :key="source">
                <a :href="source" target="_blank" rel="noopener noreferrer">{{ source }}</a>
              </li>
            </ul>
          </div>
        </template>
      </div>

      <label>
        {{ t('review.rejectionReason') }}
        <textarea
          v-model="reason[Number(content.id)]"
          minlength="10"
          maxlength="500"
          :disabled="submitting"
        />
      </label>
      <div>
        <button
          type="button"
          :disabled="submitting || selectedContent !== contentKey(content) || !revision"
          @click="review(content, true)"
        >
          {{ t('review.approve') }}
        </button>
        <button
          type="button"
          :disabled="submitting || selectedContent !== contentKey(content) || !revision || (reason[Number(content.id)] || '').trim().length < 10"
          @click="review(content, false)"
        >
          {{ t('review.reject') }}
        </button>
      </div>
    </article>

    <p v-if="message" role="alert">{{ message }}</p>
    <p v-if="successMessage" role="status">{{ successMessage }}</p>
    <button v-if="!loading" type="button" @click="loadPending">{{ t('moderation.refresh') }}</button>
  </section>
</template>

<style scoped>
.review-body {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
