// Vercel entry point: one Vercel Function runs the whole server (API, admin, product pages, payment notifications).
// Bundled with index.html and schema.sql next to it by scripts/build-vercel.mjs.
import { fileURLToPath } from 'node:url'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { getRequestListener } from '@hono/node-server'

process.env.INDEX_HTML_PATH ??= fileURLToPath(new URL('./index.html', import.meta.url))

// A setup problem shows a readable page instead of Vercel's bare FUNCTION_INVOCATION_FAILED. Full details go to
// Vercel's function logs; no connection details or stack traces are shown in public.
const failed = (res: ServerResponse, e: unknown) => {
  const err = e as Error & { code?: string }
  console.error('Atmonsur Store failed to start:', err)
  const hint = /DATABASE_URL/.test(err.message) ? 'DATABASE_URL is not set for this environment. Add it in Vercel → Settings → Environment Variables, then redeploy.'
    : /ENOTFOUND|ECONNREFUSED|ETIMEDOUT|password authentication|SSL|does not exist/i.test(`${err.message} ${err.code ?? ''}`)
      ? 'The database could not be reached or rejected the login. Check DATABASE_URL (use Neon\'s pooled connection string).'
      : 'Please try again in a moment. If it keeps happening, see the function logs in Vercel.'
  res.statusCode = 503
  res.setHeader('content-type', 'text/plain; charset=utf-8')
  res.setHeader('retry-after', '5')
  res.end(`The store's server could not start.\n${hint}\n`)
}

// Loading the app only fails on a configuration mistake (e.g. DATABASE_URL missing), which needs a redeploy anyway.
let handler: ((req: IncomingMessage, res: ServerResponse) => unknown) | null = null
let ready: () => Promise<void> = async () => {}
let loadError: unknown = null
try {
  const index = await import('./index.ts')
  handler = getRequestListener(index.app.fetch)
  ready = index.ready
} catch (e) { loadError = e }

// Database setup runs before the first request is served; if it fails, the next request retries it.
export default async (req: IncomingMessage, res: ServerResponse) => {
  if (!handler) return failed(res, loadError)
  try { await ready() } catch (e) { return failed(res, e) }
  return handler(req, res)
}
