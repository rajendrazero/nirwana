<script setup lang="ts">
useSeoMeta({
  title: 'Daftar - NIRWANA',
  description: 'Buat akun NIRWANA untuk menulis dan berdiskusi.',
  robots: 'noindex, nofollow'
})

const form = reactive({
  displayName: '',
  username: '',
  email: '',
  birthDate: '',
  guardianName: '',
  guardianEmail: '',
  password: '',
  passwordRepeat: '',
  privacyAccepted: false
})

const busy = ref(false)
const showPassword = ref(false)
const message = ref('')
const success = ref(false)
const resendBusy = ref(false)
const api = useApi()
const today = new Date().toISOString().slice(0, 10)

const isMinor = computed(() => {
  if (!form.birthDate) return false
  const birthDate = new Date(`${form.birthDate}T00:00:00Z`)
  if (Number.isNaN(birthDate.getTime())) return false

  const today = new Date()
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDifference = today.getUTCMonth() - birthDate.getUTCMonth()
  if (monthDifference < 0 || (monthDifference === 0 && today.getUTCDate() < birthDate.getUTCDate())) {
    age -= 1
  }
  return age < 18
})

async function submit() {
  message.value = ''
  success.value = false

  if (form.password !== form.passwordRepeat) {
    message.value = 'Kata sandi tidak sama.'
    return
  }

  if (isMinor.value && (!form.guardianName.trim() || !form.guardianEmail.trim())) {
    message.value = 'Nama dan email wali wajib untuk pengguna di bawah 18 tahun.'
    return
  }

  if (isMinor.value && form.guardianEmail.trim().toLowerCase() === form.email.trim().toLowerCase()) {
    message.value = 'Email wali harus berbeda dari email pengguna.'
    return
  }

  busy.value = true
  const response = await api<{ id: number; status: string }>('/api/auth/register', {
    method: 'POST',
    body: {
      displayName: form.displayName,
      username: form.username,
      email: form.email,
      birthDate: form.birthDate,
      guardianName: isMinor.value ? form.guardianName : undefined,
      guardianEmail: isMinor.value ? form.guardianEmail : undefined,
      password: form.password,
      privacyAccepted: form.privacyAccepted
    }
  })
  busy.value = false

  if (response.ok) {
    success.value = true
    message.value = isMinor.value
      ? 'Tautan verifikasi dikirim ke email Anda dan wali. Akun aktif setelah keduanya menyetujui.'
      : 'Tautan verifikasi dikirim ke email Anda.'
  } else if (response.error.code === 'CONFLICT') {
    message.value = 'Nama pengguna atau email tidak tersedia.'
  } else if (response.error.code === 'VALIDATION') {
    message.value = 'Periksa kembali isian berwarna galat.'
  } else {
    message.value = response.error.message
  }
}

async function resendVerification() {
  resendBusy.value = true
  const response = await api<{ sent: boolean }>('/api/auth/resend-verification', {
    method: 'POST',
    body: { email: form.email }
  })
  resendBusy.value = false
  message.value = response.ok
    ? 'Jika akun menunggu verifikasi, tautan baru sudah dikirim.'
    : response.error.message
}
</script>

<template>
  <form v-if="!success" class="stack" @submit.prevent="submit">
    <h1>Daftar akun</h1>

    <label>
      Nama tampilan
      <input v-model="form.displayName" name="displayName" autocomplete="name" minlength="2" maxlength="50" required>
    </label>

    <label>
      Nama pengguna
      <input v-model="form.username" name="username" autocomplete="username" minlength="3" maxlength="30" pattern="[a-z0-9_]+" required>
    </label>

    <label>
      Email
      <input v-model="form.email" name="email" type="email" autocomplete="email" required>
    </label>

    <label>
      Tanggal lahir
      <input v-model="form.birthDate" name="birthDate" type="date" autocomplete="bday" :max="today" required>
    </label>

    <template v-if="isMinor">
      <label>
        Nama wali
        <input v-model="form.guardianName" name="guardianName" minlength="2" maxlength="100" :required="isMinor">
      </label>
      <label>
        Email wali
        <input v-model="form.guardianEmail" name="guardianEmail" type="email" :required="isMinor">
      </label>
    </template>

    <label>
      Kata sandi
      <input v-model="form.password" name="password" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" minlength="12" maxlength="128" required>
    </label>

    <label>
      Ulangi kata sandi
      <input v-model="form.passwordRepeat" name="passwordRepeat" :type="showPassword ? 'text' : 'password'" autocomplete="new-password" minlength="12" maxlength="128" required>
    </label>

    <button class="secondary" type="button" :aria-pressed="showPassword" @click="showPassword = !showPassword">
      {{ showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi' }}
    </button>

    <label class="checkbox">
      <input v-model="form.privacyAccepted" name="privacyAccepted" type="checkbox" required>
      <span>Saya menyetujui Kebijakan Privasi.</span>
    </label>

    <p v-if="message" role="alert">{{ message }}</p>
    <button v-if="message && form.email" class="secondary" type="button" :disabled="resendBusy" @click="resendVerification">
      {{ resendBusy ? 'Mengirim...' : 'Kirim ulang verifikasi email' }}
    </button>
    <button type="submit" :disabled="busy">{{ busy ? 'Mendaftar...' : 'Daftar' }}</button>
  </form>

  <section v-else class="stack">
    <h1>Pendaftaran berhasil</h1>
    <p>{{ message }}</p>
    <NuxtLink to="/masuk">Masuk</NuxtLink>
  </section>
</template>
