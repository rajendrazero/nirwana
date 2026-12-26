import { sendSystemEmail } from '../services/email.service'

interface NotificationJob {
  id: number
  email: string
  locale: string
  targetType: string
  targetId: number
  reason: string
  attempts: number
}

export default defineTask({
  meta: {
    name: 'moderation-notifications',
    description: 'Deliver queued moderation notices with retry'
  },
  run: async () => {
    const jobs = await withTransaction(async (client) => {
      const result = await client.query(
        `WITH jobs AS (
           SELECT id FROM moderation_notifications
           WHERE sent_at IS NULL AND next_attempt_at <= now()
           ORDER BY id
           FOR UPDATE SKIP LOCKED
           LIMIT 10
         )
         UPDATE moderation_notifications notification
         SET attempts=notification.attempts+1,
             next_attempt_at=now()+interval '1 hour'
         FROM jobs,users
         LEFT JOIN user_settings settings ON settings.user_id=users.id
         WHERE notification.id=jobs.id AND users.id=notification.user_id
         RETURNING notification.id,users.email,COALESCE(settings.locale,'id') AS locale,
                   notification.target_type AS "targetType",
                   notification.target_id AS "targetId",notification.reason,
                   notification.attempts`,
        []
      )
      return result.rows as NotificationJob[]
    })

    let delivered = 0
    let failed = 0
    for (const job of jobs) {
      try {
        await sendSystemEmail({
          to: job.email,
          subject: 'Pemberitahuan moderasi NIRWANA',
          text: job.locale === 'en'
            ? `Your ${job.targetType} content #${job.targetId} was taken down by a moderator. Reason: ${job.reason}`
            : `Konten ${job.targetType} #${job.targetId} diturunkan oleh moderator. Alasan: ${job.reason}`
        })
        await useDatabase().query(
          'UPDATE moderation_notifications SET sent_at=now(),last_error=NULL WHERE id=$1',
          [job.id]
        )
        delivered += 1
      } catch (error) {
        const errorName = error instanceof Error ? error.name : 'UnknownError'
        await useDatabase().query(
          `UPDATE moderation_notifications
           SET last_error=$2,
               next_attempt_at=now()+(LEAST(1440,5*power(2,LEAST(attempts,8))) * interval '1 minute')
           WHERE id=$1`,
          [job.id, errorName]
        )
        console.error('Moderation notification delivery failed', { notificationId: job.id, error: errorName })
        failed += 1
      }
    }

    return { processed: jobs.length, delivered, failed }
  }
})
