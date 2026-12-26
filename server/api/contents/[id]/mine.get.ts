export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const id = Number(getRouterParam(event, 'id'))
  if (!Number.isInteger(id) || id <= 0) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const result = await useDatabase().query(
    `SELECT c.id,c.kind,c.status,wd.work_type AS "workType",
            wd.content_warning AS "contentWarning",
            cr.revision_no AS "revisionNo",cr.title,cr.summary,cr.body,cr.state,
            r.approved AS "reviewApproved",r.reason AS "reviewReason",
            COALESCE(ch.chapter_list,'[]'::json) AS chapters
       FROM contents c
       LEFT JOIN work_details wd ON wd.content_id=c.id
       JOIN LATERAL (
         SELECT revision_no, title, summary, body, state
         FROM content_revisions
         WHERE content_id = c.id
         ORDER BY revision_no DESC
         LIMIT 1
       ) cr ON true
       LEFT JOIN reviews r ON r.content_id=c.id AND r.revision_no=cr.revision_no
       LEFT JOIN LATERAL (
         SELECT json_agg(json_build_object(
           'chapterNo',chapter.chapter_no,'revisionNo',latest.revision_no,
           'title',latest.title,'body',latest.body,'state',latest.state,
           'hasPublished',EXISTS (
             SELECT 1 FROM chapter_revisions published
             WHERE published.content_id=chapter.content_id
               AND published.chapter_no=chapter.chapter_no AND published.state='published'
           ),
           'reviewReason',chapter_review.reason
         ) ORDER BY chapter.chapter_no) AS chapter_list
         FROM chapters chapter
         JOIN LATERAL (
           SELECT revision_no,title,body,state FROM chapter_revisions
           WHERE content_id=chapter.content_id AND chapter_no=chapter.chapter_no
           ORDER BY revision_no DESC LIMIT 1
         ) latest ON true
         LEFT JOIN chapter_reviews chapter_review
           ON chapter_review.content_id=chapter.content_id
          AND chapter_review.chapter_no=chapter.chapter_no
          AND chapter_review.revision_no=latest.revision_no
         WHERE chapter.content_id=c.id
       ) ch ON true
      WHERE c.id = $1 AND c.owner_id = $2`,
    [id, auth.user.id]
  )

  if (!result.rows[0]) throw createError({ statusCode: 404, statusMessage: 'NOT_FOUND' })
  return success(event, result.rows[0])
}))
