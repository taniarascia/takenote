import { validateWorkspace } from './workspace.mjs'

// Preserve links and category references when explicitly importing a backup.
// This is Holm-only; the original deployment's importer is unchanged.
export function mergeImportedWorkspace(current, incoming, createId = () => crypto.randomUUID()) {
  const existing = validateWorkspace(current)
  const source = validateWorkspace(incoming)
  const categories = [...existing.categories]
  const categoryMap = new Map()
  const categoryIds = new Set(categories.map((c) => c.id))
  for (const category of source.categories) {
    const sameName = categories.find((c) => c.name === category.name)
    let id = sameName ? sameName.id : category.id
    if (!sameName) {
      while (categoryIds.has(id)) id = createId()
      categories.push({ ...category, id })
      categoryIds.add(id)
    }
    categoryMap.set(category.id, id)
  }
  const noteIds = new Set(existing.notes.map((n) => n.id))
  const noteMap = new Map()
  for (const note of source.notes) {
    let id = note.id
    while (noteIds.has(id)) id = createId()
    noteIds.add(id)
    noteMap.set(note.id, id)
  }
  let hasScratchpad = existing.notes.some((n) => n.scratchpad)
  const imported = source.notes.map((note) => {
    const scratchpad = note.scratchpad && !hasScratchpad
    if (scratchpad) hasScratchpad = true
    const text = note.text.replace(/\{\{([^}]+)\}\}/g, (original, reference) => {
      const matches = source.notes.filter((n) => n.id.startsWith(reference))
      return matches.length === 1
        ? '{{' + noteMap.get(matches[0].id).slice(0, reference.length) + '}}'
        : original
    })
    return {
      ...note,
      id: noteMap.get(note.id),
      text,
      scratchpad,
      category: note.category ? categoryMap.get(note.category) : '',
    }
  })
  return validateWorkspace({ notes: [...existing.notes, ...imported], categories })
}
