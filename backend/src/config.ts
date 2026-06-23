import { readFileSync, existsSync } from 'node:fs'
import { resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

export function loadToken(): string | null {
  const envToken = process.env.GITHUB_TOKEN
  if (envToken && envToken.trim()) return envToken.trim()
  const keyPath = resolve(__dirname, '..', '..', 'key')
  if (!existsSync(keyPath)) return null
  const t = readFileSync(keyPath, 'utf8').trim()
  return t || null
}
