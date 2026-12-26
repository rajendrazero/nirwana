<script setup lang="ts">
useSeoMeta({ title: 'Lupa kata sandi - NIRWANA', robots: 'noindex, nofollow' })
const api = useApi()
const email = ref('')
const message = ref('')
const busy = ref(false)

async function submit() {
  busy.value = true
  const response = await api<{ sent: boolean }>('/api/auth/forgot', {
    method: 'POST',
    body: { email: email.value }
  })
  busy.value = false
  message.value = response.ok
    ? 'Jika akun terdaftar, tautan pemulihan sudah dikirim.'
    : response.error.message
}

</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Lupa kata sandi</h1>
    <label>Email<input v-model="email" type="email" autocomplete="email" required></label>
    <button type="submit" :disabled="busy">{{ busy ? 'Mengirim...' : 'Kirim tautan pemulihan' }}</button>
    <p v-if="message" role="status">{{ message }}</p>
  </form>
</template>
