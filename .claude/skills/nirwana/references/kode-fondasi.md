# Kode sumber fondasi (disalin dari lampiran spesifikasi)

## nuxt.config.ts

```ts
export default defineNuxtConfig({
  compatibilityDate: '2026-12-01',
  css: ['~/assets/css/tokens.css'],
  runtimeConfig: {
    databaseUrl: '',
    dataKey: '',
    public: { siteUrl: '', mapsKey: '' },
  },
  nitro: { imports: { dirs: ['server/services'] }, experimental: { tasks: true }, scheduledTasks: { '0 3 * * *': ['retention'] } },
})
```

## app/app.vue

```vue
<template>
  <NuxtLayout><NuxtPage /></NuxtLayout>
</template>
```

## app/assets/css/tokens.css

```css
:root {
  --color-bg: #0b1437; --color-surface: #16215a; --color-surface-raised: #1f2c70;
  --color-text: #f5f4ff; --color-text-muted: #b8beea; --color-primary: #ffb03a; --color-on-primary: #0b1437;
  --color-link: #a9b8ff; --color-border: #7480c8; --color-focus: #ffd27a;
  --color-success: #6ee7a8; --color-warning: #ffd166; --color-danger: #ff9a9a;
  --space-1: 4px; --space-2: 8px; --space-3: 12px; --space-4: 16px; --space-6: 32px;
  --radius-m: 10px; --content-width: 1200px;
  --font-ui: Inter, system-ui, sans-serif; --font-heading: Fraunces, Georgia, serif;
}
:root[data-theme='terang'] {
  --color-bg: #f7f7fe; --color-surface: #fff; --color-surface-raised: #fff;
  --color-text: #0b1437; --color-text-muted: #4a5280; --color-primary: #1e2a78; --color-on-primary: #fff;
  --color-link: #2f3fb0; --color-border: #737aa8; --color-focus: #9a5200;
  --color-success: #146c43; --color-warning: #855300; --color-danger: #b3261e;
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--color-bg); color: var(--color-text); font: 16px/1.5 var(--font-ui); }
h1, h2, h3 { font-family: var(--font-heading); }
a { color: var(--color-link); }
:focus-visible { outline: 3px solid var(--color-focus); outline-offset: 2px; }
input, button { font: inherit; min-height: 44px; border-radius: var(--radius-m); padding: 0 var(--space-4); }
input { width: 100%; background: var(--color-surface); color: var(--color-text); border: 1px solid var(--color-border); }
button { background: var(--color-primary); color: var(--color-on-primary); border: 0; font-weight: 600; cursor: pointer; }
.container { max-width: var(--content-width); margin: 0 auto; padding: var(--space-4); }
.stack { display: grid; gap: var(--space-3); max-width: 420px; }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
```

## app/composables/useApi.ts

```ts
import type { ApiResponse } from '../../shared/types/api'

export function useApi() {
  return async function request<T>(url: string, options: { method?: 'GET' | 'POST' | 'PUT' | 'DELETE'; body?: Record<string, unknown> } = {}) {
    return await $fetch<ApiResponse<T>>(url, { ...options, ignoreResponseError: true }) as ApiResponse<T>
  }
}
```

## app/composables/useAuth.ts

```ts
export interface Me { id: number; isAdmin: boolean; status: string; permissions: string[] }

export function useAuth() {
  const me = useState<Me | null>('me', () => null)
  const api = useApi()
  async function refresh() {
    const res = await api<Me>('/api/auth/me')
    me.value = res.ok ? res.data : null
  }
  /** Hanya untuk tampilan; keputusan akses tetap di server. */
  const can = (code: string) => !!me.value && (me.value.isAdmin || me.value.permissions.includes(code))
  return { me, refresh, can }
}
```

## app/composables/useDraftCrypto.ts

```ts
const toB64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)))
const fromB64 = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0))

/** Enkripsi draf di perangkat (AES-GCM). Kunci tidak pernah dikirim dalam bentuk terbuka. */
export function useDraftCrypto(key: CryptoKey) {
  async function encrypt(text: string) {
    const iv = crypto.getRandomValues(new Uint8Array(12))
    const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(text))
    let binary = ''
    for (const byte of new Uint8Array(data)) binary += String.fromCharCode(byte)
    return { ciphertext: btoa(binary), iv: toB64(iv) }
  }
  async function decrypt(ciphertext: string, iv: string) {
    const data = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromB64(iv) }, key, fromB64(ciphertext))
    return new TextDecoder().decode(data)
  }
  return { encrypt, decrypt }
}
```

## app/layouts/default.vue

```vue
<template>
  <div class="container">
    <nav aria-label="Utama"><NuxtLink to="/">NIRWANA</NuxtLink> · <NuxtLink to="/masuk">Masuk</NuxtLink></nav>
    <main><slot /></main>
  </div>
</template>
```

## app/middleware/auth.ts

```ts
export default defineNuxtRouteMiddleware(async () => {
  const { me, refresh } = useAuth()
  if (!me.value) await refresh()
  if (!me.value) return navigateTo('/masuk')
})
```

## app/pages/index.vue

```vue
<script setup lang="ts">
interface Item { id: number; title: string; summary: string | null; author: string }
const { data } = await useFetch<{ ok: boolean; data: Item[] }>('/api/contents?kind=article')
useSeoMeta({ title: 'NIRWANA', description: 'Ruang membaca, menulis, dan berdiskusi.' })
</script>

<template>
  <section>
    <h1>Artikel terbaru</h1>
    <p v-if="!data?.data?.length">Belum ada artikel terbit.</p>
    <article v-for="item in data?.data" :key="item.id">
      <h2>{{ item.title }}</h2>
      <p>{{ item.summary }}</p>
      <small>{{ item.author }}</small>
    </article>
  </section>
</template>
```

## app/pages/masuk.vue

```vue
<script setup lang="ts">
const form = reactive({ login: '', password: '', otp: '' })
const message = ref('')
const busy = ref(false)
const api = useApi()

async function submit() {
  busy.value = true
  const res = await api('/api/auth/login', { method: 'POST', body: { ...form, otp: form.otp || undefined } })
  busy.value = false
  if (res.ok) return navigateTo('/')
  message.value = res.error.message
}
</script>

<template>
  <form class="stack" @submit.prevent="submit">
    <h1>Masuk</h1>
    <label>Email atau nama pengguna <input v-model="form.login" autocomplete="username" required></label>
    <label>Kata sandi <input v-model="form.password" type="password" autocomplete="current-password" required></label>
    <label>Kode dua langkah (bila diminta) <input v-model="form.otp" inputmode="numeric" maxlength="6"></label>
    <p role="alert">{{ message }}</p>
    <button :disabled="busy">Masuk</button>
  </form>
</template>
```

## scripts/create-admin.mjs

```js
// Membuat admin bawaan: ADMIN_EMAIL=... node --env-file=.env scripts/create-admin.mjs
import { createCipheriv, randomBytes } from 'node:crypto'
import { hash } from '@node-rs/argon2'
import pg from 'pg'

const password = randomBytes(18).toString('base64url')
const secret = randomBytes(20)
const iv = randomBytes(12)
const cipher = createCipheriv('aes-256-gcm', Buffer.from(process.env.NUXT_DATA_KEY, 'base64'), iv)
const body = Buffer.concat([cipher.update(secret.toString('base64'), 'utf8'), cipher.final()])

const db = new pg.Client({ connectionString: process.env.NUXT_DATABASE_URL })
await db.connect()
await db.query('BEGIN')
const { rows } = await db.query(
  `INSERT INTO users(username,email,password_hash,display_name,birth_date,status,is_admin)
   VALUES('admin',$1,$2,'Administrator','2000-01-01','active',true) RETURNING id`,
  [process.env.ADMIN_EMAIL, await hash(password)])
await db.query('INSERT INTO user_totp VALUES($1,$2,now())', [rows[0].id, Buffer.concat([iv, cipher.getAuthTag(), body])])
await db.query('COMMIT')
await db.end()

const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
const bits = [...secret].map(b => b.toString(2).padStart(8, '0')).join('')
const base32 = bits.match(/.{5}/g).map(b => A[parseInt(b, 2)]).join('')
console.log('Kata sandi awal :', password)
console.log('Kunci dua langkah (masukkan ke aplikasi autentikator):', base32)
```

## server/api/admin/members.get.ts

```ts
export default defineApi(event => listMembers(event))
```

## server/api/admin/users/[id]/permissions.put.ts

```ts
import { permissionChangeSchema } from '../../../../../shared/schemas'
export default defineApi(async event => changePermissions(event, paramId(event), await readInput(event, permissionChangeSchema)))
```

## server/api/auth/login.post.ts

```ts
import { loginSchema } from '../../../shared/schemas'
export default defineApi(async event => login(event, await readInput(event, loginSchema)))
```

## server/api/auth/logout.post.ts

```ts
export default defineApi(event => logout(event))
```

## server/api/auth/me.get.ts

```ts
export default defineApi(async (event) => {
  const user = requireUser(event)
  return { id: user.id, isAdmin: user.isAdmin, status: user.status, permissions: [...user.permissions] }
})
```

## server/api/auth/register.post.ts

```ts
import { registerSchema } from '../../../shared/schemas'
export default defineApi(async event => registerUser(event, await readInput(event, registerSchema)))
```

## server/api/comments/[id].delete.ts

```ts
export default defineApi(event => removeComment(event, paramId(event)))
```

## server/api/comments/index.post.ts

```ts
import { commentSchema } from '../../../shared/schemas'
export default defineApi(async event => createComment(event, await readInput(event, commentSchema)))
```

## server/api/contents/[id]/draft.put.ts

```ts
import { draftSchema } from '../../../../shared/schemas'
export default defineApi(async event => saveDraft(event, paramId(event), await readInput(event, draftSchema)))
```

## server/api/contents/[id]/index.delete.ts

```ts
export default defineApi(event => removeContent(event, paramId(event)))
```

## server/api/contents/[id]/review.post.ts

```ts
import { reviewSchema } from '../../../../shared/schemas'
export default defineApi(async event => reviewContent(event, paramId(event), await readInput(event, reviewSchema)))
```

## server/api/contents/[id]/submit.post.ts

```ts
import { submitSchema } from '../../../../shared/schemas'
export default defineApi(async event => submitContent(event, paramId(event), await readInput(event, submitSchema)))
```

## server/api/contents/index.get.ts

```ts
export default defineApi(async (event) => {
  const q = getQuery(event)
  const page = Math.max(1, Math.trunc(Number(q.page)) || 1)
  return listPublished(String(q.kind ?? 'article'), page)
})
```

## server/api/contents/index.post.ts

```ts
import { createContentSchema } from '../../../shared/schemas'
export default defineApi(async event => createContent(event, await readInput(event, createContentSchema)))
```

## server/api/me/address.delete.ts

```ts
export default defineApi(event => withdrawMembership(event))
```

## server/api/me/address.put.ts

```ts
import { addressSchema } from '../../../shared/schemas'
export default defineApi(async event => saveAddress(event, await readInput(event, addressSchema)))
```

## server/api/me/index.delete.ts

```ts
import { deleteAccountSchema } from '../../../shared/schemas'
export default defineApi(async event => deleteAccount(event, (await readInput(event, deleteAccountSchema)).password))
```

## server/api/polls/[id]/vote.post.ts

```ts
import { voteSchema } from '../../../../shared/schemas'
export default defineApi(async event => castVote(event, paramId(event), (await readInput(event, voteSchema)).optionNo))
```

## server/api/polls/index.post.ts

```ts
import { pollSchema } from '../../../shared/schemas'
export default defineApi(async event => createPoll(event, await readInput(event, pollSchema)))
```

## server/middleware/01.security.ts

```ts
import { randomUUID } from 'node:crypto'

export default defineEventHandler((event) => {
  event.context.requestId = randomUUID()
  setResponseHeaders(event, {
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=63072000; includeSubDomains',
  })
  // Anti-CSRF: permintaan yang mengubah data wajib berasal dari situs sendiri.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(event.method)) {
    const origin = getRequestHeader(event, 'origin')
    if (origin && new URL(origin).host !== getRequestHost(event)) {
      throw createError({ statusCode: 403, statusMessage: 'Origin ditolak' })
    }
  }
})
```

## server/middleware/02.session.ts

```ts
export default defineEventHandler(async (event) => {
  if (!event.path.startsWith('/api/')) return
  const token = getCookie(event, 'sid')
  if (!token) return
  // Izin dibaca ulang pada setiap permintaan agar pencabutan langsung berlaku.
  const [row] = await query(
    `SELECT u.id, u.is_admin, u.status,
            COALESCE(array_agg(p.code) FILTER (WHERE p.code IS NOT NULL), '{}') AS permissions
     FROM sessions s JOIN users u ON u.id=s.user_id
     LEFT JOIN user_permissions p ON p.user_id=u.id
     WHERE s.token_hash=$1 AND s.expires_at>now() AND u.status<>'locked'
     GROUP BY u.id`, [sha256(token)])
  if (row) {
    event.context.user = { id: Number(row.id), isAdmin: row.is_admin, status: row.status, permissions: new Set(row.permissions) }
  }
})
```

## server/services/account.service.ts

```ts
import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { addressSchema, permissionChangeSchema } from '../../shared/schemas'

export async function changePermissions(event: H3Event, userId: number, input: z.output<typeof permissionChangeSchema>) {
  const admin = await requireAdmin(event)
  return transaction(async (db) => {
    const locked = await db.query(
      `SELECT code FROM permissions WHERE (lock_state='always_off' AND code=ANY($1))
       OR (lock_state='always_on' AND code=ANY($2))`, [input.grant, input.revoke])
    if (locked.rowCount) throw new AppError('VALIDATION', 'Izin terkunci tidak dapat diubah.')
    for (const code of input.grant)
      await db.query('INSERT INTO user_permissions VALUES($1,$2) ON CONFLICT DO NOTHING', [userId, code])
    await db.query('DELETE FROM user_permissions WHERE user_id=$1 AND code=ANY($2)', [userId, input.revoke])
    await writeAudit(db, event, { action: 'permission.change', userId: admin.id, targetType: 'user', targetId: userId })
    const rows = await db.query('SELECT code FROM user_permissions WHERE user_id=$1 ORDER BY code', [userId])
    return { permissions: rows.rows.map(r => r.code as string) }
  })
}

export async function saveAddress(event: H3Event, input: z.output<typeof addressSchema>) {
  const user = requireUser(event)
  await assertPassword(user.id, input.password)
  return transaction(async (db) => {
    const minor = await db.query(
      "SELECT 1 FROM users WHERE id=$1 AND birth_date > now()-interval '18 years'", [user.id])
    if (minor.rowCount) {
      const ok = await db.query('SELECT 1 FROM guardian_consents WHERE user_id=$1 AND verified_at IS NOT NULL', [user.id])
      if (!ok.rowCount) throw new AppError('FORBIDDEN', 'Persetujuan wali belum diverifikasi.')
    }
    const enc = (v?: string) => (v ? encryptField(v) : null)
    await db.query(
      `INSERT INTO addresses(user_id,region_code,postal_code,street_enc,rt_enc,rw_enc,landmark_enc,lat_enc,lng_enc)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)
       ON CONFLICT(user_id) DO UPDATE SET region_code=$2, postal_code=$3, street_enc=$4, rt_enc=$5,
       rw_enc=$6, landmark_enc=$7, lat_enc=$8, lng_enc=$9, updated_at=now()`,
      [user.id, input.regionCode, input.postalCode, enc(input.street), enc(input.rt), enc(input.rw),
        enc(input.landmark), enc(String(input.lat)), enc(String(input.lng))])
    await db.query(
      `INSERT INTO memberships(user_id,consented_at,consent_version)
       SELECT $1,now(),'1' WHERE NOT EXISTS(SELECT 1 FROM memberships WHERE user_id=$1 AND withdrawn_at IS NULL)`, [user.id])
    await writeAudit(db, event, { action: 'address.save', userId: user.id })
    return { member: true }
  })
}

export async function withdrawMembership(event: H3Event) {
  const user = requireUser(event)
  return transaction(async (db) => {
    await db.query('DELETE FROM addresses WHERE user_id=$1', [user.id])
    await db.query('UPDATE memberships SET withdrawn_at=now() WHERE user_id=$1 AND withdrawn_at IS NULL', [user.id])
    await writeAudit(db, event, { action: 'address.withdraw', userId: user.id })
    return { member: false }
  })
}

export async function listMembers(event: H3Event) {
  const admin = await requireAdmin(event)
  return transaction(async (db) => {
    const rows = await db.query(
      `SELECT u.id, u.display_name, a.region_code, a.postal_code, a.street_enc, a.lat_enc, a.lng_enc
       FROM addresses a JOIN users u ON u.id=a.user_id ORDER BY u.display_name`)
    await writeAudit(db, event, { action: 'address.view', userId: admin.id })
    return rows.rows.map(r => ({
      userId: Number(r.id), name: r.display_name as string, regionCode: r.region_code as string,
      postalCode: r.postal_code as string, street: decryptField(r.street_enc),
      lat: Number(decryptField(r.lat_enc)), lng: Number(decryptField(r.lng_enc)),
    }))
  })
}

export async function deleteAccount(event: H3Event, password: string) {
  const user = requireUser(event)
  if (user.isAdmin) throw new AppError('FORBIDDEN', 'Admin bawaan tidak dapat dihapus.')
  await assertPassword(user.id, password)
  await transaction(async (db) => {
    await writeAudit(db, event, { action: 'auth.delete-account', userId: user.id })
    await db.query('DELETE FROM users WHERE id=$1', [user.id])
  })
  deleteCookie(event, 'sid')
  return { deleted: true }
}
```

## server/services/auth.service.ts

```ts
import type { H3Event } from 'h3'
import { hash, verify } from '@node-rs/argon2'
import type { z } from 'zod'
import type { loginSchema, registerSchema } from '../../shared/schemas'
import { LIMITS } from '../../shared/constants/limits'

const ageOf = (birth: string) => Math.floor((Date.now() - Date.parse(birth)) / 31_557_600_000)

export async function registerUser(event: H3Event, input: z.output<typeof registerSchema>) {
  const age = ageOf(input.birthDate)
  if (age < 0) throw new AppError('VALIDATION', undefined, { birthDate: 'Tanggal tidak sah.' })
  if (age < 18 && (!input.guardianName || !input.guardianEmail || input.guardianEmail === input.email))
    throw new AppError('VALIDATION', undefined, { guardianEmail: 'Data wali wajib dan berbeda dari email Anda.' })
  const passwordHash = await hash(input.password)
  return transaction(async (db) => {
    const reserved = await db.query('SELECT 1 FROM reserved_usernames WHERE username=$1 AND release_at>now()', [input.username])
    if (reserved.rowCount) throw new AppError('CONFLICT', 'Nama pengguna tidak tersedia.')
    const userId = Number((await db.query(
      `INSERT INTO users(username,email,password_hash,display_name,birth_date)
       VALUES($1,$2,$3,$4,$5) RETURNING id`,
      [input.username, input.email, passwordHash, input.displayName, input.birthDate])).rows[0].id)
    await db.query('INSERT INTO user_permissions(user_id,code) SELECT $1,code FROM permissions WHERE is_default', [userId])
    await db.query('INSERT INTO user_settings(user_id) VALUES($1)', [userId])
    if (age < 18) await db.query('INSERT INTO guardian_consents VALUES($1,$2,$3)', [userId, input.guardianName, input.guardianEmail])
    await db.query('INSERT INTO email_jobs(recipient,template,payload) VALUES($1,$2,$3)', [input.email, 'verify-email', { userId }])
    await writeAudit(db, event, { action: 'auth.register', userId })
    return { userId, status: 'unverified' as const }
  })
}

export async function login(event: H3Event, input: z.output<typeof loginSchema>) {
  await rateLimit(`login:${getRequestIP(event) ?? '-'}:${input.login}`, LIMITS.login.maxFails, LIMITS.login.windowSec)
  const [u] = await query(
    `SELECT u.id, u.password_hash, u.is_admin, u.status, t.secret_enc
     FROM users u LEFT JOIN user_totp t ON t.user_id=u.id AND t.enabled_at IS NOT NULL
     WHERE u.email=$1 OR u.username=$1`, [input.login])
  const valid = u ? await verify(u.password_hash, input.password) : false
  const needsOtp = u?.is_admin || u?.secret_enc
  const otpValid = !needsOtp || (!!u?.secret_enc && !!input.otp
    && verifyTotp(Buffer.from(decryptField(u.secret_enc), 'base64'), input.otp))
  if (!valid || !otpValid || u!.status === 'locked') {
    await transaction(db => writeAudit(db, event, { action: 'auth.login', userId: u && Number(u.id), success: false }))
    throw new AppError('UNAUTHENTICATED', 'Data masuk atau kode salah.')
  }
  const token = randomToken()
  const seconds = u!.is_admin ? LIMITS.adminSessionMinutes * 60 : LIMITS.sessionDays * 86_400
  await transaction(async (db) => {
    await db.query(`INSERT INTO sessions(token_hash,user_id,device,expires_at)
      VALUES($1,$2,$3,now()+make_interval(secs=>$4))`,
      [sha256(token), u!.id, getRequestHeader(event, 'user-agent')?.slice(0, 200) ?? null, seconds])
    await writeAudit(db, event, { action: 'auth.login', userId: Number(u!.id) })
  })
  setCookie(event, 'sid', token, { httpOnly: true, secure: !import.meta.dev, sameSite: 'lax', path: '/', maxAge: seconds })
  return { userId: Number(u!.id), isAdmin: u!.is_admin as boolean }
}

export async function logout(event: H3Event) {
  const user = requireUser(event)
  await transaction(async (db) => {
    await db.query('DELETE FROM sessions WHERE token_hash=$1', [sha256(getCookie(event, 'sid')!)])
    await writeAudit(db, event, { action: 'auth.logout', userId: user.id })
  })
  deleteCookie(event, 'sid')
  return { loggedOut: true }
}

export async function assertPassword(userId: number, password: string) {
  const [u] = await query('SELECT password_hash FROM users WHERE id=$1', [userId])
  if (!u || !(await verify(u.password_hash, password)))
    throw new AppError('VALIDATION', undefined, { password: 'Kata sandi salah.' })
}
```

## server/services/content.service.ts

```ts
import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { createContentSchema, draftSchema, reviewSchema, submitSchema } from '../../shared/schemas'
import { CONTENT_PERMS, type ContentKind } from '../../shared/constants/content'
import { LIMITS } from '../../shared/constants/limits'

export async function listPublished(kind: string, page: number) {
  const rows = await query(
    `SELECT c.id, c.kind, r.title, r.summary, u.username AS author, c.published_at AS "publishedAt"
     FROM contents c JOIN users u ON u.id=c.owner_id
     JOIN LATERAL (SELECT title, summary FROM content_revisions
                   WHERE content_id=c.id AND state='approved' ORDER BY revision_no DESC LIMIT 1) r ON true
     WHERE c.status='published' AND c.kind=$1
     ORDER BY c.published_at DESC LIMIT $2 OFFSET $3`,
    [kind, LIMITS.pageSize, (page - 1) * LIMITS.pageSize])
  return rows
}

async function findContent(db: Db, id: number) {
  const row = (await db.query('SELECT id, owner_id, kind, status FROM contents WHERE id=$1 FOR UPDATE', [id])).rows[0]
  if (!row) throw new AppError('NOT_FOUND')
  return { id, ownerId: Number(row.owner_id), kind: row.kind as ContentKind, status: row.status as string }
}
/** Konten orang lain diperlakukan seolah tidak ada. */
function assertOwner(content: { ownerId: number }, userId: number) {
  if (content.ownerId !== userId) throw new AppError('FORBIDDEN')
}

export async function createContent(event: H3Event, input: z.output<typeof createContentSchema>) {
  const user = await requirePermission(event, CONTENT_PERMS[input.kind].create)
  await rateLimit(`content:${user.id}`, LIMITS.contentsPerDay, 86_400)
  const direct = input.kind === 'discussion'
  if (direct && (!input.title || !input.body))
    throw new AppError('VALIDATION', undefined, { title: 'Judul dan isi pembuka wajib.' })
  return transaction(async (db) => {
    const id = Number((await db.query(
      `INSERT INTO contents(owner_id,kind,status,published_at)
       VALUES($1,$2,$3,CASE WHEN $3='published' THEN now() END) RETURNING id`,
      [user.id, input.kind, direct ? 'published' : 'draft'])).rows[0].id)
    await db.query('INSERT INTO content_topics VALUES($1,$2)', [id, input.topicId])
    if (input.kind === 'work') await db.query("INSERT INTO work_details(content_id,work_type) VALUES($1,'other')", [id])
    if (direct) await db.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,body,state) VALUES($1,1,$2,$3,'approved')`,
      [id, input.title, input.body])
    await writeAudit(db, event, { action: 'content.create', userId: user.id, targetType: input.kind, targetId: id })
    return { id, status: direct ? 'published' : 'draft' }
  })
}

export async function saveDraft(event: H3Event, id: number, input: z.output<typeof draftSchema>) {
  const user = requireUser(event)
  return transaction(async (db) => {
    assertOwner(await findContent(db, id), user.id)
    const result = await db.query(
      `INSERT INTO content_drafts(content_id,part_no,ciphertext,iv) VALUES($1,$2,$3,$4)
       ON CONFLICT(content_id,part_no) DO UPDATE
       SET ciphertext=EXCLUDED.ciphertext, iv=EXCLUDED.iv, version=content_drafts.version+1, updated_at=now()
       WHERE content_drafts.version=$5 RETURNING version`,
      [id, input.partNo, Buffer.from(input.ciphertext, 'base64'), Buffer.from(input.iv, 'base64'), input.version])
    if (!result.rowCount) throw new AppError('CONFLICT', 'Draf telah diubah di perangkat lain.')
    return { version: result.rows[0].version as number }
  })
}

export async function submitContent(event: H3Event, id: number, input: z.output<typeof submitSchema>) {
  const user = requireUser(event)
  return transaction(async (db) => {
    const content = await findContent(db, id)
    assertOwner(content, user.id)
    const perms = CONTENT_PERMS[content.kind]
    if (!perms.review) throw new AppError('BAD_REQUEST')
    if (content.status === 'published') {
      // Karya sastra hanya dapat diedit sebelum terbit (SEN-02); artikel memerlukan ART-04.
      if (content.kind !== 'article') throw new AppError('FORBIDDEN', 'Konten terbit tidak dapat diubah.')
      await requirePermission(event, 'ART-04')
    } else {
      await requirePermission(event, content.kind === 'work' ? 'SEN-02' : perms.create)
      await db.query("UPDATE contents SET status='pending' WHERE id=$1", [id])
    }
    const pending = await db.query("SELECT 1 FROM content_revisions WHERE content_id=$1 AND state='pending'", [id])
    if (pending.rowCount) throw new AppError('CONFLICT', 'Masih ada revisi yang menunggu peninjauan.')
    const revisionNo = (await db.query(
      'SELECT COALESCE(max(revision_no),0)+1 AS n FROM content_revisions WHERE content_id=$1', [id])).rows[0].n as number
    await db.query('INSERT INTO content_revisions(content_id,revision_no,title,summary,body) VALUES($1,$2,$3,$4,$5)',
      [id, revisionNo, input.title, input.summary, input.body])
    for (const url of new Set(input.sources))
      await db.query('INSERT INTO content_sources VALUES($1,$2,$3)', [id, revisionNo, url])
    await db.query('DELETE FROM content_drafts WHERE content_id=$1 AND part_no=0', [id])
    await writeAudit(db, event, { action: 'content.submit', userId: user.id, targetType: content.kind, targetId: id })
    return { revisionNo, state: 'pending' }
  })
}

export async function reviewContent(event: H3Event, id: number, input: z.output<typeof reviewSchema>) {
  const user = requireUser(event)
  return transaction(async (db) => {
    const content = await findContent(db, id)
    const code = CONTENT_PERMS[content.kind].review
    if (!code) throw new AppError('BAD_REQUEST')
    await requirePermission(event, code)
    if (content.ownerId === user.id && !user.isAdmin) throw new AppError('FORBIDDEN', 'Tidak dapat meninjau tulisan sendiri.')
    const state = input.approve ? 'approved' : 'rejected'
    const updated = await db.query(
      "UPDATE content_revisions SET state=$3 WHERE content_id=$1 AND revision_no=$2 AND state='pending'",
      [id, input.revisionNo, state])
    if (!updated.rowCount) throw new AppError('CONFLICT', 'Revisi sudah ditindak.')
    await db.query('INSERT INTO reviews(content_id,revision_no,reviewer_id,approved,reason) VALUES($1,$2,$3,$4,$5)',
      [id, input.revisionNo, user.id, input.approve, input.reason ?? null])
    if (input.approve)
      await db.query("UPDATE contents SET status='published', published_at=COALESCE(published_at,now()) WHERE id=$1", [id])
    else if (content.status !== 'published')
      await db.query("UPDATE contents SET status='rejected' WHERE id=$1", [id])
    await writeAudit(db, event, { action: `content.${input.approve ? 'publish' : 'reject'}`, userId: user.id, targetType: content.kind, targetId: id })
    return { state }
  })
}

export async function removeContent(event: H3Event, id: number) {
  const user = requireUser(event)
  return transaction(async (db) => {
    const content = await findContent(db, id)
    const own = content.ownerId === user.id
    if (own) await requirePermission(event, CONTENT_PERMS[content.kind].removeOwn)
    else if (content.kind === 'article') await requirePermission(event, 'ART-08')
    else if (!user.isAdmin) throw new AppError('FORBIDDEN')
    await db.query('DELETE FROM contents WHERE id=$1', [id])
    await writeAudit(db, event, { action: 'content.delete', userId: user.id, targetType: content.kind, targetId: id })
    return { deleted: true }
  })
}
```

## server/services/interaction.service.ts

```ts
import type { H3Event } from 'h3'
import type { z } from 'zod'
import type { commentSchema, pollSchema } from '../../shared/schemas'
import { CONTENT_PERMS, type ContentKind } from '../../shared/constants/content'
import { LIMITS } from '../../shared/constants/limits'

export async function createPoll(event: H3Event, input: z.output<typeof pollSchema>) {
  const user = await requirePermission(event, 'VOT-01')
  const ms = Date.parse(input.endsAt) - Date.now()
  if (ms < LIMITS.poll.minHours * 3_600_000 || ms > LIMITS.poll.maxDays * 86_400_000)
    throw new AppError('VALIDATION', undefined, { endsAt: 'Batas waktu 1 jam sampai 90 hari.' })
  return transaction(async (db) => {
    const id = Number((await db.query(
      "INSERT INTO contents(owner_id,kind,status,published_at) VALUES($1,'poll','published',now()) RETURNING id", [user.id])).rows[0].id)
    await db.query(`INSERT INTO content_revisions(content_id,revision_no,title,body,state) VALUES($1,1,$2,$3,'approved')`,
      [id, input.question, input.description ?? ''])
    await db.query('INSERT INTO poll_details VALUES($1,$2,$3)', [id, input.description ?? null, input.endsAt])
    for (const [i, label] of input.options.entries())
      await db.query('INSERT INTO poll_options VALUES($1,$2,$3)', [id, i + 1, label])
    await writeAudit(db, event, { action: 'content.create', userId: user.id, targetType: 'poll', targetId: id })
    return { id }
  })
}

export async function castVote(event: H3Event, pollId: number, optionNo: number) {
  const user = requireUser(event)
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Akun belum aktif.')
  return transaction(async (db) => {
    const open = await db.query(
      `SELECT 1 FROM poll_details p JOIN contents c ON c.id=p.content_id
       WHERE p.content_id=$1 AND p.ends_at>now() AND c.status='published'`, [pollId])
    if (!open.rowCount) throw new AppError('CONFLICT', 'Voting tidak tersedia atau sudah berakhir.')
    await db.query('INSERT INTO votes VALUES($1,$2,$3)', [pollId, user.id, optionNo])
    // Pilihan suara sengaja tidak dicatat.
    await writeAudit(db, event, { action: 'interaction.vote', userId: user.id, targetType: 'poll', targetId: pollId })
    return { voted: true }
  })
}

export async function createComment(event: H3Event, input: z.output<typeof commentSchema>) {
  const user = requireUser(event)
  await rateLimit(`comment:${user.id}`, LIMITS.commentsPerMinute, 60)
  return transaction(async (db) => {
    const target = (await db.query(
      input.contentId
        ? 'SELECT kind,status FROM contents WHERE id=$1'
        : 'SELECT c.kind,c.status FROM root_comments r JOIN contents c ON c.id=r.content_id WHERE r.comment_id=$1',
      [input.contentId ?? input.parentId])).rows[0]
    const code = target && CONTENT_PERMS[target.kind as ContentKind].comment
    if (!code || target.status !== 'published') throw new AppError('NOT_FOUND')
    await requirePermission(event, code)
    const id = Number((await db.query('INSERT INTO comments(author_id,body) VALUES($1,$2) RETURNING id', [user.id, input.body])).rows[0].id)
    if (input.contentId) await db.query('INSERT INTO root_comments VALUES($1,$2)', [id, input.contentId])
    else await db.query('INSERT INTO comment_replies VALUES($1,$2)', [id, input.parentId])
    await writeAudit(db, event, { action: 'interaction.comment', userId: user.id, targetType: 'comment', targetId: id })
    return { id }
  })
}

export async function removeComment(event: H3Event, id: number) {
  const user = requireUser(event)
  return transaction(async (db) => {
    const result = await db.query('DELETE FROM comments WHERE id=$1 AND author_id=$2', [id, user.id])
    if (!result.rowCount) throw new AppError('NOT_FOUND')
    await writeAudit(db, event, { action: 'interaction.comment-delete', userId: user.id, targetType: 'comment', targetId: id })
    return { deleted: true }
  })
}
```

## server/tasks/retention.ts

```ts
export default defineTask({
  meta: { name: 'retention', description: 'Menghapus log dan data sementara yang melewati masa simpan' },
  async run() {
    await query(
      `DELETE FROM audit_entries e WHERE e.at < now()-interval '12 months'
       OR e.actor_ref IN (SELECT actor_ref FROM deleted_actors WHERE deleted_at < now()-interval '6 months')`)
    await query('DELETE FROM sessions WHERE expires_at < now()')
    await query("DELETE FROM rate_limits WHERE window_start < now()-interval '2 days'")
    await query('DELETE FROM reserved_usernames WHERE release_at < now()')
    return { result: 'ok' }
  },
})
```

## server/utils/api.ts

```ts
import type { H3Event } from 'h3'
import type { ZodType, output } from 'zod'
import { ERRORS, type ErrorCode } from '../../shared/constants/errors'

export class AppError extends Error {
  constructor(public code: ErrorCode, message?: string, public fields?: Record<string, string>) {
    super(message ?? ERRORS[code][1])
  }
}
/** Pembungkus standar seluruh endpoint: amplop respons dan pemetaan galat. */
export function defineApi<T>(handler: (event: H3Event) => Promise<T>) {
  return defineEventHandler(async (event) => {
    const meta = { requestId: event.context.requestId as string }
    try {
      return { ok: true as const, data: await handler(event), meta }
    } catch (error) {
      const dbCode = (error as { code?: string }).code
      const known = error instanceof AppError ? error
        : dbCode === '23505' ? new AppError('CONFLICT')
        : dbCode === '23503' ? new AppError('BAD_REQUEST')
        : undefined
      if (!known) console.error(meta.requestId, error)
      const app = known ?? new AppError('INTERNAL')
      setResponseStatus(event, ERRORS[app.code][0])
      return { ok: false as const, error: { code: app.code, message: app.message, fields: app.fields }, meta }
    }
  })
}
export async function readInput<S extends ZodType>(event: H3Event, schema: S): Promise<output<S>> {
  const parsed = schema.safeParse(await readBody(event))
  if (parsed.success) return parsed.data
  const fields = Object.fromEntries(parsed.error.issues.map(i => [i.path.join('.'), i.message]))
  throw new AppError('VALIDATION', undefined, fields)
}
export function paramId(event: H3Event, name = 'id') {
  const value = Number(getRouterParam(event, name))
  if (!Number.isInteger(value) || value < 1) throw new AppError('NOT_FOUND')
  return value
}
```

## server/utils/audit.ts

```ts
import type { H3Event } from 'h3'
import type { Db } from './db'

export interface AuditInput {
  action: string
  userId?: number
  targetType?: string
  targetId?: number
  success?: boolean
}
/** Menulis log berantai hash dalam transaksi pemanggil. */
export async function writeAudit(db: Db, event: H3Event, input: AuditInput) {
  let actor: string | null = null
  if (input.userId) {
    const r = await db.query(
      `INSERT INTO actor_identities(user_id) VALUES($1)
       ON CONFLICT(user_id) DO UPDATE SET user_id=EXCLUDED.user_id RETURNING actor_ref`, [input.userId])
    actor = r.rows[0].actor_ref
  }
  await db.query('INSERT INTO actions(code,category) VALUES($1,$2) ON CONFLICT DO NOTHING',
    [input.action, input.action.split('.')[0]])
  await db.query('SELECT pg_advisory_xact_lock(7001)')
  const prev = (await db.query('SELECT entry_hash FROM audit_chain ORDER BY seq DESC LIMIT 1')).rows[0]?.entry_hash ?? null
  const hash = sha256(JSON.stringify([prev, new Date().toISOString(), actor, input, event.context.requestId]))
  const seq = (await db.query('INSERT INTO audit_chain(entry_hash,prev_hash) VALUES($1,$2) RETURNING seq', [hash, prev])).rows[0].seq
  await db.query(
    'INSERT INTO audit_entries(seq,actor_ref,action_code,target_type,target_id,success) VALUES($1,$2,$3,$4,$5,$6)',
    [seq, actor, input.action, input.targetType ?? null, input.targetId ?? null, input.success ?? true])
  await db.query('INSERT INTO audit_contexts(seq,ip,device) VALUES($1,$2,$3)',
    [seq, getRequestIP(event) ?? null, getRequestHeader(event, 'user-agent')?.slice(0, 200) ?? null])
}
```

## server/utils/crypto.ts

```ts
import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
export const randomToken = () => randomBytes(32).toString('base64url')

function dataKey() {
  const key = Buffer.from(useRuntimeConfig().dataKey, 'base64')
  if (key.length !== 32) throw new Error('NUXT_DATA_KEY harus 32 byte')
  return key
}
/** AES-256-GCM. Keluaran: iv(12) | tag(16) | ciphertext */
export function encryptField(plain: string): Buffer {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', dataKey(), iv)
  const body = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), body])
}
export function decryptField(data: Buffer): string {
  const decipher = createDecipheriv('aes-256-gcm', dataKey(), data.subarray(0, 12))
  decipher.setAuthTag(data.subarray(12, 28))
  return Buffer.concat([decipher.update(data.subarray(28)), decipher.final()]).toString('utf8')
}
/** TOTP (RFC 6238), SHA-1, 30 detik, toleransi satu langkah. */
export function verifyTotp(secret: Buffer, code: string, now = Date.now()) {
  return [-1, 0, 1].some((drift) => {
    const counter = Buffer.alloc(8)
    counter.writeBigUInt64BE(BigInt(Math.floor(now / 30_000) + drift))
    const hash = createHmac('sha1', secret).update(counter).digest()
    const offset = hash[hash.length - 1]! & 0xf
    const value = (hash.readUInt32BE(offset) & 0x7fffffff) % 1_000_000
    return timingSafeEqual(Buffer.from(String(value).padStart(6, '0')), Buffer.from(code))
  })
}
```

## server/utils/db.ts

```ts
import pg from 'pg'

let pool: pg.Pool | undefined
export type Db = pg.PoolClient

export function getPool() {
  pool ??= new pg.Pool({ connectionString: useRuntimeConfig().databaseUrl, max: 20 })
  return pool
}
export async function query<T extends pg.QueryResultRow = any>(sql: string, params: unknown[] = []) {
  return (await getPool().query<T>(sql, params)).rows
}
/** Menjalankan fn dalam satu transaksi; dibatalkan bila terjadi galat. */
export async function transaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await getPool().connect()
  try {
    await db.query('BEGIN')
    const result = await fn(db)
    await db.query('COMMIT')
    return result
  } catch (error) {
    await db.query('ROLLBACK')
    throw error
  } finally {
    db.release()
  }
}
```

## server/utils/guard.ts

```ts
import type { H3Event } from 'h3'

export interface SessionUser { id: number; isAdmin: boolean; status: string; permissions: Set<string> }

export function requireUser(event: H3Event): SessionUser {
  const user = event.context.user as SessionUser | undefined
  if (!user) throw new AppError('UNAUTHENTICATED')
  return user
}
export async function requirePermission(event: H3Event, code: string): Promise<SessionUser> {
  const user = requireUser(event)
  if (user.status !== 'active') throw new AppError('FORBIDDEN', 'Akun belum aktif.')
  if (user.isAdmin || user.permissions.has(code)) return user
  return deny(event, user.id, code)
}
/** Sesi admin hanya dibuat setelah kode dua langkah benar (lihat auth.service). */
export async function requireAdmin(event: H3Event) {
  const user = requireUser(event)
  if (user.isAdmin) return user
  return deny(event, user.id, 'ADMIN')
}
export async function deny(event: H3Event, userId: number, target: string): Promise<never> {
  await transaction(db => writeAudit(db, event, { action: 'access.denied', userId, targetType: target, success: false }))
  throw new AppError('FORBIDDEN')
}
```

## server/utils/rateLimit.ts

```ts
/** Hitungan per jendela waktu, disimpan di basis data agar berlaku lintas instans. */
export async function rateLimit(bucket: string, max: number, windowSec: number) {
  const [row] = await query<{ hits: number }>(
    `INSERT INTO rate_limits(bucket,window_start,hits)
     VALUES($1, to_timestamp(floor(extract(epoch FROM now())/$2::int)*$2::int), 1)
     ON CONFLICT(bucket,window_start) DO UPDATE SET hits=rate_limits.hits+1 RETURNING hits`,
    [bucket, windowSec])
  if (row!.hits > max) throw new AppError('RATE_LIMITED')
}
```

## shared/constants/content.ts

```ts
export type ContentKind = 'article' | 'work' | 'discussion' | 'poll' | 'collab' | 'event' | 'report'
/** Kode izin per jenis konten. */
export const CONTENT_PERMS: Record<ContentKind, { create: string; removeOwn: string; review?: string; comment?: string }> = {
  article: { create: 'ART-03', removeOwn: 'ART-06', review: 'ART-11', comment: 'ART-05' },
  work: { create: 'SEN-01', removeOwn: 'SEN-03', review: 'SEN-06', comment: 'SEN-05' },
  discussion: { create: 'DSK-01', removeOwn: 'DSK-03', comment: 'DSK-07' },
  poll: { create: 'VOT-01', removeOwn: 'VOT-03', comment: 'VOT-05' },
  collab: { create: 'BKS-01', removeOwn: 'BKS-03', review: 'BKS-02', comment: 'BKS-04' },
  event: { create: 'EVT-01', removeOwn: 'EVT-03', review: 'EVT-04' },
  report: { create: 'LAP-01', removeOwn: 'LAP-03', review: 'LAP-04' },
}
```

## shared/constants/errors.ts

```ts
export const ERRORS = {
  BAD_REQUEST: [400, 'Permintaan tidak dapat diproses.'],
  UNAUTHENTICATED: [401, 'Silakan masuk terlebih dahulu.'],
  FORBIDDEN: [403, 'Anda tidak memiliki izin untuk tindakan ini.'],
  NOT_FOUND: [404, 'Data tidak ditemukan.'],
  CONFLICT: [409, 'Data berubah atau sudah ada.'],
  VALIDATION: [422, 'Periksa kembali isian Anda.'],
  RATE_LIMITED: [429, 'Terlalu banyak permintaan. Coba beberapa saat lagi.'],
  INTERNAL: [500, 'Terjadi gangguan pada sistem.'],
} as const
export type ErrorCode = keyof typeof ERRORS
```

## shared/constants/limits.ts

```ts
export const LIMITS = {
  username: /^[a-z0-9_]{3,30}$/,
  passwordMin: 12,
  title: { min: 5, max: 150 },
  summary: { min: 50, max: 200 },
  body: { min: 100, max: 50_000 },
  comment: { min: 1, max: 2000 },
  poll: { minOptions: 2, maxOptions: 10, minHours: 1, maxDays: 90 },
  login: { maxFails: 5, windowSec: 900 },
  commentsPerMinute: 10,
  contentsPerDay: 20,
  sessionDays: 30,
  adminSessionMinutes: 30,
  pageSize: 20,
} as const
```

## shared/schemas/index.ts

```ts
import { z } from 'zod'
import { LIMITS } from '../constants/limits'

const text = (min: number, max: number) => z.string().trim().min(min).max(max)
export const id = z.coerce.number().int().positive()

export const registerSchema = z.object({
  displayName: text(2, 50),
  username: z.string().trim().regex(LIMITS.username),
  email: z.email().toLowerCase(),
  birthDate: z.iso.date(),
  password: z.string().min(LIMITS.passwordMin).max(128),
  guardianName: text(2, 50).optional(),
  guardianEmail: z.email().toLowerCase().optional(),
  privacyAccepted: z.literal(true),
})
export const loginSchema = z.object({
  login: text(3, 254).toLowerCase(),
  password: z.string().min(1).max(128),
  otp: z.string().regex(/^\d{6}$/).optional(),
})
export const createContentSchema = z.object({
  kind: z.enum(['article', 'work', 'discussion']),
  topicId: id,
  title: text(LIMITS.title.min, LIMITS.title.max).optional(),
  body: text(20, 5000).optional(),
})
export const draftSchema = z.object({
  partNo: z.number().int().min(0),
  version: z.number().int().min(0),
  ciphertext: z.base64().max(300_000),
  iv: z.base64().max(32),
})
export const submitSchema = z.object({
  title: text(LIMITS.title.min, LIMITS.title.max),
  summary: text(LIMITS.summary.min, LIMITS.summary.max),
  body: text(LIMITS.body.min, LIMITS.body.max),
  sources: z.array(z.url({ protocol: /^https$/ })).max(20).default([]),
})
export const reviewSchema = z.object({
  revisionNo: z.number().int().positive(),
  approve: z.boolean(),
  reason: text(10, 500).optional(),
}).refine(v => v.approve || v.reason, { path: ['reason'], message: 'Alasan wajib diisi.' })
export const pollSchema = z.object({
  question: text(LIMITS.title.min, LIMITS.title.max),
  description: text(0, 1000).optional(),
  options: z.array(text(1, 100)).min(LIMITS.poll.minOptions).max(LIMITS.poll.maxOptions)
    .refine(a => new Set(a.map(s => s.toLowerCase())).size === a.length, 'Pilihan harus unik.'),
  endsAt: z.iso.datetime({ offset: true }),
})
export const voteSchema = z.object({ optionNo: z.number().int().min(1).max(10) })
export const commentSchema = z.object({
  contentId: id.optional(),
  parentId: id.optional(),
  body: text(LIMITS.comment.min, LIMITS.comment.max),
}).refine(v => !!v.contentId !== !!v.parentId, { path: ['contentId'], message: 'Isi contentId atau parentId.' })
export const permissionChangeSchema = z.object({
  grant: z.array(z.string().max(10)).default([]),
  revoke: z.array(z.string().max(10)).default([]),
})
export const addressSchema = z.object({
  regionCode: text(2, 20),
  postalCode: z.string().regex(/^\d{5}$/),
  street: text(5, 150),
  rt: z.string().regex(/^\d{1,3}$/).optional(),
  rw: z.string().regex(/^\d{1,3}$/).optional(),
  landmark: text(0, 100).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  consent: z.literal(true),
  password: z.string().min(1).max(128),
})
export const deleteAccountSchema = z.object({
  password: z.string().min(1).max(128),
  confirm: z.enum(['HAPUS', 'DELETE']),
})
```

## shared/types/api.ts

```ts
export interface ApiMeta { requestId: string; page?: number; hasMore?: boolean }
export interface ApiOk<T> { ok: true; data: T; meta: ApiMeta }
export interface ApiFail {
  ok: false
  error: { code: string; message: string; fields?: Record<string, string> }
  meta: ApiMeta
}
export type ApiResponse<T> = ApiOk<T> | ApiFail
```
