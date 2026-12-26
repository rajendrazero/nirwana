import { getAuth } from '../../utils/guard'

export default defineEventHandler((event) => defineApi(event, async () => {
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const auth = getAuth(event)
  const result = await useDatabase().query(
    `SELECT c.id,c.kind,c.status,r.title,r.summary,r.body,
            COALESCE(c.owner_id=$2::bigint,false) AS "isMine",
            assigned_topic.topic_id AS "topicId",assigned_topic.subtopic_id AS "subtopicId",
            u.display_name AS author,c.published_at AS "publishedAt",
            ed.starts_at AS "startsAt",ed.ends_at AS "endsAt",ed.mode AS "eventMode",
            ed.location,ed.online_url AS "onlineUrl",
            cd.collab_type AS "collabType",cd.organizer,cd.public_contact AS "publicContact",
            cd.valid_until AS "validUntil",
            rd.activity_date AS "activityDate",rd.event_id AS "eventId",
            wd.work_type AS "workType",wd.content_warning AS "contentWarning",
            pd.ends_at AS "pollEndsAt",pd.description AS "pollDescription",
            COALESCE(po.options,'[]'::json) AS options,
            COALESCE(ch.chapter_list,'[]'::json) AS chapters
       FROM contents c
       JOIN users u ON u.id = c.owner_id
       JOIN LATERAL (
         SELECT cr.title, cr.summary, cr.body
         FROM content_revisions cr
         WHERE cr.content_id = c.id AND cr.state = 'published'
         ORDER BY cr.revision_no DESC
         LIMIT 1
       ) r ON true
       LEFT JOIN event_details ed ON ed.content_id=c.id
       LEFT JOIN collab_details cd ON cd.content_id=c.id
       LEFT JOIN report_details rd ON rd.content_id=c.id
       LEFT JOIN work_details wd ON wd.content_id=c.id
       LEFT JOIN poll_details pd ON pd.content_id=c.id
       LEFT JOIN LATERAL (
         SELECT COALESCE(parent.id,topic.id) AS topic_id,
                CASE WHEN parent.id IS NULL THEN NULL ELSE topic.id END AS subtopic_id
         FROM content_topics assigned
         JOIN topics topic ON topic.id=assigned.topic_id
         LEFT JOIN topics parent ON parent.id=topic.parent_id
         WHERE assigned.content_id=c.id
         LIMIT 1
       ) assigned_topic ON true
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object(
           'optionNo',o.option_no,'label',o.label,'votes',COALESCE(vote_counts.count,0)
         ) ORDER BY o.option_no) AS options
         FROM poll_options o
         LEFT JOIN LATERAL (
           SELECT count(*)::int AS count FROM votes v
           WHERE v.poll_id=o.poll_id AND v.option_no=o.option_no
         ) vote_counts ON true
         WHERE o.poll_id=c.id
       ) po ON true
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object(
           'chapterNo',published.chapter_no,'title',published.title,'body',published.body
         ) ORDER BY published.chapter_no) AS chapter_list
         FROM (
           SELECT DISTINCT ON (cr.chapter_no)
                  cr.chapter_no,cr.title,cr.body
           FROM chapter_revisions cr
           WHERE cr.content_id=c.id AND cr.state='published'
           ORDER BY cr.chapter_no,cr.revision_no DESC
         ) published
       ) ch ON true
      WHERE c.id=$1 AND c.status <> 'takedown'`,
    [id, auth?.user.id ?? null]
  )

  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  await useDatabase().query(
    `INSERT INTO content_stats(content_id,view_count) VALUES($1,1)
     ON CONFLICT(content_id) DO UPDATE SET view_count=content_stats.view_count+1`,
    [id]
  )
  return success(event, result.rows[0])
}))
