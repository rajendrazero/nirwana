<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { t } = useI18n()
useSeoMeta({ title: computed(() => `${t('literary.manageTitle')} - NIRWANA`), robots: 'noindex, nofollow' })

interface Chapter {
  chapterNo: number
  revisionNo: number
  title: string
  body: string
  state: 'draft' | 'waiting' | 'published' | 'rejected'
  hasPublished: boolean
  reviewReason: string | null
}

interface NovelWork {
  id: number
  kind: string
  workType: string | null
  status: string
  title: string
  summary: string
  contentWarning: string | null
  chapters: Chapter[]
}

const route = useRoute()
const api = useApi()
const work = ref<NovelWork | null>(null)
const loading = ref(true)
const saving = ref(false)
const message = ref('')
const successMessage = ref('')
const newChapter = reactive({ title: '', body: '' })
const chapterDrafts = reactive<Record<number, { title: string; body: string }>>({})

function draftFor(chapter: Chapter) {
  const draft = chapterDrafts[chapter.chapterNo]
  if (draft) return draft
  const initialDraft = { title: chapter.title, body: chapter.body }
  chapterDrafts[chapter.chapterNo] = initialDraft
  return initialDraft
}

async function loadWork() {
  loading.value = true
  message.value = ''
  try {
    const response = await api<NovelWork>(`/api/contents/${route.params.id}/mine`)
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    if (response.data.kind !== 'literary' || response.data.workType !== 'novel') {
      message.value = t('literary.notNovel')
      work.value = null
      return
    }
    work.value = response.data
    for (const chapter of response.data.chapters) {
      chapterDrafts[chapter.chapterNo] = { title: chapter.title, body: chapter.body }
    }
  } catch (error) {
    console.error('Unable to load the novel and its chapters', error)
    message.value = import.meta.client && !navigator.onLine
      ? t('literary.offline')
      : t('literary.loadError')
  } finally {
    loading.value = false
  }
}

async function createChapter() {
  if (!work.value || saving.value) return
  saving.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api<{ chapterNo: number }>(`/api/contents/${work.value.id}/chapters`, {
      method: 'POST',
      body: { ...newChapter }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    newChapter.title = ''
    newChapter.body = ''
    successMessage.value = t('literary.chapterSaved')
    await loadWork()
  } catch (error) {
    console.error('Unable to create a novel chapter', error)
    message.value = t('literary.saveError')
  } finally {
    saving.value = false
  }
}

async function updateChapter(chapter: Chapter) {
  if (!work.value || saving.value) return
  saving.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api(`/api/contents/${work.value.id}/chapters/${chapter.chapterNo}`, {
      method: 'PUT',
      body: chapterDrafts[chapter.chapterNo]
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    successMessage.value = t('literary.revisionSaved')
    await loadWork()
  } catch (error) {
    console.error('Unable to save the novel chapter revision', error)
    message.value = t('literary.revisionError')
  } finally {
    saving.value = false
  }
}

async function submitChapter(chapter: Chapter) {
  if (!work.value || saving.value) return
  saving.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api(`/api/contents/${work.value.id}/chapters/${chapter.chapterNo}/submit`, {
      method: 'POST'
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    successMessage.value = t('literary.chapterSubmitted')
    await loadWork()
  } catch (error) {
    console.error('Unable to submit the novel chapter', error)
    message.value = t('literary.submitChapterError')
  } finally {
    saving.value = false
  }
}

async function submitWork() {
  if (!work.value || saving.value) return
  saving.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await api(`/api/contents/${work.value.id}/submit`, {
      method: 'POST',
      body: {
        workType: 'novel',
        title: work.value.title,
        synopsis: work.value.summary,
        contentWarning: work.value.contentWarning || undefined
      }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    successMessage.value = t('literary.workSubmitted')
    await loadWork()
  } catch (error) {
    console.error('Unable to submit the novel for review', error)
    message.value = t('literary.submitWorkError')
  } finally {
    saving.value = false
  }
}

await loadWork()
</script>

<template>
  <section class="stack">
    <h1>{{ t('literary.manageTitle') }}</h1>
    <p v-if="loading" aria-live="polite">{{ t('literary.loadingWork') }}</p>
    <template v-else-if="work">
      <h2>{{ work.title }}</h2>
      <p>{{ t('literary.workStatus') }}: {{ t(`literary.statuses.${work.status}`) }}</p>
      <p v-if="work.status === 'draft' || work.status === 'rejected'">
        <button type="button" :disabled="saving" @click="submitWork">{{ t('literary.submitWork') }}</button>
      </p>

      <section class="stack">
        <h2>{{ t('literary.chapters') }}</h2>
        <p v-if="work.chapters.length === 0">{{ t('literary.noChapters') }}</p>
        <article v-for="chapter in work.chapters" :key="chapter.chapterNo" class="stack">
          <h3>{{ t('literary.chapterNumber', { number: chapter.chapterNo, title: chapter.title }) }}</h3>
          <p>{{ t('literary.status') }}: {{ t(`literary.statuses.${chapter.state}`) }}<span v-if="chapter.hasPublished"> · {{ t('literary.publishedVersionVisible') }}</span></p>
          <p v-if="chapter.reviewReason" role="note">{{ t('literary.rejectionReason') }}: {{ chapter.reviewReason }}</p>
          <form v-if="chapter.state === 'draft' || chapter.state === 'rejected'" class="stack" @submit.prevent="updateChapter(chapter)">
            <label>
              {{ t('literary.chapterTitle') }}
              <input v-model="draftFor(chapter).title" minlength="1" maxlength="150" required>
            </label>
            <label>
              {{ t('literary.chapterBody') }}
              <textarea v-model="draftFor(chapter).body" minlength="100" maxlength="50000" required />
            </label>
            <button type="submit" :disabled="saving || chapter.hasPublished">{{ t('literary.saveRevision') }}</button>
            <button
              type="button"
              :disabled="saving || chapter.state !== 'draft' || work.status === 'waiting'"
              @click="submitChapter(chapter)"
            >
              {{ t('literary.submitChapter') }}
            </button>
          </form>
        </article>
      </section>

      <form class="stack" @submit.prevent="createChapter">
        <h2>{{ t('literary.addChapter') }}</h2>
        <label>{{ t('literary.chapterTitle') }}<input v-model="newChapter.title" minlength="1" maxlength="150" required></label>
        <label>{{ t('literary.chapterBody') }}<textarea v-model="newChapter.body" minlength="100" maxlength="50000" required /></label>
        <button type="submit" :disabled="saving || work.status === 'waiting'">{{ t('literary.saveChapter') }}</button>
      </form>
    </template>
    <section v-else-if="message" class="stack">
      <p role="alert">{{ message }}</p>
      <button type="button" :disabled="loading" @click="loadWork">{{ t('topics.refresh') }}</button>
    </section>
    <p v-if="work && message" role="alert">{{ message }}</p>
    <p v-if="successMessage" role="status">{{ successMessage }}</p>
    <NuxtLink to="/karya/tulis">{{ t('literary.createTitle') }}</NuxtLink>
  </section>
</template>
