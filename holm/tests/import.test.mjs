import test from 'node:test'
import assert from 'node:assert/strict'
import { mergeImportedWorkspace } from '../shared/import.mjs'
import { payload } from './fixtures.mjs'

test('backup import preserves fresh IDs and links; merges same-name categories', () => {
  const current = payload('Existing')
  const incoming = {
    notes: [
      { ...payload().notes[0], id: 'fresh-id', text: '{{fresh-}}', category: 'different-id' },
    ],
    categories: [{ id: 'different-id', name: 'Personal', draggedOver: false }],
  }
  const result = mergeImportedWorkspace(current, incoming)
  assert.equal(result.categories.length, 1)
  assert.equal(result.notes[1].id, 'fresh-id')
  assert.equal(result.notes[1].text, '{{fresh-}}')
  assert.equal(result.notes[1].category, 'cat-1')
  assert.equal(current.notes.length, 1)
})
test('ID collisions create copies and remap linked notes without replacing existing content', () => {
  const current = payload('Existing')
  current.notes[0].scratchpad = true
  const incoming = payload('{{note-1}}')
  incoming.notes[0].scratchpad = true
  const result = mergeImportedWorkspace(current, incoming, () => 'copied-1')
  assert.equal(result.notes[0].text, 'Existing')
  assert.equal(result.notes[1].id, 'copied-1')
  assert.equal(result.notes[1].text, '{{copied}}')
  assert.equal(result.notes[1].scratchpad, false)
})
test('invalid backup fails without mutating existing workspace', () => {
  const current = payload('Existing')
  assert.throws(() => mergeImportedWorkspace(current, { notes: [], categories: null }))
  assert.equal(current.notes[0].text, 'Existing')
})
