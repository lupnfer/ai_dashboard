import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve, basename } from 'node:path'
import { randomUUID } from 'node:crypto'

const UPLOAD_DIR = resolve(process.cwd(), 'data/uploads')

export function saveUpload(originalName: string, buffer: Buffer): string {
  mkdirSync(UPLOAD_DIR, { recursive: true })
  const safe = basename(originalName).replace(/[^a-zA-Z0-9._-]/g, '_')
  const filename = `${randomUUID()}-${safe}`
  writeFileSync(resolve(UPLOAD_DIR, filename), buffer)
  return `uploads/${filename}`
}

export function resolveStoragePath(storagePath: string): string {
  return resolve(process.cwd(), 'data', storagePath)
}
