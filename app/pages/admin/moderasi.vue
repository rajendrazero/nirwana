<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Moderasi - NIRWANA', robots: 'noindex, nofollow' })

interface ModerationReport {
  targetType: 'content' | 'comment'
  targetId: number
  kind: string
  permission: string
  reason: string
  note: string | null
  reporterId: number
  reporterName: string
  status: string
  title: string | null
  excerpt: string | null
}

const { t } = useI18n()
const api = useApi()
const reports = ref<ModerationReport[]>([])
const reasons = ref<Record<string, string>>({})
const message = ref('')
const loading = ref(true)

function rowKey(report: ModerationReport) {
  return `${report.targetType}-${report.targetId}`
}

async function loadReports() {
  loading.value = true
  const response = await api<ModerationReport[]>('/api/admin/moderation')
  loading.value = false
  if (response.ok) reports.value = response.data
  else message.value = response.error.message
}

async function decide(report: ModerationReport, action: 'dismiss' | 'takedown') {
  message.value = ''
  const response = await api(`/api/admin/moderation/${report.targetType}/${report.targetId}`, {
    method: 'POST',
    body: { action, reason: reasons.value[rowKey(report)] || undefined }
  })

  if (response.ok) {
    reports.value = reports.value.filter((item) =>
      item.targetType !== report.targetType || item.targetId !== report.targetId
    )
  } else {
    message.value = response.error.message
  }
}

await loadReports()
</script>

<template>
  <section class="stack">
    <h1>{{ t('moderation.queueTitle') }}</h1>
    <p v-if="loading" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-else-if="reports.length === 0 && !message">{{ t('moderation.queueEmpty') }}</p>

    <article v-for="report in reports" :key="`${rowKey(report)}-${report.reporterId}`" class="stack">
      <h2>{{ report.title || t('moderation.commentTitle') }} · {{ report.kind }}</h2>
      <p>{{ t('moderation.reportedBy', { name: report.reporterName }) }}</p>
      <p>{{ t(`moderation.reasons.${report.reason === 'personal_data' ? 'personalData' : report.reason}`) }}</p>
      <p v-if="report.note">{{ report.note }}</p>
      <blockquote v-if="report.excerpt">{{ report.excerpt }}</blockquote>

      <label>
        {{ t('moderation.decisionReason') }}
        <textarea v-model="reasons[rowKey(report)]" minlength="10" maxlength="500" />
      </label>
      <div>
        <button type="button" @click="decide(report, 'dismiss')">{{ t('moderation.dismiss') }}</button>
        <button type="button" @click="decide(report, 'takedown')">{{ t('moderation.takedown') }}</button>
      </div>
    </article>
    <p v-if="message" role="alert">{{ message }}</p>
    <button v-if="!loading" type="button" @click="loadReports">{{ t('moderation.refresh') }}</button>
  </section>
</template>
