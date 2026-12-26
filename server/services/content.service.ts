import type { H3Event } from 'h3'
import type { PoolClient } from 'pg'
import {
  collaborationRevisionMetadataSchema,
  collaborationSchema,
  createContentSchema,
  draftSchema,
  eventRevisionMetadataSchema,
  eventSchema,
  literaryRevisionMetadataSchema,
  literarySubmissionSchema,
  literaryWorkSchema,
  reportRevisionMetadataSchema,
  reportSchema,
  reviewRevisionQuerySchema,
  reviewSchema,
  submitSchema
} from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import { consumeRateLimit } from '../utils/rate-limit'
import { validateTopicSelection } from './topic.service'

export const workflowPermissions = {
  article: { create: 'ART-03', edit: 'ART-04', review: 'ART-11' },
  literary: { create: 'SEN-01', edit: 'SEN-02', review: 'SEN-06' },
  collaboration: { create: 'BKS-01', edit: 'BKS-05', review: 'BKS-02' },
  event: { create: 'EVT-01', edit: 'EVT-02', review: 'EVT-04' },
  report: { create: 'LAP-01', edit: 'LAP-02', review: 'LAP-04' }
} as const

type WorkflowContentKind = keyof typeof workflowPermissions

export function getReviewableContentKinds(isAdmin: boolean, permissions: string[]) {
  return (Object.keys(workflowPermissions) as WorkflowContentKind[])
    .filter((kind) => isAdmin || permissions.includes(workflowPermissions[kind].review))
}

function isWorkflowContentKind(kind: string): kind is WorkflowContentKind {
  return Object.hasOwn(workflowPermissions, kind)
}

async function validateReportEvent(client: PoolClient, eventId: number | undefined) {
  if (!eventId) return
  const linkedEvent = await client.query(
    `SELECT c.id FROM contents c
     WHERE c.id=$1 AND c.kind='event' AND c.status='published'
       AND EXISTS (
         SELECT 1 FROM content_revisions cr
         WHERE cr.content_id=c.id AND cr.state='published'
       )`,
    [eventId]
  )
  if (!linkedEvent.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
}

async function insertSubmission(
  client: PoolClient,
  event: H3Event,
  id: number,
  revisionNo: number,
  kind: WorkflowContentKind
) {
  if (kind === 'article') {
    const input = await readValidated(event, submitSchema)
    await client.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
       VALUES($1,$2,$3,$4,$5,'waiting')`,
      [id, revisionNo, input.title, input.summary, input.body]
    )
    for (const url of input.sources) {
      await client.query('INSERT INTO content_sources(content_id,revision_no,url) VALUES($1,$2,$3)', [id, revisionNo, url])
    }
    return
  }

  if (kind === 'literary') {
    const input = await readValidated(event, literarySubmissionSchema)
    const work = await client.query('SELECT work_type FROM work_details WHERE content_id=$1', [id])
    if (!work.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (work.rows[0].work_type !== input.workType) {
      throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
    }
    await client.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
       VALUES($1,$2,$3,$4,$5,'waiting')`,
      [id, revisionNo, input.title, input.synopsis, input.workType === 'novel' ? '' : input.body]
    )
    await client.query(
      `INSERT INTO content_revision_metadata(content_id,revision_no,metadata)
       VALUES($1,$2,$3::jsonb)`,
      [id, revisionNo, JSON.stringify({
        workType: input.workType,
        ...(input.contentWarning !== undefined ? { contentWarning: input.contentWarning } : {})
      })]
    )
    return
  }

  if (kind === 'collaboration') {
    const input = await readValidated(event, collaborationSchema)
    await client.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
       VALUES($1,$2,$3,$4,$5,'waiting')`,
      [id, revisionNo, input.title, input.description.slice(0, 200), input.description]
    )
    await client.query(
      `INSERT INTO content_revision_metadata(content_id,revision_no,metadata)
       VALUES($1,$2,$3::jsonb)`,
      [id, revisionNo, JSON.stringify({
        collabType: input.collabType,
        organizer: input.organizer,
        publicContact: input.publicContact,
        ...(input.validUntil !== undefined ? { validUntil: input.validUntil } : {})
      })]
    )
    return
  }

  if (kind === 'event') {
    const input = await readValidated(event, eventSchema)
    await client.query(
      `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
       VALUES($1,$2,$3,$4,$5,'waiting')`,
      [id, revisionNo, input.title, input.description.slice(0, 200), input.description]
    )
    await client.query(
      `INSERT INTO content_revision_metadata(content_id,revision_no,metadata)
       VALUES($1,$2,$3::jsonb)`,
      [id, revisionNo, JSON.stringify({
        startsAt: input.startsAt,
        endsAt: input.endsAt,
        mode: input.mode,
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.onlineUrl !== undefined ? { onlineUrl: input.onlineUrl } : {})
      })]
    )
    return
  }

  const input = await readValidated(event, reportSchema)
  await validateReportEvent(client, input.eventId)
  await client.query(
    `INSERT INTO content_revisions(content_id,revision_no,title,summary,body,state)
     VALUES($1,$2,$3,$4,$5,'waiting')`,
    [id, revisionNo, input.title, input.summary, input.body]
  )
  await client.query(
    `INSERT INTO content_revision_metadata(content_id,revision_no,metadata)
     VALUES($1,$2,$3::jsonb)`,
    [id, revisionNo, JSON.stringify({
      ...(input.eventId !== undefined ? { eventId: input.eventId } : {}),
      activityDate: input.activityDate
    })]
  )
}

async function applyRevisionMetadata(
  client: PoolClient,
  id: number,
  revisionNo: number,
  kind: WorkflowContentKind
) {
  const result = await client.query(
    `SELECT metadata FROM content_revision_metadata
     WHERE content_id=$1 AND revision_no=$2`,
    [id, revisionNo]
  )
  if (!result.rows[0]) return
  const metadata: unknown = result.rows[0].metadata

  if (kind === 'literary') {
    const input = literaryRevisionMetadataSchema.parse(metadata)
    await client.query(
      'UPDATE work_details SET content_warning=$2 WHERE content_id=$1',
      [id, input.contentWarning || null]
    )
  } else if (kind === 'collaboration') {
    const input = collaborationRevisionMetadataSchema.parse(metadata)
    await client.query(
      `UPDATE collab_details
       SET collab_type=$2,organizer=$3,public_contact=$4,valid_until=$5
       WHERE content_id=$1`,
      [id, input.collabType, input.organizer, input.publicContact, input.validUntil ? new Date(input.validUntil) : null]
    )
  } else if (kind === 'event') {
    const input = eventRevisionMetadataSchema.parse(metadata)
    await client.query(
      `UPDATE event_details
       SET starts_at=$2,ends_at=$3,mode=$4,location=$5,online_url=$6
       WHERE content_id=$1`,
      [
        id,
        new Date(input.startsAt),
        new Date(input.endsAt),
        input.mode,
        input.location || null,
        input.onlineUrl || null
      ]
    )
  } else if (kind === 'report') {
    const input = reportRevisionMetadataSchema.parse(metadata)
    await validateReportEvent(client, input.eventId)
    await client.query(
      'UPDATE report_details SET event_id=$2,activity_date=$3 WHERE content_id=$1',
      [id, input.eventId || null, new Date(input.activityDate)]
    )
  }
}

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
    const topicId = await validateTopicSelection(client, input.topicId, input.subtopicId, 'article')
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'article','draft') RETURNING id`,
      [auth.user.id]
    )
    await client.query('INSERT INTO content_topics(content_id, topic_id) VALUES($1,$2)', [content.rows[0].id, topicId])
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
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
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
      [content.rows[0].id, input.title, input.synopsis, input.workType === 'novel' ? '' : input.body]
    )

    if (input.workType === 'novel') {
      await client.query('INSERT INTO chapters(content_id, chapter_no) VALUES($1,1)', [content.rows[0].id])
      await client.query(
        `INSERT INTO chapter_revisions(content_id, chapter_no, revision_no, title, body, state)
         VALUES($1,1,1,$2,$3,'draft')`,
        [content.rows[0].id, input.chapterTitle, input.body]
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
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  return withTransaction(async (client) => {
    const content = await client.query(
      'SELECT owner_id,kind,status FROM contents WHERE id=$1 FOR UPDATE',
      [id]
    )
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(content.rows[0].owner_id) !== Number(auth.user.id)) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }
    const rawKind: unknown = content.rows[0].kind
    if (typeof rawKind !== 'string' || !isWorkflowContentKind(rawKind)) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    const kind = rawKind
    if (content.rows[0].status === 'waiting' || content.rows[0].status === 'takedown') {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    const permissions = workflowPermissions[kind]
    requirePermission(event, content.rows[0].status === 'draft' ? permissions.create : permissions.edit)

    const latest = await client.query('SELECT COALESCE(MAX(revision_no), 0) AS revision FROM content_revisions WHERE content_id = $1', [id])
    const revisionNo = Number(latest.rows[0].revision) + 1
    await insertSubmission(client, event, id, revisionNo, kind)
    await client.query(
      `UPDATE contents
       SET status=CASE
         WHEN EXISTS (
           SELECT 1 FROM content_revisions
           WHERE content_id=$1 AND state='published'
         ) THEN 'published'
         ELSE 'waiting'
       END
       WHERE id=$1`,
      [id]
    )

    await writeAuditEntry(event, client, auth.user.id, 'CONTENT_SUBMIT', 'content', id)
    return success(event, { revisionNo, state: 'waiting' })
  })
}

export async function reviewContent(event: H3Event) {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, reviewSchema)

  return withTransaction(async (client) => {
    const content = await client.query(
      'SELECT owner_id,kind FROM contents WHERE id=$1 FOR UPDATE',
      [id]
    )
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    const rawKind: unknown = content.rows[0].kind
    if (typeof rawKind !== 'string' || !isWorkflowContentKind(rawKind)) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    const kind = rawKind
    requirePermission(event, workflowPermissions[kind].review)
    if (input.approved && Number(content.rows[0].owner_id) === Number(auth.user.id) && !auth.user.isAdmin) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }

    const revision = await client.query(
      'SELECT content_id,state FROM content_revisions WHERE content_id=$1 AND revision_no=$2 FOR UPDATE',
      [id, input.revisionNo]
    )
    if (!revision.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (revision.rows[0].state !== 'waiting') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    await client.query(
      `INSERT INTO reviews(content_id, revision_no, reviewer_id, approved, reason)
       VALUES($1,$2,$3,$4,$5)`,
      [id, input.revisionNo, auth.user.id, input.approved, input.reason || null]
    )

    const state = input.approved ? 'published' : 'rejected'
    await client.query('UPDATE content_revisions SET state = $3 WHERE content_id = $1 AND revision_no = $2', [id, input.revisionNo, state])
    if (input.approved) await applyRevisionMetadata(client, id, input.revisionNo, kind)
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

export async function getReviewContent(event: H3Event) {
  requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = reviewRevisionQuerySchema.parse(getQuery(event))
  const result = await useDatabase().query(
    `SELECT c.kind,cr.revision_no AS "revisionNo",cr.title,cr.summary,cr.body,
            cr.submitted_at AS "submittedAt",u.display_name AS author,
            metadata.metadata,
            COALESCE(sources.urls,'[]'::json) AS sources
       FROM contents c
       JOIN users u ON u.id=c.owner_id
       JOIN content_revisions cr ON cr.content_id=c.id AND cr.revision_no=$2
       LEFT JOIN content_revision_metadata metadata
         ON metadata.content_id=cr.content_id AND metadata.revision_no=cr.revision_no
       LEFT JOIN LATERAL (
         SELECT json_agg(cs.url ORDER BY cs.url) AS urls
         FROM content_sources cs
         WHERE cs.content_id=cr.content_id AND cs.revision_no=cr.revision_no
       ) sources ON true
      WHERE c.id=$1 AND cr.state='waiting'`,
    [id, input.revisionNo]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  const kind = result.rows[0].kind as string
  if (!isWorkflowContentKind(kind)) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  requirePermission(event, workflowPermissions[kind].review)
  return success(event, result.rows[0])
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
