import { purgePendingUploadDeletions } from '../services/upload.service'

export default defineTask({
  meta: { name: 'purge-files', description: 'Permanently remove queued account uploads' },
  run: async () => purgePendingUploadDeletions()
})
