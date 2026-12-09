import type { Context, MiddlewareHandler } from 'hono'
import { createHash } from 'node:crypto'
import { sql } from './db.ts'

// Light per-minute limits on public endpoints, kept in this process's memory: they slow down floods, but each Vercel
// instance counts on its own. Anything that guards a password uses tooManyAttempts() below instead.
const hits = new Map<string, { n: number; reset: number }>()
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k) }, 60_000).unref()

/** Counts one attempt for `key`; true once more than `max` attempts happened within `windowMs`. */
export function overLimit(key: string, max: number, windowMs = 60_000) {
  const now = Date.now(), h = hits.get(key)
  if (!h || h.reset < now) { hits.set(key, { n: 1, reset: now + windowMs }); return false }
  return ++h.n > max
}

/**
 * Counts one attempt for `key` in the database, shared by every server instance, so password guesses can't be spread
 * across instances. True once more than `max` attempts happened within `windowMs`. Keys are hashed (they hold emails).
 */
export async function tooManyAttempts(key: string, max: number, windowMs: number) {
  const hash = createHash('sha256').update(key).digest('hex')
  await sql`insert into auth_attempts (key_hash) values (${hash})`
  const [{ n }] = await sql`select count(*)::int as n from auth_attempts where key_hash = ${hash} and at > now() - ${windowMs / 1000} * interval '1 second'`
  if (Math.random() < 0.02) await sql`delete from auth_attempts where at < now() - interval '1 day'` // occasional cleanup
  return n > max
}

/**
 * The visitor's IP address, from the header our own proxy sets. A visitor can send their own X-Forwarded-For, so we never
 * trust its first entry: Vercel overwrites x-real-ip with the real address; other proxies (Render) append the real
 * address as the LAST entry of X-Forwarded-For.
 */
export const clientIp = (c: Context) => (process.env.VERCEL ? c.req.header('x-real-ip') : undefined)
  ?? c.req.header('x-forwarded-for')?.split(',').at(-1)?.trim() ?? 'local'

export const rateLimit = (perMinute: number): MiddlewareHandler => async (c, next) => {
  if (overLimit(`${c.req.path}|${clientIp(c)}`, perMinute)) return c.json({ error: 'Too many requests. Please wait a minute and try again.' }, 429)
  await next()
}
