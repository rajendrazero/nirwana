import type { H3Event } from 'h3'
import { collaborationSchema, eventSchema, reportSchema } from '../../shared/schemas/index'
import { writeAuditEntry } from '../utils/audit'
import { consumeRateLimit } from '../utils/rate-limit'

export async function saveCollabDetails(event: H3Event) {
  const auth = requirePermission(event, 'BKS-01')
  const input = await readValidated(event, collaborationSchema)

  return withTransaction(async (client) => {
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'collaboration','draft') RETURNING id`,
      [auth.user.id]
    )

    await client.query(
      `INSERT INTO collab_details(content_id, collab_type, organizer, public_contact, valid_until)
       VALUES($1,$2,$3,$4,$5)`,
      [content.rows[0].id, input.collabType, input.organizer, input.publicContact, input.validUntil ? new Date(input.validUntil) : null]
    )
    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'draft')`,
      [content.rows[0].id, input.title, input.description.slice(0, 200), input.description]
    )

    await writeAuditEntry(event, client, auth.user.id, 'COLLAB_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'draft' })
  })
}

export async function saveEventDetails(event: H3Event) {
  const auth = requirePermission(event, 'EVT-01')
  const input = await readValidated(event, eventSchema)

  return withTransaction(async (client) => {
    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'event','draft') RETURNING id`,
      [auth.user.id]
    )

    await client.query(
      `INSERT INTO event_details(content_id, starts_at, ends_at, mode, location, online_url)
       VALUES($1,$2,$3,$4,$5,$6)`,
      [content.rows[0].id, new Date(input.startsAt), new Date(input.endsAt), input.mode, input.location || null, input.onlineUrl || null]
    )
    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'draft')`,
      [content.rows[0].id, input.title, input.description.slice(0, 200), input.description]
    )

    await writeAuditEntry(event, client, auth.user.id, 'EVENT_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'draft' })
  })
}

export async function saveReportDetails(event: H3Event) {
  const auth = requirePermission(event, 'LAP-01')
  const input = await readValidated(event, reportSchema)

  return withTransaction(async (client) => {
    if (input.eventId) {
      const linkedEvent = await client.query(
        `SELECT c.id FROM contents c
         JOIN event_details ed ON ed.content_id = c.id
         WHERE c.id = $1 AND c.kind = 'event' AND c.status <> 'takedown'
           AND EXISTS (
             SELECT 1 FROM content_revisions cr
             WHERE cr.content_id = c.id AND cr.state = 'published'
           )`,
        [input.eventId]
      )
      if (!linkedEvent.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
    }

    await consumeRateLimit(event, client, auth.user.id, 'content', 'day', 20)
    const content = await client.query(
      `INSERT INTO contents(owner_id, kind, status)
       VALUES($1,'report','draft') RETURNING id`,
      [auth.user.id]
    )

    await client.query(
      `INSERT INTO report_details(content_id, event_id, activity_date)
       VALUES($1,$2,$3)`,
      [content.rows[0].id, input.eventId || null, new Date(input.activityDate)]
    )
    await client.query(
      `INSERT INTO content_revisions(content_id, revision_no, title, summary, body, state)
       VALUES($1,1,$2,$3,$4,'draft')`,
      [content.rows[0].id, input.title, input.summary, input.body]
    )

    await writeAuditEntry(event, client, auth.user.id, 'REPORT_CREATE', 'content', Number(content.rows[0].id))
    return success(event, { id: content.rows[0].id, status: 'draft' })
  })
}
