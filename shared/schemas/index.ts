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
  const age = today.getUTCFullYear() - birthDate.getUTCFullYear()
  const isMinor = age < 18
  return !isMinor || !!value.guardianName && !!value.guardianEmail
}, { message: 'Nama dan email wali wajib untuk pengguna di bawah 18 tahun' })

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

export const permissionChangeSchema = z.object({
  userId: z.number().int().positive(),
  codes: z.array(z.string().regex(/^[A-Z]{3}-[0-9]{2}$/)).max(100),
  otp: z.string().regex(/^\d{6}$/)
})
