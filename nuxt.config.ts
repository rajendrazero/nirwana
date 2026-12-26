// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n', '@nuxtjs/color-mode', '@nuxtjs/seo', 'nuxt-security', '@vite-pwa/nuxt', 'nuxt-tiptap-editor', 'nuxt-nodemailer'],
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  css: ['~/assets/css/tokens.css'],
  i18n: {
    defaultLocale: 'id',
    strategy: 'prefix_except_default',
    locales: [
      { code: 'id', name: 'Indonesia', language: 'id-ID' },
      { code: 'en', name: 'English', language: 'en-US' }
    ]
  },
  site: {
    url: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000'
  },
  app: {
    head: {
      link: [{ rel: 'manifest', href: '/manifest.webmanifest' }]
    }
  },
  routeRules: {
    '/masuk': { robots: false },
    '/anggota': { robots: false },
    '/pengaturan/**': { robots: false },
    '/admin/**': { robots: false },
    '/api/**': { robots: false }
  },
  pwa: {
    registerType: 'autoUpdate',
    manifest: false,
    generateSW: {
      navigateFallback: '/'
    },
    client: {
      installPrompt: true
    }
  },
  runtimeConfig: {
    databaseUrl: '',
    dataKey: '',
    adminEmail: '',
    public: {
      siteUrl: '',
      mapsKey: ''
    }
  },
  nitro: {
    errorHandler: './server/error-handler.ts',
    imports: { dirs: ['server/services'] },
    experimental: { tasks: true },
    scheduledTasks: {
      '0 3 * * *': ['retention']
    }
  }
})
