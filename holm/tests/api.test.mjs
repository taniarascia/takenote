import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../server/main.mjs'
import { memoryStore, payload, request } from './fixtures.mjs'

for (const [path, method] of [
  ['/api/me', 'GET'],
  ['/api/sync', 'GET'],
  ['/api/sync/notes', 'GET'],
  ['/api/sync/categories', 'GET'],
  ['/api/sync', 'POST'],
]) {
  test('signed-out request rejected: ' + method + ' ' + path, async () => {
    const store = memoryStore()
    const response = await app.fetch(request(path, { method }), store.env(null))
    assert.equal(response.status, 401)
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(store.members.size, 0)
  })
}
test('identity response exposes no email and includes node auth links', async () => {
  const response = await app.fetch(request('/api/me'), memoryStore().env('alice'))
  const data = await response.json()
  assert.deepEqual(data.member, { id: 'alice', name: 'alice', picture: '' })
  assert.equal(data.logoutURL, '/auth/logout')
  assert.match(data.accountURL, /^\/auth\/account/)
})
test('initial load has no storage side effect; save preserves content, IDs and category order', async () => {
  const store = memoryStore(),
    env = store.env('alice')
  const initial = await app.fetch(request(), env)
  assert.equal((await initial.json()).revision, 0)
  assert.equal(store.members.size, 0)
  const saved = await app.fetch(request('/api/sync', { method: 'POST', body: payload() }), env)
  assert.equal(saved.status, 200)
  assert.equal(saved.headers.get('etag'), '"workspace-1"')
  const saveResult = await saved.json()
  assert(Number.isFinite(Date.parse(saveResult.savedAt)))
  const loaded = await (await app.fetch(request(), env)).json()
  assert.equal(loaded.memberId, 'alice')
  assert.equal(loaded.savedAt, saveResult.savedAt)
  assert.equal(loaded.notes[0].id, 'note-1')
  assert.equal(loaded.notes[0].text, 'Private note')
  assert.equal(loaded.categories[0].draggedOver, false)
  for (const name of ['notes', 'categories']) {
    const view = await app.fetch(request('/api/sync/' + name), env)
    assert.deepEqual(await view.json(), loaded[name])
  }
})
test('older records use their DS update time without rewriting data on read', async () => {
  const store = memoryStore(),
    env = store.env('alice')
  await app.fetch(request('/api/sync', { method: 'POST', body: payload() }), env)
  const record = store.members.get('alice')[0]
  delete record.savedAt
  record._updatedAt = Date.parse('2026-11-30T10:15:00Z')
  const loaded = await (await app.fetch(request(), env)).json()
  assert.equal(loaded.savedAt, '2026-11-30T10:15:00.000Z')
  assert.equal(record.savedAt, undefined)
  assert.equal(loaded.revision, 1)
})

test('member B cannot read or replace A data, even with a forged identity header', async () => {
  const store = memoryStore()
  await app.fetch(
    request('/api/sync', { method: 'POST', body: payload('ALICE SECRET') }),
    store.env('alice')
  )
  const bob = await (await app.fetch(request(), store.env('bob'))).text()
  assert(!bob.includes('ALICE SECRET'))
  const forged = await app.fetch(
    request('/api/sync', {
      method: 'POST',
      body: payload('B overwrite'),
      member: 'alice',
      revision: 1,
    }),
    store.env('bob')
  )
  assert.equal(forged.status, 409)
  const ownSave = await app.fetch(
    request('/api/sync', { method: 'POST', body: payload('BOB SECRET'), member: 'bob' }),
    store.env('bob')
  )
  assert.equal(ownSave.status, 200)
  const alice = await (await app.fetch(request(), store.env('alice'))).json()
  assert.equal(alice.notes[0].text, 'ALICE SECRET')
})
test('concurrent stale revisions cannot overwrite; only one write succeeds', async () => {
  const store = memoryStore(),
    env = store.env('alice')
  const responses = await Promise.all(
    ['First', 'Second'].map((text) =>
      app.fetch(request('/api/sync', { method: 'POST', body: payload(text) }), env)
    )
  )
  assert.deepEqual(responses.map((r) => r.status).sort(), [200, 409])
  const state = await (await app.fetch(request(), env)).json()
  assert.equal(state.revision, 1)
})
test('transaction write failure rolls back without losing existing notes', async () => {
  const store = memoryStore(),
    env = store.env('alice')
  await app.fetch(request('/api/sync', { method: 'POST', body: payload('Keep me') }), env)
  store.setRejectWrite(true)
  await assert.rejects(
    app.fetch(request('/api/sync', { method: 'POST', body: payload('Failed'), revision: 1 }), env),
    /quota/
  )
  const state = await (await app.fetch(request(), env)).json()
  assert.equal(state.revision, 1)
  assert.equal(state.notes[0].text, 'Keep me')
})
for (const [name, headers, status] of [
  ['foreign origin', { Origin: 'https://evil.example' }, 403],
  ['missing origin', { Origin: '' }, 403],
  ['cross-site request', { 'Sec-Fetch-Site': 'cross-site' }, 403],
  ['wrong content type', { 'Content-Type': 'text/plain' }, 415],
  ['missing revision', { 'If-Match': '' }, 428],
  ['wildcard revision', { 'If-Match': '*' }, 428],
]) {
  test('rejects ' + name + ' before mutation', async () => {
    const store = memoryStore()
    const response = await app.fetch(
      request('/api/sync', { method: 'POST', body: payload(), headers }),
      store.env('alice')
    )
    assert.equal(response.status, status)
    assert.equal(store.members.size, 0)
  })
}
for (const [name, body, status] of [
  ['bad JSON', '{bad', 400],
  ['unknown member field', { ...payload(), memberId: 'bob' }, 422],
  ['duplicate note IDs', { ...payload(), notes: [payload().notes[0], payload().notes[0]] }, 422],
  ['missing category reference', { ...payload(), categories: [] }, 422],
  ['invalid boolean', { ...payload(), notes: [{ ...payload().notes[0], favorite: 'true' }] }, 422],
  ['oversized body', JSON.stringify(payload('x'.repeat(530000))), 413],
]) {
  test('rejects ' + name + ' without writing', async () => {
    const store = memoryStore()
    const response = await app.fetch(
      request('/api/sync', { method: 'POST', body }),
      store.env('alice')
    )
    assert.equal(response.status, status)
    assert.equal(store.members.size, 0)
  })
}
test('unknown APIs are JSON 404, wrong methods are 405, pages use static fallback', async () => {
  const env = memoryStore().env(null)
  assert.equal((await app.fetch(request('/api/unknown'), env)).status, 404)
  assert.equal((await app.fetch(request('/api/me', { method: 'POST' }), env)).status, 405)
  assert.equal(await (await app.fetch(request('/app'), env)).text(), 'static')
})
