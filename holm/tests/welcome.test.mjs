import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { initialWorkspace, encodedSize, MAX_WORKSPACE_BYTES } from '../shared/workspace.mjs'
import {
  WELCOME_NOTE_ID,
  WELCOME_TEXT,
  LEGACY_WELCOME_TEXT,
  PREVIOUS_WELCOME_TEXT,
  PREVIOUS_FEATURE_WELCOME_TEXT,
  PREVIOUS_TAKENOTE_WELCOME_TEXT,
  refreshGeneratedWelcome,
} from '../shared/welcome.mjs'
import app from '../server/main.mjs'
import { memoryStore, request } from './fixtures.mjs'

test('new accounts receive the restored developer welcome without adapter branding', () => {
  const welcome = initialWorkspace().notes.find((note) => note.id === WELCOME_NOTE_ID)
  assert.equal(welcome.text, WELCOME_TEXT)
  assert(welcome.text.startsWith('# Welcome to Takenote!'))
  for (const removed of [
    'Holm',
    'independent deployment',
    'demo project only',
    'will not be permanently persisted',
    'Merin Notes',
    'operator',
    'end-to-end',
    '512 KiB',
    'desktop',
    'produce a conflict',
  ]) {
    assert(!welcome.text.includes(removed))
  }
})

test('welcome matches the original text except for the two local-storage-only claims', () => {
  const source = readFileSync(new URL('../../src/client/api/index.ts', import.meta.url), 'utf8')
  const original =
    source.split('const markdown = `')[1].split('\n`')[0].replaceAll('\\`', '`') + '\n'
  const oldIntro =
    'TakeNote is a free, open-source notes app for the web. It is a demo project only, and does not integrate with any database or cloud. Your notes are saved in local storage and will not be permanently persisted, but are available for download.'
  const oldStorage =
    "- **No database** - notes are only stored in the browser's local storage and are available for download and export to you alone"
  assert(original.includes(oldIntro))
  assert(original.includes(oldStorage))
  const expected = original
    .replace(
      oldIntro,
      'TakeNote is a free, open-source notes app for the web. Your notes and categories are saved to your account and can be accessed across devices. Your notes are also available for download and export.'
    )
    .replace(
      oldStorage,
      '- **Account storage** - notes and categories are saved to your account and are available for download and export'
    )
  assert.equal(WELCOME_TEXT, expected)
})

for (const [version, previousText] of [
  ['first', LEGACY_WELCOME_TEXT],
  ['short Notes', PREVIOUS_WELCOME_TEXT],
  ['Notes feature tour', PREVIOUS_FEATURE_WELCOME_TEXT],
  ['TakeNote feature tour', PREVIOUS_TAKENOTE_WELCOME_TEXT],
]) {
  test(
    'reads refresh the exact ' + version + ' generated welcome without writing storage',
    async () => {
      const store = memoryStore()
      const env = store.env('alice')
      const { notes, categories } = initialWorkspace()
      notes.find((note) => note.id === WELCOME_NOTE_ID).text = previousText
      assert.equal(
        (
          await app.fetch(
            request('/api/sync', { method: 'POST', body: { notes, categories } }),
            env
          )
        ).status,
        200
      )
      const response = await app.fetch(request(), env)
      const loaded = await response.json()
      assert.equal(loaded.notes.find((note) => note.id === WELCOME_NOTE_ID).text, WELCOME_TEXT)
      assert.equal(loaded.revision, 1)
      assert.equal(
        store.members.get('alice')[0].notes.find((note) => note.id === WELCOME_NOTE_ID).text,
        previousText
      )
    }
  )
}

test('customized welcome notes and unrelated notes are never rewritten', () => {
  for (const text of [
    LEGACY_WELCOME_TEXT,
    PREVIOUS_WELCOME_TEXT,
    PREVIOUS_FEATURE_WELCOME_TEXT,
    PREVIOUS_TAKENOTE_WELCOME_TEXT,
    WELCOME_TEXT,
  ]) {
    const edited = { id: WELCOME_NOTE_ID, text: text + '\nMy own edits' }
    const unrelated = { id: 'my-note', text }
    assert.equal(refreshGeneratedWelcome(edited), edited)
    assert.equal(refreshGeneratedWelcome(unrelated), unrelated)
    const trimmed = { id: WELCOME_NOTE_ID, text: text.trim() + '\n ' }
    assert.equal(refreshGeneratedWelcome(trimmed), trimmed)
  }
  const current = { id: WELCOME_NOTE_ID, text: WELCOME_TEXT }
  assert.equal(refreshGeneratedWelcome(current), current)
})

test('reading a saved workspace never recreates a deleted welcome note', async () => {
  const store = memoryStore()
  const env = store.env('alice')
  const workspace = initialWorkspace()
  const notes = workspace.notes.filter((note) => note.id !== WELCOME_NOTE_ID)
  const saved = await app.fetch(
    request('/api/sync', { method: 'POST', body: { notes, categories: [] } }),
    env
  )
  assert.equal(saved.status, 200)
  const loaded = await (await app.fetch(request(), env)).json()
  assert.deepEqual(loaded.notes, store.members.get('alice')[0].notes)
  assert(!loaded.notes.some((note) => note.id === WELCOME_NOTE_ID))
  assert.equal(loaded.revision, 1)
})

test('expanding welcome copy does not break a workspace near its existing size limit', async () => {
  const store = memoryStore(),
    env = store.env('alice')
  const { notes, categories } = initialWorkspace()
  notes.find((note) => note.id === WELCOME_NOTE_ID).text = PREVIOUS_WELCOME_TEXT
  for (let i = 0; i < 4; i++)
    notes.push({ ...notes[0], id: 'filler-' + i, scratchpad: false, text: 'x'.repeat(120 * 1024) })
  const padding = { ...notes[0], id: 'padding', scratchpad: false, text: '' }
  notes.push(padding)
  padding.text = 'x'.repeat(MAX_WORKSPACE_BYTES - encodedSize({ notes, categories }) - 20)
  assert.equal(
    (await app.fetch(request('/api/sync', { method: 'POST', body: { notes, categories } }), env))
      .status,
    200
  )
  const loaded = await (await app.fetch(request(), env)).json()
  assert(encodedSize({ notes: loaded.notes, categories: loaded.categories }) <= MAX_WORKSPACE_BYTES)
  assert.equal(loaded.notes.find((note) => note.id === WELCOME_NOTE_ID).text, PREVIOUS_WELCOME_TEXT)
  assert.equal(loaded.revision, 1)
})
