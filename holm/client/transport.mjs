import { validateWorkspace, etag } from '../shared/workspace.mjs'

const savedTimestamp = (value) =>
  typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null

export class HttpError extends Error {
  constructor(message, status = 0, code = '') {
    super(message)
    this.status = status
    this.code = code
  }
}

export class HolmClient {
  constructor(fetcher = (...args) => fetch(...args)) {
    this.fetcher = fetcher
    this.session = null
    this.loginURL = '/auth/login?redirect=%2Fapp'
    this.revision = null
    this.savedAt = null
    this.closed = false
    this.blocked = false
    this.controllers = new Set()
    this.saves = Promise.resolve()
  }
  async request(path, options = {}) {
    const controller = new AbortController()
    this.controllers.add(controller)
    const timer = setTimeout(() => controller.abort(), 15000)
    try {
      const response = await this.fetcher(path, {
        credentials: 'same-origin',
        cache: 'no-store',
        ...options,
        signal: controller.signal,
      })
      const body = await response.json().catch(() => ({}))
      if (body.loginURL) this.loginURL = body.loginURL
      if (!response.ok) {
        const code = body.code || (body.error && body.error.code) || ''
        const quotaMessage =
          code === 'SPACE_QUOTA_EXCEEDED'
            ? 'Space storage quota is full. Export your notes and free space or contact the node owner. Changes are unsaved.'
            : ''
        const messages = {
          401: 'Your session expired. Export unsaved work, then sign in again.',
          413: 'Workspace is too large. Export and reduce its size (512 KiB maximum).',
          429: 'The node is busy. Your edits are still unsaved; try Sync again shortly.',
          500: 'The node could not save/load your notes. Your edits are still unsaved.',
          503: 'The node is unavailable. Your edits are still unsaved; try Sync again.',
        }
        throw new HttpError(
          quotaMessage ||
            body.message ||
            messages[response.status] ||
            'Request failed. Check the node quota and try again.',
          response.status,
          code
        )
      }
      return body
    } catch (error) {
      if (error.name === 'AbortError')
        throw new HttpError('Request cancelled or timed out. Export unsaved work before reloading.')
      throw error
    } finally {
      clearTimeout(timer)
      this.controllers.delete(controller)
    }
  }
  async me() {
    this.session = await this.request('/api/me')
    return this.session
  }
  async load() {
    if (!this.session || this.closed) throw new HttpError('Sign in before loading notes.', 401)
    const state = await this.request('/api/sync')
    if (this.closed || state.memberId !== this.session.member.id)
      throw new HttpError('Your account changed. Reload before editing.', 409)
    if (!Number.isSafeInteger(state.revision) || state.revision < 0)
      throw new HttpError('Invalid workspace revision from server.')
    const workspace = validateWorkspace({ notes: state.notes, categories: state.categories })
    this.revision = state.revision
    this.savedAt = savedTimestamp(state.savedAt)
    return workspace
  }
  save(payload) {
    // A rejected write must not break the queue; fatal conflicts still block later writes.
    const task = this.saves.then(() => this.performSave(payload))
    this.saves = task.catch(() => {})
    return task
  }
  async performSave(payload) {
    if (this.closed || this.blocked || this.revision === null || !this.session)
      throw new HttpError('Saving is paused. Export unsaved work, then reload.', 409)
    const body = JSON.stringify(validateWorkspace(payload))
    try {
      const result = await this.request('/api/sync', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'If-Match': etag(this.revision),
          'X-Workspace-Member': this.session.member.id,
        },
        body,
      })
      if (this.closed) throw new HttpError('Session ended while saving.', 401)
      if (result.revision !== this.revision + 1)
        throw new HttpError('Unexpected save revision. Export unsaved work, then reload.', 409)
      this.revision = result.revision
      this.savedAt = savedTimestamp(result.savedAt)
      return result
    } catch (error) {
      if (error.status === 401 || (error.status === 409 && error.code !== 'SPACE_QUOTA_EXCEEDED'))
        this.blocked = true
      throw error
    }
  }
  close() {
    this.closed = true
    for (const controller of this.controllers) controller.abort()
  }
  async logout() {
    const url = this.session && this.session.logoutURL
    if (!url) throw new HttpError('Unable to find the sign-out endpoint.')
    this.close()
    await this.request(url, { method: 'POST', headers: { Accept: 'application/json' } })
  }
}
export const client = new HolmClient()

// Stable projection avoids writes on drag hover, selection, search or modal state.
export function projectWorkspace(state) {
  return {
    notes: state.noteState.notes.map((note) => ({
      id: note.id,
      text: note.text,
      created: note.created,
      lastUpdated: note.lastUpdated,
      category: note.category || '',
      scratchpad: !!note.scratchpad,
      trash: !!note.trash,
      favorite: !!note.favorite,
    })),
    categories: state.categoryState.categories.map((category) => ({
      id: category.id,
      name: category.name,
      draggedOver: false,
    })),
  }
}
