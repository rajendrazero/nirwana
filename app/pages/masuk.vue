<script setup lang="ts">
useSeoMeta({
  title: 'Masuk - NIRWANA',
  description: 'Masuk ke akun NIRWANA untuk menulis dan berdiskusi.',
  robots: 'noindex, nofollow'
})

const form = reactive({ login: '', password: '', otp: '' })
const busy = ref(false)
const message = ref('')
const api = useApi()

async function submit() {
  busy.value = true
  message.value = ''
  const response = await api<{ id: number }>('/api/auth/login', {
    method: 'POST',
    body: { ...form, otp: form.otp || undefined }
  })
  busy.value = false

  if (response.ok) {
    await navigateTo('/')
  } else {
    message.value = response.error.message
  }
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Masuk</h1>
    <label>
      Email atau nama pengguna
      <input v-model="form.login" name="login" autocomplete="username" required>
    </label>
    <label>
      Kata sandi
      <input v-model="form.password" name="password" type="password" autocomplete="current-password" required>
    </label>
    <label>
      Kode dua langkah
      <input v-model="form.otp" name="otp" inputmode="numeric" maxlength="6" autocomplete="one-time-code">
    </label>
    <p v-if="message" role="alert">{{ message }}</p>
    <button type="submit" :disabled="busy">Masuk</button>
    <p>Belum punya akun? <NuxtLink to="/daftar">Daftar</NuxtLink></p>
    <p><NuxtLink to="/lupa-sandi">Lupa kata sandi?</NuxtLink></p>
  </form>
</template>
