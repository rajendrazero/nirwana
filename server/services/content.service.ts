import type { H3Event } from 'h3'
import {
  createContentSchema,
  draftSchema,
  literaryWorkSchema,
  reviewSchema,
  submitSchema
} from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'

export async function listPublished(event: H3Event, kind: string, page: number) {
  const safeKind = ['article'].includes(kind) ? kind : 'article'
  const offset = (Math.max(1, page) - 1) * 20
  const result = await useDatabase().query(
    `SELECT c.id, c.kind, r.title, r.summary, u.display_name AS author,
            c.published_at AS "publishedAt"
       FROM contents c
       JOIN users u ON u.id = c.owner_id
       JOIN LATERAL (
         SELECT cr.title, cr.summary
         FROM content_revisions cr
         WHERE cr.content_id = c.id AND cr.state = 'published'
         ORDER BY cr.revision_no DESC
         LIMIT 1
       ) r ON true
      WHERE c.kind = $1 AND c.status <> 'takedown'
      ORDER BY c.published_at DESC
      LIMIT 20 OFFSET $2`,
    [safeKind, offset]
  )
  return success(event, result.rows)
}

export async function createContent(event: H3Event) {
  const auth = requirePermission(event, 'ART-03')
  const input = await readValidated(event, createContentSchema)

  return withTransaction(async (client) => {
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'article','draft') RETURNING id`,
      [auth.user.id]
    )
    await client.query('INSERT INTO content_topics(content_id, topic_id) VALUES($1,$2)', [content.rows[0].id, input.subtopicId || input.topicId])
    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'draft')`,
      [content.rows[0].id, input.title, input.summary, input.body]
    )
    for (const url of input.sources) {
      await client.query('INSERT INTO content_sources(content_id, revision_no, url) VALUES($1,1,$2)', [content.rows[0].id, url])
    }
    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'draft' })
  })
}

export async function createLiteraryWork(event: H3Event) {
  const auth = requirePermission(event, 'SEN-01')
  const input = await readValidated(event, literaryWorkSchema)

  return withTransaction(async (client) => {
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'literary','draft') RETURNING id`,
      [auth.user.id]
    )

    await client.query(
      `INSERT INTO work_details(content_id, work_type, content_warning)
       VALUES($1,$2,$3)`,
      [content.rows[0].id, input.workType, input.contentWarning || null]
    )

    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'draft')`,
      [content.rows[0].id, input.title, input.synopsis, input.body]
    )

    if (input.workType === 'novel') {
      await client.query('INSERT INTO chapters(content_id, chapter_no) VALUES($1,1)', [content.rows[0].id])
      await client.query(
        `INSERT INTO chapter_revisions(content_id, chapter_no, revision_no, title, body, state)
         VALUES($1,1,1,$2,$3,'draft')`,
        [content.rows[0].id, 'Bab 1', input.body]
      )
    }

    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'draft' })
  })
}

export async function saveDraft(event: H3Event) {
  const auth = requirePermission(event, 'ART-04')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, draftSchema)

  await withTransaction(async (client) => {
    const content = await client.query('SELECT owner_id, status FROM contents WHERE id = $1', [id])
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (content.rows[0].owner_id !== auth.user.id) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

    await client.query(
      `INSERT INTO content_drafts(content_id, part_no, version, ciphertext, iv)
       VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (content_id, part_no) DO UPDATE
       SET version=$3, ciphertext=$4, iv=$5, updated_at=now()`,
      [id, input.partNo, input.version, input.ciphertext, input.iv]
    )
  })

  return success(event, { version: input.version })
}

export async function submitContent(event: H3Event) {
  const auth = requirePermission(event, 'ART-03')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, submitSchema)

  return withTransaction(async (client) => {
    const content = await client.query('SELECT owner_id, status FROM contents WHERE id = $1', [id])
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (content.rows[0].owner_id !== auth.user.id) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    if (content.rows[0].status === 'waiting') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    const latest = await client.query('SELECT COALESCE(MAX(revision_no), 0) AS revision FROM content_revisions WHERE content_id = $1', [id])
    const revisionNo = Number(latest.rows[0].revision) + 1

    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,$2,$3,$4,$5,'waiting')`,
      [id, revisionNo, input.title, input.summary, input.body]
    )
    await client.query('UPDATE contents SET status = $2 WHERE id = $1', [id, 'waiting'])

    for (const url of input.sources) {
      await client.query('INSERT INTO content_sources(content_id, revision_no, url) VALUES($1,$2,$3)', [id, revisionNo, url])
    }

    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_SUBMIT', 'content', id)
    return success(event, { revisionNo, state: 'waiting' })
  })
}

export async function reviewContent(event: H3Event) {
  const auth = requirePermission(event, 'ART-11')
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, reviewSchema)

  return withTransaction(async (client) => {
    const revision = await client.query(
      'SELECT content_id, state FROM content_revisions WHERE content_id = $1 AND revision_no = $2',
      [id, input.revisionNo]
    )
    if (!revision.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (revision.rows[0].state !== 'waiting') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    await client.query(
      `INSERT INTO reviews(content_id, revision_no, reviewer_id, approved, reason)
       VALUES($1,$2,$3,$4,$5)
       ON CONFLICT (content_id, revision_no) DO NOTHING`,
      [id, input.revisionNo, auth.user.id, input.approved, input.reason || null]
    )

    const state = input.approved ? 'published' : 'rejected'
    await client.query('UPDATE content_revisions SET state = $3 WHERE content_id = $1 AND revision_no = $2', [id, input.revisionNo, state])
    await client.query(
      `UPDATE contents
       SET status = CASE
             WHEN $2 = 'published' THEN 'published'
             WHEN EXISTS (
               SELECT 1 FROM content_revisions cr
               WHERE cr.content_id = contents.id AND cr.state = 'published'
             ) THEN 'published'
             ELSE 'rejected'
           END,
           published_at = CASE
             WHEN $2 = 'published' THEN COALESCE(published_at, now())
             ELSE published_at
           END
       WHERE id = $1`,
      [id, state]
    )

    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_REVIEW', 'content', id)
    return success(event, { state })
  })
}

export async function removeContent(event: H3Event) {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  await withTransaction(async (client) => {
    const content = await client.query('SELECT owner_id FROM contents WHERE id = $1 FOR UPDATE', [id])
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(content.rows[0].owner_id) !== auth.user.id && !auth.permissions.includes('ART-08')) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }
    await client.query('DELETE FROM contents WHERE id = $1', [id])
    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_DELETE', 'content', id)
  })
  return success(event, { deleted: true })
}
