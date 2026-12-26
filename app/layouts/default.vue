<template>
  <div class="container">
    <nav aria-label="Utama">
      <NuxtLink to="/">NIRWANA</NuxtLink>
      <NuxtLink to="/artikel/tulis">Tulis</NuxtLink>
      <NuxtLink to="/anggota">Anggota</NuxtLink>
      <NuxtLink to="/admin/peta">Peta</NuxtLink>
      <NuxtLink to="/masuk">Masuk</NuxtLink>
    </nav>
    <main>
      <slot />
    </main>
  </div>
</template>
