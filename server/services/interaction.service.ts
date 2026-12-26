import type { H3Event } from 'h3'
import { commentSchema } from '../../shared/schemas/index'

export async function listComments(event: H3Event, contentId: number) {
  if (!Number.isInteger(contentId) || contentId <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const result = await useDatabase().query(
    `SELECT c.id, c.body, c.created_at AS "createdAt", u.display_name AS author,
            cr.parent_id AS "parentId"
       FROM comments c
       JOIN users u ON u.id = c.author_id
       LEFT JOIN root_comments rc ON rc.comment_id = c.id
       LEFT JOIN comment_replies cr ON cr.comment_id = c.id
      WHERE rc.content_id = $1
         OR cr.parent_id IN (
           SELECT rr.comment_id FROM root_comments rr WHERE rr.content_id = $1
         )
      ORDER BY c.created_at ASC`,
    [contentId]
  )

  return success(event, result.rows)
}

export async function createComment(event: H3Event) {
  const auth = requirePermission(event, 'ART-05')
  const input = await readValidated(event, commentSchema)

  return withTransaction(async (client) => {
    const content = await client.query("SELECT status FROM contents WHERE id = $1 AND kind = 'article'", [input.contentId])
    if (!content.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    if (content.rows[0].status === 'takedown') throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })

    if (input.parentId) {
      const parent = await client.query('SELECT comment_id FROM root_comments WHERE comment_id = $1', [input.parentId])
      if (!parent.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
      const replyParent = await client.query('SELECT 1 FROM comment_replies WHERE comment_id = $1', [input.parentId])
      if (replyParent.rows[0]) throw createError({ statusCode: 409, statusMessage: 'CONFLICT' })
    }

    const comment = await client.query(
      'INSERT INTO comments(author_id, body) VALUES($1,$2) RETURNING id',
      [auth.user.id, input.body]
    )

    if (input.parentId) {
      await client.query('INSERT INTO comment_replies(comment_id, parent_id) VALUES($1,$2)', [comment.rows[0].id, input.parentId])
    } else {
      await client.query('INSERT INTO root_comments(comment_id, content_id) VALUES($1,$2)', [comment.rows[0].id, input.contentId])
    }

    return success(event, { id: comment.rows[0].id })
  })
}

export async function removeComment(event: H3Event) {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })

  const comment = await useDatabase().query('SELECT author_id FROM comments WHERE id = $1', [id])
  if (!comment.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  if (comment.rows[0].author_id !== auth.user.id) throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })

  await useDatabase().query('DELETE FROM comments WHERE id = $1', [id])
  return success(event, { deleted: true })
}
