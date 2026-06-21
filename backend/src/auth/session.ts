import bcrypt from 'bcryptjs'
import { randomBytes } from 'node:crypto'
import { getDb } from '../db/db.js'

export function hashPassword(pw: string): string {
  return bcrypt.hashSync(pw, 10)
}
export function verifyPassword(pw: string, hash: string): boolean {
  return bcrypt.compareSync(pw, hash)
}

const SESSION_MS = 7 * 24 * 60 * 60 * 1000

export function createSession(userId: number): string {
  const token = randomBytes(32).toString('hex')
  const expires = new Date(Date.now() + SESSION_MS).toISOString()
  getDb().prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(token, userId, expires)
  return token
}

export function verifySession(token: string): { id: number; username: string } | null {
  const row = getDb().prepare(
    `SELECT u.id, u.username FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token = ? AND s.expires_at > datetime('now')`
  ).get(token) as { id: number; username: string } | undefined
  return row ?? null
}

export function destroySession(token: string): void {
  getDb().prepare('DELETE FROM sessions WHERE token = ?').run(token)
}
