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
  refreshGeneratedWelcome,
} from '../shared/welcome.mjs'
import app from '../server/main.mjs'
import { memoryStore, request } from './fixtures.mjs'

test('new welcome copy restores TakeNote and keeps the requested boilerplate removed', () => {
  const welcome = initialWorkspace().notes.find((note) => note.id === WELCOME_NOTE_ID)
  assert.equal(welcome.text, WELCOME_TEXT)
  assert(welcome.text.startsWith('# Welcome to TakeNote!'))
  for (const removed of [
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

test('welcome keeps the original feature tour and updates only deployment-related claims', () => {
  const original = readFileSync(new URL('../../src/client/api/index.ts', import.meta.url), 'utf8')
  const originalFeatures = original
    .split('\n')
    .filter((line) => line.startsWith('- **'))
    .map((line) => line.replaceAll('\\`', '`'))
  const features = WELCOME_TEXT.split('\n').filter((line) => line.startsWith('- **'))
  assert(WELCOME_TEXT.includes('## Features'))
  assert.deepEqual(features.slice(0, 10), originalFeatures.slice(0, 10))
  assert.equal(features.length, 13)
  assert(features[10].startsWith('- **Private storage**'))
  assert(features[11].startsWith('- **No added analytics scripts**'))
  assert(features[12].startsWith('- **Holm sign-in**'))
  assert(WELCOME_TEXT.includes('https://github.com/taniarascia/takenote'))
  for (const removed of [
    'demo project only',
    'will not be permanently persisted',
    '**No database**',
    '(not available in the demo)',
  ])
    assert(!WELCOME_TEXT.includes(removed))
})

for (const [version, previousText] of [
  ['first', LEGACY_WELCOME_TEXT],
  ['short Notes', PREVIOUS_WELCOME_TEXT],
  ['Notes feature tour', PREVIOUS_FEATURE_WELCOME_TEXT],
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
  for (const text of [LEGACY_WELCOME_TEXT, PREVIOUS_WELCOME_TEXT, PREVIOUS_FEATURE_WELCOME_TEXT]) {
    const edited = { id: WELCOME_NOTE_ID, text: text + '\nMy own edits' }
    const unrelated = { id: 'my-note', text }
    assert.equal(refreshGeneratedWelcome(edited), edited)
    assert.equal(refreshGeneratedWelcome(unrelated), unrelated)
  }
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
