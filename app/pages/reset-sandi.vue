<script setup lang="ts">
useSeoMeta({ title: 'Atur ulang kata sandi - NIRWANA', robots: 'noindex, nofollow' })
const route = useRoute()
const api = useApi()
const password = ref('')
const passwordRepeat = ref('')
const message = ref('')

async function submit() {
  if (password.value !== passwordRepeat.value) {
    message.value = 'Kata sandi tidak sama.'
    return
  }
  const response = await api<{ reset: boolean }>('/api/auth/reset', {
    method: 'POST',
    body: { token: String(route.query.token || ''), password: password.value }
  })
  if (response.ok) await navigateTo('/masuk')
  else message.value = response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Atur ulang kata sandi</h1>
    <label>Kata sandi baru<input v-model="password" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>
    <label>Ulangi kata sandi<input v-model="passwordRepeat" type="password" minlength="12" maxlength="128" autocomplete="new-password" required></label>
    <p v-if="message" role="alert">{{ message }}</p>
    <button type="submit">Simpan kata sandi baru</button>
  </form>
</template>
