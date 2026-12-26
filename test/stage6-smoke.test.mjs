import assert from 'node:assert/strict'
import test from 'node:test'
import { generateSecret, generateSync, verifySync } from 'otplib'

const baseUrl = process.env.TEST_BASE_URL || 'http://localhost:3000'

async function get(path, options) {
  const response = await fetch(`${baseUrl}${path}`, options)
  const contentType = response.headers.get('content-type') || ''
  const body = contentType.includes('json') ? await response.json() : await response.text()
  return { response, body }
}

test('manifest PWA tersedia', async () => {
  const { response, body } = await get('/manifest.webmanifest')
  assert.equal(response.status, 200)
  assert.equal(body.name, 'NIRWANA')
  assert.equal(body.start_url, '/')
})

test('robots tidak membolehkan route private', async () => {
  const { response, body } = await get('/_robots.txt')
  assert.equal(response.status, 200)
  assert.match(body, /Disallow: \/admin\//)
  assert.match(body, /Disallow: \/anggota/)
})

test('halaman login tersedia', async () => {
  const { response } = await get('/masuk')
  assert.equal(response.status, 200)
})

test('login invalid mengembalikan 422', async () => {
  const { response, body } = await get('/api/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ login: 'x', password: 'short' })
  })
  assert.equal(response.status, 422)
  assert.equal(body.ok, false)
})

test('route tanpa sesi mengembalikan 401', async () => {
  const { response, body } = await get('/api/auth/me')
  assert.equal(response.status, 401)
  assert.equal(body.ok, false)
})

test('TOTP 6-digit dapat dibuat dan diverifikasi', () => {
  const secret = generateSecret()
  const token = generateSync({ secret, period: 30, digits: 6 })
  const result = verifySync({ secret, token, period: 30, digits: 6, epochTolerance: 30 })
  assert.equal(/^\d{6}$/.test(token), true)
  assert.equal(result.valid, true)
})

test('rute tidak dikenal mengembalikan 404', async () => {
  const { response, body } = await get('/api/tahap-yang-tidak-ada')
  assert.equal(response.status, 404)
  assert.equal(body.ok, false)
})
