import type { H3Event } from 'h3'
import type { PoolClient } from 'pg'
import {
  adminUserSearchSchema,
  applyRoleSchema,
  createRoleTemplateSchema,
  permissionChangeSchema,
  removeRoleSchema,
  updateRoleTemplateSchema
} from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'

function sortedCodes(codes: string[]) {
  return [...new Set(codes)].sort()
}

function sameCodes(left: string[], right: string[]) {
  return JSON.stringify(sortedCodes(left)) === JSON.stringify(sortedCodes(right))
}

async function verifyAdminOtp(client: PoolClient, userId: number, otp: string) {
  const result = await client.query(
    'SELECT secret_enc FROM user_totp WHERE user_id=$1 AND enabled_at IS NOT NULL FOR UPDATE',
    [userId]
  )
  if (!result.rows[0] || !verifyTotp(Buffer.from(result.rows[0].secret_enc, 'base64'), otp)) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
}

async function validateEditableCodes(client: PoolClient, codes: string[]) {
  const requested = sortedCodes(codes)
  if (requested.length !== codes.length) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  if (requested.length === 0) return requested

  const result = await client.query(
    `SELECT code FROM permissions
     WHERE code=ANY($1::varchar[]) AND lock_state='editable'`,
    [requested]
  )
  if (result.rowCount !== requested.length) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  return requested
}

async function getEditableUserCodes(client: PoolClient, userId: number) {
  const result = await client.query(
    `SELECT up.code
     FROM user_permissions up
     JOIN permissions p ON p.code=up.code
     WHERE up.user_id=$1 AND p.lock_state='editable'
     ORDER BY up.code`,
    [userId]
  )
  return result.rows.map((row) => row.code as string)
}

async function ensureOperatorTwoStep(client: PoolClient, userId: number, codes: string[]) {
  if (codes.length === 0) return
  const elevated = await client.query(
    `SELECT 1 FROM permissions
     WHERE code=ANY($1::varchar[]) AND is_default=false AND lock_state='editable'
     LIMIT 1`,
    [codes]
  )
  if (elevated.rowCount === 0) return

  const twoStep = await client.query(
    'SELECT 1 FROM user_totp WHERE user_id=$1 AND enabled_at IS NOT NULL',
    [userId]
  )
  if (twoStep.rowCount === 0) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
}

async function replaceEditablePermissions(client: PoolClient, userId: number, codes: string[]) {
  await client.query(
    `DELETE FROM user_permissions
     WHERE user_id=$1 AND code IN (
       SELECT code FROM permissions WHERE lock_state='editable'
     )`,
    [userId]
  )
  if (codes.length) {
    await client.query(
      `INSERT INTO user_permissions(user_id,code)
       SELECT $1,code FROM permissions
       WHERE code=ANY($2::varchar[]) AND lock_state='editable'
       ON CONFLICT DO NOTHING`,
      [userId, codes]
    )
  }
  await client.query(
    `INSERT INTO user_permissions(user_id,code)
     SELECT $1,code FROM permissions WHERE lock_state='always_on'
     ON CONFLICT DO NOTHING`,
    [userId]
  )
}

export async function listAdminPermissionData(event: H3Event) {
  if (!requireAuth(event).user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const search = getQuery(event).search
  const parsed = adminUserSearchSchema.safeParse({ search })
  if (!parsed.success) throw parsed.error
  const term = parsed.data.search ? `%${parsed.data.search.replace(/[\\%_]/g, '\\$&')}%` : null

  const [permissions, users] = await Promise.all([
    useDatabase().query(
      `SELECT code,module,name_id AS "nameId",name_en AS "nameEn",is_default AS "isDefault",
              lock_state AS "lockState"
       FROM permissions ORDER BY module,code`
    ),
    useDatabase().query(
      `SELECT u.id,u.username,u.email,u.display_name AS "displayName",u.is_admin AS "isAdmin",
              COALESCE(array_agg(DISTINCT up.code ORDER BY up.code) FILTER (WHERE up.code IS NOT NULL),ARRAY[]::varchar[]) AS codes,
              COALESCE(bool_or(totp.enabled_at IS NOT NULL),false) AS "totpEnabled",
              COALESCE(jsonb_agg(DISTINCT jsonb_build_object('id',role.id,'name',role.name))
                FILTER (WHERE role.id IS NOT NULL),'[]'::jsonb) AS roles
       FROM users u
       LEFT JOIN user_permissions up ON up.user_id=u.id
       LEFT JOIN user_totp totp ON totp.user_id=u.id
       LEFT JOIN user_roles assigned ON assigned.user_id=u.id
       LEFT JOIN role_templates role ON role.id=assigned.role_id
       WHERE u.is_admin=false
         AND $1::text IS NOT NULL
         AND (u.username ILIKE $1 ESCAPE '\\' OR u.email ILIKE $1 ESCAPE '\\'
              OR u.display_name ILIKE $1 ESCAPE '\\')
       GROUP BY u.id
       ORDER BY u.username LIMIT 50`,
      [term]
    )
  ])
  return success(event, { permissions: permissions.rows, users: users.rows })
}

export async function listRoleTemplates(event: H3Event) {
  if (!requireAuth(event).user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const result = await useDatabase().query(
    `SELECT role.id,role.name,
            COALESCE(array_agg(DISTINCT template.code ORDER BY template.code)
              FILTER (WHERE template.code IS NOT NULL),ARRAY[]::varchar[]) AS codes,
            count(DISTINCT assigned.user_id)::int AS "assignedUsers"
     FROM role_templates role
     LEFT JOIN role_template_permissions template ON template.role_id=role.id
     LEFT JOIN user_roles assigned ON assigned.role_id=role.id
     GROUP BY role.id ORDER BY role.name`
  )
  return success(event, result.rows)
}

export async function updateUserPermissions(
  event: H3Event,
  adminId: number,
  targetId: number,
  input: ReturnType<typeof permissionChangeSchema.parse>
) {
  return withTransaction(async (client) => {
    await verifyAdminOtp(client, adminId, input.otp)
    const target = await client.query('SELECT id FROM users WHERE id=$1 AND is_admin=false FOR UPDATE', [targetId])
    if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

    const before = await getEditableUserCodes(client, targetId)
    if (!sameCodes(before, input.expectedCodes)) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    const codes = await validateEditableCodes(client, input.codes)
    await ensureOperatorTwoStep(client, targetId, codes)
    await replaceEditablePermissions(client, targetId, codes)
    await writeAuditEntry(event, client, adminId, 'PERMISSION_CHANGE', 'user', targetId)
    return success(event, { userId: targetId, codes })
  })
}

export async function createRoleTemplate(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const input = await readValidated(event, createRoleTemplateSchema)

  return withTransaction(async (client) => {
    await verifyAdminOtp(client, auth.user.id, input.otp)
    await client.query('SELECT pg_advisory_xact_lock(731043::bigint)')
    const codes = await validateEditableCodes(client, input.codes)
    const duplicate = await client.query('SELECT 1 FROM role_templates WHERE lower(name)=lower($1)', [input.name])
    if (duplicate.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    const role = await client.query('INSERT INTO role_templates(name) VALUES($1) RETURNING id', [input.name])
    for (const code of codes) {
      await client.query(
        'INSERT INTO role_template_permissions(role_id,code) VALUES($1,$2)',
        [role.rows[0].id, code]
      )
    }
    await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'role_template', Number(role.rows[0].id))
    return success(event, { id: Number(role.rows[0].id), name: input.name, codes })
  })
}

export async function updateRoleTemplate(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const roleId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(roleId) || roleId <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, updateRoleTemplateSchema)

  return withTransaction(async (client) => {
    await verifyAdminOtp(client, auth.user.id, input.otp)
    await client.query('SELECT pg_advisory_xact_lock(731043::bigint)')
    const role = await client.query('SELECT name FROM role_templates WHERE id=$1 FOR UPDATE', [roleId])
    if (!role.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })

    const permissions = await client.query(
      'SELECT code FROM role_template_permissions WHERE role_id=$1 ORDER BY code',
      [roleId]
    )
    const currentCodes = permissions.rows.map((row) => row.code as string)
    if (role.rows[0].name !== input.expectedName || !sameCodes(currentCodes, input.expectedCodes || [])) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    const duplicate = await client.query(
      'SELECT 1 FROM role_templates WHERE lower(name)=lower($1) AND id<>$2',
      [input.name, roleId]
    )
    if (duplicate.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    const codes = await validateEditableCodes(client, input.codes)

    await client.query('UPDATE role_templates SET name=$1 WHERE id=$2', [input.name, roleId])
    await client.query('DELETE FROM role_template_permissions WHERE role_id=$1', [roleId])
    for (const code of codes) {
      await client.query(
        'INSERT INTO role_template_permissions(role_id,code) VALUES($1,$2)',
        [roleId, code]
      )
    }

    const reassigned: number[] = []
    if (input.reapply) {
      const assigned = await client.query(
        'SELECT user_id AS id FROM user_roles WHERE role_id=$1 ORDER BY user_id FOR UPDATE',
        [roleId]
      )
      for (const row of assigned.rows) {
        const userId = Number(row.id)
        const user = await client.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [userId])
        if (!user.rows[0]) continue
        await ensureOperatorTwoStep(client, userId, codes)
        await replaceEditablePermissions(client, userId, codes)
        await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'user', userId)
        reassigned.push(userId)
      }
    }

    await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'role_template', roleId)
    return success(event, { id: roleId, name: input.name, codes, reassigned })
  })
}

export async function applyRoleTemplate(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const targetId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(targetId) || targetId <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, applyRoleSchema)

  return withTransaction(async (client) => {
    await verifyAdminOtp(client, auth.user.id, input.otp)
    const target = await client.query('SELECT id FROM users WHERE id=$1 AND is_admin=false FOR UPDATE', [targetId])
    if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const role = await client.query(
      'SELECT name FROM role_templates WHERE id=$1 FOR UPDATE',
      [input.roleId]
    )
    if (!role.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const assigned = await client.query(
      'SELECT 1 FROM user_roles WHERE user_id=$1 AND role_id=$2',
      [targetId, input.roleId]
    )
    if (assigned.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    const permissions = await client.query(
      'SELECT code FROM role_template_permissions WHERE role_id=$1 ORDER BY code',
      [input.roleId]
    )
    const codes = await validateEditableCodes(client, permissions.rows.map((row) => row.code as string))
    await ensureOperatorTwoStep(client, targetId, codes)
    await client.query('INSERT INTO user_roles(user_id,role_id) VALUES($1,$2)', [targetId, input.roleId])
    await replaceEditablePermissions(client, targetId, codes)
    await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'user', targetId)
    return success(event, { userId: targetId, roleId: input.roleId, roleName: role.rows[0].name, codes })
  })
}

export async function removeRoleAssignment(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const targetId = Number(getRouterParam(event, 'id'))
  const roleId = Number(getRouterParam(event, 'roleId'))
  if (!Number.isInteger(targetId) || targetId <= 0 || !Number.isInteger(roleId) || roleId <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  const input = await readValidated(event, removeRoleSchema)

  return withTransaction(async (client) => {
    await verifyAdminOtp(client, auth.user.id, input.otp)
    const target = await client.query('SELECT id FROM users WHERE id=$1 AND is_admin=false FOR UPDATE', [targetId])
    if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const removed = await client.query(
      'DELETE FROM user_roles WHERE user_id=$1 AND role_id=$2 RETURNING role_id',
      [targetId, roleId]
    )
    if (!removed.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'user', targetId)
    return success(event, { userId: targetId, roleId, copiedPermissionsRemain: true })
  })
}

export async function deleteRoleTemplate(event: H3Event) {
  const auth = requireAuth(event)
  if (!auth.user.isAdmin) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  const roleId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(roleId) || roleId <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, removeRoleSchema)

  return withTransaction(async (client) => {
    await verifyAdminOtp(client, auth.user.id, input.otp)
    const role = await client.query('SELECT id FROM role_templates WHERE id=$1 FOR UPDATE', [roleId])
    if (!role.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const assigned = await client.query('SELECT 1 FROM user_roles WHERE role_id=$1 LIMIT 1', [roleId])
    if (assigned.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    await client.query('DELETE FROM role_templates WHERE id=$1', [roleId])
    await writeAuditEntry(event, client, auth.user.id, 'PERMISSION_CHANGE', 'role_template', roleId)
    return success(event, { id: roleId, deleted: true })
  })
}
