// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: ['@nuxtjs/i18n', '@nuxtjs/color-mode', '@nuxtjs/seo', 'nuxt-security', '@vite-pwa/nuxt', 'nuxt-tiptap-editor', 'nuxt-nodemailer'],
  compatibilityDate: '2026-12-01',
  devtools: { enabled: true },
  css: ['~/assets/css/tokens.css'],
  colorMode: {
    preference: 'malam_mimpi',
    fallback: 'malam_mimpi',
    dataValue: 'theme'
  },
  i18n: {
    defaultLocale: 'id',
    strategy: 'prefix_except_default',
    langDir: 'locales',
    locales: [
      { code: 'id', name: 'Indonesia', language: 'id-ID', file: 'id.json' },
      { code: 'en', name: 'English', language: 'en-US', file: 'en.json' }
    ]
  },
  site: {
    name: 'NIRWANA',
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
    tombstoneDatabaseUrl: '',
    dataKey: '',
    adminEmail: '',
    uploadsDirectory: '.data/uploads',
    clamscanPath: 'clamscan',
    cloudinaryCloudName: '',
    cloudinaryApiKey: '',
    cloudinaryApiSecret: '',
    smtpHost: '',
    smtpPort: 0,
    smtpSecure: false,
    smtpUser: '',
    smtpPassword: '',
    smtpFrom: '',
    public: {
      siteUrl: process.env.NUXT_PUBLIC_SITE_URL || 'http://localhost:3000',
      mapsKey: ''
    }
  },
  nitro: {
    errorHandler: './server/error-handler.ts',
    routeRules: {
      '/api/uploads': {
        security: {
          xssValidator: false,
          requestSizeLimiter: {
            maxUploadFileRequestInBytes: 10 * 1024 * 1024 + 64 * 1024 + 1
          }
        }
      }
    },
    imports: { dirs: ['server/services'] },
    experimental: { tasks: true },
    scheduledTasks: {
      '0 3 * * *': ['retention'],
      '*/5 * * * *': ['moderation-notifications'],
      '*/15 * * * *': ['purge-files']
    }
  }
})
