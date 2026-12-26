import { createCipheriv, createDecipheriv, randomBytes, createHash, randomUUID } from 'node:crypto'
import { hash, verify } from '@node-rs/argon2'
import { generateSecret, verifySync } from 'otplib'

export async function hashPassword(password: string) {
  return hash(password, { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 })
}

export async function verifyPassword(passwordHash: string, password: string) {
  return verify(passwordHash, password)
}

export function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

export function newToken() {
  return randomBytes(32).toString('base64url')
}

export function dataKey() {
  const config = useRuntimeConfig()
  const key = Buffer.from(config.dataKey, 'base64')
  if (key.length !== 32) throw new Error('NUXT_DATA_KEY must contain 32 bytes')
  return key
}

export function encryptSensitive(value: string) {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', dataKey(), iv)
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()])
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext])
}

export function decryptSensitive(value: Buffer) {
  const iv = value.subarray(0, 12)
  const authTag = value.subarray(12, 28)
  const ciphertext = value.subarray(28)
  const decipher = createDecipheriv('aes-256-gcm', dataKey(), iv)
  decipher.setAuthTag(authTag)
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8')
}

export function verifyTotp(secretEnc: Buffer, token: string) {
  const secret = decryptSensitive(secretEnc)
  const result = verifySync({ secret, token, period: 30, digits: 6, epochTolerance: 30 })
  return result.valid
}

export function newTotpSecret() {
  return generateSecret()
}

export function newActorRef() {
  return randomUUID()
}
