<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Buat diskusi - NIRWANA' })

const api = useApi()
const form = reactive({ title: '', topicId: 0, body: '' })
const message = ref('')

async function submit() {
  message.value = ''
  const response = await api<{ id: number }>('/api/discussions', {
    method: 'POST',
    body: { ...form, topicId: Number(form.topicId) }
  })
  message.value = response.ok ? 'Diskusi dipublikasikan.' : response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Buat diskusi</h1>
    <label>Judul<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Tema<input v-model.number="form.topicId" type="number" min="1" required></label>
    <label>Isi pembuka<textarea v-model="form.body" minlength="20" maxlength="5000" required /></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Publikasikan</button>
  </form>
</template>
