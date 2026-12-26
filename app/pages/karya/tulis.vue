<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
const { t } = useI18n()
useSeoMeta({ title: computed(() => `${t('literary.createTitle')} - NIRWANA`) })

const api = useApi()
const form = reactive({ workType: 'cerpen', title: '', synopsis: '', chapterTitle: '', body: '', contentWarning: '' })
const message = ref('')
const createdId = ref<number | null>(null)

async function submit() {
  message.value = ''
  createdId.value = null
  const response = await api<{ id: number }>('/api/literary', {
    method: 'POST',
    body: {
      workType: form.workType,
      title: form.title,
      synopsis: form.synopsis,
      body: form.body,
      ...(form.workType === 'novel' ? { chapterTitle: form.chapterTitle } : {}),
      contentWarning: form.contentWarning || undefined
    }
  })
  if (response.ok) {
    createdId.value = response.data.id
    message.value = t('literary.draftSaved')
  } else {
    message.value = response.error.message
  }
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>{{ t('literary.createTitle') }}</h1>
    <label>
      {{ t('review.kind') }}
      <select v-model="form.workType">
        <option value="novel">{{ t('literary.workTypes.novel') }}</option>
        <option value="cerpen">{{ t('literary.workTypes.cerpen') }}</option>
        <option value="puisi">{{ t('literary.workTypes.puisi') }}</option>
        <option value="lainnya">{{ t('literary.workTypes.lainnya') }}</option>
      </select>
    </label>
    <label>{{ t('literary.title') }}<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>{{ t('literary.synopsis') }}<textarea v-model="form.synopsis" minlength="20" maxlength="500" required /></label>
    <label v-if="form.workType === 'novel'">
      {{ t('literary.firstChapterTitle') }}
      <input v-model="form.chapterTitle" minlength="1" maxlength="150" required>
    </label>
    <label>
      {{ t(form.workType === 'novel' ? 'literary.firstChapterBody' : 'literary.body') }}
      <textarea v-model="form.body" :minlength="form.workType === 'puisi' ? 10 : 100" maxlength="50000" required />
    </label>
    <label>{{ t('literary.contentWarning') }}<input v-model="form.contentWarning" maxlength="100"></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">{{ t('literary.saveDraft') }}</button>
    <NuxtLink v-if="createdId && form.workType === 'novel'" :to="`/karya/${createdId}`">
      {{ t('literary.manageChapters') }}
    </NuxtLink>
  </form>
</template>
