<script setup lang="ts">
const { t } = useI18n()
const { me, can } = useAuth()
const canManageTopics = computed(() => me.value?.isAdmin || can('ART-09') || can('DSK-06'))
const canReview = computed(() => me.value?.isAdmin || [
  'ART-11',
  'SEN-06',
  'BKS-02',
  'EVT-04',
  'LAP-04'
].some(can))
const canModerate = computed(() => me.value?.isAdmin || [
  'ART-11',
  'SEN-06',
  'DSK-04',
  'VOT-04',
  'BKS-02',
  'EVT-04',
  'LAP-04'
].some(can))
</script>

<template>
  <div class="container">
    <nav aria-label="Utama">
      <NuxtLink to="/">{{ t('nav.home') }}</NuxtLink>
      <NuxtLink to="/artikel/tulis">{{ t('nav.write') }}</NuxtLink>
      <NuxtLink to="/diskusi">{{ t('nav.discussions') }}</NuxtLink>
      <NuxtLink to="/pencarian">Pencarian</NuxtLink>
      <NuxtLink to="/event">Event</NuxtLink>
      <NuxtLink to="/kerjasama">Kerjasama</NuxtLink>
      <NuxtLink to="/laporan">Laporan</NuxtLink>
      <NuxtLink to="/anggota">{{ t('nav.member') }}</NuxtLink>
      <NuxtLink v-if="canReview" to="/admin/tinjau">{{ t('nav.review') }}</NuxtLink>
      <NuxtLink v-if="canModerate" to="/admin/moderasi">{{ t('nav.moderation') }}</NuxtLink>
      <NuxtLink v-if="canManageTopics" to="/admin/tema">{{ t('nav.topics') }}</NuxtLink>
      <NuxtLink v-if="me?.isAdmin" to="/admin/izin">{{ t('nav.permissions') }}</NuxtLink>
      <NuxtLink v-if="me?.isAdmin" to="/admin/aktivitas">{{ t('nav.audit') }}</NuxtLink>
      <NuxtLink v-if="me?.isAdmin" to="/admin/peta">{{ t('nav.map') }}</NuxtLink>
      <NuxtLink to="/pengaturan">{{ t('nav.settings') }}</NuxtLink>
      <NuxtLink to="/masuk">{{ t('nav.login') }}</NuxtLink>
      <NuxtLink to="/daftar">{{ t('nav.register') }}</NuxtLink>
    </nav>
    <main>
      <slot />
    </main>
  </div>
</template>
