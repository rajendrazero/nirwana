import {
  bigint,
  boolean,
  index,
  inet,
  integer,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
  varchar
} from 'drizzle-orm/pg-core'

export const users = pgTable('users', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  username: varchar('username', { length: 30 }).notNull().unique(),
  email: varchar('email', { length: 254 }).notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  displayName: varchar('display_name', { length: 50 }).notNull(),
  bio: text('bio'),
  birthDate: timestamp('birth_date', { mode: 'date', withTimezone: false }).notNull(),
  status: varchar('status', { length: 20 }).notNull().default('unverified'),
  isAdmin: boolean('is_admin').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('users_single_admin').on(table.isAdmin)
])

export const userSettings = pgTable('user_settings', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  theme: varchar('theme', { length: 30 }).notNull().default('malam_mimpi'),
  locale: varchar('locale', { length: 2 }).notNull().default('id'),
  fontSize: integer('font_size').notNull().default(16)
})

export const sessions = pgTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  device: text('device'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull()
})

export const permissions = pgTable('permissions', {
  code: varchar('code', { length: 10 }).primaryKey(),
  module: varchar('module', { length: 30 }).notNull(),
  nameId: text('name_id').notNull(),
  nameEn: text('name_en').notNull(),
  isDefault: boolean('is_default').notNull().default(false),
  lockState: varchar('lock_state', { length: 20 }).notNull().default('editable')
})

export const userPermissions = pgTable('user_permissions', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 10 }).notNull().references(() => permissions.code)
}, (table) => [
  primaryKey({ columns: [table.userId, table.code] })
])

export const roleTemplates = pgTable('role_templates', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  name: varchar('name', { length: 50 }).notNull().unique()
})

export const roleTemplatePermissions = pgTable('role_template_permissions', {
  roleId: bigint('role_id', { mode: 'number' }).notNull().references(() => roleTemplates.id, { onDelete: 'cascade' }),
  code: varchar('code', { length: 10 }).notNull().references(() => permissions.code)
}, (table) => [
  primaryKey({ columns: [table.roleId, table.code] })
])

export const userRoles = pgTable('user_roles', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  roleId: bigint('role_id', { mode: 'number' }).notNull().references(() => roleTemplates.id, { onDelete: 'cascade' })
}, (table) => [
  primaryKey({ columns: [table.userId, table.roleId] })
])

export const actorIdentities = pgTable('actor_identities', {
  actorRef: uuid('actor_ref').primaryKey(),
  userId: bigint('user_id', { mode: 'number' }).unique().references(() => users.id, { onDelete: 'set null' })
})

export const deletedActors = pgTable('deleted_actors', {
  actorRef: uuid('actor_ref').primaryKey(),
  deletedAt: timestamp('deleted_at', { withTimezone: true }).notNull().defaultNow()
})

export const actions = pgTable('actions', {
  code: varchar('code', { length: 20 }).primaryKey(),
  category: varchar('category', { length: 30 }).notNull()
})

export const auditEntries = pgTable('audit_entries', {
  seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  actorRef: uuid('actor_ref').notNull(),
  actionCode: varchar('action_code', { length: 20 }).notNull().references(() => actions.code),
  targetType: varchar('target_type', { length: 40 }).notNull(),
  targetId: text('target_id'),
  success: boolean('success').notNull()
})

export const auditContexts = pgTable('audit_contexts', {
  seq: bigint('seq', { mode: 'number' }).primaryKey().references(() => auditEntries.seq, { onDelete: 'restrict' }),
  ip: inet('ip'),
  device: text('device')
})
