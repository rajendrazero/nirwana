import type { H3Event } from 'h3'
import { createError, deleteCookie, getCookie, getHeader, setCookie } from 'h3'
import { registerSchema, loginSchema } from '../../shared/schemas/index'
import { verifyTotp } from '../utils/crypto'

export async function registerAccount(event: H3Event) {
  const input = await readValidated(event, registerSchema)
  const passwordHash = await hashPassword(input.password)
  const email = input.email.trim().toLowerCase()
  const birthDate = new Date(`${input.birthDate}T00:00:00Z`)

  return withTransaction(async (client) => {
    const existing = await client.query(
      'SELECT 1 FROM users WHERE lower(username) = $1 OR lower(email) = $2',
      [input.username, email]
    )
    if (existing.rowCount) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    const user = await client.query(
      `INSERT INTO users(username, email, password_hash, display_name, birth_date, status)
       VALUES($1,$2,$3,$4,$5,'unverified') RETURNING id, username, display_name, is_admin, status`,
      [input.username, email, passwordHash, input.displayName.trim(), birthDate]
    )

    await client.query(
      'INSERT INTO user_settings(user_id) VALUES($1)',
      [user.rows[0].id]
    )

    await client.query(
      `INSERT INTO user_permissions(user_id, code)
       SELECT $1, code FROM permissions WHERE is_default = true
       ON CONFLICT DO NOTHING`,
      [user.rows[0].id]
    )

    await client.query(
      `INSERT INTO policy_acceptances(user_id, code, version)
       VALUES($1,'privacy',1)`,
      [user.rows[0].id]
    )

    if (birthDate.getUTCFullYear() > new Date().getUTCFullYear() - 18) {
      await client.query(
        `INSERT INTO guardian_consents(user_id, guardian_name, guardian_email)
         VALUES($1,$2,$3)`,
        [user.rows[0].id, input.guardianName, input.guardianEmail?.toLowerCase()]
      )
    }

    return success(event, user.rows[0])
  })
}

export async function loginAccount(event: H3Event) {
  const input = await readValidated(event, loginSchema)
  const login = input.login.trim().toLowerCase()
  const result = await useDatabase().query(
    `SELECT id, username, display_name, password_hash, is_admin, status
       FROM users
      WHERE lower(username) = $1 OR lower(email) = $1`,
    [login]
  )

  const user = result.rows[0]
  if (!user || !(await verifyPassword(user.password_hash, input.password))) {
    throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
  }

  if (user.status !== 'active' && !user.is_admin) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const totp = await useDatabase().query(
    'SELECT secret_enc FROM user_totp WHERE user_id = $1 AND enabled_at IS NOT NULL',
    [user.id]
  )
  if (totp.rows[0]) {
    if (!input.otp) throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
    const secretEnc = Buffer.from(totp.rows[0].secret_enc, 'base64')
    if (!verifyTotp(secretEnc, input.otp)) {
      throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
    }
  }

  const token = newToken()
  const lifetime = user.is_admin ? 30 * 60 : 30 * 24 * 60 * 60
  await useDatabase().query(
    `INSERT INTO sessions(token_hash, user_id, device, expires_at)
     VALUES($1,$2,$3,now() + ($4::int * interval '1 second'))`,
    [hashToken(token), user.id, getHeader(event, 'user-agent') || null, lifetime]
  )

  setCookie(event, 'nirwana_session', token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: lifetime,
    path: '/'
  })

  return success(event, {
    id: user.id,
    username: user.username,
    displayName: user.display_name,
    isAdmin: user.is_admin,
    status: user.status
  })
}

export async function logoutAccount(event: H3Event) {
  const auth = requireAuth(event)
  const token = getCookie(event, 'nirwana_session')
  if (token) {
    await useDatabase().query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
  }
  deleteCookie(event, 'nirwana_session', { path: '/' })
  return success(event, { userId: auth.user.id })
}

export async function getMe(event: H3Event) {
  const auth = requireAuth(event)
  return success(event, {
    id: auth.user.id,
    username: auth.user.username,
    displayName: auth.user.displayName,
    isAdmin: auth.user.isAdmin,
    status: auth.user.status,
    permissions: auth.permissions
  })
}
