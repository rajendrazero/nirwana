export default defineTask({
  meta: { name: 'retention', description: 'Remove expired audit logs and authentication tokens' },
  run: async () => {
    await withTransaction(async (client) => {
      await client.query('DELETE FROM auth_tokens WHERE expires_at < now()')
      await client.query('DELETE FROM sessions WHERE expires_at < now()')

      await client.query(`
        DELETE FROM audit_contexts
        WHERE seq IN (
          SELECT e.seq
          FROM audit_entries e
          JOIN deleted_actors d ON d.actor_ref = e.actor_ref
          WHERE d.deleted_at < now() - interval '6 months'
        )
      `)
      await client.query(`
        DELETE FROM audit_entries
        WHERE actor_ref IN (
          SELECT actor_ref FROM deleted_actors
          WHERE deleted_at < now() - interval '6 months'
        )
      `)
    })

    return { result: 'ok' }
  }
})
