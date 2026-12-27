import {
  bigint,
  boolean,
  foreignKey,
  index,
  inet,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
  varchar
} from 'drizzle-orm/pg-core'
import { sql } from 'drizzle-orm'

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

export const authTokens = pgTable('auth_tokens', {
  tokenHash: text('token_hash').primaryKey(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  purpose: varchar('purpose', { length: 30 }).notNull(),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  usedAt: timestamp('used_at', { withTimezone: true })
})

export const userTotp = pgTable('user_totp', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  secretEnc: text('secret_enc').notNull(),
  enabledAt: timestamp('enabled_at', { withTimezone: true })
})

export const recoveryCodes = pgTable('recovery_codes', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  codeHash: text('code_hash').notNull(),
  usedAt: timestamp('used_at', { withTimezone: true })
}, (table) => [
  primaryKey({ columns: [table.userId, table.codeHash] })
])

export const userKeys = pgTable('user_keys', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  wrappedKey: text('wrapped_key').notNull(),
  recoveryWrappedKey: text('recovery_wrapped_key').notNull()
})

export const reservedUsernames = pgTable('reserved_usernames', {
  username: varchar('username', { length: 30 }).primaryKey(),
  releaseAt: timestamp('release_at', { withTimezone: true })
})

export const guardianConsents = pgTable('guardian_consents', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  guardianName: varchar('guardian_name', { length: 100 }).notNull(),
  guardianEmail: varchar('guardian_email', { length: 254 }).notNull(),
  verifiedAt: timestamp('verified_at', { withTimezone: true })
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

export const auditChain = pgTable('audit_chain', {
  seq: bigint('seq', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  entryHash: text('entry_hash').notNull().unique(),
  prevHash: text('prev_hash')
})

export const auditEntries = pgTable('audit_entries', {
  seq: bigint('seq', { mode: 'number' }).primaryKey().references(() => auditChain.seq, { onDelete: 'restrict' }),
  at: timestamp('at', { withTimezone: true }).notNull().defaultNow(),
  actorRef: uuid('actor_ref').notNull(),
  actionCode: varchar('action_code', { length: 20 }).notNull().references(() => actions.code),
  targetType: varchar('target_type', { length: 40 }).notNull(),
  targetId: text('target_id'),
  success: boolean('success').notNull()
}, (table) => [
  index('audit_entries_at_seq_idx').on(table.at, table.seq),
  index('audit_entries_filter_idx').on(table.actionCode, table.success, table.at)
])

export const auditContexts = pgTable('audit_contexts', {
  seq: bigint('seq', { mode: 'number' }).primaryKey().references(() => auditEntries.seq, { onDelete: 'restrict' }),
  ip: inet('ip'),
  device: text('device')
}, (table) => [
  index('audit_contexts_ip_idx').on(table.ip)
])

export const topics = pgTable('topics', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  parentId: bigint('parent_id', { mode: 'number' }).references(() => topics.id, { onDelete: 'restrict' }),
  nameId: varchar('name_id', { length: 50 }).notNull().unique(),
  nameEn: varchar('name_en', { length: 50 }).notNull().unique()
}, (table) => [
  uniqueIndex('topics_name_id_lower_uidx').on(sql`lower(${table.nameId})`),
  uniqueIndex('topics_name_en_lower_uidx').on(sql`lower(${table.nameEn})`)
])

export const topicScopes = pgTable('topic_scopes', {
  topicId: bigint('topic_id', { mode: 'number' }).notNull().references(() => topics.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 30 }).notNull()
}, (table) => [
  primaryKey({ columns: [table.topicId, table.kind] })
])

export const contents = pgTable('contents', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  ownerId: bigint('owner_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  kind: varchar('kind', { length: 30 }).notNull(),
  status: varchar('status', { length: 30 }).notNull().default('draft'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp('published_at', { withTimezone: true })
})

export const contentTopics = pgTable('content_topics', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  topicId: bigint('topic_id', { mode: 'number' }).notNull().references(() => topics.id, { onDelete: 'restrict' })
}, (table) => [
  primaryKey({ columns: [table.contentId, table.topicId] }),
  index('content_topics_topic_content_idx').on(table.topicId, table.contentId)
])

export const contentDrafts = pgTable('content_drafts', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  partNo: integer('part_no').notNull(),
  version: integer('version').notNull(),
  ciphertext: text('ciphertext').notNull(),
  iv: text('iv').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.partNo] })
])

export const contentRevisions = pgTable('content_revisions', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  revisionNo: integer('revision_no').notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  summary: varchar('summary', { length: 500 }).notNull(),
  body: text('body').notNull(),
  state: varchar('state', { length: 30 }).notNull(),
  submittedAt: timestamp('submitted_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.revisionNo] }),
  index('content_revisions_published_search_idx')
    .using('gin', sql`to_tsvector('simple', ${table.title} || ' ' || ${table.summary})`)
    .where(sql`${table.state} = 'published'`)
])

export const files = pgTable('files', {
id: uuid('id').defaultRandom().primaryKey(),
ownerId: bigint('owner_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
path: text('path').notNull().unique(),
storageProvider: varchar('storage_provider', { length: 20 }).notNull().default('local'),
mime: varchar('mime', { length: 100 }).notNull(),
sizeBytes: bigint('size_bytes', { mode: 'number' }).notNull(),
createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
index('files_owner_created_idx').on(table.ownerId, table.createdAt)
])

export const contentFiles = pgTable('content_files', {
contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
fileId: uuid('file_id').notNull().references(() => files.id, { onDelete: 'cascade' }),
role: varchar('role', { length: 30 }).notNull(),
altText: text('alt_text')
}, (table) => [
primaryKey({ columns: [table.contentId, table.fileId] }),
index('content_files_file_idx').on(table.fileId)
])

export const userAvatars = pgTable('user_avatars', {
userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
fileId: uuid('file_id').notNull().unique().references(() => files.id, { onDelete: 'cascade' })
})

export const uploadDeletions = pgTable('upload_deletions', {
id: uuid('id').defaultRandom().primaryKey(),
path: text('path').notNull().unique(),
storageProvider: varchar('storage_provider', { length: 20 }).notNull().default('local'),
createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
index('upload_deletions_created_idx').on(table.createdAt)
])

export const contentRevisionMetadata = pgTable('content_revision_metadata', {
  contentId: bigint('content_id', { mode: 'number' }).notNull(),
  revisionNo: integer('revision_no').notNull(),
  metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.revisionNo] }),
  foreignKey({
    columns: [table.contentId, table.revisionNo],
    foreignColumns: [contentRevisions.contentId, contentRevisions.revisionNo]
  }).onDelete('cascade')
])

export const reviews = pgTable('reviews', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  revisionNo: integer('revision_no').notNull(),
  reviewerId: bigint('reviewer_id', { mode: 'number' }).notNull().references(() => users.id),
  approved: boolean('approved').notNull(),
  reason: text('reason'),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.revisionNo] })
])

export const contentSources = pgTable('content_sources', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  revisionNo: integer('revision_no').notNull(),
  url: text('url').notNull()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.revisionNo, table.url] })
])

export const comments = pgTable('comments', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  authorId: bigint('author_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  body: varchar('body', { length: 2000 }).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
})

export const rootComments = pgTable('root_comments', {
  commentId: bigint('comment_id', { mode: 'number' }).primaryKey().references(() => comments.id, { onDelete: 'cascade' }),
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' })
})

export const commentReplies = pgTable('comment_replies', {
  commentId: bigint('comment_id', { mode: 'number' }).primaryKey().references(() => comments.id, { onDelete: 'cascade' }),
  parentId: bigint('parent_id', { mode: 'number' }).notNull().references(() => rootComments.commentId, { onDelete: 'cascade' })
})

export const contentReports = pgTable('content_reports', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  reporterId: bigint('reporter_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: varchar('reason', { length: 30 }).notNull(),
  note: varchar('note', { length: 500 }),
  status: varchar('status', { length: 20 }).notNull().default('pending')
}, (table) => [
  primaryKey({ columns: [table.contentId, table.reporterId] })
])

export const commentReports = pgTable('comment_reports', {
  commentId: bigint('comment_id', { mode: 'number' }).notNull().references(() => comments.id, { onDelete: 'cascade' }),
  reporterId: bigint('reporter_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  reason: varchar('reason', { length: 30 }).notNull(),
  note: varchar('note', { length: 500 }),
  status: varchar('status', { length: 20 }).notNull().default('pending')
}, (table) => [
  primaryKey({ columns: [table.commentId, table.reporterId] })
])

export const contentModerations = pgTable('content_moderations', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => contents.id, { onDelete: 'cascade' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
  moderatorId: bigint('moderator_id', { mode: 'number' }).notNull().references(() => users.id),
  action: varchar('action', { length: 20 }).notNull(),
  reason: varchar('reason', { length: 500 })
}, (table) => [
  primaryKey({ columns: [table.contentId, table.decidedAt] })
])

export const commentModerations = pgTable('comment_moderations', {
  commentId: bigint('comment_id', { mode: 'number' }).notNull().references(() => comments.id, { onDelete: 'cascade' }),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow(),
  moderatorId: bigint('moderator_id', { mode: 'number' }).notNull().references(() => users.id),
  action: varchar('action', { length: 20 }).notNull(),
  reason: varchar('reason', { length: 500 })
}, (table) => [
  primaryKey({ columns: [table.commentId, table.decidedAt] })
])

export const moderationNotifications = pgTable('moderation_notifications', {
  id: bigint('id', { mode: 'number' }).generatedAlwaysAsIdentity().primaryKey(),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  targetType: varchar('target_type', { length: 20 }).notNull(),
  targetId: bigint('target_id', { mode: 'number' }).notNull(),
  reason: varchar('reason', { length: 500 }).notNull(),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: timestamp('next_attempt_at', { withTimezone: true }).notNull().defaultNow(),
  lastError: text('last_error'),
  sentAt: timestamp('sent_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  index('moderation_notifications_pending').on(table.nextAttemptAt, table.sentAt)
])

export const workDetails = pgTable('work_details', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  workType: varchar('work_type', { length: 30 }).notNull(),
  contentWarning: varchar('content_warning', { length: 100 })
})

export const chapters = pgTable('chapters', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => workDetails.contentId, { onDelete: 'cascade' }),
  chapterNo: integer('chapter_no').notNull()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.chapterNo] })
])

export const chapterRevisions = pgTable('chapter_revisions', {
  contentId: bigint('content_id', { mode: 'number' }).notNull().references(() => workDetails.contentId, { onDelete: 'cascade' }),
  chapterNo: integer('chapter_no').notNull(),
  revisionNo: integer('revision_no').notNull(),
  title: varchar('title', { length: 150 }).notNull(),
  body: text('body').notNull(),
  state: varchar('state', { length: 30 }).notNull()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.chapterNo, table.revisionNo] }),
  foreignKey({
    columns: [table.contentId, table.chapterNo],
    foreignColumns: [chapters.contentId, chapters.chapterNo]
  }).onDelete('cascade'),
  index('chapter_revisions_state_idx').on(table.state)
])

export const chapterReviews = pgTable('chapter_reviews', {
  contentId: bigint('content_id', { mode: 'number' }).notNull(),
  chapterNo: integer('chapter_no').notNull(),
  revisionNo: integer('revision_no').notNull(),
  reviewerId: bigint('reviewer_id', { mode: 'number' }).notNull().references(() => users.id),
  approved: boolean('approved').notNull(),
  reason: text('reason'),
  decidedAt: timestamp('decided_at', { withTimezone: true }).notNull().defaultNow()
}, (table) => [
  primaryKey({ columns: [table.contentId, table.chapterNo, table.revisionNo] }),
  foreignKey({
    columns: [table.contentId, table.chapterNo, table.revisionNo],
    foreignColumns: [chapterRevisions.contentId, chapterRevisions.chapterNo, chapterRevisions.revisionNo]
  }).onDelete('cascade')
])

export const pollDetails = pgTable('poll_details', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  description: varchar('description', { length: 1000 }),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull()
})

export const pollOptions = pgTable('poll_options', {
  pollId: bigint('poll_id', { mode: 'number' }).notNull().references(() => pollDetails.contentId, { onDelete: 'cascade' }),
  optionNo: integer('option_no').notNull(),
  label: varchar('label', { length: 100 }).notNull()
}, (table) => [
  primaryKey({ columns: [table.pollId, table.optionNo] })
])

export const memberships = pgTable('memberships', {
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  consentedAt: timestamp('consented_at', { withTimezone: true }).notNull().defaultNow(),
  consentVersion: integer('consent_version').notNull().default(1),
  withdrawnAt: timestamp('withdrawn_at', { withTimezone: true })
}, (table) => [
  primaryKey({ columns: [table.userId, table.consentedAt] }),
  index('memberships_active_user').on(table.userId)
])

export const regions = pgTable('regions', {
  code: varchar('code', { length: 20 }).primaryKey(),
  name: varchar('name', { length: 150 }).notNull(),
  parentCode: varchar('parent_code', { length: 20 }).references(() => regions.code, { onDelete: 'restrict' })
})

export const addresses = pgTable('addresses', {
  userId: bigint('user_id', { mode: 'number' }).primaryKey().references(() => users.id, { onDelete: 'cascade' }),
  regionCode: varchar('region_code', { length: 20 }).notNull().references(() => regions.code),
  postalCode: varchar('postal_code', { length: 5 }).notNull(),
  streetEnc: text('street_enc').notNull(),
  rtEnc: text('rt_enc'),
  rwEnc: text('rw_enc'),
  landmarkEnc: text('landmark_enc'),
  latEnc: text('lat_enc').notNull(),
  lngEnc: text('lng_enc').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow()
})

export const collabDetails = pgTable('collab_details', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  collabType: varchar('collab_type', { length: 30 }).notNull(),
  organizer: varchar('organizer', { length: 100 }).notNull(),
  publicContact: varchar('public_contact', { length: 254 }).notNull(),
  validUntil: timestamp('valid_until', { withTimezone: true })
})

export const eventDetails = pgTable('event_details', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
  endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
  mode: varchar('mode', { length: 20 }).notNull(),
  location: varchar('location', { length: 200 }),
  onlineUrl: text('online_url')
})

export const reportDetails = pgTable('report_details', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  eventId: bigint('event_id', { mode: 'number' }).references(() => eventDetails.contentId, { onDelete: 'set null' }),
  activityDate: timestamp('activity_date', { withTimezone: true }).notNull()
})

export const votes = pgTable('votes', {
  pollId: bigint('poll_id', { mode: 'number' }).notNull().references(() => pollDetails.contentId, { onDelete: 'cascade' }),
  userId: bigint('user_id', { mode: 'number' }).notNull().references(() => users.id, { onDelete: 'cascade' }),
  optionNo: integer('option_no').notNull()
}, (table) => [
  primaryKey({ columns: [table.pollId, table.userId] })
])

export const contentStats = pgTable('content_stats', {
  contentId: bigint('content_id', { mode: 'number' }).primaryKey().references(() => contents.id, { onDelete: 'cascade' }),
  viewCount: bigint('view_count', { mode: 'number' }).notNull().default(0)
})

export const rateLimits = pgTable('rate_limits', {
  bucket: varchar('bucket', { length: 150 }).notNull(),
  windowStart: timestamp('window_start', { withTimezone: true }).notNull(),
  hits: integer('hits').notNull()
}, (table) => [
  primaryKey({ columns: [table.bucket, table.windowStart] })
])
