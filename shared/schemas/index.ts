import { z } from 'zod'

export const registerSchema = z.object({
  username: z.string().regex(/^[a-z0-9_]+$/, 'Gunakan huruf kecil, angka, dan garis bawah').min(3).max(30),
  email: z.email(),
  displayName: z.string().trim().min(2).max(50),
  birthDate: z.iso.date().refine((value) => value <= new Date().toISOString().slice(0, 10), 'Tanggal lahir tidak boleh di masa depan'),
  password: z.string().min(12).max(128),
  guardianName: z.string().trim().min(2).max(100).optional(),
  guardianEmail: z.email().optional(),
  privacyAccepted: z.literal(true)
}).refine((value) => {
  const birthDate = new Date(`${value.birthDate}T00:00:00Z`)
  const today = new Date()
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDifference = today.getUTCMonth() - birthDate.getUTCMonth()
  if (monthDifference < 0 || (monthDifference === 0 && today.getUTCDate() < birthDate.getUTCDate())) {
    age -= 1
  }
  if (age >= 18) return true
  return !!value.guardianName && !!value.guardianEmail
    && value.guardianEmail.toLowerCase() !== value.email.toLowerCase()
}, { message: 'Nama dan email wali wajib, dan email wali harus berbeda dari email pengguna' })

export const loginSchema = z.object({
  login: z.string().trim().min(3).max(254),
  password: z.string().min(12).max(128),
  otp: z.string().regex(/^\d{6}$/).optional()
})

export const settingsSchema = z.object({
  theme: z.enum(['malam_mimpi', 'terang', 'gelap', 'sepia', 'biru_laut', 'kontras_tinggi', 'perangkat']),
  locale: z.enum(['id', 'en']),
  fontSize: z.number().int().min(14).max(24)
})

export const profileSchema = z.object({
  displayName: z.string().trim().min(2).max(50),
  bio: z.string().trim().max(500).optional()
})

export const deleteAccountSchema = z.object({
  password: z.string().min(12).max(128),
  confirmation: z.enum(['HAPUS', 'DELETE'])
})

export const exportAccountSchema = z.object({
  password: z.string().min(12).max(128)
})

export const verifyEmailSchema = z.object({
  token: z.string().min(32).max(128)
})

export const guardianConsentSchema = z.object({
  token: z.string().min(32).max(128)
})

export const forgotPasswordSchema = z.object({
  email: z.email()
})

export const resetPasswordSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(128)
})

export const totpSchema = z.object({
  otp: z.string().regex(/^\d{6}$/).optional()
})

export const permissionChangeSchema = z.object({
  userId: z.number().int().positive(),
  codes: z.array(z.string().regex(/^[A-Z]{3}-[0-9]{2}$/)).max(100).refine((codes) => new Set(codes).size === codes.length),
  expectedCodes: z.array(z.string().regex(/^[A-Z]{3}-[0-9]{2}$/)).max(100).refine((codes) => new Set(codes).size === codes.length),
  otp: z.string().regex(/^\d{6}$/)
})

export const adminUserSearchSchema = z.object({
  search: z.string().trim().min(2).max(100).optional()
})

export const roleTemplateSchema = z.object({
  name: z.string().trim().min(3).max(40),
  codes: z.array(z.string().regex(/^[A-Z]{3}-[0-9]{2}$/)).min(1).max(100)
    .refine((codes) => new Set(codes).size === codes.length),
  expectedName: z.string().trim().min(3).max(40).optional(),
  expectedCodes: z.array(z.string().regex(/^[A-Z]{3}-[0-9]{2}$/)).max(100)
    .refine((codes) => new Set(codes).size === codes.length).optional(),
  reapply: z.boolean().default(false),
  otp: z.string().regex(/^\d{6}$/)
}).refine((value) => (value.expectedName === undefined) === (value.expectedCodes === undefined), {
  message: 'Data versi level tidak lengkap'
})

export const createRoleTemplateSchema = roleTemplateSchema.refine((value) =>
  value.expectedName === undefined && value.expectedCodes === undefined && !value.reapply, {
  message: 'Data pembaruan tidak berlaku saat membuat level'
})

export const updateRoleTemplateSchema = roleTemplateSchema.refine((value) =>
  value.expectedName !== undefined && value.expectedCodes !== undefined, {
  message: 'Versi level saat ini wajib dikirim'
})

export const applyRoleSchema = z.object({
  roleId: z.number().int().positive(),
  otp: z.string().regex(/^\d{6}$/)
})

export const removeRoleSchema = z.object({
  otp: z.string().regex(/^\d{6}$/)
})

export const auditFilterSchema = z.object({
  from: z.iso.date().optional(),
  to: z.iso.date().optional(),
  actor: z.string().trim().min(2).max(100).optional(),
  category: z.enum(['account', 'permission', 'content', 'interaction', 'system']).optional(),
  result: z.enum(['success', 'denied']).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  export: z.enum(['true', 'false']).default('false')
}).refine((value) => {
  if (!value.from || !value.to) return true
  const start = new Date(`${value.from}T00:00:00Z`)
  const year = start.getUTCFullYear()
  const month = start.getUTCMonth() + 1
  const day = start.getUTCDate()
  const finalDay = new Date(Date.UTC(year + 1, month, 0)).getUTCDate()
  const latestAllowed = Date.UTC(year + 1, month - 1, Math.min(day, finalDay))
  const requestedEnd = Date.parse(`${value.to}T00:00:00Z`)
  return requestedEnd >= Date.parse(`${value.from}T00:00:00Z`) && requestedEnd <= latestAllowed
}, { message: 'Rentang tanggal maksimal 12 bulan dan tanggal akhir tidak boleh sebelum tanggal awal' })

const topicScopesSchema = z.array(z.enum(['article', 'discussion']))
  .min(1)
  .max(2)
  .refine((scopes) => new Set(scopes).size === scopes.length, 'Cakupan harus unik')

export const topicSchema = z.object({
  nameId: z.string().trim().min(2).max(50),
  nameEn: z.string().trim().min(2).max(50),
  parentId: z.number().int().positive().nullable().optional(),
  scopes: topicScopesSchema
})

export const updateTopicSchema = topicSchema.extend({
  expectedNameId: z.string().trim().min(2).max(50),
  expectedNameEn: z.string().trim().min(2).max(50),
  expectedParentId: z.number().int().positive().nullable(),
  expectedScopes: topicScopesSchema
})

export const topicIdSchema = z.object({
  id: z.coerce.number().int().positive()
})

export const topicListQuerySchema = z.object({
  kind: z.enum(['article', 'discussion']).default('article')
})

export const searchQuerySchema = z.object({
  q: z.string().trim().min(2).max(100),
  kind: z.enum(['article', 'literary', 'discussion', 'poll', 'event', 'collaboration', 'report']).optional(),
  topicId: z.coerce.number().int().positive().optional(),
  sort: z.enum(['relevance', 'recent']).default('relevance'),
  page: z.coerce.number().int().min(1).max(100_000).default(1)
})

export const createContentSchema = z.object({
  title: z.string().trim().min(5).max(150),
  topicId: z.number().int().positive(),
  subtopicId: z.number().int().positive().optional(),
  summary: z.string().trim().min(50).max(200),
  body: z.string().trim().min(100).max(50_000),
  sources: z.array(z.url().refine((value) => value.startsWith('https://'), 'Sumber harus HTTPS')).max(20).default([])
})

export const draftSchema = z.object({
  partNo: z.number().int().positive().max(100).default(1),
  version: z.number().int().positive(),
  ciphertext: z.string().min(1).max(100_000),
  iv: z.string().min(1).max(100)
})

export const submitSchema = z.object({
  title: z.string().trim().min(5).max(150),
  summary: z.string().trim().min(50).max(200),
  body: z.string().trim().min(100).max(50_000),
  sources: z.array(z.url().refine((value) => value.startsWith('https://'), 'Sumber harus HTTPS')).max(20).default([])
})

export const reviewSchema = z.object({
  revisionNo: z.number().int().positive(),
  approved: z.boolean(),
  reason: z.string().trim().max(500).optional()
}).refine((value) => value.approved || !!value.reason?.trim(), {
  message: 'Alasan wajib bila revisi ditolak'
})

export const reviewRevisionQuerySchema = z.object({
  revisionNo: z.coerce.number().int().positive()
})

export const discussionSchema = z.object({
  title: z.string().trim().min(5).max(150),
  topicId: z.number().int().positive(),
  subtopicId: z.number().int().positive().optional(),
  body: z.string().trim().min(20).max(5000)
})

export const discussionListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  topicId: z.coerce.number().int().positive().optional()
})

const literaryWorkFields = {
  workType: z.enum(['novel', 'cerpen', 'puisi', 'lainnya']),
  title: z.string().trim().min(5).max(150),
  synopsis: z.string().trim().min(20).max(500),
  contentWarning: z.string().trim().max(100).optional()
}

export const literaryWorkSchema = z.object({
  ...literaryWorkFields,
  body: z.string().trim().max(50_000),
  chapterTitle: z.string().trim().min(1).max(150).optional()
}).refine((value) => {
  if (value.workType === 'novel') return Boolean(value.chapterTitle) && value.body.length >= 100
  if (value.workType === 'puisi') return value.body.length >= 10 && value.body.length <= 10_000
  return value.body.length >= 100 && value.body.length <= 50_000
}, { message: 'Isi karya atau bab pertama tidak memenuhi batas panjang' })

export const literarySubmissionSchema = z.object({
  ...literaryWorkFields,
  body: z.string().trim().max(50_000).optional()
}).refine((value) => {
  if (value.workType === 'novel') return value.body === undefined || value.body.length <= 50_000
  if (value.workType === 'puisi') return Boolean(value.body && value.body.length >= 10 && value.body.length <= 10_000)
  return Boolean(value.body && value.body.length >= 100 && value.body.length <= 50_000)
}, { message: 'Isi karya tidak memenuhi batas panjang' })

export const chapterSchema = z.object({
  title: z.string().trim().min(1).max(150),
  body: z.string().trim().min(100).max(50_000)
})

export const chapterReviewSchema = reviewSchema

export const literaryRevisionMetadataSchema = z.object({
  workType: z.enum(['novel', 'cerpen', 'puisi', 'lainnya']),
  contentWarning: z.string().trim().max(100).optional()
})

export const pollSchema = z.object({
  question: z.string().trim().min(5).max(150),
  description: z.string().trim().max(1000).optional(),
  options: z.array(z.string().trim().min(1).max(100)).min(2).max(10).refine((values) => new Set(values).size === values.length, 'Pilihan harus unik'),
  endsAt: z.iso.datetime().refine((value) => {
    const endsAt = Date.parse(value)
    const now = Date.now()
    return endsAt - now >= 60 * 60 * 1000 && endsAt - now <= 90 * 24 * 60 * 60 * 1000
  }, 'Batas waktu harus 1 jam sampai 90 hari')
})

export const collaborationSchema = z.object({
  title: z.string().trim().min(5).max(150),
  collabType: z.enum(['bantuan', 'kerjasama']),
  description: z.string().trim().min(50).max(10_000),
  organizer: z.string().trim().min(2).max(100),
  publicContact: z.string().trim().max(254).refine((value) => {
    return z.email().safeParse(value).success || /^\+?[0-9 -]{8,20}$/.test(value)
  }, 'Kontak harus email atau nomor telepon'),
  validUntil: z.iso.datetime().optional()
})

export const collaborationRevisionMetadataSchema = collaborationSchema.pick({
  collabType: true,
  organizer: true,
  publicContact: true,
  validUntil: true
})

export const eventSchema = z.object({
  title: z.string().trim().min(5).max(150),
  description: z.string().trim().min(50).max(10_000),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  mode: z.enum(['tatap_muka', 'daring', 'campuran']),
  location: z.string().trim().max(200).optional(),
  onlineUrl: z.url().refine((value) => value.startsWith('https://')).optional()
}).refine((value) => Date.parse(value.endsAt) > Date.parse(value.startsAt), 'Waktu selesai harus setelah waktu mulai')
  .refine((value) => value.mode !== 'tatap_muka' && value.mode !== 'campuran' || !!value.location?.trim(), 'Lokasi wajib untuk event tatap muka atau campuran')
  .refine((value) => value.mode !== 'daring' && value.mode !== 'campuran' || !!value.onlineUrl, 'Tautan daring wajib untuk event daring atau campuran')

export const eventRevisionMetadataSchema = z.object({
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  mode: z.enum(['tatap_muka', 'daring', 'campuran']),
  location: z.string().trim().max(200).optional(),
  onlineUrl: z.url().refine((value) => value.startsWith('https://')).optional()
})

export const reportSchema = z.object({
  title: z.string().trim().min(5).max(150),
  eventId: z.number().int().positive().optional(),
  activityDate: z.iso.datetime().refine((value) => Date.parse(value) <= Date.now(), 'Tanggal kegiatan tidak boleh di masa depan'),
  summary: z.string().trim().min(50).max(500),
  body: z.string().trim().min(100).max(50_000)
})

export const reportRevisionMetadataSchema = z.object({
  eventId: z.number().int().positive().optional(),
  activityDate: z.iso.datetime().refine((value) => Date.parse(value) <= Date.now(), 'Tanggal kegiatan tidak boleh di masa depan')
})

export const addressSchema = z.object({
  regionCode: z.string().trim().min(1).max(20),
  postalCode: z.string().regex(/^\d{5}$/),
  street: z.string().trim().min(5).max(150),
  rt: z.string().regex(/^\d{1,3}$/).optional(),
  rw: z.string().regex(/^\d{1,3}$/).optional(),
  landmark: z.string().trim().max(100).optional(),
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  consent: z.literal(true),
  password: z.string().min(12).max(128)
})

export const voteSchema = z.object({
  optionNo: z.number().int().positive()
})

export const commentSchema = z.object({
  contentId: z.number().int().positive(),
  body: z.string().trim().min(1).max(2000),
  parentId: z.number().int().positive().optional()
})

export const commentUpdateSchema = z.object({
  body: z.string().trim().min(1).max(2000)
})

export const abuseReportSchema = z.object({
  targetType: z.enum(['content', 'comment']),
  targetId: z.number().int().positive(),
  reason: z.enum(['spam', 'hate', 'harassment', 'pornography', 'plagiarism', 'personal_data', 'other']),
  note: z.string().trim().max(500).optional()
}).refine((value) => value.reason !== 'other' || !!value.note, {
  message: 'Penjelasan wajib untuk alasan lainnya'
})

export const moderationDecisionSchema = z.object({
  action: z.enum(['dismiss', 'takedown']),
  reason: z.string().trim().min(10).max(500).optional()
}).refine((value) => value.action !== 'takedown' || !!value.reason, {
  message: 'Alasan 10 sampai 500 karakter wajib untuk penurunan konten'
})
