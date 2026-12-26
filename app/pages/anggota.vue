<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Anggota tetap - NIRWANA' })

const api = useApi()
const form = reactive({ regionCode: 'ID', postalCode: '', street: '', rt: '', rw: '', landmark: '', lat: 0, lng: 0, consent: false, password: '' })
const message = ref('')

async function submit() {
  message.value = ''
  const response = await api<{ member: boolean }>('/api/me/address', {
    method: 'PUT',
    body: { ...form }
  })
  message.value = response.ok ? 'Status Anggota Tetap aktif.' : response.error.message
}

async function withdraw() {
  message.value = ''
  const response = await api<{ member: boolean }>('/api/me/address', { method: 'DELETE' })
  message.value = response.ok ? 'Keanggotaan ditarik dan alamat dihapus.' : response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Menjadi Anggota Tetap</h1>
    <label>Provinsi/wilayah<input v-model="form.regionCode" maxlength="20" required></label>
    <label>Kode pos<input v-model="form.postalCode" pattern="\d{5}" required></label>
    <label>Jalan dan nomor<input v-model="form.street" minlength="5" maxlength="150" required></label>
    <label>RT<input v-model="form.rt" maxlength="3"></label>
    <label>RW<input v-model="form.rw" maxlength="3"></label>
    <label>Patokan<input v-model="form.landmark" maxlength="100"></label>
    <label>Lintang<input v-model.number="form.lat" type="number" step="any" required></label>
    <label>Bujur<input v-model.number="form.lng" type="number" step="any" required></label>
    <label><input v-model="form.consent" type="checkbox" required> Saya menyetujui tujuan pemrosesan alamat.</label>
    <label>Kata sandi<input v-model="form.password" type="password" minlength="12" required></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Aktifkan keanggotaan</button>
    <button type="button" @click="withdraw">Tarik persetujuan</button>
  </form>
</template>
