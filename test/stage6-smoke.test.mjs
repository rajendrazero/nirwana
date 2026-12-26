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
  const { response, body } = await get('/robots.txt?mockProductionEnv')
  assert.equal(response.status, 200)
  assert.match(body, /Disallow: \/admin\//)
  assert.match(body, /Disallow: \/anggota/)
})

test('halaman login tersedia', async () => {
  const { response } = await get('/masuk')
  assert.equal(response.status, 200)
})

test('halaman daftar tersedia', async () => {
  const { response } = await get('/daftar')
  assert.equal(response.status, 200)
})

test('halaman lupa sandi tersedia', async () => {
  const { response } = await get('/lupa-sandi')
  assert.equal(response.status, 200)
})

test('halaman reset sandi tersedia', async () => {
  const { response } = await get('/reset-sandi')
  assert.equal(response.status, 200)
})

test('halaman verifikasi email tersedia', async () => {
  const { response } = await get('/verifikasi-email')
  assert.equal(response.status, 200)
})

test('halaman persetujuan wali tersedia', async () => {
  const { response } = await get('/persetujuan-wali')
  assert.equal(response.status, 200)
})

test('halaman pencarian tersedia', async () => {
  const { response } = await get('/pencarian')
  assert.equal(response.status, 200)
})

test('halaman detail konten tersedia', async () => {
  const { response } = await get('/konten/1')
  assert.equal(response.status, 200)
})

test('daftar publik dan pencarian merespons dengan amplop data yang sah', async () => {
  const paths = [
    '/api/contents?kind=article',
    '/api/events',
    '/api/collaboration',
    '/api/reports',
    '/api/polls',
    '/api/search?q=sample'
  ]

  for (const path of paths) {
    const { response, body } = await get(path)
    assert.equal(response.status, 200, path)
    assert.equal(body.ok, true, path)
    assert.ok(Array.isArray(body.data), path)
    assert.ok(body.meta?.requestId, path)
  }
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

test('register invalid mengembalikan 422', async () => {
  const { response, body } = await get('/api/auth/register', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ username: 'X', password: 'short' })
  })
  assert.equal(response.status, 422)
  assert.equal(body.ok, false)
})

test('verifikasi email invalid mengembalikan 422', async () => {
  const { response, body } = await get('/api/auth/verify-email', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ token: 'short' })
  })
  assert.equal(response.status, 422)
  assert.equal(body.ok, false)
})

test('route tanpa sesi mengembalikan 401', async () => {
  const { response, body } = await get('/api/auth/me')
  assert.equal(response.status, 401)
  assert.equal(body.ok, false)
})

test('endpoint ekspor data menolak sesi anonim', async () => {
  const { response, body } = await get('/api/me/export', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ password: 'a-secure-password' })
  })
  assert.equal(response.status, 401)
  assert.equal(body.ok, false)
})

test('endpoint moderasi menolak sesi anonim', async () => {
  const requests = [
    ['/api/moderation/reports', 'POST'],
    ['/api/admin/moderation', 'GET'],
    ['/api/admin/moderation/content/1', 'POST']
  ]

  for (const [path, method] of requests) {
    const { response, body } = await get(path, {
      method,
      headers: { 'content-type': 'application/json' },
      body: method === 'POST' ? JSON.stringify({}) : undefined
    })
    assert.equal(response.status, 401, path)
    assert.equal(body.ok, false, path)
  }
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
