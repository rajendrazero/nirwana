<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

const { t, locale } = useI18n()
useSeoMeta({
  title: computed(() => `${t('topics.title')} - NIRWANA`),
  robots: 'noindex, nofollow'
})

interface Topic {
  id: number | string
  nameId: string
  nameEn: string
  parentId: number | string | null
  scopes: Array<'article' | 'discussion'>
  editable: boolean
}

const api = useApi()
const scopes = ref<Array<'article' | 'discussion'>>([])
const topics = ref<Topic[]>([])
const form = reactive({
  nameId: '',
  nameEn: '',
  parentId: null as number | null,
  scopes: [] as Array<'article' | 'discussion'>
})
const editing = ref<Topic | null>(null)
const message = ref('')
const successMessage = ref('')
const loading = ref(true)
const saving = ref(false)

const roots = computed(() => topics.value.filter((topic) => topic.parentId === null))
const subtopics = computed(() => topics.value.filter((topic) => topic.parentId !== null))

function topicName(topic: Topic) {
  return locale.value === 'en' ? topic.nameEn : topic.nameId
}

function scopeLabel(scope: 'article' | 'discussion') {
  return t(`topics.scopes.${scope}`)
}

function resetForm() {
  editing.value = null
  form.nameId = ''
  form.nameEn = ''
  form.parentId = null
  form.scopes = scopes.value.length ? [scopes.value[0]!] : []
}

async function loadTopics() {
  loading.value = true
  message.value = ''
  try {
    const response = await api<{ scopes: typeof scopes.value; topics: Topic[] }>('/api/admin/topics')
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    scopes.value = response.data.scopes
    topics.value = response.data.topics
    if (!editing.value) {
      form.scopes = scopes.value.length ? [scopes.value[0]!] : []
    } else if (!topics.value.some((topic) => String(topic.id) === String(editing.value?.id))) {
      resetForm()
    }
  } catch (error) {
    console.error('Unable to load topics for management', error)
    message.value = import.meta.client && !navigator.onLine ? t('common.offline') : t('common.error')
  } finally {
    loading.value = false
  }
}

function editTopic(topic: Topic) {
  editing.value = topic
  form.nameId = topic.nameId
  form.nameEn = topic.nameEn
  form.parentId = topic.parentId === null ? null : Number(topic.parentId)
  form.scopes = [...topic.scopes]
  message.value = ''
  successMessage.value = ''
}

function toggleScope(scope: 'article' | 'discussion', enabled: boolean) {
  form.scopes = enabled
    ? [...new Set([...form.scopes, scope])]
    : form.scopes.filter((item) => item !== scope)
}

async function saveTopic() {
  message.value = ''
  successMessage.value = ''
  saving.value = true
  try {
    const response = await api<Topic>(
      editing.value ? `/api/admin/topics/${editing.value.id}` : '/api/admin/topics',
      {
        method: editing.value ? 'PUT' : 'POST',
        body: {
          nameId: form.nameId,
          nameEn: form.nameEn,
          parentId: form.parentId,
          scopes: form.scopes,
          ...(editing.value ? {
            expectedNameId: editing.value.nameId,
            expectedNameEn: editing.value.nameEn,
            expectedParentId: editing.value.parentId === null ? null : Number(editing.value.parentId),
            expectedScopes: editing.value.scopes
          } : {})
        }
      }
    )
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('topics.conflict')
        : response.error.message
      if (response.error.code === 'CONFLICT') await loadTopics()
      return
    }
    resetForm()
    successMessage.value = t('topics.saved')
    await loadTopics()
  } catch (error) {
    console.error('Unable to save topic', error)
    message.value = import.meta.client && !navigator.onLine ? t('common.offline') : t('common.error')
  } finally {
    saving.value = false
  }
}

async function deleteTopic(topic: Topic) {
  if (!window.confirm(t('topics.confirmDelete', { name: topicName(topic) }))) return
  message.value = ''
  successMessage.value = ''
  saving.value = true
  try {
    const response = await api(`/api/admin/topics/${topic.id}`, { method: 'DELETE' })
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('topics.inUse')
        : response.error.message
      return
    }
    if (editing.value && String(editing.value.id) === String(topic.id)) resetForm()
    successMessage.value = t('topics.deleted')
    await loadTopics()
  } catch (error) {
    console.error('Unable to delete topic', error)
    message.value = import.meta.client && !navigator.onLine ? t('common.offline') : t('common.error')
  } finally {
    saving.value = false
  }
}

await loadTopics()
</script>

<template>
  <section class="stack">
    <h1>{{ t('topics.title') }}</h1>
    <p>{{ t('topics.description') }}</p>
    <p v-if="loading" aria-live="polite">{{ t('common.loading') }}</p>

    <form class="stack" @submit.prevent="saveTopic">
      <h2>{{ editing ? t('topics.edit') : t('topics.create') }}</h2>
      <label>
        {{ t('topics.nameId') }}
        <input v-model.trim="form.nameId" minlength="2" maxlength="50" required>
      </label>
      <label>
        {{ t('topics.nameEn') }}
        <input v-model.trim="form.nameEn" minlength="2" maxlength="50" required>
      </label>
      <label>
        {{ t('topics.parent') }}
        <select v-model="form.parentId">
          <option :value="null">{{ t('topics.root') }}</option>
          <option
            v-for="topic in roots"
            :key="String(topic.id)"
            :value="Number(topic.id)"
            :disabled="String(topic.id) === String(editing?.id)"
          >
            {{ topicName(topic) }}
          </option>
        </select>
      </label>
      <fieldset>
        <legend>{{ t('topics.scopesLabel') }}</legend>
        <label v-for="scope in scopes" :key="scope">
          <input
            type="checkbox"
            :checked="form.scopes.includes(scope)"
            @change="toggleScope(scope, ($event.target as HTMLInputElement).checked)"
          >
          {{ scopeLabel(scope) }}
        </label>
      </fieldset>
      <div>
        <button type="submit" :disabled="saving || loading || !form.scopes.length">
          {{ saving ? t('common.loading') : t('topics.save') }}
        </button>
        <button v-if="editing" type="button" :disabled="saving" @click="resetForm">
          {{ t('topics.cancel') }}
        </button>
      </div>
    </form>

    <div v-if="!loading && !topics.length && !message">
      <p>{{ t('topics.empty') }}</p>
    </div>
    <section v-for="topic in roots" :key="String(topic.id)" class="stack topic-card">
      <div class="topic-heading">
        <h2>{{ topicName(topic) }}</h2>
        <div v-if="topic.editable">
          <button type="button" :disabled="saving" @click="editTopic(topic)">{{ t('topics.edit') }}</button>
          <button type="button" :disabled="saving" @click="deleteTopic(topic)">{{ t('topics.delete') }}</button>
        </div>
      </div>
      <p>{{ topic.nameId }} · {{ topic.nameEn }}</p>
      <p>{{ topic.scopes.map(scopeLabel).join(', ') }}</p>
      <article v-for="child in subtopics.filter((item) => String(item.parentId) === String(topic.id))" :key="String(child.id)" class="subtopic">
        <div class="topic-heading">
          <h3>{{ topicName(child) }}</h3>
          <div v-if="child.editable">
            <button type="button" :disabled="saving" @click="editTopic(child)">{{ t('topics.edit') }}</button>
            <button type="button" :disabled="saving" @click="deleteTopic(child)">{{ t('topics.delete') }}</button>
          </div>
        </div>
        <p>{{ child.nameId }} · {{ child.nameEn }}</p>
        <p>{{ child.scopes.map(scopeLabel).join(', ') }}</p>
      </article>
    </section>

    <p v-if="message" role="alert">{{ message }}</p>
    <p v-if="successMessage" role="status">{{ successMessage }}</p>
    <button v-if="!loading" type="button" @click="loadTopics">{{ t('topics.refresh') }}</button>
  </section>
</template>

<style scoped>
.topic-card {
  border: 1px solid var(--color-border);
  border-radius: 0.75rem;
  padding: 1rem;
}

.topic-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.subtopic {
  border-inline-start: 2px solid var(--color-border);
  margin-inline-start: 0.5rem;
  padding-inline-start: 1rem;
}
</style>
