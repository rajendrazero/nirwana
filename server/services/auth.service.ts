import type { H3Event } from 'h3'
import { createError, deleteCookie, getCookie, getHeader, setCookie } from 'h3'
import {
  registerSchema,
  loginSchema,
  verifyEmailSchema,
  guardianConsentSchema,
  forgotPasswordSchema,
  resetPasswordSchema,
  totpSchema
} from '../../shared/schemas/index'
import {
  decryptSensitive,
  encryptSensitive,
  hashPassword,
  hashToken,
  newToken,
  newTotpSecret,
  verifyPassword,
  verifyTotp
} from '../utils/crypto'
import { writeAuditEntry } from '../utils/audit'
import { ensureEmailConfigured, sendSystemEmail } from './email.service'

export async function registerAccount(event: H3Event) {
  const input = await readValidated(event, registerSchema)
  ensureEmailConfigured()
  const passwordHash = await hashPassword(input.password)
  const email = input.email.trim().toLowerCase()
  const birthDate = new Date(`${input.birthDate}T00:00:00Z`)
  const verificationToken = newToken()
  const guardianToken = newToken()

  const registeredUser = await withTransaction(async (client) => {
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

    const today = new Date()
    let age = today.getUTCFullYear() - birthDate.getUTCFullYear()
    const monthDifference = today.getUTCMonth() - birthDate.getUTCMonth()
    if (monthDifference < 0 || (monthDifference === 0 && today.getUTCDate() < birthDate.getUTCDate())) {
      age -= 1
    }
    if (age < 18) {
      await client.query(
        `INSERT INTO guardian_consents(user_id, guardian_name, guardian_email)
         VALUES($1,$2,$3)`,
        [user.rows[0].id, input.guardianName, input.guardianEmail?.toLowerCase()]
      )
      await client.query(
        `INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at)
         VALUES($1,$2,'guardian_consent',now()+interval '7 days')`,
        [hashToken(guardianToken), user.rows[0].id]
      )
    }

    await client.query(
      `INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at)
       VALUES($1,$2,'verify_email',now()+interval '24 hours')`,
      [hashToken(verificationToken), user.rows[0].id]
    )

    await writeAuditEntry(event, client, Number(user.rows[0].id), 'AUTH_REGISTER', 'user', Number(user.rows[0].id))
    return user.rows[0]
  })

  const siteUrl = useRuntimeConfig().public.siteUrl
  await sendSystemEmail({
    to: email,
    subject: 'Verifikasi akun NIRWANA',
    text: `Verifikasi akun Anda: ${siteUrl}/verifikasi-email?token=${encodeURIComponent(verificationToken)}`
  })

  if (ageInYears(birthDate) < 18 && input.guardianEmail) {
    await sendSystemEmail({
      to: input.guardianEmail,
      subject: 'Persetujuan wali NIRWANA',
      text: `Setujui pendaftaran: ${siteUrl}/persetujuan-wali?token=${encodeURIComponent(guardianToken)}`
    })
  }

  return success(event, registeredUser)
}

function ageInYears(birthDate: Date) {
  const today = new Date()
  let age = today.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDifference = today.getUTCMonth() - birthDate.getUTCMonth()
  if (monthDifference < 0 || (monthDifference === 0 && today.getUTCDate() < birthDate.getUTCDate())) {
    age -= 1
  }
  return age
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
    await withTransaction((client) =>
      writeAuditEntry(event, client, null, 'AUTH_LOGIN', 'auth', null, false)
    )
    throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
  }

  if (user.status !== 'active' && !user.is_admin) {
    await withTransaction((client) =>
      writeAuditEntry(event, client, null, 'AUTH_LOGIN', 'auth', null, false)
    )
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const elevatedPermission = await useDatabase().query(
    `SELECT 1 FROM user_permissions up
     JOIN permissions p ON p.code=up.code
     WHERE up.user_id=$1 AND p.is_default=false AND p.lock_state='editable'
     LIMIT 1`,
    [user.id]
  )
  const requiresTwoStep = user.is_admin || !!elevatedPermission.rows[0]
  const totp = await useDatabase().query(
    'SELECT secret_enc FROM user_totp WHERE user_id = $1 AND enabled_at IS NOT NULL',
    [user.id]
  )
  if (requiresTwoStep && !totp.rows[0]) {
    await withTransaction((client) =>
      writeAuditEntry(event, client, null, 'AUTH_LOGIN', 'auth', null, false)
    )
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
  if (totp.rows[0]) {
    if (!input.otp) {
      await withTransaction((client) =>
        writeAuditEntry(event, client, null, 'AUTH_LOGIN', 'auth', null, false)
      )
      throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
    }
    const secretEnc = Buffer.from(totp.rows[0].secret_enc, 'base64')
    if (!verifyTotp(secretEnc, input.otp)) {
      await withTransaction((client) =>
        writeAuditEntry(event, client, null, 'AUTH_LOGIN', 'auth', null, false)
      )
      throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
    }
  }

  const token = newToken()
  const lifetime = user.is_admin ? 30 * 60 : 30 * 24 * 60 * 60
  await withTransaction(async (client) => {
    await client.query(
      `INSERT INTO sessions(token_hash, user_id, device, expires_at)
       VALUES($1,$2,$3,now() + ($4::int * interval '1 second'))`,
      [hashToken(token), user.id, getHeader(event, 'user-agent') || null, lifetime]
    )
    await writeAuditEntry(event, client, Number(user.id), 'AUTH_LOGIN', 'auth', null)
  })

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
  await withTransaction(async (client) => {
    if (token) await client.query('DELETE FROM sessions WHERE token_hash = $1', [hashToken(token)])
    await writeAuditEntry(event, client, auth.user.id, 'AUTH_LOGOUT', 'auth', null)
  })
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

export async function verifyEmailAccount(event: H3Event) {
  const input = await readValidated(event, verifyEmailSchema)
  const tokenHash = hashToken(input.token)
  return withTransaction(async (client) => {
    const token = await client.query(
      `SELECT user_id FROM auth_tokens
       WHERE token_hash=$1 AND purpose='verify_email' AND expires_at>now() AND used_at IS NULL`,
      [tokenHash]
    )
    if (!token.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

    const guardian = await client.query(
      'SELECT verified_at FROM guardian_consents WHERE user_id=$1',
      [token.rows[0].user_id]
    )
    const status = !guardian.rows[0] || guardian.rows[0].verified_at ? 'active' : 'pending_guardian'
    await client.query('UPDATE users SET status=$1 WHERE id=$2', [status, token.rows[0].user_id])
    await client.query(
      `UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1`,
      [tokenHash]
    )
    await writeAuditEntry(event, client, Number(token.rows[0].user_id), 'EMAIL_VERIFY', 'user', null)
    return success(event, { status })
  })
}

export async function resendVerificationEmail(event: H3Event) {
  const input = await readValidated(event, forgotPasswordSchema)
  ensureEmailConfigured()
  const result = await useDatabase().query(
    `SELECT u.id,u.email,u.status,g.guardian_email AS "guardianEmail",
            g.verified_at AS "guardianVerifiedAt"
     FROM users u LEFT JOIN guardian_consents g ON g.user_id=u.id
     WHERE lower(u.email)=lower($1)`,
    [input.email.trim()]
  )

  if (result.rows[0] && result.rows[0].status !== 'active') {
    const emailToken = newToken()
    const guardianToken = newToken()
    await withTransaction(async (client) => {
      await client.query(
        `DELETE FROM auth_tokens
         WHERE user_id=$1 AND used_at IS NULL
           AND (purpose='verify_email' OR
             (purpose='guardian_consent' AND $2::boolean))`,
        [result.rows[0].id, !result.rows[0].guardianVerifiedAt]
      )
      await client.query(
        `INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at)
         VALUES($1,$2,'verify_email',now()+interval '24 hours')`,
        [hashToken(emailToken), result.rows[0].id]
      )
      if (result.rows[0].guardianEmail && !result.rows[0].guardianVerifiedAt) {
        await client.query(
          `INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at)
           VALUES($1,$2,'guardian_consent',now()+interval '7 days')`,
          [hashToken(guardianToken), result.rows[0].id]
        )
      }
      await writeAuditEntry(event, client, Number(result.rows[0].id), 'EMAIL_VERIFY_RESEND', 'user', null)
    })

    const siteUrl = useRuntimeConfig().public.siteUrl
    await sendSystemEmail({
      to: result.rows[0].email,
      subject: 'Verifikasi akun NIRWANA',
      text: `Verifikasi akun Anda: ${siteUrl}/verifikasi-email?token=${encodeURIComponent(emailToken)}`
    })
    if (result.rows[0].guardianEmail && !result.rows[0].guardianVerifiedAt) {
      await sendSystemEmail({
        to: result.rows[0].guardianEmail,
        subject: 'Persetujuan wali NIRWANA',
        text: `Setujui pendaftaran: ${siteUrl}/persetujuan-wali?token=${encodeURIComponent(guardianToken)}`
      })
    }
  }
  return success(event, { sent: true })
}

export async function approveGuardianAccount(event: H3Event) {
  const input = await readValidated(event, guardianConsentSchema)
  const tokenHash = hashToken(input.token)
  return withTransaction(async (client) => {
    const token = await client.query(
      `SELECT user_id FROM auth_tokens
       WHERE token_hash=$1 AND purpose='guardian_consent' AND expires_at>now() AND used_at IS NULL`,
      [tokenHash]
    )
    if (!token.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

    await client.query(
      'UPDATE guardian_consents SET verified_at=now() WHERE user_id=$1',
      [token.rows[0].user_id]
    )
    await client.query(
      `UPDATE users SET status='active'
       WHERE id=$1 AND status='pending_guardian'`,
      [token.rows[0].user_id]
    )
    await client.query(
      'UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1',
      [tokenHash]
    )
    await writeAuditEntry(event, client, Number(token.rows[0].user_id), 'GUARDIAN_APPROVAL', 'user', null)
    return success(event, { status: 'approved' })
  })
}

export async function requestPasswordReset(event: H3Event) {
  const input = await readValidated(event, forgotPasswordSchema)
  ensureEmailConfigured()
  const user = await useDatabase().query(
    'SELECT id, email FROM users WHERE lower(email)=lower($1)',
    [input.email.trim()]
  )
  if (user.rows[0]) {
    const token = newToken()
    await withTransaction(async (client) => {
      await client.query(
        `DELETE FROM auth_tokens
         WHERE user_id=$1 AND purpose='reset_password' AND used_at IS NULL`,
        [user.rows[0].id]
      )
      await client.query(
        `INSERT INTO auth_tokens(token_hash,user_id,purpose,expires_at)
         VALUES($1,$2,'reset_password',now()+interval '15 minutes')`,
        [hashToken(token), user.rows[0].id]
      )
      await writeAuditEntry(event, client, Number(user.rows[0].id), 'PW_RESET_REQUEST', 'auth', null)
    })
    const siteUrl = useRuntimeConfig().public.siteUrl
    await sendSystemEmail({
      to: user.rows[0].email,
      subject: 'Atur ulang kata sandi NIRWANA',
      text: `Atur ulang kata sandi dalam 15 menit: ${siteUrl}/reset-sandi?token=${encodeURIComponent(token)}`
    })
  }
  return success(event, { sent: true })
}

export async function resetPasswordAccount(event: H3Event) {
  const input = await readValidated(event, resetPasswordSchema)
  const tokenHash = hashToken(input.token)
  return withTransaction(async (client) => {
    const token = await client.query(
      `SELECT t.user_id,u.password_hash FROM auth_tokens t
       JOIN users u ON u.id=t.user_id
       WHERE t.token_hash=$1 AND t.purpose='reset_password' AND t.expires_at>now() AND t.used_at IS NULL`,
      [tokenHash]
    )
    if (!token.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (await verifyPassword(token.rows[0].password_hash, input.password)) {
      throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
    }

    await client.query(
      'UPDATE users SET password_hash=$1 WHERE id=$2',
      [await hashPassword(input.password), token.rows[0].user_id]
    )
    await client.query(
      'UPDATE auth_tokens SET used_at=now() WHERE token_hash=$1',
      [tokenHash]
    )
    await client.query(
      'DELETE FROM sessions WHERE user_id=$1',
      [token.rows[0].user_id]
    )
    await writeAuditEntry(event, client, Number(token.rows[0].user_id), 'PW_RESET', 'user', null)
    return success(event, { reset: true })
  })
}

export async function setupTotpAccount(event: H3Event) {
  const auth = requireAuth(event)
  let existing = await useDatabase().query(
    'SELECT secret_enc,enabled_at FROM user_totp WHERE user_id=$1',
    [auth.user.id]
  )

  if (existing.rows[0]) {
    if (existing.rows[0].enabled_at) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
  } else {
    const secret = newTotpSecret()
    await withTransaction(async (client) => {
      await client.query(
        'INSERT INTO user_totp(user_id,secret_enc,enabled_at) VALUES($1,$2,NULL)',
        [auth.user.id, encryptSensitive(secret).toString('base64')]
      )
      await writeAuditEntry(event, client, auth.user.id, 'TOTP_SETUP', 'auth', null)
    })
    existing = await useDatabase().query(
      'SELECT secret_enc,enabled_at FROM user_totp WHERE user_id=$1',
      [auth.user.id]
    )
  }

  const input = await readValidated(event, totpSchema)
  if (!input.otp) {
    return success(event, {
      secret: decryptSensitive(Buffer.from(existing.rows[0].secret_enc, 'base64'))
    })
  }
  if (!verifyTotp(Buffer.from(existing.rows[0].secret_enc, 'base64'), input.otp)) {
    throw createError({ statusCode: 401, statusMessage: 'UNAUTHORIZED' })
  }

  await withTransaction(async (client) => {
    await client.query('UPDATE user_totp SET enabled_at=now() WHERE user_id=$1', [auth.user.id])
    await writeAuditEntry(event, client, auth.user.id, 'TOTP_ENABLE', 'auth', null)
  })
  return success(event, { enabled: true })
}
