<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Tulis karya - NIRWANA' })

const api = useApi()
const form = reactive({ workType: 'cerpen', title: '', synopsis: '', body: '', contentWarning: '' })
const message = ref('')

async function submit() {
  message.value = ''
  const response = await api<{ id: number }>('/api/literary', {
    method: 'POST',
    body: {
      workType: form.workType,
      title: form.title,
      synopsis: form.synopsis,
      body: form.body,
      contentWarning: form.contentWarning || undefined
    }
  })
  message.value = response.ok ? 'Karya tersimpan sebagai draf.' : response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Tulis karya</h1>
    <label>
      Jenis
      <select v-model="form.workType">
        <option value="novel">Novel</option>
        <option value="cerpen">Cerpen</option>
        <option value="puisi">Puisi</option>
        <option value="lainnya">Lainnya</option>
      </select>
    </label>
    <label>Judul<input v-model="form.title" minlength="5" maxlength="150" required></label>
    <label>Sinopsis<textarea v-model="form.synopsis" minlength="20" maxlength="500" required /></label>
    <label>Isi<textarea v-model="form.body" required /></label>
    <label>Peringatan konten<input v-model="form.contentWarning" maxlength="100"></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Simpan draf</button>
  </form>
</template>
