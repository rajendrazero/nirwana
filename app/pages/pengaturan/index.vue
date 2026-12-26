<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Pengaturan - NIRWANA', robots: 'noindex, nofollow' })

const { locale, setLocale, t } = useI18n()
const colorMode = useColorMode()
const api = useApi()
const deleteConfirmationWord = computed(() => locale.value === 'en' ? 'DELETE' : 'HAPUS')

const form = reactive({
  displayName: '',
  bio: '',
  theme: 'malam_mimpi',
  locale: 'id',
  fontSize: 16
})
const password = ref('')
const deleteConfirmation = ref('')
const message = ref('')
const totpSecret = ref('')
const totpCode = ref('')
const totpEnabled = ref(false)
const sessions = ref<Array<{ id: string; device: string | null; createdAt: string; current: boolean }>>([])

async function save() {
  message.value = ''
  const profile = await api<{ displayName: string; bio: string | null }>('/api/me', {
    method: 'PUT',
    body: { displayName: form.displayName, bio: form.bio }
  })
  if (!profile.ok) {
    message.value = profile.error.message
    return
  }

  const settings = await api('/api/me/settings', {
    method: 'PUT',
    body: { theme: form.theme, locale: form.locale, fontSize: form.fontSize }
  })
  if (!settings.ok) {
    message.value = settings.error.message
    return
  }

  const resolvedTheme = form.theme === 'perangkat'
    ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang'
    : form.theme
  colorMode.preference = form.theme === 'perangkat' ? 'system' : form.theme
  document.documentElement.dataset.theme = resolvedTheme
  document.documentElement.style.fontSize = `${form.fontSize}px`
  await setLocale(form.locale as 'id' | 'en')
  message.value = 'Pengaturan tersimpan.'
}

async function exportData() {
  const response = await api<{ expiresAt: string }>('/api/me/export', {
    method: 'POST',
    body: { password: password.value }
  })
  if (!response.ok) {
    message.value = response.error.message
    return
  }
  const blob = new Blob([JSON.stringify(response.data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = 'nirwana-data.json'
  link.click()
  URL.revokeObjectURL(url)
  message.value = 'Salinan data berhasil diunduh.'
}

async function deleteAccount() {
  const response = await api<{ deleted: boolean }>('/api/me', {
    method: 'DELETE',
    body: { password: password.value, confirmation: deleteConfirmation.value }
  })
  if (response.ok) await navigateTo('/masuk')
  else message.value = response.error.message
}

async function beginTotp() {
  const response = await api<{ secret: string }>('/api/auth/totp', { method: 'POST', body: {} })
  if (response.ok) totpSecret.value = response.data.secret
  else message.value = response.error.message
}

async function enableTotp() {
  const response = await api<{ enabled: boolean }>('/api/auth/totp', {
    method: 'POST',
    body: { otp: totpCode.value }
  })
  if (response.ok) {
    totpSecret.value = ''
    totpCode.value = ''
    message.value = 'Verifikasi dua langkah aktif.'
  } else message.value = response.error.message
}

async function revokeSession(id: string) {
  const session = sessions.value.find((item) => item.id === id)
  const response = await api(`/api/me/sessions/${id}`, { method: 'DELETE' })
  if (response.ok && session?.current) {
    await navigateTo('/masuk')
  } else if (response.ok) {
    sessions.value = sessions.value.filter((item) => item.id !== id)
  }
  else message.value = response.error.message
}

onMounted(async () => {
  const me = await api<{ id: number; username: string; displayName: string; status: string }>('/api/auth/me')
  if (me.ok) form.displayName = me.data.displayName
  const settings = await api<{ theme: string; locale: 'id' | 'en'; fontSize: number; totpEnabled: boolean }>('/api/me/settings')
  if (settings.ok) {
    form.theme = settings.data.theme
    form.locale = settings.data.locale
    form.fontSize = settings.data.fontSize
    const resolvedTheme = settings.data.theme === 'perangkat'
      ? window.matchMedia('(prefers-color-scheme: dark)').matches ? 'gelap' : 'terang'
      : settings.data.theme
    colorMode.preference = settings.data.theme === 'perangkat' ? 'system' : settings.data.theme
    document.documentElement.dataset.theme = resolvedTheme
    document.documentElement.style.fontSize = `${settings.data.fontSize}px`
    totpEnabled.value = settings.data.totpEnabled
    if (locale.value !== settings.data.locale) await setLocale(settings.data.locale)
  }
  const sessionResult = await api<typeof sessions.value>('/api/me/sessions')
  if (sessionResult.ok) sessions.value = sessionResult.data
})
</script>

<template>
  <section>
    <h1>{{ t('settings.title') }}</h1>

    <form class="stack" @submit.prevent="save">
      <h2>{{ t('settings.profile') }}</h2>
      <label>Nama tampilan<input v-model="form.displayName" minlength="2" maxlength="50" required></label>
      <label>Bio<textarea v-model="form.bio" maxlength="500"></textarea></label>

      <h2>{{ t('settings.appearance') }}</h2>
      <label>{{ t('settings.theme') }}
        <select v-model="form.theme">
          <option value="malam_mimpi">Malam Mimpi</option>
          <option value="terang">Terang</option>
          <option value="gelap">Gelap</option>
          <option value="sepia">Sepia</option>
          <option value="biru_laut">Biru Laut</option>
          <option value="kontras_tinggi">Kontras Tinggi</option>
          <option value="perangkat">Ikuti perangkat</option>
        </select>
      </label>
      <label>{{ t('settings.locale') }}
        <select v-model="form.locale">
          <option value="id">Indonesia</option>
          <option value="en">English</option>
        </select>
      </label>
      <label>{{ t('settings.fontSize') }}<input v-model.number="form.fontSize" type="range" min="14" max="24"></label>
      <button type="submit">{{ t('settings.save') }}</button>
    </form>

    <section class="stack">
      <h2>{{ t('settings.export') }}</h2>
      <label>Kata sandi untuk unduh data atau hapus akun<input v-model="password" type="password" minlength="12" required></label>
      <button type="button" @click="exportData">{{ t('settings.export') }}</button>
    </section>

    <section class="stack">
      <h2>Sesi perangkat</h2>
      <p v-if="sessions.length === 0">Tidak ada sesi aktif.</p>
      <article v-for="session in sessions" :key="session.id">
        <p>{{ session.device || 'Perangkat tidak diketahui' }} <span v-if="session.current">(perangkat ini)</span></p>
        <button type="button" @click="revokeSession(session.id)">Keluar dari perangkat</button>
      </article>
    </section>

    <section class="stack">
      <h2>Verifikasi dua langkah</h2>
      <p v-if="totpEnabled">Verifikasi dua langkah aktif.</p>
      <button v-else-if="!totpSecret" type="button" @click="beginTotp">Siapkan verifikasi dua langkah</button>
      <template v-else>
        <p>Tambahkan kunci ini pada aplikasi autentikator: <strong>{{ totpSecret }}</strong></p>
        <label>Kode dari aplikasi autentikator<input v-model="totpCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required></label>
        <button type="button" @click="enableTotp">Aktifkan</button>
      </template>
    </section>

    <section class="stack">
      <h2>{{ t('settings.delete') }}</h2>
      <p>{{ t('settings.deleteSummary') }}</p>
      <ul>
        <li>{{ t('settings.deleteProfile') }}</li>
        <li>{{ t('settings.deleteContent') }}</li>
        <li>{{ t('settings.deleteInteractions') }}</li>
        <li>{{ t('settings.deleteSecurityData') }}</li>
      </ul>
      <p>{{ t('settings.deleteExportOffer') }}</p>
      <button type="button" :disabled="!password" @click="exportData">{{ t('settings.export') }}</button>
      <label>{{ t('settings.deleteConfirmation', { word: deleteConfirmationWord }) }}
        <input v-model="deleteConfirmation" :placeholder="deleteConfirmationWord" :aria-describedby="'delete-confirmation-hint'" required>
      </label>
      <p id="delete-confirmation-hint">{{ t('settings.deleteConfirmationHint', { word: deleteConfirmationWord }) }}</p>
      <button type="button" :disabled="!password || deleteConfirmation !== deleteConfirmationWord" @click="deleteAccount">{{ t('settings.delete') }}</button>
    </section>

    <p v-if="message" role="status">{{ message }}</p>
  </section>
</template>
