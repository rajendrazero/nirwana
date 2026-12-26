<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Peta anggota - NIRWANA' })

interface Member {
  id: number
  username: string
  display_name: string
  region_name: string | null
  postal_code: string | null
}

interface MemberAddress {
  regionCode: string
  postalCode: string
  street: string
  rt: string | null
  rw: string | null
  landmark: string | null
  lat: number
  lng: number
}

const api = useApi()
const membersResponse = await api<Member[]>('/api/admin/members')
const members = ref<Member[]>(membersResponse.ok ? membersResponse.data : [])
const selectedAddress = ref<MemberAddress | null>(null)
const message = ref('')

async function openAddress(member: Member) {
  message.value = ''
  const response = await api<MemberAddress>(`/api/admin/members/${member.id}/address`)
  if (response.ok) {
    selectedAddress.value = response.data
  } else {
    selectedAddress.value = null
    message.value = response.error.message
  }
}

const mapsUrl = computed(() => {
  if (!selectedAddress.value) return ''
  return `https://www.google.com/maps/search/?api=1&query=${selectedAddress.value.lat},${selectedAddress.value.lng}`
})
</script>

<template>
  <section>
    <h1>Peta anggota tetap</h1>
    <p v-if="members.length === 0">Belum ada anggota tetap.</p>

    <article v-for="member in members" :key="member.id">
      <strong>{{ member.display_name }} (@{{ member.username }})</strong>
      <span v-if="member.region_name"> · {{ member.region_name }}</span>
      <button type="button" @click="openAddress(member)">Buka alamat</button>
    </article>

    <section v-if="selectedAddress">
      <h2>Alamat terenkripsi dibuka</h2>
      <p>{{ selectedAddress.street }}<template v-if="selectedAddress.rt"> RT {{ selectedAddress.rt }}</template><template v-if="selectedAddress.rw"> RW {{ selectedAddress.rw }}</template></p>
      <p v-if="selectedAddress.landmark">Patokan: {{ selectedAddress.landmark }}</p>
      <p>{{ selectedAddress.postalCode }} · {{ selectedAddress.regionCode }}</p>
      <a :href="mapsUrl" target="_blank" rel="noopener">Buka di Google Maps</a>
    </section>

    <p v-if="message" role="alert">{{ message }}</p>
  </section>
</template>
