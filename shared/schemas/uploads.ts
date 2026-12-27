import { z } from 'zod'

export const MAX_IMAGE_UPLOAD_BYTES = 5 * 1024 * 1024
export const MAX_PDF_UPLOAD_BYTES = 10 * 1024 * 1024

export const uploadFileSchema = z.object({
  fieldName: z.literal('file'),
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  sizeBytes: z.number().int().positive().max(MAX_PDF_UPLOAD_BYTES)
}).superRefine((file, context) => {
  if (file.mime !== 'application/pdf' && file.sizeBytes > MAX_IMAGE_UPLOAD_BYTES) {
    context.addIssue({
      code: 'custom',
      path: ['sizeBytes'],
      message: 'Image exceeds the maximum upload size'
    })
  }
})
