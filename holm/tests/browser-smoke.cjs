// Browser acceptance against a loopback-only, in-memory Holm API fixture.
// This does NOT substitute for real node / visitor-session verification.
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { createRequire } = require('node:module')
const path = require('node:path')
const { readFile } = require('node:fs/promises')
const tools = createRequire(path.resolve(__dirname, '../tooling/package.json'))
const { chromium } = tools('playwright-core')
const base = 'http://localhost:3001'
const server = spawn(process.execPath, [path.join(__dirname, 'preview-server.mjs')], {
  stdio: ['ignore', 'pipe', 'pipe'],
})
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
const fixtureReady = new Promise((resolve, reject) => {
  const timeout = setTimeout(() => reject(new Error('Fixture startup timed out')), 10000)
  server.stdout.on('data', (chunk) => {
    if (String(chunk).includes('TEST fixture only')) {
      clearTimeout(timeout)
      resolve()
    }
  })
  server.stderr.on('data', (chunk) => process.stderr.write(chunk))
  server.once('exit', (code) => {
    clearTimeout(timeout)
    reject(new Error('Fixture exited: ' + code))
  })
})

async function waitForWorkspace(page, condition) {
  for (let i = 0; i < 100; i++) {
    const response = await page.request.get(base + '/api/sync')
    const workspace = await response.json()
    if (response.ok() && condition(workspace)) return workspace
    await sleep(100)
  }
  throw new Error('Expected workspace was not persisted')
}
async function editorText(page, text) {
  await page.locator('.CodeMirror').click()
  await page.keyboard.insertText(text)
}

async function assertAvatarFillsButton(button) {
  await button.locator('img').waitFor()
  await button.locator('img').evaluate((image) => image.decode())
  const metrics = await button.evaluate((element) => {
    const image = element.querySelector('img')
    const buttonBox = element.getBoundingClientRect()
    const imageBox = image.getBoundingClientRect()
    const style = getComputedStyle(element)
    return {
      button: [buttonBox.x, buttonBox.y, buttonBox.width, buttonBox.height],
      image: [imageBox.x, imageBox.y, imageBox.width, imageBox.height],
      border: style.borderTopWidth,
      padding: style.paddingTop,
      fit: getComputedStyle(image).objectFit,
    }
  })
  assert.deepEqual(metrics.image, metrics.button)
  assert.equal(metrics.button[2], 40)
  assert.equal(metrics.button[3], 40)
  assert.equal(metrics.border, '0px')
  assert.equal(metrics.padding, '0px')
  assert.equal(metrics.fit, 'cover')
}

async function assertUpstreamAsset(page, url, originalPath) {
  const response = await page.request.get(new URL(url, base).href)
  assert.equal(response.status(), 200)
  assert.deepEqual(
    await response.body(),
    await readFile(path.resolve(__dirname, '../..', originalPath))
  )
}

;(async () => {
  let browser
  try {
    await fixtureReady
    browser = await chromium.launch({ headless: true })
    const errors = []
    async function visitor(member) {
      const context = await browser.newContext({ acceptDownloads: true })
      if (member) await context.addCookies([{ name: 'test-member', value: member, url: base }])
      const page = await context.newPage()
      // Local fixture avatar: test image sizing without contacting Google or using a real profile.
      if (member === 'alice') {
        await page.route(base + '/api/me', async (route) => {
          const response = await route.fetch()
          if (!response.ok()) return route.fulfill({ response })
          const session = await response.json()
          session.member.picture = '/logo192.png'
          return route.fulfill({ response, body: JSON.stringify(session) })
        })
      }
      page.on('pageerror', (error) => {
        errors.push(error.message)
        console.error('Browser error:', error.message)
      })
      page.on('dialog', (dialog) => dialog.accept())
      page.on('console', (message) => {
        if (message.text().startsWith('HOLM_CSP_VIOLATION')) errors.push(message.text())
      })
      await page.addInitScript(() => {
        document.addEventListener('securitypolicyviolation', (event) =>
          console.error('HOLM_CSP_VIOLATION ' + event.violatedDirective)
        )
      })
      return page
    }
    const anonymous = await visitor()
    await anonymous.goto(base)
    await anonymous.getByRole('heading', { name: /The Note Taking App\s+for Developers/ }).waitFor()
    assert.equal(await anonymous.locator('.screenshot').count(), 2)
    await anonymous.waitForFunction(() =>
      Array.from(document.querySelectorAll('.screenshot')).every((image) => image.naturalWidth > 0)
    )
    const landingText = await anonymous.locator('body').innerText()
    assert(!landingText.includes('only available as a demo'))
    assert(!landingText.includes('not persisted in any database or cloud'))
    assert(!landingText.includes('No database'))
    assert(landingText.includes('Private storage'))
    assert(landingText.includes('Holm sign-in'))
    assert.equal(await anonymous.title(), 'TakeNote')
    const description = 'A web-based notes app for developers.'
    for (const selector of [
      'meta[name="description"]',
      'meta[property="og:description"]',
      'meta[name="twitter:description"]',
    ]) {
      assert.equal(await anonymous.locator(selector).getAttribute('content'), description)
    }
    const preview = anonymous.locator('meta[property="og:image"]')
    if (await preview.count()) {
      const image = await preview.getAttribute('content')
      assert.equal(new URL(image).pathname, '/logo512.png')
      assert.equal(
        await anonymous.locator('meta[name="twitter:image"]').getAttribute('content'),
        image
      )
      await assertUpstreamAsset(anonymous, new URL(image).pathname, 'public/logo512.png')
    }
    assert.equal(
      (await anonymous.locator('.new-signup p').innerText()).replace(/\s+/g, ' ').trim(),
      'Your notes and categories are saved to your account. Sign in to access them across devices.'
    )
    const footer = anonymous.locator('.footer')
    assert.equal(
      (await footer.innerText()).replace(/\s+/g, ' ').trim(),
      'TakeNote Source Issues Contributors'
    )
    assert.deepEqual(
      await footer
        .locator('a')
        .evaluateAll((links) =>
          links.map((link) => ({ text: link.textContent.trim(), href: link.href }))
        ),
      [
        { text: 'Source', href: 'https://github.com/taniarascia/takenote' },
        { text: 'Issues', href: 'https://github.com/taniarascia/takenote/issues' },
        {
          text: 'Contributors',
          href: 'https://github.com/taniarascia/takenote/graphs/contributors',
        },
      ]
    )
    console.log('PASS: original TakeNote footer text and links, without adapter-only paragraphs')
    for (const [selector, filename] of [
      ['.lead img', 'logo-square-color.svg'],
      ['.footer .logo', 'logo-square-white.svg'],
    ]) {
      const logo = anonymous.locator(selector)
      assert.equal(await logo.getAttribute('alt'), 'TakeNote')
      await assertUpstreamAsset(
        anonymous,
        await logo.getAttribute('src'),
        'src/resources/assets/' + filename
      )
    }
    assert.equal(
      await anonymous.locator('link[rel="manifest"]').getAttribute('href'),
      '/manifest.json'
    )
    const manifest = await (await anonymous.request.get(base + '/manifest.json')).json()
    assert.equal(manifest.name, 'TakeNote')
    assert.equal(manifest.short_name, 'TakeNote')
    assert.equal(manifest.theme_color, '#5183f5')
    for (const icon of manifest.icons)
      await assertUpstreamAsset(anonymous, '/' + icon.src, 'public/' + icon.src)
    await assertUpstreamAsset(
      anonymous,
      await anonymous.locator('link[rel="icon"][type="image/svg+xml"]').getAttribute('href'),
      'src/resources/assets/logo-square-color.svg'
    )
    assert.equal(
      await anonymous.locator('link[rel="apple-touch-icon"]').getAttribute('href'),
      '/logo192.png'
    )
    console.log('PASS: TakeNote name and byte-identical upstream landing, favicon and PWA logos')
    for (const removed of [
      'not just this browser',
      'Merin Notes',
      'desktop browser',
      'end-to-end',
      'operator can',
      'operators can',
      '512 KiB',
    ])
      assert(!landingText.includes(removed))
    const avatar = anonymous.getByRole('button', { name: 'Account menu', exact: true })
    assert.equal(await avatar.getAttribute('aria-expanded'), 'false')
    const avatarBox = await avatar.boundingBox()
    assert(avatarBox.x > anonymous.viewportSize().width - 100 && avatarBox.y < 40)
    await avatar.click()
    await anonymous.getByRole('link', { name: 'Sign in with Holm' }).waitFor()
    assert.equal(await avatar.getAttribute('aria-expanded'), 'true')
    await avatar.press('Escape')
    assert.equal(await avatar.getAttribute('aria-expanded'), 'false')
    await avatar.press('Enter')
    await anonymous.keyboard.press('Tab')
    assert.equal(await anonymous.locator(':focus').innerText(), 'Sign in with Holm')
    await anonymous.getByRole('heading', { name: /The Note Taking App/ }).click()
    assert.equal(await avatar.getAttribute('aria-expanded'), 'false')
    await anonymous.setViewportSize({ width: 390, height: 844 })
    await avatar.click()
    const menuBox = await anonymous
      .getByRole('navigation', { name: 'Account', exact: true })
      .boundingBox()
    assert(menuBox.x >= 0 && menuBox.x + menuBox.width <= 390)
    assert(await anonymous.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
    await avatar.press('Escape')
    await anonymous.setViewportSize({ width: 1280, height: 720 })
    assert.equal((await anonymous.request.get(base + '/api/sync')).status(), 401)
    console.log(
      'PASS: original landing structure, Holm copy and keyboard/outside-click/narrow-screen avatar menu'
    )

    const signedInHome = await visitor('alice')
    let landingDataReads = 0
    signedInHome.on('request', (request) => {
      if (request.url().endsWith('/api/sync')) landingDataReads++
    })
    await signedInHome.goto(base)
    const homeAvatar = signedInHome.getByRole('button', { name: 'Account menu', exact: true })
    await assertAvatarFillsButton(homeAvatar)
    await homeAvatar.click()
    const accountMenu = signedInHome.getByRole('navigation', { name: 'Account', exact: true })
    assert.equal(
      await accountMenu.getByRole('link', { name: 'Open notes' }).getAttribute('href'),
      '/app'
    )
    await accountMenu.getByRole('link', { name: 'Your Sign-Ins' }).waitFor()
    assert.equal(new URL(signedInHome.url()).pathname, '/')
    assert.equal(landingDataReads, 0)
    await accountMenu.getByRole('button', { name: 'Sign out', exact: true }).click()
    await signedInHome.getByRole('button', { name: 'Account menu', exact: true }).click()
    await signedInHome.getByRole('link', { name: 'Sign in with Holm' }).waitFor()
    assert.equal((await signedInHome.request.get(base + '/api/me')).status(), 401)
    await signedInHome.goto(base + '/app')
    await signedInHome.waitForURL(base + '/')
    assert.equal(await signedInHome.getByTestId('sidebar-action-create-new-note').count(), 0)
    console.log('PASS: signed-in landing menu, POST sign-out, and protected editor route')

    const alice = await visitor('alice')
    await alice.goto(base + '/app')
    await alice.locator('.CodeMirror').waitFor()
    const welcomeText = await alice.locator('.CodeMirror').innerText()
    assert(welcomeText.includes('Welcome to Takenote!'))
    assert(welcomeText.includes('## Features'))
    assert(welcomeText.includes('**Plain text notes**'))
    assert(welcomeText.includes('**Account storage**'))
    assert(welcomeText.includes('**GitHub integration**'))
    assert(welcomeText.includes('View the source on [Github]'))
    assert(!welcomeText.includes('Holm'))
    assert(!welcomeText.includes('demo project only'))
    for (const removed of [
      'Merin Notes',
      'desktop',
      'end-to-end',
      'operator',
      '512 KiB',
      'produce a conflict',
    ])
      assert(!welcomeText.includes(removed))
    await alice.getByTestId('preview-mode').click()
    await alice.getByRole('heading', { name: 'Features', exact: true }).waitFor()
    assert.equal(await alice.locator('.note-editor').getByRole('listitem').count(), 13)
    await alice.getByTestId('preview-mode').click()
    console.log(
      'PASS: original developer welcome restored with only account-storage wording updated'
    )
    await alice.getByTestId('sidebar-action-create-new-note').click()
    await editorText(alice, '# Alice private note\n\nAutosave should retain this.')
    let saved = await waitForWorkspace(alice, (w) =>
      w.notes.some((n) => n.text.includes('Autosave should retain this.'))
    )
    const noteId = saved.notes.find((n) => n.text.includes('Autosave should retain this.')).id
    assert.equal(await alice.evaluate(() => localStorage.getItem('notes')), null)
    console.log('PASS: debounced autosave, without private notes in localStorage')

    const timestamp = alice.getByTestId('last-synced-notification-date')
    await timestamp.waitFor()
    assert.match(await timestamp.innerText(), /\d{1,2}:\d{2}.* on .*\d/)
    assert.equal(await alice.locator('.note-menu-bar .holm-save-status a').count(), 0)
    const sidebarAvatar = alice.locator('.app-sidebar').getByRole('button', {
      name: 'Account menu',
      exact: true,
    })
    await assertAvatarFillsButton(sidebarAvatar)
    const sidebarAvatarBox = await sidebarAvatar.boundingBox()
    assert(sidebarAvatarBox.x < 40 && sidebarAvatarBox.y > alice.viewportSize().height - 70)
    await sidebarAvatar.press('Enter')
    const sidebarAccount = alice.getByRole('navigation', { name: 'Account', exact: true })
    const signIns = sidebarAccount.getByRole('link', { name: 'Your Sign-Ins', exact: true })
    await signIns.waitFor()
    assert((await signIns.getAttribute('href')).startsWith('/auth/account?'))
    assert.equal(await sidebarAccount.getByRole('link', { name: 'Open notes' }).count(), 0)
    await sidebarAccount.getByRole('button', { name: 'Sign out', exact: true }).waitFor()
    const sidebarMenuBox = await sidebarAccount.boundingBox()
    assert(sidebarMenuBox.y + sidebarMenuBox.height < sidebarAvatarBox.y)
    await sidebarAvatar.press('Tab')
    assert.equal(await alice.locator(':focus').innerText(), 'Your Sign-Ins')
    await alice.keyboard.press('Escape')
    assert(await sidebarAvatar.evaluate((button) => button === document.activeElement))
    assert.equal(await sidebarAvatar.getAttribute('aria-expanded'), 'false')
    await sidebarAvatar.press('Space')
    await alice.keyboard.press('Tab')
    await alice.keyboard.press('Tab')
    assert.equal(await alice.locator(':focus').innerText(), 'Sign out')
    await alice.keyboard.press('Tab')
    assert.equal(await sidebarAvatar.getAttribute('aria-expanded'), 'false')
    await sidebarAvatar.click()
    await alice.locator('.CodeMirror').click()
    assert.equal(await sidebarAvatar.getAttribute('aria-expanded'), 'false')
    console.log(
      'PASS: full-size photo avatars; bottom-left editor account menu opens upward and supports keyboard/outside-click dismissal'
    )

    await alice.getByRole('button', { name: 'Settings', exact: true }).click()
    assert.equal(
      await alice.locator('.settings-modal').getByRole('link', { name: 'Your Sign-Ins' }).count(),
      0
    )
    await alice
      .locator('.settings-modal')
      .getByRole('button', { name: 'Log out', exact: true })
      .waitFor()
    await alice.getByRole('button', { name: 'About TakeNote', exact: true }).click()
    const about = alice.locator('.settings-modal .tab-content')
    const aboutText = await about.innerText()
    assert.equal(
      (await about.locator('p').nth(0).innerText()).replace(/\s+/g, ' ').trim(),
      'TakeNote is a minimalist note-taking web app for developers. Write in plain text or Markdown in an IDE-like environment.'
    )
    assert.equal(
      (await about.locator('p').nth(1).innerText()).replace(/\s+/g, ' ').trim(),
      'Your notes and categories are saved to your account and can be accessed across devices. Download notes as Markdown files or export a JSON backup from the Data management tab.'
    )
    for (const [name, href] of [
      ['Tania Rascia', 'https://www.taniarascia.com'],
      ['the open-source community', 'https://github.com/taniarascia/takenote/graphs/contributors'],
      ['View source', 'https://github.com/taniarascia/takenote'],
    ]) {
      assert.equal(await about.getByRole('link', { name, exact: true }).getAttribute('href'), href)
    }
    for (const removed of [
      'Holm',
      'independent TakeNote deployment',
      'persisted in local storage',
      'no tracking or analytics',
      'Merin Notes',
      'desktop',
      'Desktop',
      'end-to-end',
      'operator',
      '512 KiB',
      'Concurrent edits',
    ])
      assert(!aboutText.includes(removed))
    console.log(
      'PASS: product-neutral About copy describes account storage/export and preserves original description and credits'
    )
    const closeSettings = alice.getByRole('button', { name: 'Close settings', exact: true })
    await closeSettings.focus()
    assert.equal(await closeSettings.evaluate((button) => button.tagName), 'BUTTON')
    assert.equal(await closeSettings.getAttribute('type'), 'button')
    assert.equal(
      await closeSettings.evaluate((button) => getComputedStyle(button).outlineStyle),
      'solid'
    )
    assert.equal(
      await closeSettings.evaluate((button) => getComputedStyle(button).borderTopWidth),
      '0px'
    )
    await closeSettings.press('Enter')
    await alice.locator('.settings-modal').waitFor({ state: 'detached' })
    await alice.getByRole('button', { name: 'Settings', exact: true }).click()
    // Tab from the named control's next sibling back to it, then use native Space activation.
    await closeSettings.focus()
    await alice.keyboard.press('Tab')
    await alice.keyboard.press('Shift+Tab')
    assert(await closeSettings.evaluate((button) => button === document.activeElement))
    await closeSettings.press('Space')
    await alice.locator('.settings-modal').waitFor({ state: 'detached' })
    console.log('PASS: named Settings close button supports focus, Enter and Space')
    console.log(
      'PASS: saved-at timestamp and original Settings logout preserved; Your Sign-Ins moved out of Settings'
    )

    await alice.getByTestId('add-category-button').click()
    await alice.getByTestId('new-category-label').fill('Private category')
    await alice.getByTestId('new-category-label').press('Enter')
    await waitForWorkspace(alice, (w) => w.categories.some((c) => c.name === 'Private category'))
    await alice.getByRole('button', { name: 'Add note to favorites', exact: true }).click()
    await waitForWorkspace(alice, (w) => w.notes.some((n) => n.id === noteId && n.favorite))
    console.log('PASS: category and favorite changes autosave without explicit Sync')

    // Exercise the original portal-based menus against the generated production HTML.
    // A missing #context-menu host crashes React and unmounts the entire editor.
    const noteRow = alice.locator('.note-list-each').filter({ hasText: 'Alice private note' })
    await noteRow.locator('.note-options').click()
    await alice.getByTestId('note-options-nav').waitFor()
    assert.equal(await alice.locator('body > #context-menu .options-context-menu').count(), 1)
    await alice.getByTestId('note-option-favorite').click()
    await waitForWorkspace(alice, (w) => w.notes.some((n) => n.id === noteId && !n.favorite))
    await noteRow.click({ button: 'right' })
    await alice.getByTestId('note-options-nav').waitFor()
    await alice.getByTestId('note-option-favorite').click()
    await waitForWorkspace(alice, (w) => w.notes.some((n) => n.id === noteId && n.favorite))
    await alice.getByTestId('note-options-nav').waitFor({ state: 'detached' })
    await alice.locator('.CodeMirror').waitFor()
    console.log('PASS: note three-dot/right-click menus open, favorite, close and autosave')

    const categoryRows = alice.getByTestId('category-list-div')
    await categoryRows.filter({ hasText: 'Private category' }).getByTestId('move-category').click()
    await alice.getByTestId('category-options-nav').waitFor()
    await alice.getByTestId('category-options-rename').click()
    await alice.getByTestId('category-edit').fill('Renamed category')
    await alice.getByTestId('category-edit').press('Enter')
    await waitForWorkspace(alice, (w) => w.categories.some((c) => c.name === 'Renamed category'))
    await categoryRows.filter({ hasText: 'Renamed category' }).click({ button: 'right' })
    await alice.getByTestId('category-options-nav').waitFor()
    await alice.getByTestId('category-options-rename').click()
    await alice.getByTestId('category-edit').fill('Private category')
    await alice.getByTestId('category-edit').press('Enter')
    await waitForWorkspace(alice, (w) => w.categories.some((c) => c.name === 'Private category'))
    await alice.getByTestId('category-options-nav').waitFor({ state: 'detached' })
    await alice.locator('.CodeMirror').waitFor()
    assert.deepEqual(errors, [])
    console.log('PASS: category three-dot/right-click menus open, rename, close and autosave')

    await alice.reload()
    await alice.getByTestId('last-synced-notification-date').waitFor()
    await alice.getByText('Alice private note', { exact: true }).first().click()
    assert(
      (await alice.locator('.CodeMirror').innerText()).includes('Autosave should retain this.')
    )
    await alice.getByTestId('preview-mode').click()
    await alice.getByRole('heading', { name: 'Alice private note', exact: true }).waitFor()
    await alice.getByTestId('preview-mode').click()
    console.log('PASS: reload persistence and Markdown preview')

    const second = await visitor('alice')
    await second.goto(base + '/app')
    await second.getByText('Alice private note', { exact: true }).first().click()
    assert(
      (await second.locator('.CodeMirror').innerText()).includes('Autosave should retain this.')
    )
    const bob = await visitor('bob')
    await bob.goto(base + '/app')
    await bob.locator('.CodeMirror').waitFor()
    assert(!(await bob.locator('body').innerText()).includes('Alice private note'))
    console.log(
      'PASS: same-member second browser loads notes; other member sees no private content'
    )

    // Let the first request reach the server, but delay the response while typing again.
    let delayed = false
    let release
    const responseStarted = new Promise((resolve) => {
      release = resolve
    })
    await alice.route('**/api/sync', async (route) => {
      if (route.request().method() === 'POST' && !delayed) {
        delayed = true
        const response = await route.fetch()
        release()
        await sleep(800)
        await route.fulfill({ response })
      } else await route.continue()
    })
    await editorText(alice, '\nFirst change')
    await responseStarted
    await editorText(alice, '\nEdited while saving')
    saved = await waitForWorkspace(alice, (w) =>
      w.notes.some((n) => n.id === noteId && n.text.includes('Edited while saving'))
    )
    await alice.unroute('**/api/sync')
    console.log('PASS: edits made while saving are persisted in a later serialized save')

    const conflict = second.waitForResponse(
      (r) => r.url().endsWith('/api/sync') && r.request().method() === 'POST' && r.status() === 409
    )
    await editorText(second, '\nSTALE UNSAVED EDIT')
    await conflict
    await second.getByRole('alert').filter({ hasText: 'Another tab or device' }).waitFor()
    const downloadPromise = second.waitForEvent('download')
    await second.getByRole('button', { name: 'Export unsaved backup' }).click()
    const download = await downloadPromise
    const fs = require('node:fs/promises')
    const recovery = JSON.parse(await fs.readFile(await download.path(), 'utf8'))
    assert(recovery.notes.some((n) => n.text.includes('STALE UNSAVED EDIT')))
    const afterConflict = await (await alice.request.get(base + '/api/sync')).json()
    assert(!afterConflict.notes.some((n) => n.text.includes('STALE UNSAVED EDIT')))
    console.log('PASS: conflict prevents overwrite; unsaved edits remain exportable')

    // Declining either account action must preserve the unsaved editor and session.
    second.removeAllListeners('dialog')
    const dismissed = []
    second.on('dialog', (dialog) => {
      dismissed.push(dialog.message())
      return dialog.dismiss()
    })
    await second.locator('.app-sidebar').getByRole('button', { name: 'Account menu' }).click()
    const dirtyAccount = second.getByRole('navigation', { name: 'Account', exact: true })
    await dirtyAccount.getByRole('link', { name: 'Your Sign-Ins' }).click()
    assert.equal(new URL(second.url()).pathname, '/app')
    await dirtyAccount.getByRole('button', { name: 'Sign out', exact: true }).click()
    assert.equal((await second.request.get(base + '/api/me')).status(), 200)
    assert((await second.locator('.CodeMirror').innerText()).includes('STALE UNSAVED EDIT'))
    assert.deepEqual(dismissed, [
      'There are unsaved changes. Leave the editor?',
      'There are unsaved changes. Export a backup first. Sign out anyway?',
    ])
    await second.keyboard.press('Escape')
    second.removeAllListeners('dialog')
    second.on('dialog', (dialog) => dialog.accept())
    console.log('PASS: sidebar account navigation and sign-out retain unsaved-change protection')

    const failedLoad = await visitor('alice')
    let writes = 0
    await failedLoad.route('**/api/sync', (route) => {
      if (route.request().method() === 'POST') writes++
      return route.fulfill({
        status: 503,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Simulated unavailable node' }),
      })
    })
    await failedLoad.goto(base + '/app')
    await failedLoad.getByRole('alert').filter({ hasText: 'Could not load notes' }).waitFor()
    await failedLoad.getByTestId('topbar-action-sync-notes').click()
    await sleep(1500)
    assert.equal(writes, 0)
    console.log('PASS: failed hydration never writes an empty workspace')

    await alice.getByRole('button', { name: 'Settings', exact: true }).click()
    await alice.getByText('Data management', { exact: true }).click()
    const imported = {
      notes: [
        {
          id: 'imported-note-id',
          text: '# Imported backup\n\nKeep this imported text.',
          created: '2026-11-30T00:00:00Z',
          lastUpdated: '2026-11-30T00:00:00Z',
          category: 'imported-category-id',
        },
      ],
      categories: [{ id: 'imported-category-id', name: 'Private category', draggedOver: false }],
    }
    await alice.getByTestId('upload-settings-backup').setInputFiles({
      name: 'backup.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(imported)),
    })
    const importedState = await waitForWorkspace(alice, (w) =>
      w.notes.some((n) => n.id === 'imported-note-id')
    )
    assert.equal(importedState.categories.filter((c) => c.name === 'Private category').length, 1)
    assert.equal(
      importedState.notes.find((n) => n.id === 'imported-note-id').category,
      importedState.categories.find((c) => c.name === 'Private category').id
    )
    const zipPromise = alice.waitForEvent('download')
    await alice.getByTestId('settings-modal-download-notes').click()
    const zipDownload = await zipPromise
    assert.equal(zipDownload.suggestedFilename(), 'notes.zip')
    const JSZip = require(path.resolve(__dirname, '../../node_modules/jszip'))
    const zip = await JSZip.loadAsync(await fs.readFile(await zipDownload.path()))
    const entry = Object.values(zip.files).find((file) => file.name.startsWith('Imported backup'))
    assert(entry && (await entry.async('string')).includes('Keep this imported text.'))
    console.log(
      'PASS: backup import merges categories, autosaves, and exports latest content as ZIP'
    )

    await second.getByRole('button', { name: 'Settings', exact: true }).click()
    await second.getByRole('button', { name: 'Log out', exact: true }).click()
    await second.getByRole('button', { name: 'Account menu', exact: true }).click()
    await second.getByRole('link', { name: 'Sign in with Holm' }).waitFor()
    assert.equal((await second.request.get(base + '/api/sync')).status(), 401)
    assert(!(await second.locator('body').innerText()).includes('Alice private note'))
    console.log('PASS: original Settings sign-out POST clears the session and private UI')

    const crowded = await visitor('bob')
    await crowded.setViewportSize({ width: 960, height: 480 })
    await crowded.route(base + '/api/sync', async (route) => {
      const response = await route.fetch()
      const workspace = await response.json()
      workspace.categories = Array.from({ length: 40 }, (_, index) => ({
        id: 'scroll-category-' + index,
        name: 'Category ' + index,
        draggedOver: false,
      }))
      return route.fulfill({ response, body: JSON.stringify(workspace) })
    })
    await crowded.goto(base + '/app')
    await crowded.locator('.CodeMirror').waitFor()
    const crowdedAvatar = crowded
      .locator('.app-sidebar')
      .getByRole('button', { name: 'Account menu' })
    const beforeScroll = await crowdedAvatar.boundingBox()
    assert(beforeScroll.y > crowded.viewportSize().height - 70)
    await crowded.locator('.app-sidebar-main').evaluate((list) => {
      if (list.scrollHeight <= list.clientHeight) throw new Error('Expected scrollable categories')
      list.scrollTop = list.scrollHeight
    })
    assert.deepEqual(await crowdedAvatar.boundingBox(), beforeScroll)
    const divider = await crowded.locator('.Resizer.vertical').first().boundingBox()
    await crowded.mouse.move(divider.x + divider.width / 2, divider.y + divider.height / 2)
    await crowded.mouse.down()
    await crowded.mouse.move(150, divider.y + divider.height / 2)
    await crowded.mouse.up()
    assert((await crowded.locator('.app-sidebar').boundingBox()).width < 170)
    await crowdedAvatar.click()
    const crowdedMenu = crowded.getByRole('navigation', { name: 'Account', exact: true })
    const crowdedMenuBox = await crowdedMenu.boundingBox()
    assert(crowdedMenuBox.x >= 0 && crowdedMenuBox.y >= 0)
    assert(crowdedMenuBox.x + crowdedMenuBox.width <= crowded.viewportSize().width)
    for (const item of await crowdedMenu.locator('a,button').all()) {
      assert(
        await item.evaluate((element) => {
          const box = element.getBoundingClientRect()
          const hit = document.elementFromPoint(box.right - 4, box.y + box.height / 2)
          return hit && (hit === element || element.contains(hit))
        })
      )
    }
    await crowded.context().close()
    console.log(
      'PASS: account avatar stays pinned while categories scroll; popup remains clickable at minimum sidebar width'
    )

    const bobAvatar = bob.locator('.app-sidebar').getByRole('button', { name: 'Account menu' })
    assert.equal(await bobAvatar.locator('img').count(), 0)
    assert.equal(await bobAvatar.locator('svg').count(), 1)
    await bob.getByRole('button', { name: 'Settings', exact: true }).click()
    await bob.getByTestId('dark-mode-toggle').click()
    await bob.getByRole('button', { name: 'Close settings', exact: true }).click()
    await bobAvatar.click()
    const bobAccount = bob.getByRole('navigation', { name: 'Account', exact: true })
    assert.equal(
      await bobAccount.evaluate((menu) => getComputedStyle(menu).backgroundColor),
      'rgb(51, 51, 51)'
    )
    const signOutRequest = bob.waitForResponse(
      (response) =>
        response.url().endsWith('/auth/logout') && response.request().method() === 'POST'
    )
    await bobAccount.getByRole('button', { name: 'Sign out', exact: true }).click()
    assert.equal((await signOutRequest).status(), 200)
    await bob.waitForURL(base + '/')
    assert.equal((await bob.request.get(base + '/api/sync')).status(), 401)
    console.log('PASS: fallback sidebar avatar, dark account menu and new sidebar sign-out')
    assert.deepEqual(errors, [])
    console.log('PASS: no uncaught browser errors')
  } finally {
    if (browser) await browser.close()
    server.kill('SIGTERM')
  }
})().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
