import test from 'node:test'
import assert from 'node:assert/strict'
import { createFixtureRequest, FIXTURE_ORIGIN } from './fixture-request.mjs'
import app from '../server/main.mjs'
import { memoryStore, payload } from './fixtures.mjs'

test('fixture request paths and queries cannot select an external origin', () => {
  for (const target of [
    '/',
    '/api/me',
    '/?next=https://example.invalid/path',
    '/user@example.invalid/path',
    '/%2f%2fexample.invalid/path',
    '/%5cexample.invalid/path',
    '/assets/icon.svg?name=a%20b',
  ]) {
    const request = createFixtureRequest(target, { headers: { Host: 'example.invalid' } })
    const url = new URL(request.url)
    assert.equal(url.origin, FIXTURE_ORIGIN)
    assert.equal(url.username, '')
    assert.equal(url.password, '')
    assert.equal(url.hash, '')
  }
})

test('fixture rejects non-origin-form and ambiguous request targets', () => {
  for (const target of [
    undefined,
    null,
    123,
    '',
    '*',
    'https://example.invalid/',
    '//example.invalid/',
    '/\\example.invalid/',
    '/path\\..\\other',
    '/path#fragment',
    '/path with space',
    '/path\nheader',
    '/path\u0000',
    '/path\u007f',
    '/' + 'a'.repeat(4096),
  ])
    assert.throws(() => createFixtureRequest(target), TypeError)
})

test('fixture preserves encoded path/query data and same-origin POST bodies', async () => {
  const request = createFixtureRequest('/api/sync?value=a%20b&next=https://example.invalid/', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: FIXTURE_ORIGIN },
    body: JSON.stringify(payload('Fixture note')),
  })
  assert.equal(request.method, 'POST')
  assert.equal(request.headers.get('origin'), FIXTURE_ORIGIN)
  assert.equal(new URL(request.url).pathname, '/api/sync')
  assert.equal(new URL(request.url).search, '?value=a%20b&next=https://example.invalid/')
  assert.deepEqual(await request.json(), payload('Fixture note'))
})

test('fixture construction and local API/static dispatch never call network fetch', async (t) => {
  const network = t.mock.method(globalThis, 'fetch', () => {
    throw new Error('Unexpected outbound fetch from the test fixture')
  })
  const store = memoryStore()
  const serve = t.mock.fn(() => new Response('local fixture asset'))
  const env = store.env('alice', serve)

  const me = await app.fetch(createFixtureRequest('/api/me?url=https://example.invalid/'), env)
  assert.equal(me.status, 200)
  assert.equal((await me.json()).member.id, 'alice')

  const save = await app.fetch(
    createFixtureRequest('/api/sync', {
      method: 'POST',
      headers: {
        Origin: FIXTURE_ORIGIN,
        'Content-Type': 'application/json',
        'If-Match': '"workspace-0"',
        'X-Workspace-Member': 'alice',
      },
      body: JSON.stringify(payload('Local-only save')),
    }),
    env
  )
  assert.equal(save.status, 200)
  const loaded = await app.fetch(createFixtureRequest('/api/sync'), env)
  assert.equal((await loaded.json()).notes[0].text, 'Local-only save')

  const asset = await app.fetch(createFixtureRequest('/?url=https://example.invalid/'), env)
  assert.equal(await asset.text(), 'local fixture asset')
  assert.equal(serve.mock.callCount(), 1)
  assert.equal(network.mock.callCount(), 0)
})
