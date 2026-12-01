// Optional production build. Does not read .env or alter the upstream build pipeline.
const fs = require('node:fs/promises')
const path = require('node:path')
const { createRequire } = require('node:module')
const root = path.resolve(__dirname, '..')
const metadata = require('./holm-metadata.cjs')
const tools = createRequire(path.join(root, 'holm/tooling/package.json'))
let esbuild, sass
try {
  esbuild = tools('esbuild')
  sass = tools('sass')
} catch {
  console.error('Install optional tools first: npm ci --prefix holm/tooling')
  process.exit(1)
}

async function build() {
  const config = JSON.parse(await fs.readFile(path.join(root, 'holm/holm.json'), 'utf8'))
  const head = metadata(config, process.env.HOLM_PUBLIC_URL)
  const web = path.join(root, 'holm/web')
  await fs.rm(web, { recursive: true, force: true })
  await fs.mkdir(web, { recursive: true })
  const result = await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['src/client/index.tsx'],
    outdir: 'holm/web/assets',
    publicPath: '/assets',
    entryNames: '[name]-[hash]',
    assetNames: '[name]-[hash]',
    bundle: true,
    minify: true,
    sourcemap: false,
    metafile: true,
    platform: 'browser',
    target: ['es2020'],
    charset: 'utf8',
    legalComments: 'linked',
    inject: [path.join(root, 'holm/client/polyfills.mjs')],
    alias: {
      '@/backend': path.join(root, 'holm/client/backend.tsx'),
      '@/sagas': path.join(root, 'holm/client/sagas.ts'),
      '@': path.join(root, 'src/client'),
      '@resources': path.join(root, 'src/resources'),
      stream: 'stream-browserify',
      path: 'path-browserify',
    },
    define: {
      global: 'globalThis',
      'process.env.NODE_ENV': '"production"',
      'process.env.DEMO': 'false',
      'process.env.CLIENT_ID': '""',
      'process.env.TAKENOTE_BACKEND': '"holm"',
    },
    loader: {
      '.svg': 'file',
      '.png': 'file',
      '.jpg': 'file',
      '.gif': 'file',
      '.woff': 'file',
      '.woff2': 'file',
    },
    plugins: [
      {
        name: 'optional-dart-sass',
        setup(build) {
          build.onLoad({ filter: /\.scss$/ }, (args) => ({
            contents: sass.renderSync({ file: args.path }).css.toString(),
            loader: 'css',
            resolveDir: path.dirname(args.path),
          }))
        },
      },
    ],
  })
  const outputs = Object.entries(result.metafile.outputs)
  const entry = outputs.find(([file, value]) => file.endsWith('.js') && value.entryPoint)
  if (!entry || !entry[1].cssBundle) throw new Error('Expected production JS and CSS outputs.')
  const publicPath = (file) =>
    '/' + path.relative(web, path.resolve(root, file)).split(path.sep).join('/')
  // Preserve the upstream HTML mount points: context menus render outside #root via a portal.
  await fs.writeFile(
    path.join(web, 'index.html'),
    '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
      head +
      '<link rel="icon" href="/favicon.ico"><link rel="icon" type="image/svg+xml" href="/favicon.svg"><link rel="apple-touch-icon" href="/logo192.png"><link rel="manifest" href="/manifest.json"><link rel="stylesheet" href="' +
      publicPath(entry[1].cssBundle) +
      '"></head><body><div id="root"></div><div id="context-menu"></div><script defer src="' +
      publicPath(entry[0]) +
      '"></script></body></html>\n'
  )
  // Reuse upstream artwork verbatim for browser/PWA icons. Authored head tags take
  // precedence over Holm's generated links; node-owned pages use holm.symbol.svg.
  await Promise.all(
    ['favicon.ico', 'logo192.png', 'logo512.png'].map((file) =>
      fs.copyFile(path.join(root, 'public', file), path.join(web, file))
    )
  )
  await fs.copyFile(
    path.join(root, 'src/resources/assets/logo-square-color.svg'),
    path.join(web, 'favicon.svg')
  )
  const manifest = JSON.parse(await fs.readFile(path.join(root, 'public/manifest.json'), 'utf8'))
  await fs.writeFile(
    path.join(web, 'manifest.json'),
    JSON.stringify({ ...manifest, name: 'TakeNote', short_name: 'TakeNote' }, null, 2) + '\n'
  )
  await fs.copyFile(path.join(root, 'LICENSE'), path.join(web, 'LICENSE.txt'))
  await esbuild.build({
    absWorkingDir: root,
    entryPoints: ['holm/server/main.mjs'],
    outfile: 'holm/api/main.js',
    bundle: true,
    platform: 'neutral',
    format: 'esm',
    target: 'es2020',
    minify: false,
  })
  console.log(
    'Built holm/web and holm/api/main.js (original dist/ and build configuration unchanged).'
  )
}
build().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
