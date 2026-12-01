import assert from 'node:assert/strict'
import test from 'node:test'
import deployment from '../../scripts/deploy-holm-preview.cjs'

const { preview, deployPreview } = deployment
function fixture(intercept = () => {}) {
  const calls = []
  const run = (command, args, options) => {
    calls.push({ command, args, options })
    const response = intercept(command, args, calls)
    if (response !== undefined) return response
    if (args.includes('info'))
      return JSON.stringify({ ok: true, data: { app: { id: preview.appId } } })
    if (args.includes('deploy'))
      return JSON.stringify({ ok: true, data: { app_id: preview.appId } })
    return ''
  }
  return { calls, run }
}

test('preview deployment builds and tests before updating only the new app', () => {
  const { calls, run } = fixture()
  assert.equal(deployPreview(run).data.app_id, 'holm_app_9H9KSsItnoLC')
  assert.equal(preview.host, 'mer-takenote.fazt.sh')
  assert.equal(preview.peer, 'zyt-space')
  assert.deepEqual(
    calls.map(({ args }) => args),
    [
      ['@zyt-space', 'app', 'info', preview.host, '--format', 'json'],
      ['run', 'test:holm'],
      ['run', 'build:holm'],
      ['app', 'identity', 'generate', './holm'],
      ['app', 'validate', './holm', '--spec-v1'],
      ['run', 'test:holm:browser'],
      ['@zyt-space', 'app', 'info', preview.host, '--format', 'json'],
      [
        '@zyt-space',
        'app',
        'deploy',
        './holm',
        '--spec-v1',
        '--host',
        preview.host,
        '--force',
        '--format',
        'json',
      ],
    ]
  )
  assert.equal(calls[2].options.env.HOLM_PUBLIC_URL, 'https://mer-takenote.fazt.sh')
})

test('unknown or mismatched preview identity refuses before build or deployment', () => {
  for (const info of [{ ok: false }, { ok: true, data: { app: { id: 'another-app' } } }]) {
    const { calls, run } = fixture(() => JSON.stringify(info))
    assert.throws(() => deployPreview(run), /Refusing deployment/)
    assert.equal(calls.length, 1)
  }
})

test('a failed build, test or validation never proceeds to deployment', () => {
  for (const step of ['test:holm', 'build:holm', 'generate', 'validate', 'test:holm:browser']) {
    const { calls, run } = fixture((command, args) => {
      if (args.includes(step)) throw new Error('command failed')
    })
    assert.throws(() => deployPreview(run), /command failed/)
    assert(!calls.some(({ args }) => args.includes('deploy')))
  }
})

test('preview route is rechecked immediately before publication', () => {
  let inspections = 0
  const { calls, run } = fixture((command, args) => {
    if (args.includes('info') && ++inspections === 2) return JSON.stringify({ ok: false })
  })
  assert.throws(() => deployPreview(run), /Refusing deployment/)
  assert(!calls.some(({ args }) => args.includes('deploy')))
})

test('an unexpected publication receipt stops without an automatic retry', () => {
  const { calls, run } = fixture((command, args) => {
    if (args.includes('deploy'))
      return JSON.stringify({ ok: true, data: { app_id: 'unexpected-app' } })
  })
  assert.throws(() => deployPreview(run), /Inspect the app before retrying/)
  assert.equal(calls.filter(({ args }) => args.includes('deploy')).length, 1)
})
