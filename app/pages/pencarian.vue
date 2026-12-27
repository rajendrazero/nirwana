<script setup lang="ts">
import type { ApiResponse } from '../../shared/types/api'

type SearchKind = 'article' | 'literary' | 'discussion' | 'poll' | 'event' | 'collaboration' | 'report'
type SearchSort = 'relevance' | 'recent'

interface SearchItem {
  id: number
  kind: SearchKind
  title: string
  summary: string
  author: string
  publishedAt: string
}

interface Topic {
  id: number
  nameId: string
  nameEn: string
  parentId: number | null
}

const PAGE_SIZE = 20
const searchKinds: SearchKind[] = ['article', 'literary', 'discussion', 'poll', 'event', 'collaboration', 'report']
const { t, locale } = useI18n()
const route = useRoute()
const router = useRouter()
useSeoMeta({
  title: computed(() => `${t('search.title')} - NIRWANA`),
  description: computed(() => t('search.description'))
})

function queryString(value: unknown) {
  return typeof value === 'string' ? value : ''
}

function initialKind(value: unknown): SearchKind | '' {
  const kind = queryString(value)
  return searchKinds.includes(kind as SearchKind) ? kind as SearchKind : ''
}

function initialSort(value: unknown): SearchSort {
  return value === 'recent' ? 'recent' : 'relevance'
}

function initialPage(value: unknown) {
  const page = Number(queryString(value))
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 100_000) : 1
}

const q = ref(queryString(route.query.q))
const kind = ref<SearchKind | ''>(initialKind(route.query.kind))
const topicId = ref(queryString(route.query.topicId))
const sort = ref<SearchSort>(initialSort(route.query.sort))
const page = ref(initialPage(route.query.page))
const items = ref<SearchItem[]>([])
const searching = ref(false)
const searched = ref(false)
const message = ref('')
let routeSignature = ''

const { data: articleTopicResponse, error: articleTopicError } =
  await useFetch<ApiResponse<Topic[]>>('/api/topics?kind=article')
const { data: discussionTopicResponse, error: discussionTopicError } =
  await useFetch<ApiResponse<Topic[]>>('/api/topics?kind=discussion')

const topics = computed(() => {
  const allTopics = [
    ...(articleTopicResponse.value?.ok ? articleTopicResponse.value.data : []),
    ...(discussionTopicResponse.value?.ok ? discussionTopicResponse.value.data : [])
  ]
  return [...new Map(allTopics.map((topic) => [topic.id, topic])).values()]
})
const topicsLoadFailed = computed(() => !!articleTopicError.value || !!discussionTopicError.value)
const topicById = computed(() => new Map(topics.value.map((topic) => [topic.id, topic])))

function topicLabel(topic: Topic) {
  const name = locale.value === 'en' ? topic.nameEn : topic.nameId
  if (!topic.parentId) return name
  const parent = topicById.value.get(topic.parentId)
  if (!parent) return name
  const parentName = locale.value === 'en' ? parent.nameEn : parent.nameId
  return `${parentName} · ${name}`
}

function routeQuery() {
  return {
    ...(q.value.trim() ? { q: q.value.trim() } : {}),
    ...(kind.value ? { kind: kind.value } : {}),
    ...(topicId.value ? { topicId: topicId.value } : {}),
    ...(sort.value !== 'relevance' ? { sort: sort.value } : {}),
    ...(page.value > 1 ? { page: String(page.value) } : {})
  }
}

function routeKey(query: Record<string, unknown>) {
  return JSON.stringify(['q', 'kind', 'topicId', 'sort', 'page'].map((key) => queryString(query[key])))
}

async function performSearch() {
  searched.value = true
  message.value = ''
  items.value = []
  if (q.value.trim().length < 2) {
    message.value = t('search.minimum')
    return
  }

  searching.value = true
  try {
    const query = new URLSearchParams({
      q: q.value.trim(),
      sort: sort.value,
      page: String(page.value)
    })
    if (kind.value) query.set('kind', kind.value)
    if (topicId.value) query.set('topicId', topicId.value)
    const response = await $fetch<ApiResponse<SearchItem[]>>(`/api/search?${query}`, {
      ignoreResponseError: true
    })
    if (response.ok) items.value = response.data
    else message.value = response.error.message || t('search.error')
  } catch (error) {
    console.error('Unable to search published content', error)
    message.value = t('search.error')
  } finally {
    searching.value = false
  }
}

async function search(resetPage = true) {
  if (resetPage) page.value = 1
  const query = routeQuery()
  routeSignature = routeKey(query)
  await router.push({ query })
  await performSearch()
}

async function selectSuggestedTopic(id: number) {
  topicId.value = String(id)
  await search()
}

function resultPath(item: SearchItem) {
  if (item.kind === 'article') return `/artikel/${item.id}`
  if (item.kind === 'literary') return `/karya/${item.id}`
  if (item.kind === 'discussion') return `/diskusi/${item.id}`
  if (item.kind === 'poll') return `/voting/${item.id}`
  return `/konten/${item.id}`
}

function kindLabel(value: SearchKind) {
  return t(`search.kinds.${value}`)
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium' }).format(new Date(value))
}

watch(() => route.fullPath, () => {
  const nextSignature = routeKey(route.query)
  if (nextSignature === routeSignature) return
  routeSignature = nextSignature
  q.value = queryString(route.query.q)
  kind.value = initialKind(route.query.kind)
  topicId.value = queryString(route.query.topicId)
  sort.value = initialSort(route.query.sort)
  page.value = initialPage(route.query.page)
  if (q.value.trim()) void performSearch()
  else {
    searched.value = false
    items.value = []
    message.value = ''
  }
})

if (q.value.trim()) {
  routeSignature = routeKey(route.query)
  await performSearch()
}
</script>

<template>
  <section class="stack">
    <h1>{{ t('search.title') }}</h1>
    <form class="stack" role="search" @submit.prevent="search()">
      <label>
        {{ t('search.keyword') }}
        <input v-model="q" minlength="2" maxlength="100" required>
      </label>
      <label>
        {{ t('search.kind') }}
        <select v-model="kind">
          <option value="">{{ t('search.allKinds') }}</option>
          <option v-for="searchKind in searchKinds" :key="searchKind" :value="searchKind">
            {{ kindLabel(searchKind) }}
          </option>
        </select>
      </label>
      <label>
        {{ t('search.topic') }}
        <select v-model="topicId">
          <option value="">{{ t('search.allTopics') }}</option>
          <option v-for="topic in topics" :key="topic.id" :value="String(topic.id)">
            {{ topicLabel(topic) }}
          </option>
        </select>
      </label>
      <label>
        {{ t('search.sort') }}
        <select v-model="sort">
          <option value="relevance">{{ t('search.relevance') }}</option>
          <option value="recent">{{ t('search.recent') }}</option>
        </select>
      </label>
      <button type="submit" :disabled="searching">{{ searching ? t('search.searching') : t('search.submit') }}</button>
    </form>

    <p v-if="topicsLoadFailed" role="status">{{ t('search.topicLoadError') }}</p>
    <p v-if="searching" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-else-if="message" role="alert">{{ message }}</p>
    <p v-else-if="!searched">{{ t('search.prompt') }}</p>
    <section v-else-if="items.length === 0" class="stack" aria-live="polite">
      <p>{{ page > 1 ? t('search.noMore') : t('search.empty') }}</p>
      <div v-if="page === 1 && topics.length" class="stack">
        <h2>{{ t('search.topicSuggestions') }}</h2>
        <ul>
          <li v-for="topic in topics" :key="topic.id">
            <button type="button" :disabled="searching" @click="selectSuggestedTopic(topic.id)">
              {{ topicLabel(topic) }}
            </button>
          </li>
        </ul>
      </div>
    </section>

    <template v-else>
      <p>{{ t('search.resultsCount', { count: items.length }) }}</p>
      <article v-for="item in items" :key="item.id" class="stack">
        <h2><NuxtLink :to="resultPath(item)">{{ item.title }}</NuxtLink></h2>
        <p>{{ item.summary }}</p>
        <small>{{ kindLabel(item.kind) }} · {{ item.author }} · {{ formatDate(item.publishedAt) }}</small>
      </article>
    </template>

    <nav v-if="searched && !message" class="stack" :aria-label="t('search.pagination')">
      <button type="button" :disabled="page <= 1 || searching" @click="page--; search(false)">
        {{ t('common.previous') }}
      </button>
      <span>{{ page }}</span>
      <button type="button" :disabled="items.length < PAGE_SIZE || searching" @click="page++; search(false)">
        {{ t('common.next') }}
      </button>
    </nav>
  </section>
</template>
