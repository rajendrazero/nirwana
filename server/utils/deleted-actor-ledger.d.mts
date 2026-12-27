import type { Client } from 'pg'

export function withDeletedActorLedger<T>(
  connectionString: string,
  operation: (client: Client) => Promise<T>
): Promise<T>
export function prepareDeletedActor(client: Client, actorRef: string): Promise<void>
export function completeDeletedActor(client: Client, actorRef: string): Promise<void>
export function cancelDeletedActor(client: Client, actorRef: string): Promise<void>
export function getDeletedActorTombstones(
  client: Client
): Promise<Array<{ actor_ref: string; deleted_at: Date; state: 'completed' }>>
export function syncDeletedActorTombstones(
  sourceClient: Client,
  ledgerClient: Client
): Promise<number>
export function replayDeletedActorTombstones(
  client: Client,
  tombstones: Array<{ actor_ref: string; deleted_at: Date; state: 'completed' }>
): Promise<number>
