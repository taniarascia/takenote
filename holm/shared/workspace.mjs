// Shared wire contract. Storage and UI use the same bounded, explicit shape.
import { WELCOME_NOTE_ID, WELCOME_TEXT } from './welcome.mjs'
export const MAX_WORKSPACE_BYTES = 512 * 1024
export const MAX_NOTES = 1000
export const MAX_CATEGORIES = 200

export class ValidationError extends Error {}
const fail = (message) => {
  throw new ValidationError(message)
}
const object = (value) => value && typeof value === 'object' && !Array.isArray(value)
const only = (value, keys) => Object.keys(value).every((key) => keys.includes(key))
const identifier = (value) => typeof value === 'string' && /^[A-Za-z0-9_-]{1,100}$/.test(value)
const timestamp = (value) =>
  typeof value === 'string' && value.length <= 50 && Number.isFinite(Date.parse(value))
export const encodedSize = (value) => new TextEncoder().encode(JSON.stringify(value)).length
export const etag = (revision) => '"workspace-' + revision + '"'

export function validateWorkspace(value) {
  if (
    !object(value) ||
    !only(value, ['notes', 'categories']) ||
    !Array.isArray(value.notes) ||
    !Array.isArray(value.categories)
  )
    fail('Expected notes and categories arrays.')
  if (value.notes.length > MAX_NOTES || value.categories.length > MAX_CATEGORIES)
    fail('Limit: 1,000 notes and 200 categories.')
  if (encodedSize(value) > MAX_WORKSPACE_BYTES)
    fail('Workspace exceeds the 512 KiB limit. Export and reduce its size.')
  const categoryIds = new Set()
  const categories = value.categories.map((category) => {
    if (
      !object(category) ||
      !only(category, ['id', 'name', 'draggedOver']) ||
      !identifier(category.id) ||
      typeof category.name !== 'string' ||
      !category.name.trim() ||
      category.name.length > 200 ||
      (category.draggedOver !== undefined && typeof category.draggedOver !== 'boolean')
    )
      fail('Invalid category.')
    if (categoryIds.has(category.id)) fail('Duplicate category ID.')
    categoryIds.add(category.id)
    return { id: category.id, name: category.name, draggedOver: false }
  })
  const noteIds = new Set()
  const notes = value.notes.map((note) => {
    if (
      !object(note) ||
      !only(note, [
        'id',
        'text',
        'created',
        'lastUpdated',
        'category',
        'scratchpad',
        'trash',
        'favorite',
      ]) ||
      !identifier(note.id) ||
      typeof note.text !== 'string' ||
      new TextEncoder().encode(note.text).length > 128 * 1024 ||
      !timestamp(note.created) ||
      !timestamp(note.lastUpdated)
    )
      fail('Invalid note (maximum text size: 128 KiB).')
    if (noteIds.has(note.id)) fail('Duplicate note ID.')
    noteIds.add(note.id)
    if (
      note.category !== undefined &&
      (typeof note.category !== 'string' || (note.category && !categoryIds.has(note.category)))
    )
      fail('A note refers to a missing category.')
    for (const flag of ['scratchpad', 'trash', 'favorite']) {
      if (note[flag] !== undefined && typeof note[flag] !== 'boolean') fail('Invalid note flag.')
    }
    return {
      id: note.id,
      text: note.text,
      created: note.created,
      lastUpdated: note.lastUpdated,
      category: note.category || '',
      scratchpad: !!note.scratchpad,
      trash: !!note.trash,
      favorite: !!note.favorite,
    }
  })
  const normalized = { notes, categories }
  if (encodedSize(normalized) > MAX_WORKSPACE_BYTES) fail('Workspace exceeds the 512 KiB limit.')
  return normalized
}

export function initialWorkspace() {
  const now = new Date().toISOString()
  const base = { created: now, lastUpdated: now, category: '', favorite: false, trash: false }
  return {
    revision: 0,
    notes: [
      {
        ...base,
        id: '00000000-0000-4000-8000-000000000001',
        scratchpad: true,
        text: '# Scratchpad\n\nThe easiest note to find.',
      },
      {
        ...base,
        id: WELCOME_NOTE_ID,
        scratchpad: false,
        text: WELCOME_TEXT,
      },
    ],
    categories: [],
  }
}
