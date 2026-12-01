// TEST ONLY: fake visitor sessions and in-memory storage. Never part of api/main.js.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import app from '../server/main.mjs'
import { memoryStore } from './fixtures.mjs'
import { createFixtureRequest } from './fixture-request.mjs'
const web = fileURLToPath(new URL('../web/', import.meta.url))
const store = memoryStore()
const config = JSON.parse(await readFile(new URL('../holm.json', import.meta.url), 'utf8'))
const securityHeaders = config.web.headers[0].set
const types = {
  '.html': 'text/html',
  '.json': 'application/json',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain',
}
async function serve(request) {
  const url = new URL(request.url)
  const name = path.extname(url.pathname) ? url.pathname : '/index.html'
  const file = path.resolve(web, '.' + decodeURIComponent(name))
  if (!file.startsWith(web)) return new Response('Not found', { status: 404 })
  try {
    return new Response(await readFile(file), {
      headers: {
        ...securityHeaders,
        'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      },
    })
  } catch {
    return new Response('Not found', { status: 404 })
  }
}
const server = http.createServer(async (incoming, outgoing) => {
  try {
    const member =
      /(?:^|; )test-member=(alice|bob)(?:;|$)/.exec(incoming.headers.cookie || '')?.[1] || null
    const chunks = []
    for await (const chunk of incoming) chunks.push(chunk)
    const method = incoming.method
    let request
    try {
      request = createFixtureRequest(incoming.url, {
        method,
        headers: incoming.headers,
        ...(method !== 'GET' && method !== 'HEAD' ? { body: Buffer.concat(chunks) } : {}),
      })
    } catch {
      outgoing.writeHead(400, { 'Content-Type': 'application/json' })
      outgoing.end(JSON.stringify({ message: 'Invalid fixture request.' }))
      return
    }
    let response
    if (incoming.url === '/auth/logout' && method === 'POST')
      response = Response.json(
        { ok: true },
        { headers: { 'Set-Cookie': 'test-member=; Path=/; Max-Age=0' } }
      )
    else response = await app.fetch(request, store.env(member, serve))
    outgoing.writeHead(response.status, Object.fromEntries(response.headers))
    outgoing.end(Buffer.from(await response.arrayBuffer()))
  } catch (error) {
    outgoing.writeHead(500, { 'Content-Type': 'application/json' })
    outgoing.end(JSON.stringify({ message: error.message }))
  }
})
server.listen(3001, 'localhost', () => console.log('TEST fixture only: http://localhost:3001'))
