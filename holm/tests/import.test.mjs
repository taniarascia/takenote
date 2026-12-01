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
test('full and short references remap while ambiguous and unknown references stay literal', () => {
  const first = { ...payload().notes[0], id: 'first-note' }
  const second = { ...first, id: 'first-other' }
  const categories = payload().categories
  const current = { notes: [first, second], categories }
  const incoming = {
    notes: [
      { ...first, text: '{{first-note}} {{first-n}} {{first-}} {{unknown}} {{first-other}}' },
      second,
    ],
    categories,
  }
  const ids = ['saved-note', 'saved-other']
  const result = mergeImportedWorkspace(current, incoming, () => ids.shift())
  assert.equal(
    result.notes[2].text,
    '{{saved-note}} {{saved-n}} {{first-}} {{unknown}} {{saved-other}}'
  )
})

test('malformed and nested reference text is preserved, including valid-looking inner tokens', () => {
  const text = '{{{note-1}}} {{bad {{note-1}} {{}} {{ note-1 }} {note-1} {{note-1'
  const result = mergeImportedWorkspace(payload(), payload(text), () => 'copied-1')
  assert.equal(result.notes[1].text, text)
})

test('a malformed token does not swallow a later valid reference', () => {
  const result = mergeImportedWorkspace(
    payload(),
    payload('{{bad} {{note-1}} text {{}} {{note-1}}'),
    () => 'copied-1'
  )
  assert.equal(result.notes[1].text, '{{bad} {{copied}} text {{}} {{copied}}')
})

test('maximum-length IDs remain remappable without treating longer text as an ID', () => {
  const id = 'a'.repeat(100)
  const current = payload()
  current.notes[0].id = id
  const incoming = structuredClone(current)
  incoming.notes[0].text = '{{' + id + '}} {{' + id + 'a}}'
  const result = mergeImportedWorkspace(current, incoming, () => 'b'.repeat(100))
  assert.equal(result.notes[1].text, '{{' + 'b'.repeat(100) + '}} {{' + id + 'a}}')
})

test('a maximum-size note of unmatched opening braces imports unchanged', () => {
  const text = '{'.repeat(128 * 1024)
  const result = mergeImportedWorkspace({ notes: [], categories: [] }, payload(text))
  assert.equal(result.notes[0].text, text)
})

test('long nested openings and repeated incomplete tokens remain literal', () => {
  for (const text of ['{'.repeat(32000) + 'note-1}}', '{{invalid}'.repeat(4000)]) {
    const result = mergeImportedWorkspace(payload(), payload(text), () => 'copied-1')
    assert.equal(result.notes[1].text, text)
  }
})

test('invalid backup fails without mutating existing workspace', () => {
  const current = payload('Existing')
  assert.throws(() => mergeImportedWorkspace(current, { notes: [], categories: null }))
  assert.equal(current.notes[0].text, 'Existing')
})
