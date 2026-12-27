import { createReadStream, createWriteStream } from 'node:fs'
import { chmod, mkdtemp, open, rename, rm, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import type { ReadableStream as NodeReadableStream } from 'node:stream/web'
import { finished } from 'node:stream/promises'
import Busboy from 'busboy'
import { v2 as cloudinary } from 'cloudinary'
import sharp from 'sharp'
import type { PoolClient } from 'pg'
import type { H3Event } from 'h3'
import { MAX_IMAGE_UPLOAD_BYTES, MAX_PDF_UPLOAD_BYTES, uploadFileSchema } from '../../shared/schemas/uploads'

const MAX_MULTIPART_OVERHEAD = 64 * 1024
const MAX_IMAGE_PIXELS = 40_000_000
const SCANNER_TIMEOUT_MS = 30_000
const CLOUDINARY_TIMEOUT_MS = 30_000
type UploadMime = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf'
type StorageProvider = 'local' | 'cloudinary'
const IMAGE_TYPES = new Map([
  ['image/jpeg', { limit: MAX_IMAGE_UPLOAD_BYTES }],
  ['image/png', { limit: MAX_IMAGE_UPLOAD_BYTES }],
  ['image/webp', { limit: MAX_IMAGE_UPLOAD_BYTES }]
])

async function detectUploadMime(filePath: string): Promise<UploadMime | undefined> {
  const file = await open(filePath, 'r')
  try {
    const header = Buffer.alloc(12)
    const { bytesRead } = await file.read(header, 0, header.length, 0)
    if (bytesRead >= 3 && header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff) {
      return 'image/jpeg'
    }
    if (bytesRead >= 8 && header.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
      return 'image/png'
    }
    if (bytesRead >= 12 && header.toString('ascii', 0, 4) === 'RIFF' && header.toString('ascii', 8, 12) === 'WEBP') {
      return 'image/webp'
    }
    if (bytesRead >= 5 && header.toString('ascii', 0, 5) === '%PDF-') {
      return 'application/pdf'
    }
    return undefined
  } finally {
    await file.close()
  }
}

interface StagedUpload {
  id: string
  path: string
  storageProvider: StorageProvider
  mime: string
  sizeBytes: number
}

interface UploadRecord extends StagedUpload {
  ownerId: number
  canRead: boolean
}

function uploadDirectory(event?: H3Event) {
  const config = useRuntimeConfig(event)
  const root = resolve(process.cwd(), config.uploadsDirectory || '.data/uploads')
  for (const publicRoot of [resolve(process.cwd(), 'public'), resolve(process.cwd(), '.output/public')]) {
    const fromPublicRoot = relative(publicRoot, root)
    if (!fromPublicRoot || (!fromPublicRoot.startsWith(`..${sep}`) && fromPublicRoot !== '..' && !isAbsolute(fromPublicRoot))) {
      throw new Error('Upload storage must not be inside a public assets directory')
    }
  }
  return root
}

function stageDirectory() {
  return mkdtemp(join(tmpdir(), 'nirwana-uploads-'))
}

function storedFilePath(root: string, storedPath: string) {
  if (!/^[0-9a-f-]{36}\.(?:jpg|png|webp|pdf)$/.test(storedPath)) {
    throw new Error('Invalid stored upload path')
  }
  const absolutePath = resolve(root, storedPath)
  const fromRoot = relative(root, absolutePath)
  if (!fromRoot || fromRoot.startsWith(`..${sep}`) || fromRoot === '..') {
    throw new Error('Stored upload path escapes its storage directory')
  }
  return absolutePath
}

function cloudinaryConfig(event?: H3Event) {
  const config = useRuntimeConfig(event)
  if (
    typeof config.cloudinaryCloudName !== 'string' || !config.cloudinaryCloudName ||
    typeof config.cloudinaryApiKey !== 'string' || !config.cloudinaryApiKey ||
    typeof config.cloudinaryApiSecret !== 'string' || !config.cloudinaryApiSecret
  ) {
    console.error('Cloudinary storage is not configured')
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  cloudinary.config({
    cloud_name: config.cloudinaryCloudName,
    api_key: config.cloudinaryApiKey,
    api_secret: config.cloudinaryApiSecret,
    secure: true,
    timeout: CLOUDINARY_TIMEOUT_MS
  })
  return cloudinary
}

function cloudinaryAsset(path: string) {
  const match = path.match(/^nirwana\/([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})(\.pdf)?$/i)
  if (!match) throw new Error('Invalid Cloudinary asset identifier')
  const isPdf = match[2] !== undefined
  return {
    publicId: path,
    resourceType: isPdf ? 'raw' as const : 'image' as const,
    isPdf
  }
}

async function uploadToCloudinary(event: H3Event, filePath: string, publicId: string, mime: UploadMime) {
  const sdk = cloudinaryConfig(event)
  const isPdf = mime === 'application/pdf'
  try {
    const result = await sdk.uploader.upload(filePath, {
      public_id: publicId,
      resource_type: isPdf ? 'raw' : 'image',
      type: 'authenticated',
      overwrite: false,
      use_filename: false,
      unique_filename: false,
      headers: 'X-Robots-Tag: noindex',
      timeout: CLOUDINARY_TIMEOUT_MS
    })
    if (result.public_id !== publicId) throw new Error('Unexpected Cloudinary asset identifier')
    return publicId
  } catch (error) {
    console.error('Cloudinary upload failed', {
      error: error instanceof Error ? error.name : 'UnknownError'
    })
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
}

async function deleteCloudinaryAsset(event: H3Event | undefined, path: string) {
  const sdk = cloudinaryConfig(event)
  const asset = cloudinaryAsset(path)
  try {
    const result = await sdk.uploader.destroy(asset.publicId, {
      resource_type: asset.resourceType,
      type: 'authenticated'
    })
    if (!['ok', 'not found'].includes(result.result)) {
      throw new Error('Cloudinary did not confirm asset deletion')
    }
  } catch (error) {
    console.error('Cloudinary asset deletion failed', {
      error: error instanceof Error ? error.name : 'UnknownError'
    })
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
}

async function receiveMultipartFile(event: H3Event, destination: string) {
  const request = event.node.req
  const contentLength = request.headers['content-length']
  if (contentLength !== undefined) {
    const bodyLength = Number(contentLength)
    if (!Number.isSafeInteger(bodyLength) || bodyLength > MAX_PDF_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD) {
      throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
    }
  }

  let parser: ReturnType<typeof Busboy>
  try {
    parser = Busboy({
      headers: request.headers,
      limits: {
        fileSize: MAX_PDF_UPLOAD_BYTES + 1,
        files: 2,
        fields: 2,
        parts: 2,
        fieldSize: 1024
      }
    })
  } catch {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  let foundFile = false
  let invalidForm = false
  let truncated = false
  let requestBytes = 0
  let oversizedRequest = false
  let writeError: Error | undefined
  let fileWrite: Promise<void> | undefined

  await new Promise<void>((resolvePromise, rejectPromise) => {
    const onAborted = () => rejectPromise(createError({ statusCode: 422, statusMessage: 'VALIDATION' }))
    const onData = (chunk: Buffer) => {
      requestBytes += chunk.length
      if (requestBytes > MAX_PDF_UPLOAD_BYTES + MAX_MULTIPART_OVERHEAD) {
        oversizedRequest = true
        request.unpipe(parser)
        parser.destroy()
        request.destroy()
      }
    }

    parser.once('error', () => rejectPromise(createError({ statusCode: 422, statusMessage: 'VALIDATION' })))
    parser.once('close', resolvePromise)
    parser.once('filesLimit', () => { invalidForm = true })
    parser.once('fieldsLimit', () => { invalidForm = true })
    parser.once('partsLimit', () => { invalidForm = true })
    parser.on('field', () => { invalidForm = true })
    request.once('aborted', onAborted)
    request.on('data', onData)

    parser.on('file', (fieldName, file, info) => {
      if (fieldName !== 'file' || foundFile || !info.filename) {
        invalidForm = true
        file.resume()
        return
      }
      foundFile = true
      file.once('limit', () => { truncated = true })
      const output = createWriteStream(destination, { flags: 'wx', mode: 0o600 })
      fileWrite = finished(output)
      fileWrite.catch((error: Error) => {
        writeError = error
        parser.destroy()
      })
      file.pipe(output)
    })

    request.pipe(parser)
    parser.once('close', () => {
      request.off('aborted', onAborted)
      request.off('data', onData)
    })
  })

  if (oversizedRequest) throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  if (writeError) {
    console.error('Unable to stage uploaded file', { error: writeError.message })
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  if (fileWrite) await fileWrite
  if (!foundFile || invalidForm || truncated) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }

  const fileStats = await stat(destination)
  if (fileStats.size === 0 || fileStats.size > MAX_PDF_UPLOAD_BYTES) {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
  return fileStats.size
}

async function scanFile(event: H3Event, filePath: string) {
  const executable = useRuntimeConfig(event).clamscanPath || 'clamscan'

  await new Promise<void>((resolvePromise, rejectPromise) => {
    let timedOut = false
    const scanner = spawn(executable, ['--no-summary', filePath], {
      shell: false,
      stdio: 'ignore'
    })
    const timeout = setTimeout(() => {
      timedOut = true
      scanner.kill('SIGKILL')
    }, SCANNER_TIMEOUT_MS)
    timeout.unref()

    scanner.once('error', (error) => {
      clearTimeout(timeout)
      console.error('Unable to start the malware scanner', { error: error.message })
      rejectPromise(createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' }))
    })
    scanner.once('close', (code) => {
      clearTimeout(timeout)
      if (code === 0) {
        resolvePromise()
      } else if (code === 1) {
        rejectPromise(createError({ statusCode: 422, statusMessage: 'VALIDATION' }))
      } else {
        console.error('Malware scanner returned an unusable result', { code, timedOut })
        rejectPromise(createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' }))
      }
    })
  })
}

async function sanitizeImage(source: string, destination: string, mime: string) {
  try {
    const pipeline = sharp(source, { limitInputPixels: MAX_IMAGE_PIXELS }).rotate()
    if (mime === 'image/jpeg') {
      await pipeline.jpeg({ quality: 85 }).toFile(destination)
    } else if (mime === 'image/png') {
      await pipeline.png({ compressionLevel: 9 }).toFile(destination)
    } else {
      await pipeline.webp({ quality: 85 }).toFile(destination)
    }
  } catch {
    throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
  }
}

export async function uploadFile(event: H3Event, ownerId: number): Promise<StagedUpload> {
  const stagingDirectory = await stageDirectory()
  await chmod(stagingDirectory, 0o700)
  const rawPath = join(stagingDirectory, 'raw')
  const cleanPath = join(stagingDirectory, 'clean')
  let uploadedPath: string | undefined

  try {
    const originalSize = await receiveMultipartFile(event, rawPath)
    const mime = await detectUploadMime(rawPath)
    const imageType = mime && IMAGE_TYPES.get(mime)
    if (!imageType && mime !== 'application/pdf') {
      throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
    }

    const validation = uploadFileSchema.safeParse({ fieldName: 'file', mime, sizeBytes: originalSize })
    if (!validation.success) throw validation.error

    await scanFile(event, rawPath)
    if (imageType) {
      await sanitizeImage(rawPath, cleanPath, mime)
      const sanitizedSize = (await stat(cleanPath)).size
      if (sanitizedSize === 0 || sanitizedSize > imageType.limit) {
        throw createError({ statusCode: 422, statusMessage: 'VALIDATION' })
      }
      await scanFile(event, cleanPath)
    } else {
      await rename(rawPath, cleanPath)
    }

    const id = randomUUID()
    const sizeBytes = (await stat(cleanPath)).size
    cloudinaryConfig(event)
    uploadedPath = `nirwana/${id}${mime === 'application/pdf' ? '.pdf' : ''}`
    await uploadToCloudinary(event, cleanPath, uploadedPath, mime)
    await withTransaction((client) => client.query(
      `INSERT INTO files(id,owner_id,path,storage_provider,mime,size_bytes)
       VALUES($1,$2,$3,'cloudinary',$4,$5)`,
      [id, ownerId, uploadedPath, mime, sizeBytes]
    ))

    return { id, path: `/api/uploads/${id}`, storageProvider: 'cloudinary', mime, sizeBytes }
  } catch (error) {
    if (uploadedPath) {
      try {
        await deleteCloudinaryAsset(event, uploadedPath)
      } catch (cleanupError) {
        console.error('Unable to clean up a failed Cloudinary upload', {
          error: cleanupError instanceof Error ? cleanupError.name : 'UnknownError'
        })
        try {
          await useDatabase().query(
            `INSERT INTO upload_deletions(path,storage_provider)
             VALUES($1,'cloudinary')
             ON CONFLICT (path) DO NOTHING`,
            [uploadedPath]
          )
        } catch (queueError) {
          console.error('Unable to queue a failed Cloudinary upload for cleanup', {
            error: queueError instanceof Error ? queueError.name : 'UnknownError'
          })
        }
      }
    }
    const statusCode = (error as { statusCode?: number }).statusCode
    if (![422, 503].includes(statusCode ?? 0)) {
      console.error('Upload processing failed', {
        error: error instanceof Error ? error.message : 'UnknownError'
      })
    }
    throw error
  } finally {
    await rm(stagingDirectory, { recursive: true, force: true }).catch((error: Error) => {
      console.error('Unable to remove temporary upload files', { error: error.message })
    })
  }
}

export async function getUploadForRequest(event: H3Event, id: string, userId: number): Promise<UploadRecord | undefined> {
  const result = await useDatabase().query(
    `SELECT f.id,f.owner_id AS "ownerId",f.path,f.storage_provider AS "storageProvider",f.mime,f.size_bytes AS "sizeBytes",
            (f.owner_id=$2 OR EXISTS (
              SELECT 1
              FROM content_files cf
              JOIN contents c ON c.id=cf.content_id
              WHERE cf.file_id=f.id AND c.status='published'
            )) AS "canRead"
     FROM files f
     WHERE f.id=$1`,
    [id, userId]
  )
  const record = result.rows[0] as UploadRecord | undefined
  if (!record?.canRead) return undefined
  return record
}

export function getStoredUploadPath(event: H3Event, storedPath: string) {
  return storedFilePath(uploadDirectory(event), storedPath)
}

export async function queueOwnedUploadDeletion(client: PoolClient, userId: number) {
  await client.query(
    `INSERT INTO upload_deletions(path,storage_provider)
     SELECT path,storage_provider FROM files WHERE owner_id=$1
     ON CONFLICT (path) DO NOTHING`,
    [userId]
  )
}

export async function purgePendingUploadDeletions(event?: H3Event) {
  const root = uploadDirectory(event)
  return withTransaction(async (client) => {
    const pending = await client.query(
      `SELECT id,path,storage_provider AS "storageProvider" FROM upload_deletions
       ORDER BY created_at
       FOR UPDATE SKIP LOCKED
       LIMIT 50`
    )
    const deletions = pending.rows as Array<{ id: string; path: string; storageProvider: StorageProvider }>
    for (let offset = 0; offset < deletions.length; offset += 10) {
      await Promise.all(deletions.slice(offset, offset + 10).map(async (deletion) => {
        if (deletion.storageProvider === 'cloudinary') {
          await deleteCloudinaryAsset(event, deletion.path)
        } else if (deletion.storageProvider === 'local') {
          await rm(storedFilePath(root, deletion.path), { force: true })
        } else {
          throw new Error('Invalid upload storage provider in deletion queue')
        }
        await client.query('DELETE FROM upload_deletions WHERE id=$1', [deletion.id])
      }))
    }
    return { removed: deletions.length }
  })
}

export async function serveUpload(event: H3Event, record: UploadRecord) {
  setHeader(event, 'Content-Type', record.mime)
  setHeader(event, 'X-Content-Type-Options', 'nosniff')
  setHeader(event, 'Cache-Control', 'private, no-store')
  setHeader(event, 'Content-Disposition', record.mime === 'application/pdf' ? 'attachment' : 'inline')
  if (record.storageProvider === 'local') {
    const filePath = getStoredUploadPath(event, record.path)
    return sendStream(event, createReadStream(filePath))
  }
  if (record.storageProvider !== 'cloudinary') throw new Error('Invalid upload storage provider')

  const sdk = cloudinaryConfig(event)
  const asset = cloudinaryAsset(record.path)
  if (asset.isPdf !== (record.mime === 'application/pdf')) {
    throw new Error('Cloudinary asset MIME type does not match its stored identifier')
  }
  const imageFormat = {
    'image/jpeg': 'jpg',
    'image/png': 'png',
    'image/webp': 'webp'
  }[record.mime]
  const format = asset.isPdf ? 'pdf' : imageFormat
  if (!format) throw new Error('Unsupported Cloudinary upload MIME type')
  const downloadUrl = sdk.utils.private_download_url(asset.publicId, format, {
    resource_type: asset.resourceType,
    type: 'authenticated',
    expires_at: Math.floor(Date.now() / 1000) + 60,
    attachment: record.mime === 'application/pdf'
  })
  let response: Response
  try {
    response = await fetch(downloadUrl, { signal: AbortSignal.timeout(CLOUDINARY_TIMEOUT_MS) })
  } catch (error) {
    console.error('Cloudinary asset download failed', {
      error: error instanceof Error ? error.name : 'UnknownError'
    })
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  if (!response.ok || !response.body) {
    console.error('Cloudinary asset download failed', { status: response.status })
    throw createError({ statusCode: 503, statusMessage: 'SERVICE_UNAVAILABLE' })
  }
  return sendStream(event, Readable.fromWeb(response.body as NodeReadableStream<Uint8Array>))
}
