import type { H3Event } from 'h3'
import { commentSchema, commentUpdateSchema, discussionSchema, pollSchema, voteSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import { getAuth, requireAuth } from '../utils/guard'
import { consumeRateLimit } from '../utils/rate-limit'
import { validateTopicSelection } from './topic.service'

const commentPermissions: Record<string, string> = {
  article: 'ART-05',
  discussion: 'DSK-07',
  poll: 'VOT-05',
  literary: 'SEN-05',
  collaboration: 'BKS-04'
}

export async function listComments(event: H3Event, contentId: number) {
  if (!Number.isInteger(contentId) || contentId <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const content = await useDatabase().query(
    `SELECT c.kind,c.status,
            EXISTS (
              SELECT 1 FROM content_revisions revision
              WHERE revision.content_id=c.id AND revision.state='published'
            ) AS "hasPublished"
     FROM contents c WHERE c.id=$1`,
    [contentId]
  )
  if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  if (content.rows[0].status === 'takedown') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  if (content.rows[0].status !== 'published' && !content.rows[0].hasPublished) {
    throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  }
  if (!commentPermissions[content.rows[0].kind]) {
    throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
  }

  const auth = getAuth(event)
  const result = await useDatabase().query(
    `SELECT c.id, c.body, c.created_at AS "createdAt", u.display_name AS author,
            cr.parent_id AS "parentId",
            COALESCE($2::bigint IS NOT NULL AND c.author_id=$2, false) AS "isMine"
       FROM comments c
       JOIN users u ON u.id = c.author_id
       LEFT JOIN root_comments rc ON rc.comment_id = c.id
       LEFT JOIN comment_replies cr ON cr.comment_id = c.id
       JOIN contents content ON content.id=$1 AND content.status <> 'takedown'
         AND (content.status='published' OR EXISTS (
           SELECT 1 FROM content_revisions revision
           WHERE revision.content_id=content.id AND revision.state='published'
         ))
      WHERE (rc.content_id = $1
         OR cr.parent_id IN (
           SELECT rr.comment_id FROM root_comments rr WHERE rr.content_id = $1
         ))
        AND NOT EXISTS (
          SELECT 1 FROM comment_moderations moderation
          WHERE moderation.comment_id=c.id AND moderation.action='takedown'
        )
        AND NOT EXISTS (
          SELECT 1 FROM comment_moderations moderation
          WHERE moderation.comment_id=cr.parent_id AND moderation.action='takedown'
        )
      ORDER BY COALESCE(
        (SELECT root_comment.created_at FROM comments root_comment WHERE root_comment.id=cr.parent_id),
        c.created_at
      ) ASC,c.created_at ASC`,
    [contentId, auth?.user.id ?? null]
  )

  return success(event, result.rows)
}

export async function createComment(event: H3Event) {
  const auth = requireAuth(event)
  const input = await readValidated(event, commentSchema)

  return withTransaction(async (client) => {
    const content = await client.query(
      `SELECT c.kind,c.status,
              EXISTS (SELECT 1 FROM content_revisions revision
                      WHERE revision.content_id=c.id AND revision.state='published') AS "hasPublished"
       FROM contents c
       WHERE c.id=$1
       FOR SHARE OF c`,
      [input.contentId]
    )
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (content.rows[0].status === 'takedown') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    if (content.rows[0].status !== 'published' && !content.rows[0].hasPublished) {
      throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    }

    const permission = commentPermissions[content.rows[0].kind]
    if (!permission) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    requirePermission(event, permission)

    if (input.parentId) {
      const parent = await client.query(
        `SELECT root.comment_id,false AS "isReply"
         FROM root_comments root
         WHERE root.comment_id=$1 AND root.content_id=$2
           AND NOT EXISTS (
             SELECT 1 FROM comment_moderations moderation
             WHERE moderation.comment_id=root.comment_id AND moderation.action='takedown'
           )
         UNION ALL
         SELECT root.comment_id,true AS "isReply"
         FROM comment_replies reply
         JOIN root_comments root ON root.comment_id=reply.parent_id
         WHERE reply.comment_id=$1 AND root.content_id=$2
           AND NOT EXISTS (
             SELECT 1 FROM comment_moderations moderation
             WHERE moderation.comment_id IN (root.comment_id,reply.comment_id)
               AND moderation.action='takedown'
           )
         LIMIT 1`,
        [input.parentId, input.contentId]
      )
      if (!parent.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
      if (parent.rows[0].isReply) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    await consumeRateLimit(event, client, auth.user.id, 'comment', 'minute', 10)
    const comment = await client.query(
      'INSERT INTO comments(author_id, body) VALUES($1,$2) RETURNING id',
      [auth.user.id, input.body]
    )

    if (input.parentId) {
      await client.query('INSERT INTO comment_replies(comment_id, parent_id) VALUES($1,$2)', [comment.rows[0].id, input.parentId])
    } else {
      await client.query('INSERT INTO root_comments(comment_id, content_id) VALUES($1,$2)', [comment.rows[0].id, input.contentId])
    }

    await writeAuditEntry(event, client, auth.user.id, 'COMMENT_CREATE', 'comment', Number(comment.rows[0].id))
    return success(event, { id: comment.rows[0].id })
  })
}

export async function updateComment(event: H3Event) {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isSafeInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, commentUpdateSchema)

  await withTransaction(async (client) => {
    const comment = await client.query('SELECT author_id FROM comments WHERE id=$1 FOR UPDATE', [id])
    if (!comment.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(comment.rows[0].author_id) !== Number(auth.user.id)) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }

    const target = await client.query(
      `SELECT c.id,c.kind,c.status,
              EXISTS (SELECT 1 FROM content_revisions revision
                      WHERE revision.content_id=c.id AND revision.state='published') AS "hasPublished"
       FROM contents c
       WHERE c.id=COALESCE(
         (SELECT root.content_id FROM root_comments root WHERE root.comment_id=$1),
         (SELECT root.content_id
          FROM comment_replies reply JOIN root_comments root ON root.comment_id=reply.parent_id
          WHERE reply.comment_id=$1)
       )
       FOR SHARE OF c`,
      [id]
    )
    if (!target.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (target.rows[0].status === 'takedown') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    if (target.rows[0].status !== 'published' && !target.rows[0].hasPublished) {
      throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    }
    const permission = commentPermissions[target.rows[0].kind]
    if (!permission) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    requirePermission(event, permission)

    await consumeRateLimit(event, client, auth.user.id, 'comment', 'minute', 10)
    await client.query('UPDATE comments SET body=$2 WHERE id=$1', [id, input.body])
    await writeAuditEntry(event, client, auth.user.id, 'COMMENT_UPDATE', 'comment', id)
  })

  return success(event, { id })
}

export async function createDiscussion(event: H3Event) {
  const auth = requirePermission(event, 'DSK-01')
  const input = await readValidated(event, discussionSchema)

  return withTransaction(async (client) => {
    const topicId = await validateTopicSelection(client, input.topicId, input.subtopicId, 'discussion')
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status, published_at)
       VALUES($1,'discussion','published',now()) RETURNING id`,
      [auth.user.id]
    )
    await client.query('INSERT INTO content_topics(content_id, topic_id) VALUES($1,$2)', [content.rows[0].id, topicId])
    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'published')`,
      [content.rows[0].id, input.title, input.body.slice(0, 200), input.body]
    )
    await writeAuditEntry(event, client, auth.user.id, 'DISCUSSION_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'published' })
  })
}

export async function createPoll(event: H3Event) {
  const auth = requirePermission(event, 'VOT-01')
  const input = await readValidated(event, pollSchema)

  return withTransaction(async (client) => {
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status, published_at)
       VALUES($1,'poll','published',now()) RETURNING id`,
      [auth.user.id]
    )
    await client.query(
      `INSERT INTO poll_details(content_id, description, ends_at)
       VALUES($1,$2,$3)`,
      [content.rows[0].id, input.description || null, new Date(input.endsAt)]
    )

    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'published')`,
      [content.rows[0].id, input.question, input.description || input.question, input.question]
    )

    for (const [index, label] of input.options.entries()) {
      await client.query('INSERT INTO poll_options(poll_id, option_no, label) VALUES($1,$2,$3)', [content.rows[0].id, index + 1, label])
    }

    await writeAuditEntry(event, client, auth.user.id, 'POLL_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'published' })
  })
}

export async function castVote(event: H3Event) {
  const auth = requireAuth(event)
  const pollId = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(pollId) || pollId <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  const input = await readValidated(event, voteSchema)

  await withTransaction(async (client) => {
    const poll = await client.query(
      `SELECT pd.ends_at, c.status
       FROM poll_details pd
       JOIN contents c ON c.id = pd.content_id
       WHERE pd.content_id = $1`,
      [pollId]
    )
    if (!poll.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (poll.rows[0].status !== 'published' || new Date(poll.rows[0].ends_at).getTime() <= Date.now()) {
      throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    const option = await client.query('SELECT 1 FROM poll_options WHERE poll_id = $1 AND option_no = $2', [pollId, input.optionNo])
    if (!option.rows[0]) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

    const existing = await client.query('SELECT 1 FROM votes WHERE poll_id = $1 AND user_id = $2', [pollId, auth.user.id])
    if (existing.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    await client.query(
      `INSERT INTO votes(poll_id, user_id, option_no)
       VALUES($1,$2,$3)`,
      [pollId, auth.user.id, input.optionNo]
    )
    await writeAuditEntry(event, client, auth.user.id, 'POLL_VOTE', 'poll', pollId)
  })

  return success(event, { voted: true })
}

export async function removeComment(event: H3Event) {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  await withTransaction(async (client) => {
    const comment = await client.query('SELECT author_id FROM comments WHERE id = $1 FOR UPDATE', [id])
    if (!comment.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (Number(comment.rows[0].author_id) !== Number(auth.user.id)) {
      throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
    }
    await client.query('DELETE FROM comments WHERE id = $1', [id])
    await writeAuditEntry(event, client, auth.user.id, 'COMMENT_DELETE', 'comment', id)
  })
  return success(event, { deleted: true })
}
