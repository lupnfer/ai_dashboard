import { readFileSync, existsSync } from 'node:fs'
import { resolve } from 'node:path'

export function loadToken(): string | null {
  const keyPath = resolve(process.cwd(), 'key')
  if (!existsSync(keyPath)) return null
  const t = readFileSync(keyPath, 'utf8').trim()
  return t || null
}
