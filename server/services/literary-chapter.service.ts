import type { H3Event } from 'h3'
import type { PoolClient } from 'pg'
import { chapterReviewSchema, chapterSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'

function positiveParam(value: string | undefined) {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed) || parsed <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  return parsed
}

async function lockOwnedNovel(client: PoolClient, id: number, userId: number) {
  const result = await client.query(
    `SELECT c.owner_id,c.status,c.kind,wd.work_type AS "workType"
     FROM contents c
     JOIN work_details wd ON wd.content_id=c.id
     WHERE c.id=$1
     FOR UPDATE OF c`,
    [id]
  )
  const work = result.rows[0]
  if (!work) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  if (Number(work.owner_id) !== Number(userId)) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  if (work.kind !== 'literary' || work.workType !== 'novel') {
    throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  }
  if (work.status === 'waiting' || work.status === 'takedown') {
    throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  }
  return work as { owner_id: number; status: string; kind: string; workType: string }
}

function chapterEditPermission(workStatus: string) {
  return workStatus === 'published' ? 'SEN-01' : 'SEN-02'
}

export async function createChapter(event: H3Event) {
  const auth = requirePermission(event, 'SEN-01')
  const contentId = positiveParam(getRouterParam(event, 'id'))
  const input = await readValidated(event, chapterSchema)

  return withTransaction(async (client) => {
    await lockOwnedNovel(client, contentId, auth.user.id)
    const next = await client.query(
      'SELECT COALESCE(MAX(chapter_no),0)+1 AS "chapterNo" FROM chapters WHERE content_id=$1',
      [contentId]
    )
    const chapterNo = Number(next.rows[0].chapterNo)
    await client.query('INSERT INTO chapters(content_id,chapter_no) VALUES($1,$2)', [contentId, chapterNo])
    await client.query(
      `INSERT INTO chapter_revisions(content_id,chapter_no,revision_no,title,body,state)
       VALUES($1,$2,1,$3,$4,'draft')`,
      [contentId, chapterNo, input.title, input.body]
    )
    await writeAuditEntry(event, client, auth.user.id, 'CHAPTER_CREATE', 'chapter', `${contentId}:${chapterNo}`)
    return success(event, { chapterNo, revisionNo: 1, state: 'draft' })
  })
}

export async function updateChapterDraft(event: H3Event) {
  const auth = requireAuth(event)
  const contentId = positiveParam(getRouterParam(event, 'id'))
  const chapterNo = positiveParam(getRouterParam(event, 'chapterNo'))
  const input = await readValidated(event, chapterSchema)

  return withTransaction(async (client) => {
    const work = await lockOwnedNovel(client, contentId, auth.user.id)
    requirePermission(event, chapterEditPermission(work.status))
    const chapter = await client.query(
      `SELECT c.chapter_no,
              (SELECT state FROM chapter_revisions
               WHERE content_id=c.content_id AND chapter_no=c.chapter_no
               ORDER BY revision_no DESC LIMIT 1) AS "latestState",
              EXISTS (SELECT 1 FROM chapter_revisions r
                      WHERE r.content_id=c.content_id AND r.chapter_no=c.chapter_no
                        AND r.state='published') AS "hasPublished"
       FROM chapters c
       WHERE c.content_id=$1 AND c.chapter_no=$2
       FOR UPDATE`,
      [contentId, chapterNo]
    )
    if (!chapter.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (chapter.rows[0].latestState === 'waiting') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    if (chapter.rows[0].hasPublished) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    const latest = await client.query(
      `SELECT COALESCE(MAX(revision_no),0)+1 AS "revisionNo"
       FROM chapter_revisions WHERE content_id=$1 AND chapter_no=$2`,
      [contentId, chapterNo]
    )
    const revisionNo = Number(latest.rows[0].revisionNo)
    await client.query(
      `INSERT INTO chapter_revisions(content_id,chapter_no,revision_no,title,body,state)
       VALUES($1,$2,$3,$4,$5,'draft')`,
      [contentId, chapterNo, revisionNo, input.title, input.body]
    )
    await writeAuditEntry(event, client, auth.user.id, 'CHAPTER_UPDATE', 'chapter', `${contentId}:${chapterNo}`)
    return success(event, { chapterNo, revisionNo, state: 'draft' })
  })
}

export async function submitChapter(event: H3Event) {
  const auth = requireAuth(event)
  const contentId = positiveParam(getRouterParam(event, 'id'))
  const chapterNo = positiveParam(getRouterParam(event, 'chapterNo'))

  return withTransaction(async (client) => {
    const work = await lockOwnedNovel(client, contentId, auth.user.id)
    requirePermission(event, chapterEditPermission(work.status))
    const revision = await client.query(
      `SELECT revision_no AS "revisionNo",state
       FROM chapter_revisions
       WHERE content_id=$1 AND chapter_no=$2
       ORDER BY revision_no DESC
       LIMIT 1
       FOR UPDATE`,
      [contentId, chapterNo]
    )
    if (!revision.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (revision.rows[0].state !== 'draft') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    await client.query(
      `UPDATE chapter_revisions SET state='waiting'
       WHERE content_id=$1 AND chapter_no=$2 AND revision_no=$3`,
      [contentId, chapterNo, revision.rows[0].revisionNo]
    )
    await writeAuditEntry(event, client, auth.user.id, 'CHAPTER_SUBMIT', 'chapter', `${contentId}:${chapterNo}`)
    return success(event, { chapterNo, revisionNo: revision.rows[0].revisionNo, state: 'waiting' })
  })
}

export async function listPendingChapters(event: H3Event) {
  requirePermission(event, 'SEN-06')
  const result = await useDatabase().query(
    `SELECT c.id AS "contentId",cr.chapter_no AS "chapterNo",cr.revision_no AS "revisionNo",
            cr.title,cr.body,work_revision.title AS "workTitle",
            u.display_name AS author,cr.state
     FROM chapter_revisions cr
     JOIN contents c ON c.id=cr.content_id
     JOIN users u ON u.id=c.owner_id
     JOIN LATERAL (
       SELECT title FROM content_revisions
       WHERE content_id=c.id
       ORDER BY CASE WHEN state='published' THEN 0 ELSE 1 END,revision_no DESC
       LIMIT 1
     ) work_revision ON true
     WHERE cr.state='waiting' AND c.kind='literary' AND c.status <> 'takedown'
     ORDER BY cr.content_id,cr.chapter_no,cr.revision_no
     LIMIT 200`
  )
  return success(event, result.rows)
}

export async function reviewChapter(event: H3Event) {
  const auth = requireAuth(event)
  const contentId = positiveParam(getRouterParam(event, 'id'))
  const chapterNo = positiveParam(getRouterParam(event, 'chapterNo'))
  const input = await readValidated(event, chapterReviewSchema)

  return withTransaction(async (client) => {
    const work = await client.query(
      `SELECT c.owner_id,c.kind,c.status,wd.work_type AS "workType"
       FROM contents c JOIN work_details wd ON wd.content_id=c.id
       WHERE c.id=$1
       FOR UPDATE OF c`,
      [contentId]
    )
    if (!work.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (work.rows[0].kind !== 'literary' || work.rows[0].workType !== 'novel') {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    if (work.rows[0].status === 'takedown') {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }
    requirePermission(event, 'SEN-06')
    if (input.approved && Number(work.rows[0].owner_id) === Number(auth.user.id) && !auth.user.isAdmin) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }

    const revision = await client.query(
      `SELECT state FROM chapter_revisions
       WHERE content_id=$1 AND chapter_no=$2 AND revision_no=$3
       FOR UPDATE`,
      [contentId, chapterNo, input.revisionNo]
    )
    if (!revision.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (revision.rows[0].state !== 'waiting') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    await client.query(
      `INSERT INTO chapter_reviews(content_id,chapter_no,revision_no,reviewer_id,approved,reason)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [contentId, chapterNo, input.revisionNo, auth.user.id, input.approved, input.reason || null]
    )
    const state = input.approved ? 'published' : 'rejected'
    await client.query(
      `UPDATE chapter_revisions SET state=$4
       WHERE content_id=$1 AND chapter_no=$2 AND revision_no=$3`,
      [contentId, chapterNo, input.revisionNo, state]
    )
    await writeAuditEntry(event, client, auth.user.id, 'CHAPTER_REVIEW', 'chapter', `${contentId}:${chapterNo}`)
    return success(event, { chapterNo, revisionNo: input.revisionNo, state })
  })
}
