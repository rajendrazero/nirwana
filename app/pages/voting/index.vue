<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Buat voting - NIRWANA' })

const api = useApi()
const form = reactive({ question: '', description: '', options: '', endsAt: '' })
const message = ref('')

async function submit() {
  message.value = ''
  const response = await api<{ id: number }>('/api/polls', {
    method: 'POST',
    body: {
      question: form.question,
      description: form.description || undefined,
      options: form.options.split('\n').map((option) => option.trim()).filter(Boolean),
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : ''
    }
  })
  message.value = response.ok ? 'Voting dipublikasikan.' : response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Buat voting</h1>
    <label>Pertanyaan<input v-model="form.question" minlength="5" maxlength="150" required></label>
    <label>Keterangan<textarea v-model="form.description" maxlength="1000" /></label>
    <label>Pilihan (satu per baris)<textarea v-model="form.options" required /></label>
    <label>Batas waktu<input v-model="form.endsAt" type="datetime-local" required></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Publikasikan</button>
  </form>
</template>
