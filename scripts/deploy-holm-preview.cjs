// Explicit manual deployment of the contributor's preview, not the upstream service.
const { execFileSync } = require('node:child_process')
const path = require('node:path')

const preview = Object.freeze({
  peer: 'zyt-space',
  host: 'mer-takenote.fazt.sh',
  appId: 'holm_app_9H9KSsItnoLC',
})

function deployPreview(run = execFileSync) {
  const options = { cwd: path.resolve(__dirname, '..'), stdio: 'inherit' }
  const jsonOptions = { ...options, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }
  const peer = '@' + preview.peer
  function checkTarget() {
    const info = JSON.parse(
      run('holm', [peer, 'app', 'info', preview.host, '--format', 'json'], jsonOptions)
    )
    if (!info.ok || info.data?.app?.id !== preview.appId) {
      throw new Error('Preview host no longer targets the expected app. Refusing deployment.')
    }
  }

  // Missing access, a missing host or a changed route must not create/replace another app.
  checkTarget()
  run('npm', ['run', 'test:holm'], options)
  run('npm', ['run', 'build:holm'], {
    ...options,
    env: { ...process.env, HOLM_PUBLIC_URL: 'https://' + preview.host },
  })
  run('holm', ['app', 'identity', 'generate', './holm'], options)
  run('holm', ['app', 'validate', './holm', '--spec-v1'], options)
  run('npm', ['run', 'test:holm:browser'], options)
  checkTarget()
  const receipt = JSON.parse(
    run(
      'holm',
      [
        peer,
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
      jsonOptions
    )
  )
  if (!receipt.ok || receipt.data?.app_id !== preview.appId) {
    throw new Error('Unexpected deployment receipt. Inspect the app before retrying.')
  }
  return receipt
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(deployPreview(), null, 2))
    console.log('Live preview: https://' + preview.host)
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}

module.exports = { preview, deployPreview }
