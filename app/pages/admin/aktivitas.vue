<script setup lang="ts">
definePageMeta({ middleware: 'auth' })

interface AuditRow {
  seq: string
  at: string
  actorRef: string
  actorUsername: string | null
  actorDisplayName: string | null
  actionCode: string
  category: string
  targetType: string
  targetId: string | null
  success: boolean
  ip: string | null
  device: string | null
}

interface AuditAlert {
  ip: string
  failures: number
  firstFailure: string
  lastFailure: string
}

interface AuditResponse {
  rows: AuditRow[]
  total: number
  page: number
  pageSize: number
  truncated: boolean
  alerts: AuditAlert[]
}

const { t, locale } = useI18n()
useSeoMeta({
  title: computed(() => `${t('audit.title')} - NIRWANA`),
  robots: 'noindex, nofollow'
})
const api = useApi()
const now = new Date()
const fromDate = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
const filters = reactive({
  from: fromDate.toISOString().slice(0, 10),
  to: now.toISOString().slice(0, 10),
  actor: '',
  category: '',
  result: ''
})
const rows = ref<AuditRow[]>([])
const alerts = ref<AuditAlert[]>([])
const total = ref(0)
const page = ref(1)
const loading = ref(false)
const exporting = ref(false)
const errorMessage = ref('')
const hasLoaded = ref(false)
const pageCount = computed(() => Math.max(1, Math.ceil(total.value / 50)))

function queryString(exportAll = false) {
  const query = new URLSearchParams()
  if (filters.from) query.set('from', filters.from)
  if (filters.to) query.set('to', filters.to)
  if (filters.actor.trim()) query.set('actor', filters.actor.trim())
  if (filters.category) query.set('category', filters.category)
  if (filters.result) query.set('result', filters.result)
  query.set('page', String(page.value))
  if (exportAll) query.set('export', 'true')
  return query.toString()
}

function formatTimestamp(value: string) {
  return new Date(value).toLocaleString(locale.value === 'en' ? 'en-US' : 'id-ID')
}

async function loadAudit() {
  loading.value = true
  errorMessage.value = ''
  try {
    const response = await api<AuditResponse>(`/api/admin/audit?${queryString()}`)
    if (!response.ok) {
      errorMessage.value = response.error.message
      return
    }
    rows.value = response.data.rows
    alerts.value = response.data.alerts
    total.value = response.data.total
    hasLoaded.value = true
  } catch {
    errorMessage.value = t('common.offline')
  } finally {
    loading.value = false
  }
}

async function applyFilters() {
  page.value = 1
  await loadAudit()
}

async function changePage(nextPage: number) {
  page.value = nextPage
  await loadAudit()
}

function csvCell(value: unknown) {
  let text = value === null || value === undefined ? '' : String(value)
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return `"${text.replaceAll('"', '""')}"`
}

async function exportAudit() {
  exporting.value = true
  errorMessage.value = ''
  try {
    const response = await api<AuditResponse>(`/api/admin/audit?${queryString(true)}`)
    if (!response.ok) {
      errorMessage.value = response.error.message
      return
    }
    const headers = [
      'seq', 'timestamp', 'actor', 'actor_ref', 'action', 'category',
      'target_type', 'target_id', 'result', 'ip', 'device'
    ]
    const lines = response.data.rows.map((row) => [
      row.seq,
      row.at,
      row.actorDisplayName || row.actorUsername || t('audit.anonymous'),
      row.actorRef,
      row.actionCode,
      row.category,
      row.targetType,
      row.targetId,
      row.success ? 'success' : 'denied',
      row.ip,
      row.device
    ].map(csvCell).join(','))
    const blob = new Blob([[headers.map(csvCell).join(','), ...lines].join('\r\n')], {
      type: 'text/csv;charset=utf-8'
    })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = 'nirwana-audit.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    if (response.data.truncated) errorMessage.value = t('audit.exportTruncated')
  } catch {
    errorMessage.value = t('common.offline')
  } finally {
    exporting.value = false
  }
}

onMounted(loadAudit)
</script>

<template>
  <section class="stack">
    <h1>{{ t('audit.title') }}</h1>
    <p>{{ t('audit.description') }}</p>

    <section v-if="alerts.length" class="stack" role="alert" aria-live="polite">
      <h2>{{ t('audit.alertsTitle') }}</h2>
      <p>{{ t('audit.alertThreshold') }}</p>
      <article v-for="alert in alerts" :key="alert.ip" class="stack">
        <strong>{{ t('audit.failedLogins', { count: alert.failures }) }}</strong>
        <span>{{ t('audit.sourceIp', { ip: alert.ip }) }}</span>
        <span>{{ t('audit.lastFailure', { at: formatTimestamp(alert.lastFailure) }) }}</span>
      </article>
    </section>

    <form class="stack" @submit.prevent="applyFilters">
      <label>
        {{ t('audit.from') }}
        <input v-model="filters.from" type="date">
      </label>
      <label>
        {{ t('audit.to') }}
        <input v-model="filters.to" type="date">
      </label>
      <label>
        {{ t('audit.actor') }}
        <input v-model="filters.actor" minlength="2" maxlength="100">
      </label>
      <label>
        {{ t('audit.category') }}
        <select v-model="filters.category">
          <option value="">{{ t('audit.all') }}</option>
          <option value="account">{{ t('audit.categories.account') }}</option>
          <option value="permission">{{ t('audit.categories.permission') }}</option>
          <option value="content">{{ t('audit.categories.content') }}</option>
          <option value="interaction">{{ t('audit.categories.interaction') }}</option>
          <option value="system">{{ t('audit.categories.system') }}</option>
        </select>
      </label>
      <label>
        {{ t('audit.result') }}
        <select v-model="filters.result">
          <option value="">{{ t('audit.all') }}</option>
          <option value="success">{{ t('audit.success') }}</option>
          <option value="denied">{{ t('audit.denied') }}</option>
        </select>
      </label>
      <div>
        <button type="submit" :disabled="loading">{{ t('audit.filter') }}</button>
        <button type="button" :disabled="exporting || loading" @click="exportAudit">
          {{ exporting ? t('common.loading') : t('audit.export') }}
        </button>
      </div>
    </form>

    <p v-if="loading" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-if="errorMessage" role="alert">{{ errorMessage }}</p>
    <p v-if="hasLoaded && !loading && rows.length === 0 && !errorMessage">{{ t('audit.empty') }}</p>
    <p v-if="hasLoaded && rows.length">{{ t('audit.resultCount', { count: total }) }}</p>

    <article v-for="row in rows" :key="row.seq" class="stack">
      <h2>{{ row.actionCode }} · {{ t(`audit.categories.${row.category}`) }}</h2>
      <p>{{ formatTimestamp(row.at) }} · {{ row.success ? t('audit.success') : t('audit.denied') }}</p>
      <p>{{ t('audit.actor') }}: {{ row.actorDisplayName || row.actorUsername || t('audit.anonymous') }}</p>
      <p>{{ t('audit.target') }}: {{ row.targetType }}<template v-if="row.targetId"> #{{ row.targetId }}</template></p>
      <details>
        <summary>{{ t('audit.technicalDetails') }}</summary>
        <p>{{ t('audit.actorRef') }}: {{ row.actorRef }}</p>
        <p>{{ t('audit.sourceIp', { ip: row.ip || t('audit.unknown') }) }}</p>
        <p>{{ t('audit.device') }}: {{ row.device || t('audit.unknown') }}</p>
      </details>
    </article>

    <nav v-if="pageCount > 1" :aria-label="t('audit.pagination')">
      <button type="button" :disabled="page <= 1 || loading" @click="changePage(page - 1)">
        {{ t('audit.previous') }}
      </button>
      <span>{{ t('audit.page', { current: page, total: pageCount }) }}</span>
      <button type="button" :disabled="page >= pageCount || loading" @click="changePage(page + 1)">
        {{ t('audit.next') }}
      </button>
    </nav>
  </section>
</template>
