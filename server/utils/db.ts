import pg from 'pg'

let pool: pg.Pool | null = null

export function useDatabase() {
  if (!pool) {
    const config = useRuntimeConfig()
    pool = new pg.Pool({
      connectionString: config.databaseUrl,
      ssl: String(config.databaseUrl).includes('sslmode=') ? { rejectUnauthorized: false } : undefined
    })
  }
  return pool
}

export async function withTransaction<T>(work: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await useDatabase().connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
