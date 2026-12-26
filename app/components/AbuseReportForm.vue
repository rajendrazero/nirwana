<script setup lang="ts">
const props = defineProps<{
  targetType: 'content' | 'comment'
  targetId: number
}>()

const { t } = useI18n()
const { me, refresh } = useAuth()
const api = useApi()
const expanded = ref(false)
const reason = ref('spam')
const note = ref('')
const message = ref('')
const submitted = ref(false)
const busy = ref(false)
const authLoaded = ref(false)

onMounted(async () => {
  await refresh()
  authLoaded.value = true
})

async function submit() {
  message.value = ''
  busy.value = true
  const response = await api<{ reported: boolean; duplicate: boolean }>('/api/moderation/reports', {
    method: 'POST',
    body: {
      targetType: props.targetType,
      targetId: props.targetId,
      reason: reason.value,
      note: note.value || undefined
    }
  })
  busy.value = false

  if (response.ok) {
    submitted.value = true
  } else {
    message.value = response.error.message
  }
}
</script>

<template>
  <section class="stack">
    <button v-if="!expanded && !submitted" type="button" @click="expanded = true">
      {{ t('moderation.report') }}
    </button>
    <p v-if="submitted" role="status">{{ t('moderation.reportSubmitted') }}</p>

    <form v-if="expanded && !submitted" class="stack" @submit.prevent="submit">
      <label>
        {{ t('moderation.reason') }}
        <select v-model="reason">
          <option value="spam">{{ t('moderation.reasons.spam') }}</option>
          <option value="hate">{{ t('moderation.reasons.hate') }}</option>
          <option value="harassment">{{ t('moderation.reasons.harassment') }}</option>
          <option value="pornography">{{ t('moderation.reasons.pornography') }}</option>
          <option value="plagiarism">{{ t('moderation.reasons.plagiarism') }}</option>
          <option value="personal_data">{{ t('moderation.reasons.personalData') }}</option>
          <option value="other">{{ t('moderation.reasons.other') }}</option>
        </select>
      </label>

      <label>
        {{ t('moderation.note') }}
        <textarea v-model="note" maxlength="500" :required="reason === 'other'" />
      </label>

      <p v-if="authLoaded && !me">
        {{ t('moderation.loginRequired') }}
        <NuxtLink to="/masuk">{{ t('auth.login') }}</NuxtLink>
      </p>
      <p v-if="message" role="alert">{{ message }}</p>

      <div>
        <button type="submit" :disabled="busy || !authLoaded || !me">
          {{ busy ? t('common.loading') : t('moderation.submit') }}
        </button>
        <button type="button" :disabled="busy" @click="expanded = false">
          {{ t('moderation.cancel') }}
        </button>
      </div>
    </form>
  </section>
</template>
