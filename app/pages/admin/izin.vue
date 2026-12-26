<script setup lang="ts">
definePageMeta({ middleware: 'auth' })
useSeoMeta({ title: 'Izin dan level operator - NIRWANA', robots: 'noindex, nofollow' })

interface PermissionItem {
  code: string
  module: string
  nameId: string
  nameEn: string
  isDefault: boolean
  lockState: 'editable' | 'always_on' | 'always_off'
}

interface OperatorRole {
  id: number
  name: string
  codes: string[]
  assignedUsers: number
}

interface OperatorUser {
  id: number
  username: string
  email: string
  displayName: string
  isAdmin: boolean
  codes: string[]
  totpEnabled: boolean
  roles: Array<{ id: number; name: string }>
}

const { t, locale } = useI18n()
const api = useApi()
const permissions = ref<PermissionItem[]>([])
const roles = ref<OperatorRole[]>([])
const users = ref<OperatorUser[]>([])
const search = ref('')
const selectedUserId = ref<number | null>(null)
const selectedUser = computed(() => users.value.find((user) => user.id === selectedUserId.value) || null)
const baselineCodes = ref<string[]>([])
const editableCodes = ref<string[]>([])
const otp = ref('')
const message = ref('')
const loading = ref(true)
const saving = ref(false)
const searched = ref(false)
const selectedRoleId = ref<number | null>(null)
const selectedRole = computed(() => roles.value.find((role) => role.id === selectedRoleId.value) || null)
const roleApplicationSummary = computed(() => {
  const current = new Set(selectedUser.value?.codes || [])
  const next = new Set(selectedRole.value?.codes || [])
  return {
    added: [...next].filter((code) => !current.has(code)).sort(),
    removed: [...current].filter((code) => !next.has(code)).sort()
  }
})
const roleForm = reactive({ name: '', codes: [] as string[], reapply: false })
const editingRoleId = ref<number | null>(null)
const roleBaselineName = ref('')
const roleBaselineCodes = ref<string[]>([])
const roleChanges = computed(() => {
  const current = new Set(roleBaselineCodes.value)
  const next = new Set(roleForm.codes)
  return {
    added: roleForm.codes.filter((code) => !current.has(code)),
    removed: roleBaselineCodes.value.filter((code) => !next.has(code))
  }
})

const changedCodes = computed(() => {
  const before = new Set(baselineCodes.value)
  const after = new Set(editableCodes.value)
  return {
    added: editableCodes.value.filter((code) => !before.has(code)),
    removed: baselineCodes.value.filter((code) => !after.has(code))
  }
})

const modules = computed(() => [...new Set(permissions.value.map((permission) => permission.module))])

function permissionName(permission: PermissionItem) {
  return locale.value === 'en' ? permission.nameEn : permission.nameId
}

function hasPermission(code: string) {
  return editableCodes.value.includes(code)
}

function togglePermission(permission: PermissionItem, checked: boolean) {
  if (permission.lockState !== 'editable') return
  editableCodes.value = checked
    ? [...new Set([...editableCodes.value, permission.code])].sort()
    : editableCodes.value.filter((code) => code !== permission.code)
}

async function loadRoles() {
  try {
    const response = await api<OperatorRole[]>('/api/admin/roles')
    if (response.ok) roles.value = response.data
    else message.value = response.error.message
  } catch {
    message.value = t('common.offline')
  }
}

async function loadPermissions(searchTerm?: string, keepSelection = false) {
  loading.value = true
  message.value = ''
  try {
    const query = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : ''
    const response = await api<{ permissions: PermissionItem[]; users: OperatorUser[] }>(
      `/api/admin/permissions${query}`
    )
    if (!response.ok) {
      message.value = response.error.message
      return
    }

    permissions.value = response.data.permissions
    users.value = response.data.users
    searched.value = !!searchTerm
    const selected = keepSelection
      ? users.value.find((user) => user.id === selectedUserId.value)
      : undefined
    if (selected) selectUser(selected)
    else if (!users.value.some((user) => user.id === selectedUserId.value)) {
      selectedUserId.value = null
      baselineCodes.value = []
      editableCodes.value = []
    }
  } catch {
    message.value = t('common.offline')
  } finally {
    loading.value = false
  }
}

function selectUser(user: OperatorUser) {
  selectedUserId.value = user.id
  const editable = permissions.value
    .filter((permission) => permission.lockState === 'editable' && user.codes.includes(permission.code))
    .map((permission) => permission.code)
    .sort()
  baselineCodes.value = editable
  editableCodes.value = [...editable]
  otp.value = ''
}

async function searchUsers() {
  if (search.value.trim().length < 2) {
    message.value = t('permissions.searchMinimum')
    return
  }
  await loadPermissions(search.value.trim())
}

async function savePermissions() {
  if (!selectedUser.value || !changedCodes.value.added.length && !changedCodes.value.removed.length) return
  message.value = ''
  saving.value = true
  try {
    const response = await api(`/api/admin/users/${selectedUser.value.id}/permissions`, {
      method: 'PUT',
      body: {
        userId: selectedUser.value.id,
        codes: editableCodes.value,
        expectedCodes: baselineCodes.value,
        otp: otp.value
      }
    })
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('permissions.stale')
        : response.error.message
      if (response.error.code === 'CONFLICT') await loadPermissions(search.value.trim(), true)
      return
    }
    await loadPermissions(search.value.trim(), true)
    message.value = t('permissions.saved')
    otp.value = ''
  } catch {
    message.value = t('common.offline')
  } finally {
    saving.value = false
  }
}

function editRole(role: OperatorRole) {
  editingRoleId.value = role.id
  roleForm.name = role.name
  roleForm.codes = [...role.codes]
  roleForm.reapply = false
  roleBaselineName.value = role.name
  roleBaselineCodes.value = [...role.codes]
  otp.value = ''
}

function resetRoleForm() {
  editingRoleId.value = null
  roleForm.name = ''
  roleForm.codes = []
  roleForm.reapply = false
  roleBaselineName.value = ''
  roleBaselineCodes.value = []
}

async function saveRole() {
  message.value = ''
  saving.value = true
  try {
    const response = await api<OperatorRole>(
      editingRoleId.value ? `/api/admin/roles/${editingRoleId.value}` : '/api/admin/roles',
      {
        method: editingRoleId.value ? 'PUT' : 'POST',
        body: {
          name: roleForm.name,
          codes: roleForm.codes,
          ...(editingRoleId.value ? {
            expectedName: roleBaselineName.value,
            expectedCodes: roleBaselineCodes.value,
            reapply: roleForm.reapply
          } : {}),
          otp: otp.value
        }
      }
    )
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('permissions.stale')
        : response.error.message
      if (response.error.code === 'CONFLICT') await loadRoles()
      return
    }
    resetRoleForm()
    otp.value = ''
    await loadRoles()
    await loadPermissions(search.value.trim(), true)
    message.value = t('permissions.roleSaved')
  } catch {
    message.value = t('common.offline')
  } finally {
    saving.value = false
  }
}

async function applyRole() {
  if (!selectedUser.value || !selectedRoleId.value) return
  message.value = ''
  saving.value = true
  try {
    const response = await api(`/api/admin/users/${selectedUser.value.id}/roles`, {
      method: 'POST',
      body: { roleId: selectedRoleId.value, otp: otp.value }
    })
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('permissions.roleConflict')
        : response.error.message
      return
    }
    await loadPermissions(search.value.trim(), true)
    await loadRoles()
    otp.value = ''
    message.value = t('permissions.roleApplied')
  } catch {
    message.value = t('common.offline')
  } finally {
    saving.value = false
  }
}

async function removeRoleAssignment(role: { id: number; name: string }) {
  if (!selectedUser.value) return
  message.value = ''
  saving.value = true
  try {
    const response = await api(
      `/api/admin/users/${selectedUser.value.id}/roles/${role.id}`,
      { method: 'DELETE', body: { otp: otp.value } }
    )
    if (!response.ok) {
      message.value = response.error.message
      return
    }
    await loadPermissions(search.value.trim(), true)
    await loadRoles()
    otp.value = ''
    message.value = t('permissions.roleRemoved')
  } catch {
    message.value = t('common.offline')
  } finally {
    saving.value = false
  }
}

async function deleteRole(role: OperatorRole) {
  message.value = ''
  saving.value = true
  try {
    const response = await api(`/api/admin/roles/${role.id}`, {
      method: 'DELETE',
      body: { otp: otp.value }
    })
    if (!response.ok) {
      message.value = response.error.code === 'CONFLICT'
        ? t('permissions.roleInUse')
        : response.error.message
      return
    }
    if (editingRoleId.value === role.id) resetRoleForm()
    await loadRoles()
    otp.value = ''
    message.value = t('permissions.roleDeleted')
  } catch {
    message.value = t('common.offline')
  } finally {
    saving.value = false
  }
}

onMounted(async () => {
  await Promise.all([loadPermissions(), loadRoles()])
})
</script>

<template>
  <section class="stack">
    <h1>{{ t('permissions.title') }}</h1>
    <p>{{ t('permissions.description') }}</p>
    <p v-if="loading" aria-live="polite">{{ t('common.loading') }}</p>
    <p v-if="message" role="alert">{{ message }}</p>

    <form class="stack" @submit.prevent="searchUsers">
      <label>
        {{ t('permissions.searchUser') }}
        <input v-model="search" type="search" minlength="2" maxlength="100" required>
      </label>
      <button type="submit" :disabled="loading">{{ t('permissions.search') }}</button>
    </form>

    <p v-if="searched && !loading && users.length === 0">{{ t('permissions.noUsers') }}</p>
    <label v-if="users.length">
      {{ t('permissions.chooseUser') }}
      <select
        :value="selectedUserId ?? ''"
        @change="(event) => {
          const user = users.find((item) => item.id === Number((event.target as HTMLSelectElement).value))
          if (user) selectUser(user)
        }"
      >
        <option value="" disabled>{{ t('permissions.chooseUserPlaceholder') }}</option>
        <option v-for="user in users" :key="user.id" :value="user.id">
          {{ user.displayName }} (@{{ user.username }}) · {{ user.email }}
        </option>
      </select>
    </label>

    <section v-if="selectedUser" class="stack">
      <h2>{{ t('permissions.userPermissions', { name: selectedUser.displayName }) }}</h2>
      <p v-if="!selectedUser.totpEnabled" role="note">{{ t('permissions.userTotpRequired') }}</p>
      <template v-for="module in modules" :key="module">
        <fieldset class="stack">
          <legend>{{ module }}</legend>
          <label v-for="permission in permissions.filter((item) => item.module === module)" :key="permission.code">
            <input
              type="checkbox"
              :checked="permission.lockState === 'always_on' || hasPermission(permission.code)"
              :disabled="permission.lockState !== 'editable'"
              @change="(event) => togglePermission(permission, (event.target as HTMLInputElement).checked)"
            >
            <strong>{{ permission.code }}</strong> · {{ permissionName(permission) }}
            <small v-if="permission.lockState !== 'editable'">
              {{ permission.lockState === 'always_on' ? t('permissions.lockedOn') : t('permissions.lockedOff') }}
            </small>
          </label>
        </fieldset>
      </template>

      <section v-if="changedCodes.added.length || changedCodes.removed.length" class="stack" aria-live="polite">
        <h3>{{ t('permissions.changeSummary') }}</h3>
        <p v-if="changedCodes.added.length">{{ t('permissions.added') }}: {{ changedCodes.added.join(', ') }}</p>
        <p v-if="changedCodes.removed.length">{{ t('permissions.removed') }}: {{ changedCodes.removed.join(', ') }}</p>
      </section>

      <label>
        {{ t('permissions.otp') }}
        <input v-model="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
      </label>
      <button
        type="button"
        :disabled="saving || !otp.match(/^[0-9]{6}$/) || !changedCodes.added.length && !changedCodes.removed.length"
        @click="savePermissions"
      >
        {{ t('permissions.savePermissions') }}
      </button>

      <section class="stack">
        <h3>{{ t('permissions.assignedRoles') }}</h3>
        <p v-if="selectedUser.roles.length === 0">{{ t('permissions.noAssignedRoles') }}</p>
        <ul v-else>
          <li v-for="role in selectedUser.roles" :key="role.id">
            {{ role.name }}
            <button type="button" :disabled="saving || !otp.match(/^[0-9]{6}$/)" @click="removeRoleAssignment(role)">
              {{ t('permissions.removeRole') }}
            </button>
          </li>
        </ul>
        <p>{{ t('permissions.removeRoleHint') }}</p>
        <label>
          {{ t('permissions.applyRole') }}
          <select v-model.number="selectedRoleId">
            <option :value="null">{{ t('permissions.chooseRole') }}</option>
            <option v-for="role in roles" :key="role.id" :value="role.id">{{ role.name }}</option>
          </select>
        </label>
        <button type="button" :disabled="saving || !selectedRoleId || !otp.match(/^[0-9]{6}$/)" @click="applyRole">
          {{ t('permissions.applyRole') }}
        </button>
            <section v-if="selectedRole" class="stack" aria-live="polite">
              <h4>{{ t('permissions.roleApplySummary', { name: selectedRole.name }) }}</h4>
              <p v-if="roleApplicationSummary.added.length">
                {{ t('permissions.added') }}: {{ roleApplicationSummary.added.join(', ') }}
              </p>
              <p v-if="roleApplicationSummary.removed.length">
                {{ t('permissions.removed') }}: {{ roleApplicationSummary.removed.join(', ') }}
              </p>
              <p v-if="!roleApplicationSummary.added.length && !roleApplicationSummary.removed.length">
                {{ t('permissions.noPermissionChanges') }}
              </p>
            </section>
          </section>
    </section>

    <section class="stack">
      <h2>{{ t('permissions.rolesTitle') }}</h2>
      <p>{{ t('permissions.reapplyHint') }}</p>
      <article v-for="role in roles" :key="role.id" class="stack">
        <h3>{{ role.name }}</h3>
        <p>{{ t('permissions.roleDetails', { count: role.assignedUsers, codes: role.codes.join(', ') }) }}</p>
        <div>
          <button type="button" @click="editRole(role)">{{ t('permissions.editRole') }}</button>
          <button type="button" :disabled="saving || !otp.match(/^[0-9]{6}$/)" @click="deleteRole(role)">
            {{ t('permissions.deleteRole') }}
          </button>
        </div>
      </article>

      <form class="stack" @submit.prevent="saveRole">
        <h3>{{ editingRoleId ? t('permissions.editRoleTitle') : t('permissions.createRole') }}</h3>
        <label>
          {{ t('permissions.roleName') }}
          <input v-model="roleForm.name" minlength="3" maxlength="40" required>
        </label>
        <fieldset class="stack">
          <legend>{{ t('permissions.roleContents') }}</legend>
          <label v-for="permission in permissions.filter((item) => item.lockState === 'editable')" :key="permission.code">
            <input v-model="roleForm.codes" type="checkbox" :value="permission.code">
            <strong>{{ permission.code }}</strong> · {{ permissionName(permission) }}
          </label>
        </fieldset>
        <section v-if="editingRoleId && (roleChanges.added.length || roleChanges.removed.length)" class="stack" aria-live="polite">
          <h4>{{ t('permissions.roleChangeSummary') }}</h4>
          <p v-if="roleChanges.added.length">{{ t('permissions.added') }}: {{ roleChanges.added.join(', ') }}</p>
          <p v-if="roleChanges.removed.length">{{ t('permissions.removed') }}: {{ roleChanges.removed.join(', ') }}</p>
        </section>
        <label v-if="editingRoleId">
          <input v-model="roleForm.reapply" type="checkbox">
          {{ t('permissions.reapply') }}
        </label>
        <label>
          {{ t('permissions.otp') }}
          <input v-model="otp" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]{6}" maxlength="6" required>
        </label>
        <div>
          <button type="submit" :disabled="saving || roleForm.codes.length === 0 || !otp.match(/^[0-9]{6}$/)">
            {{ editingRoleId ? t('permissions.updateRole') : t('permissions.createRole') }}
          </button>
          <button v-if="editingRoleId" type="button" @click="resetRoleForm">{{ t('permissions.cancelEdit') }}</button>
        </div>
      </form>
    </section>
  </section>
</template>
