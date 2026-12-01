import {
  validateWorkspace,
  ValidationError,
  initialWorkspace,
  encodedSize,
  etag,
  MAX_WORKSPACE_BYTES,
} from '../shared/workspace.mjs'
import { refreshGeneratedWelcome } from '../shared/welcome.mjs'

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...headers,
    },
  })
const error = (status, code, message) => json({ code, message }, status)
const collection = 'workspace'
const key = { key: 'default' }
const savedTimestamp = (row) => {
  if (typeof row.savedAt === 'string' && Number.isFinite(Date.parse(row.savedAt)))
    return row.savedAt
  const date = new Date(row._updatedAt)
  return typeof row._updatedAt === 'number' && Number.isFinite(date.getTime())
    ? date.toISOString()
    : null
}
const publicWorkspace = (row) => {
  if (!row) return { ...initialWorkspace(), savedAt: null }
  let notes = row.notes.map(refreshGeneratedWelcome)
  // A longer starter template must never make an otherwise valid workspace unloadable.
  if (
    notes.some((note, index) => note !== row.notes[index]) &&
    encodedSize({ notes, categories: row.categories }) > MAX_WORKSPACE_BYTES
  )
    notes = row.notes
  return { notes, categories: row.categories, revision: row.revision, savedAt: savedTimestamp(row) }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!url.pathname.startsWith('/api/') && url.pathname !== '/api')
      return env.holm.web.fetch(request)
    const routes = {
      '/api/me': ['GET'],
      '/api/sync': ['GET', 'POST'],
      '/api/sync/notes': ['GET'],
      '/api/sync/categories': ['GET'],
    }
    const methods = routes[url.pathname]
    if (!methods) return error(404, 'NOT_FOUND', 'Unknown API route.')
    if (!methods.includes(request.method))
      return json({ message: 'Method not allowed.' }, 405, { Allow: methods.join(', ') })
    const auth = env.holm.auth
    const member = auth.getMember()
    const loginURL = auth.getLoginURL('/app')
    if (!member) return json({ code: 'UNAUTHENTICATED', message: 'Please sign in.', loginURL }, 401)
    if (url.pathname === '/api/me')
      return json({
        member: { id: member.id, name: member.name || 'Member', picture: member.picture || '' },
        loginURL,
        logoutURL: auth.getLogoutURL(),
        accountURL: auth.getAccountURL('/app'),
        limits: { workspaceBytes: MAX_WORKSPACE_BYTES },
      })
    const ds = env.holm.app.member.ds
    if (request.method === 'GET') {
      const workspace = publicWorkspace(ds.findOne(collection, key))
      const body =
        url.pathname === '/api/sync/notes'
          ? workspace.notes
          : url.pathname === '/api/sync/categories'
          ? workspace.categories
          : { ...workspace, memberId: member.id }
      return json(body, 200, { ETag: etag(workspace.revision) })
    }
    if (
      request.headers.get('origin') !== url.origin ||
      request.headers.get('sec-fetch-site') === 'cross-site'
    )
      return error(403, 'ORIGIN_REJECTED', 'Only same-origin saves are allowed.')
    if (request.headers.get('x-workspace-member') !== member.id)
      return error(
        409,
        'ACCOUNT_CHANGED',
        'Your account changed. Export unsaved work, then reload.'
      )
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') || ''))
      return error(415, 'JSON_REQUIRED', 'Send application/json.')
    const match = /^"workspace-(0|[1-9][0-9]*)"$/.exec(request.headers.get('if-match') || '')
    if (!match || !Number.isSafeInteger(Number(match[1])))
      return error(428, 'REVISION_REQUIRED', 'Load the workspace before saving.')
    const declaredLength = Number(request.headers.get('content-length'))
    if (declaredLength > MAX_WORKSPACE_BYTES)
      return error(
        413,
        'WORKSPACE_TOO_LARGE',
        'Workspace exceeds 512 KiB. Export and reduce its size.'
      )
    const raw = await request.text()
    if (new TextEncoder().encode(raw).length > MAX_WORKSPACE_BYTES)
      return error(
        413,
        'WORKSPACE_TOO_LARGE',
        'Workspace exceeds 512 KiB. Export and reduce its size.'
      )
    let input
    try {
      input = JSON.parse(raw)
    } catch {
      return error(400, 'INVALID_JSON', 'Invalid JSON.')
    }
    let workspace
    try {
      workspace = validateWorkspace(input)
    } catch (failure) {
      if (failure instanceof ValidationError)
        return error(422, 'INVALID_WORKSPACE', failure.message)
      throw failure
    }
    // All reads/comparison/writes happen in one synchronous member-scoped transaction.
    const result = ds.transaction((tx) => {
      const current = tx.findOne(collection, key)
      const revision = current ? current.revision : 0
      if (revision !== Number(match[1])) return { conflict: true }
      const record = {
        key: 'default',
        schemaVersion: 1,
        revision: revision + 1,
        savedAt: new Date().toISOString(),
        ...workspace,
      }
      if (current) tx.update(collection, { id: current.id }, { $set: record })
      else tx.insert(collection, record)
      return { revision: record.revision, savedAt: record.savedAt }
    })
    if (result.conflict)
      return error(
        409,
        'REVISION_CONFLICT',
        'Another tab or device saved newer changes. Export your unsaved work, then reload.'
      )
    return json({ message: 'Saved', revision: result.revision, savedAt: result.savedAt }, 200, {
      ETag: etag(result.revision),
    })
  },
}
