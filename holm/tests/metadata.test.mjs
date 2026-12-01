import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import metadata from '../../scripts/holm-metadata.cjs'

const config = JSON.parse(await readFile(new URL('../holm.json', import.meta.url), 'utf8'))
const upstream = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'))

test('Holm preview keeps TakeNote identity and the original app description', () => {
  assert.equal(config.title, 'TakeNote')
  assert.equal(config.description, upstream.description)
  const head = metadata(config)
  for (const attribute of [
    'name="description"',
    'property="og:description"',
    'name="twitter:description"',
  ]) {
    assert(head.includes('<meta ' + attribute + ' content="' + upstream.description + '">'))
  }
  assert(!head.includes('Private notes on Holm'))
  assert(!head.includes('independent deployment'))
  // A portable, hostless build can still use Holm's generated image fallback.
  assert(!head.includes('og:image'))
})

test('published previews explicitly use the original pencil PNG for both card formats', () => {
  for (const origin of ['https://mer-takenote.fazt.sh', 'https://mer-takenote.fazt.sh/']) {
    const head = metadata(config, origin)
    const image = 'https://mer-takenote.fazt.sh/logo512.png'
    assert(head.includes('<meta property="og:image" content="' + image + '">'))
    assert(head.includes('<meta name="twitter:image" content="' + image + '">'))
    assert(head.includes('<meta property="og:image:width" content="512">'))
    assert(head.includes('<meta property="og:image:height" content="512">'))
    assert(head.includes('<meta name="twitter:card" content="summary">'))
    assert(!head.includes('social_preview.png'))
    // Holm resolves canonical and page URLs per host; don't hard-code those.
    assert(!head.includes('canonical'))
    assert(!head.includes('og:url'))
  }
})

test('metadata escapes authored title and description', () => {
  const head = metadata(
    { title: '<TakeNote>', description: 'Notes "&" ideas' },
    'https://notes.example.com'
  )
  assert(head.includes('<title>&lt;TakeNote&gt;</title>'))
  assert(head.includes('content="Notes &quot;&amp;&quot; ideas"'))
  assert(head.includes('content="&lt;TakeNote&gt; pencil logo"'))
})

test('preview origins reject credentials, non-web schemes and non-origin URLs', () => {
  for (const origin of [
    'not a URL',
    'file:///tmp/notes',
    'javascript:alert(1)',
    'https://user:password@notes.example.com',
    'https://notes.example.com/app',
    'https://notes.example.com/?key=secret',
    'https://notes.example.com/#app',
  ]) {
    assert.throws(() => metadata(config, origin))
  }
})
