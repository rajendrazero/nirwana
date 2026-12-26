<script setup lang="ts">
const route = useRoute()
const api = useApi()
const optionNo = ref(0)
const message = ref('')

async function vote() {
  message.value = ''
  const response = await api<{ voted: boolean }>(`/api/polls/${route.params.id}/vote`, {
    method: 'POST',
    body: { optionNo: Number(optionNo.value) }
  })
  message.value = response.ok ? 'Suara tersimpan.' : response.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="vote">
    <h1>Pilih satu jawaban</h1>
    <label>Nomor pilihan<input v-model.number="optionNo" type="number" min="1" required></label>
    <p v-if="message" role="status">{{ message }}</p>
    <button type="submit">Kirim suara</button>
  </form>
  <ContentComments :content-id="Number(route.params.id)" kind="poll" />
</template>
