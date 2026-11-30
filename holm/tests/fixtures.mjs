export function memoryStore() {
  const members = new Map()
  let nextId = 1
  let rejectWrite = false
  function namespace(memberId) {
    const current = () => members.get(memberId) || []
    const ds = {
      findOne(collection, query) {
        const row = current().find((row) =>
          typeof query === 'string'
            ? row.id === query
            : Object.entries(query).every(([key, value]) => row[key] === value)
        )
        return row ? structuredClone(row) : null
      },
      insert(collection, value) {
        const row = { ...structuredClone(value), id: 'record-' + nextId++ }
        members.set(memberId, [...current(), row])
        if (rejectWrite) throw new Error('Simulated quota refusal')
        return row.id
      },
      update(collection, query, update) {
        members.set(
          memberId,
          current().map((row) =>
            row.id === query.id ? { ...row, ...structuredClone(update.$set) } : row
          )
        )
        if (rejectWrite) throw new Error('Simulated quota refusal')
      },
      transaction(callback) {
        const before = structuredClone(current())
        try {
          const result = callback(ds)
          if (result && typeof result.then === 'function')
            throw new Error('Transaction must be synchronous')
          return result
        } catch (error) {
          members.set(memberId, before)
          throw error
        }
      },
    }
    return ds
  }
  return {
    members,
    setRejectWrite(value) {
      rejectWrite = value
    },
    env(memberId, webFetch = () => new Response('static')) {
      return {
        holm: {
          auth: {
            getMember: () =>
              memberId
                ? { id: memberId, name: memberId, picture: '', email: 'private@example.test' }
                : null,
            getLoginURL: () => '/auth/login?redirect=%2Fapp',
            getLogoutURL: () => '/auth/logout',
            getAccountURL: () => '/auth/account?redirect=%2Fapp',
          },
          app: {
            get member() {
              if (!memberId) throw new Error('Anonymous storage access')
              return { ds: namespace(memberId) }
            },
            get ds() {
              throw new Error('Private notes must never use shared storage')
            },
          },
          web: { fetch: webFetch },
        },
      }
    },
  }
}
export function payload(text = 'Private note') {
  return {
    notes: [
      {
        id: 'note-1',
        text,
        created: '2026-11-30T00:00:00Z',
        lastUpdated: '2026-11-30T00:00:00Z',
        category: 'cat-1',
        favorite: true,
      },
    ],
    categories: [{ id: 'cat-1', name: 'Personal', draggedOver: true }],
  }
}
export function request(
  path = '/api/sync',
  { method = 'GET', body, member = 'alice', revision = 0, headers = {} } = {}
) {
  return new Request('https://notes.example.test' + path, {
    method,
    headers: {
      Origin: 'https://notes.example.test',
      'Content-Type': 'application/json',
      'If-Match': '"workspace-' + revision + '"',
      'X-Workspace-Member': member,
      ...headers,
    },
    ...(body !== undefined ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  })
}
