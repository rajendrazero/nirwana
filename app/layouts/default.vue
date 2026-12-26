<script setup lang="ts">
const { t } = useI18n()
</script>

<template>
  <div class="container">
    <nav aria-label="Utama">
      <NuxtLink to="/">{{ t('nav.home') }}</NuxtLink>
      <NuxtLink to="/artikel/tulis">{{ t('nav.write') }}</NuxtLink>
      <NuxtLink to="/pencarian">Pencarian</NuxtLink>
      <NuxtLink to="/event">Event</NuxtLink>
      <NuxtLink to="/kerjasama">Kerjasama</NuxtLink>
      <NuxtLink to="/laporan">Laporan</NuxtLink>
      <NuxtLink to="/anggota">{{ t('nav.member') }}</NuxtLink>
      <NuxtLink to="/admin/moderasi">{{ t('nav.moderation') }}</NuxtLink>
      <NuxtLink to="/admin/peta">{{ t('nav.map') }}</NuxtLink>
      <NuxtLink to="/pengaturan">{{ t('nav.settings') }}</NuxtLink>
      <NuxtLink to="/masuk">{{ t('nav.login') }}</NuxtLink>
      <NuxtLink to="/daftar">{{ t('nav.register') }}</NuxtLink>
    </nav>
    <main>
      <slot />
    </main>
  </div>
</template>
