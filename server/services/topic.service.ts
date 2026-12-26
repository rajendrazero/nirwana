import type { H3Event } from 'h3'
import type { PoolClient } from 'pg'
import {
  topicIdSchema,
  topicListQuerySchema,
  topicSchema,
  updateTopicSchema
} from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'

type TopicScope = 'article' | 'discussion'

function canManageScope(event: H3Event, scope: TopicScope) {
  const permission = scope === 'article' ? 'ART-09' : 'DSK-06'
  const auth = requireAuth(event)
  return auth.user.isAdmin || auth.permissions.includes(permission)
}

function requireScopePermissions(event: H3Event, scopes: TopicScope[]) {
  requireAuth(event)
  if (!scopes.length) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  if (scopes.some((scope) => !canManageScope(event, scope))) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }
}

function normalizeScopes(scopes: TopicScope[]) {
  return [...scopes].sort()
}

function isDuplicateTopicName(error: unknown) {
  if (typeof error !== 'object' || error === null) return false
  const databaseError = error as { code?: unknown; constraint?: unknown }
  return databaseError.code === '23505'
    && typeof databaseError.constraint === 'string'
    && ['topics_name_id_key', 'topics_name_en_key', 'topics_name_id_lower_uidx', 'topics_name_en_lower_uidx']
      .includes(databaseError.constraint)
}

function isForeignKeyViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23503'
}

async function ensureTopicNameAvailable(
  client: PoolClient,
  nameId: string,
  nameEn: string,
  exceptId?: number
) {
  const result = await client.query(
    `SELECT id FROM topics
     WHERE ($1::bigint IS NULL OR id<>$1)
       AND (lower(name_id)=lower($2) OR lower(name_en)=lower($3))
     LIMIT 1`,
    [exceptId ?? null, nameId, nameEn]
  )
  if (result.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
}

async function validateParent(
  client: PoolClient,
  parentId: number | null | undefined,
  scopes: TopicScope[],
  topicId?: number
) {
  if (parentId === null || parentId === undefined) return
  if (parentId === topicId) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  const parent = await client.query(
    'SELECT id FROM topics WHERE id=$1 AND parent_id IS NULL FOR UPDATE',
    [parentId]
  )
  if (!parent.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  const parentScopeResult = await client.query(
    'SELECT kind FROM topic_scopes WHERE topic_id=$1',
    [parentId]
  )
  const parentScopes = parentScopeResult.rows.map((row) => row.kind as string)
  if (scopes.some((scope) => !parentScopes.includes(scope))) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
}

async function insertTopicScopes(client: PoolClient, topicId: number, scopes: TopicScope[]) {
  await client.query('DELETE FROM topic_scopes WHERE topic_id=$1', [topicId])
  await client.query(
    `INSERT INTO topic_scopes(topic_id,kind)
     SELECT $1,scope FROM unnest($2::varchar[]) AS scope`,
    [topicId, scopes]
  )
}

export async function listPublicTopics(event: H3Event) {
  const query = getQuery(event)
  const parsed = await topicListQuerySchema.safeParseAsync({ kind: query.kind })
  if (!parsed.success) throw parsed.error

  const result = await useDatabase().query(
    `SELECT t.id,t.name_id AS "nameId",t.name_en AS "nameEn",t.parent_id AS "parentId"
     FROM topics t
     JOIN topic_scopes ts ON ts.topic_id=t.id
     WHERE ts.kind=$1
     ORDER BY t.parent_id NULLS FIRST,lower(t.name_id),t.id`,
    [parsed.data.kind]
  )
  return success(event, result.rows)
}

export async function listManageableTopics(event: H3Event) {
  const auth = requireAuth(event)
  const scopes: TopicScope[] = auth.user.isAdmin
    ? ['article', 'discussion']
    : [
        ...(auth.permissions.includes('ART-09') ? ['article' as const] : []),
        ...(auth.permissions.includes('DSK-06') ? ['discussion' as const] : [])
      ]
  if (!scopes.length) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

  const result = await useDatabase().query(
    `SELECT t.id,t.name_id AS "nameId",t.name_en AS "nameEn",t.parent_id AS "parentId",
            array_agg(ts.kind ORDER BY ts.kind) AS scopes
     FROM topics t
     JOIN topic_scopes ts ON ts.topic_id=t.id
     GROUP BY t.id
     ORDER BY t.parent_id NULLS FIRST,lower(t.name_id),t.id`,
  )
  return success(event, {
    scopes,
    topics: result.rows.map((topic) => ({
      ...topic,
      editable: (topic.scopes as TopicScope[]).every((scope) => scopes.includes(scope))
    }))
  })
}

export async function createTopic(event: H3Event) {
  const input = await readValidated(event, topicSchema)
  requireScopePermissions(event, input.scopes)

  return withTransaction(async (client) => {
    await ensureTopicNameAvailable(client, input.nameId, input.nameEn)
    await validateParent(client, input.parentId, input.scopes)

    let result
    try {
      result = await client.query(
        'INSERT INTO topics(name_id,name_en,parent_id) VALUES($1,$2,$3) RETURNING id',
        [input.nameId, input.nameEn, input.parentId ?? null]
      )
    } catch (error) {
      if (isDuplicateTopicName(error)) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
      throw error
    }

    const id = Number(result.rows[0].id)
    await insertTopicScopes(client, id, input.scopes)
    await writeAuditEntry(event, client, requireAuth(event).user.id, 'TOPIC_CREATE', 'topic', id)
    return success(event, { id, ...input })
  })
}

export async function updateTopic(event: H3Event) {
  const { id } = topicIdSchema.parse({ id: getRouterParam(event, 'id') })
  const input = await readValidated(event, updateTopicSchema)
  requireScopePermissions(event, [...input.scopes, ...input.expectedScopes])

  return withTransaction(async (client) => {
    const currentResult = await client.query(
      'SELECT name_id AS "nameId",name_en AS "nameEn",parent_id AS "parentId" FROM topics WHERE id=$1 FOR UPDATE',
      [id]
    )
    const current = currentResult.rows[0]
    if (!current) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const currentScopesResult = await client.query(
      'SELECT kind FROM topic_scopes WHERE topic_id=$1 ORDER BY kind',
      [id]
    )
    const currentScopes = currentScopesResult.rows.map((row) => row.kind as TopicScope)
    if (
      current.nameId !== input.expectedNameId
      || current.nameEn !== input.expectedNameEn
      || (current.parentId === null ? null : Number(current.parentId)) !== input.expectedParentId
      || JSON.stringify(normalizeScopes(currentScopes)) !== JSON.stringify(normalizeScopes(input.expectedScopes))
    ) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    await ensureTopicNameAvailable(client, input.nameId, input.nameEn, id)
    await validateParent(client, input.parentId, input.scopes, id)

    const children = await client.query(
      `SELECT count(DISTINCT child.id)::int AS count,
              COALESCE(array_agg(DISTINCT ts.kind)
         FILTER (WHERE ts.kind IS NOT NULL),ARRAY[]::varchar[]) AS scopes
       FROM topics child
       LEFT JOIN topic_scopes ts ON ts.topic_id=child.id
       WHERE child.parent_id=$1`,
      [id]
    )
    const childScopes = children.rows[0].scopes as string[]
    if (
      (Number(children.rows[0].count) > 0 && input.parentId !== null && input.parentId !== undefined)
      || childScopes.some((scope) => !input.scopes.includes(scope as TopicScope))
    ) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    const usage = await client.query(
      `SELECT DISTINCT c.kind
       FROM content_topics ct
       JOIN contents c ON c.id=ct.content_id
       WHERE ct.topic_id=$1 AND c.kind IN ('article','discussion')`,
      [id]
    )
    if (usage.rows.some((row) => !input.scopes.includes(row.kind as TopicScope))) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    try {
      await client.query(
        'UPDATE topics SET name_id=$2,name_en=$3,parent_id=$4 WHERE id=$1',
        [id, input.nameId, input.nameEn, input.parentId ?? null]
      )
    } catch (error) {
      if (isDuplicateTopicName(error)) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
      throw error
    }
    await insertTopicScopes(client, id, input.scopes)
    await writeAuditEntry(event, client, requireAuth(event).user.id, 'TOPIC_UPDATE', 'topic', id)
    return success(event, { id, ...input })
  })
}

export async function deleteTopic(event: H3Event) {
  const { id } = topicIdSchema.parse({ id: getRouterParam(event, 'id') })

  return withTransaction(async (client) => {
    const topic = await client.query(
      'SELECT parent_id AS "parentId" FROM topics WHERE id=$1 FOR UPDATE',
      [id]
    )
    if (!topic.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const scopeResult = await client.query('SELECT kind FROM topic_scopes WHERE topic_id=$1', [id])
    const scopes = scopeResult.rows.map((row) => row.kind as TopicScope)
    requireScopePermissions(event, scopes)

    const references = await client.query(
      `SELECT EXISTS(SELECT 1 FROM content_topics WHERE topic_id=$1) AS used,
              EXISTS(SELECT 1 FROM topics WHERE parent_id=$1) AS has_children`,
      [id]
    )
    if (references.rows[0].used || references.rows[0].has_children) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    try {
      await client.query('DELETE FROM topics WHERE id=$1', [id])
    } catch (error) {
      if (isForeignKeyViolation(error)) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
      throw error
    }
    await writeAuditEntry(event, client, requireAuth(event).user.id, 'TOPIC_DELETE', 'topic', id)
    return success(event, { deleted: true })
  })
}

export async function validateTopicSelection(
  client: PoolClient,
  topicId: number,
  subtopicId: number | undefined,
  kind: TopicScope
) {
  const selectedId = subtopicId ?? topicId
  if (subtopicId !== undefined) {
    const parent = await client.query('SELECT id FROM topics WHERE id=$1 FOR SHARE', [topicId])
    if (!parent.rows[0]) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  const result = await client.query(
    `SELECT t.parent_id AS "parentId",
            EXISTS(
              SELECT 1 FROM topic_scopes ts
              WHERE ts.topic_id=t.id AND ts.kind=$2
            ) AS in_scope,
            EXISTS(
              SELECT 1 FROM topic_scopes ts
              WHERE ts.topic_id=$3 AND ts.kind=$2
            ) AS parent_in_scope
     FROM topics t
     WHERE t.id=$1
     FOR SHARE OF t`,
    [selectedId, kind, topicId]
  )
  if (!result.rows[0] || !result.rows[0].in_scope) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  if (subtopicId === undefined) {
    if (result.rows[0].parentId !== null) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
    return selectedId
  }

  if (
    Number(result.rows[0].parentId) !== topicId
    || topicId === subtopicId
    || !result.rows[0].parent_in_scope
  ) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  return selectedId
}
