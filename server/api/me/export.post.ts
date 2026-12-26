import { exportAccountSchema } from '../../../shared/schemas/index'
import { writeAuditEntry } from '../../utils/audit'

export default defineEventHandler((event) => defineApi(event, async () => {
  const auth = requireAuth(event)
  const input = await readValidated(event, exportAccountSchema)
  const user = await useDatabase().query(
    'SELECT password_hash FROM users WHERE id=$1',
    [auth.user.id]
  )
  if (!user.rows[0] || !(await verifyPassword(user.rows[0].password_hash, input.password))) {
    throw createError({ statusCode: 403, statusMessage: 'FORBIDDEN' })
  }

  const database = useDatabase()
  const [profile, settings, permissions, keys, contents, drafts, chapters, comments, votes, sessions, membership, guardian, address] = await Promise.all([
    database.query(
      `SELECT username,email,display_name AS "displayName",bio,birth_date AS "birthDate",status,created_at AS "createdAt"
       FROM users WHERE id=$1`,
      [auth.user.id]
    ),
    database.query(
      'SELECT theme,locale,font_size AS "fontSize" FROM user_settings WHERE user_id=$1',
      [auth.user.id]
    ),
    database.query(
      'SELECT code FROM user_permissions WHERE user_id=$1 ORDER BY code',
      [auth.user.id]
    ),
    database.query(
      'SELECT wrapped_key AS "wrappedKey",recovery_wrapped_key AS "recoveryWrappedKey" FROM user_keys WHERE user_id=$1',
      [auth.user.id]
    ),
    database.query(
      `SELECT c.id,c.kind,c.status,c.created_at AS "createdAt",c.published_at AS "publishedAt",
              COALESCE(json_agg(json_build_object(
                'revisionNo',r.revision_no,'title',r.title,'summary',r.summary,'body',r.body,
                'state',r.state,'submittedAt',r.submitted_at
              )) FILTER (WHERE r.content_id IS NOT NULL),'[]'::json) AS revisions
       FROM contents c LEFT JOIN content_revisions r ON r.content_id=c.id
       WHERE c.owner_id=$1 GROUP BY c.id ORDER BY c.created_at`,
      [auth.user.id]
    ),
    database.query(
      `SELECT d.content_id AS "contentId",d.part_no AS "partNo",d.version,d.ciphertext,d.iv,d.updated_at AS "updatedAt"
       FROM content_drafts d JOIN contents c ON c.id=d.content_id
       WHERE c.owner_id=$1 ORDER BY d.content_id,d.part_no`,
      [auth.user.id]
    ),
    database.query(
      `SELECT r.content_id AS "contentId",r.chapter_no AS "chapterNo",r.revision_no AS "revisionNo",
              r.title,r.body,r.state
       FROM chapter_revisions r JOIN contents c ON c.id=r.content_id
       WHERE c.owner_id=$1 ORDER BY r.content_id,r.chapter_no,r.revision_no`,
      [auth.user.id]
    ),
    database.query(
      `SELECT id,body,created_at AS "createdAt" FROM comments WHERE author_id=$1 ORDER BY created_at`,
      [auth.user.id]
    ),
    database.query(
      'SELECT poll_id AS "pollId",option_no AS "optionNo" FROM votes WHERE user_id=$1',
      [auth.user.id]
    ),
    database.query(
      `SELECT device,created_at AS "createdAt",expires_at AS "expiresAt"
       FROM sessions WHERE user_id=$1 ORDER BY created_at`,
      [auth.user.id]
    ),
    database.query(
      `SELECT consented_at AS "consentedAt",consent_version AS "consentVersion",withdrawn_at AS "withdrawnAt"
       FROM memberships WHERE user_id=$1 ORDER BY consented_at`,
      [auth.user.id]
    ),
    database.query(
      `SELECT guardian_name AS "guardianName",guardian_email AS "guardianEmail",verified_at AS "verifiedAt"
       FROM guardian_consents WHERE user_id=$1`,
      [auth.user.id]
    ),
    database.query(
      `SELECT region_code AS "regionCode",postal_code AS "postalCode",street_enc,rt_enc,rw_enc,landmark_enc,lat_enc,lng_enc,
              updated_at AS "updatedAt"
       FROM addresses WHERE user_id=$1`,
      [auth.user.id]
    )
  ])
  const addressRow = address.rows[0]
  const decode = (value: string | null) => value ? decryptSensitive(Buffer.from(value, 'base64')) : null

  await withTransaction((client) =>
    writeAuditEntry(event, client, auth.user.id, 'DATA_EXPORT', 'user', auth.user.id)
  )

  return success(event, {
    exportedAt: new Date().toISOString(),
    profile: profile.rows[0],
    settings: settings.rows[0] || null,
    permissions: permissions.rows.map((row: { code: string }) => row.code),
    encryptionKeys: keys.rows[0] || null,
    contents: contents.rows,
    encryptedDrafts: drafts.rows,
    chapters: chapters.rows,
    comments: comments.rows,
    votes: votes.rows,
    sessions: sessions.rows,
    memberships: membership.rows,
    guardianConsent: guardian.rows[0] || null,
    address: addressRow ? {
      regionCode: addressRow.regionCode,
      postalCode: addressRow.postalCode,
      street: decode(addressRow.street_enc),
      rt: decode(addressRow.rt_enc),
      rw: decode(addressRow.rw_enc),
      landmark: decode(addressRow.landmark_enc),
      lat: decode(addressRow.lat_enc),
      lng: decode(addressRow.lng_enc),
      updatedAt: addressRow.updatedAt
    } : null
  })
}))
