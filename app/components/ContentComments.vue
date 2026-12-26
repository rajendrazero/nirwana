<script setup lang="ts">
import type { ApiResponse } from '../../shared/types/api'
import type { Me } from '../composables/useAuth'

const props = defineProps<{ contentId: number; kind: string }>()
const { t, locale } = useI18n()
const auth = useAuth()
const permissionByKind: Record<string, string> = {
  article: 'ART-05',
  discussion: 'DSK-07',
  poll: 'VOT-05',
  literary: 'SEN-05',
  collaboration: 'BKS-04'
}
const permission = computed(() => permissionByKind[props.kind])
const canComment = computed(() => {
  const me = auth.me.value
  return !!me && !!permission.value && (me.isAdmin || me.permissions.includes(permission.value))
})
const body = ref('')
const replyTo = ref<number | null>(null)
const editingId = ref<number | null>(null)
const editBody = ref('')
const busy = ref(false)
const message = ref('')
const successMessage = ref('')

const { data: session } = await useFetch<ApiResponse<Me>>('/api/auth/me')
if (session.value?.ok) auth.me.value = session.value.data

const {
  data: commentsResponse,
  pending,
  error,
  refresh
} = await useFetch<ApiResponse<CommentItem[]>>(
  () => `/api/comments?contentId=${props.contentId}`
)
const comments = computed(() => commentsResponse.value?.ok ? commentsResponse.value.data : [])

interface CommentItem {
  id: number
  body: string
  createdAt: string
  author: string
  parentId: number | null
  isMine: boolean
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value))
}

async function submitComment() {
  if (busy.value) return
  busy.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await useApi()('/api/comments', {
      method: 'POST',
      body: {
        contentId: props.contentId,
        body: body.value,
        ...(replyTo.value ? { parentId: replyTo.value } : {})
      }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    body.value = ''
    replyTo.value = null
    successMessage.value = t('comments.saved')
    await refresh()
  } catch (caught) {
    console.error('Unable to submit a comment', caught)
    message.value = t('comments.error')
  } finally {
    busy.value = false
  }
}

function startEdit(comment: CommentItem) {
  editingId.value = comment.id
  editBody.value = comment.body
  replyTo.value = null
}

async function saveEdit(comment: CommentItem) {
  if (busy.value) return
  busy.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await useApi()(`/api/comments/${comment.id}`, {
      method: 'PUT',
      body: { body: editBody.value }
    })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    editingId.value = null
    successMessage.value = t('comments.saved')
    await refresh()
  } catch (caught) {
    console.error('Unable to edit a comment', caught)
    message.value = t('comments.error')
  } finally {
    busy.value = false
  }
}

async function remove(comment: CommentItem) {
  if (busy.value || !confirm(t('comments.confirmDelete'))) return
  busy.value = true
  message.value = ''
  successMessage.value = ''
  try {
    const response = await useApi()(`/api/comments/${comment.id}`, { method: 'DELETE' })
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    successMessage.value = t('comments.deleted')
    await refresh()
  } catch (caught) {
    console.error('Unable to delete a comment', caught)
    message.value = t('comments.error')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <section class="stack">
    <h2>{{ t('comments.title') }}</h2>
    <p v-if="pending" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-else-if="error" role="alert">{{ t('comments.loadError') }}</p>
    <p v-else-if="comments.length === 0">{{ t('comments.empty') }}</p>

    <article v-for="comment in comments" :key="comment.id" class="stack" :class="{ reply: comment.parentId }">
      <strong>{{ comment.author }}</strong>
      <small>{{ formatDate(comment.createdAt) }}</small>
      <p v-if="editingId !== comment.id">{{ comment.body }}</p>
      <form v-else class="stack" @submit.prevent="saveEdit(comment)">
        <label>
          {{ t('comments.write') }}
          <textarea v-model="editBody" minlength="1" maxlength="2000" required />
        </label>
        <div>
          <button type="submit" :disabled="busy">{{ t('comments.save') }}</button>
          <button type="button" :disabled="busy" @click="editingId = null">{{ t('comments.cancel') }}</button>
        </div>
      </form>

      <div v-if="editingId !== comment.id">
        <button v-if="canComment && !comment.parentId" type="button" @click="replyTo = comment.id">
          {{ t('comments.reply') }}
        </button>
        <button v-if="comment.isMine" type="button" :disabled="busy" @click="startEdit(comment)">
          {{ t('comments.edit') }}
        </button>
        <button v-if="comment.isMine" type="button" :disabled="busy" @click="remove(comment)">
          {{ t('comments.delete') }}
        </button>
      </div>
      <AbuseReportForm target-type="comment" :target-id="comment.id" />
    </article>

    <form v-if="canComment" class="stack" @submit.prevent="submitComment">
      <p v-if="replyTo" role="status">{{ t('comments.replying') }}</p>
      <label>
        {{ t('comments.write') }}
        <textarea v-model="body" minlength="1" maxlength="2000" required />
      </label>
      <button type="submit" :disabled="busy">{{ t('comments.send') }}</button>
    </form>
    <NuxtLink v-else-if="!auth.me.value" to="/masuk">{{ t('comments.login') }}</NuxtLink>
    <p v-if="message" role="alert">{{ message }}</p>
    <p v-if="successMessage" role="status">{{ successMessage }}</p>
  </section>
</template>

<style scoped>
.reply {
  margin-inline-start: 1.5rem;
  border-inline-start: 2px solid var(--border);
  padding-inline-start: 1rem;
}
</style>
