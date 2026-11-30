import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../server/main.mjs'
import { HolmClient, projectWorkspace } from '../client/transport.mjs'
import { memoryStore, payload } from './fixtures.mjs'

function connection(member = 'alice') {
  const store = memoryStore(),
    calls = []
  const client = new HolmClient(async (path, options) => {
    calls.push({ path, options })
    return app.fetch(
      new Request('https://notes.example.test' + path, {
        ...options,
        headers: { Origin: 'https://notes.example.test', ...options.headers },
      }),
      store.env(member)
    )
  })
  return { store, calls, client }
}
test('cannot save before a successful authenticated load', async () => {
  const { client, calls } = connection()
  await assert.rejects(client.save(payload()), /paused/)
  assert.equal(calls.length, 0)
})
test('simultaneous client saves are serialized against successive revisions', async () => {
  const { client, calls } = connection()
  await client.me()
  await client.load()
  await Promise.all([client.save(payload('one')), client.save(payload('two'))])
  const writes = calls.filter((c) => c.options.method === 'POST')
  assert.deepEqual(
    writes.map((c) => c.options.headers['If-Match']),
    ['"workspace-0"', '"workspace-1"']
  )
  assert.equal(client.revision, 2)
  assert.equal((await client.load()).notes[0].text, 'two')
})
test('conflict blocks queued and subsequent writes without discarding local data', async () => {
  const { client, store, calls } = connection()
  await client.me()
  await client.load()
  const another = new HolmClient((path, options) =>
    app.fetch(
      new Request('https://notes.example.test' + path, {
        ...options,
        headers: { Origin: 'https://notes.example.test', ...options.headers },
      }),
      store.env('alice')
    )
  )
  await another.me()
  await another.load()
  await another.save(payload('server wins'))
  const local = payload('local unsaved')
  await assert.rejects(client.save(local), (error) => error.status === 409)
  const count = calls.length
  await assert.rejects(client.save(local), /paused/)
  assert.equal(calls.length, count)
  assert.equal(local.notes[0].text, 'local unsaved')
})
test('failed load does not unlock writing', async () => {
  const client = new HolmClient(async (path) =>
    path === '/api/me'
      ? Response.json({ member: { id: 'alice' } })
      : Response.json({ message: 'unavailable' }, { status: 503 })
  )
  await client.me()
  await assert.rejects(client.load(), /unavailable/)
  assert.equal(client.revision, null)
  await assert.rejects(client.save(payload()), /paused/)
})
test('account changes during loading are rejected before hydration', async () => {
  const client = new HolmClient(async (path) =>
    Response.json(
      path === '/api/me'
        ? { member: { id: 'alice' } }
        : { ...payload(), revision: 0, memberId: 'bob' }
    )
  )
  await client.me()
  await assert.rejects(client.load(), /account changed/)
  assert.equal(client.revision, null)
})
test('sign-out uses the node POST endpoint and closes future writes', async () => {
  const calls = []
  const client = new HolmClient(async (path, options) => {
    calls.push({ path, options })
    return Response.json(
      path === '/api/me' ? { member: { id: 'alice' }, logoutURL: '/auth/logout' } : {}
    )
  })
  await client.me()
  await client.logout()
  assert.equal(calls[1].path, '/auth/logout')
  assert.equal(calls[1].options.method, 'POST')
  await assert.rejects(client.save(payload()), /paused/)
})
test('quota refusal preserves revision and allows an explicit retry after freeing space', async () => {
  let full = true
  const client = new HolmClient(async (path, options) => {
    if (path === '/api/me') return Response.json({ member: { id: 'alice' } })
    if (options.method !== 'POST')
      return Response.json({ ...payload(), revision: 0, memberId: 'alice' })
    return full
      ? Response.json({ code: 'SPACE_QUOTA_EXCEEDED' }, { status: 409 })
      : Response.json({ revision: 1 })
  })
  await client.me()
  await client.load()
  await assert.rejects(client.save(payload()), /quota is full/)
  assert.equal(client.revision, 0)
  assert.equal(client.blocked, false)
  full = false
  await client.save(payload())
  assert.equal(client.revision, 1)
})

test('dirty projection ignores transient UI state but retains all note flags', () => {
  const state = {
    noteState: { notes: payload().notes, activeNoteId: 'note-1' },
    categoryState: { categories: payload().categories },
  }
  const before = projectWorkspace(state)
  state.noteState.activeNoteId = 'other'
  state.categoryState.categories[0].draggedOver = false
  assert.deepEqual(projectWorkspace(state), before)
  state.noteState.notes[0].trash = true
  assert.notDeepEqual(projectWorkspace(state), before)
})
