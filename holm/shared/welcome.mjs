// Update only our untouched generated welcome note, never a person's edited notes.
export const WELCOME_NOTE_ID = '00000000-0000-4000-8000-000000000002'

export const WELCOME_TEXT = `# Welcome to Takenote!

TakeNote is a free, open-source notes app for the web. Your notes and categories are saved to your account and can be accessed across devices. Your notes are also available for download and export.

View the source on [Github](https://github.com/taniarascia/takenote).

## Features

- **Plain text notes** - take notes in an IDE-like environment that makes no assumptions
- **Markdown preview** - view rendered HTML
- **Linked notes** - use \`{{uuid}}\` syntax to link to notes within other notes
- **Syntax highlighting** - light and dark mode available (based on the beautiful [New Moon theme](https://taniarascia.github.io/new-moon/))
- **Keyboard shortcuts** - use the keyboard for all common tasks - creating notes and categories, toggling settings, and other options
- **Drag and drop** - drag a note or multiple notes to categories, favorites, or trash
- **Multi-cursor editing** - supports multiple cursors and other [Codemirror](https://codemirror.net/) options
- **Search notes** - easily search all notes, or notes within a category
- **Prettify notes** - use Prettier on the fly for your Markdown
- **No WYSIWYG** - made for developers, by developers
- **Account storage** - notes and categories are saved to your account and are available for download and export
- **No tracking or analytics** - 'nuff said
- **GitHub integration** - self-hosted option is available for auto-syncing to a GitHub repository (not available in the demo)
`

// Exact previous templates, retained solely to recognize unedited starter content.
export const PREVIOUS_TAKENOTE_WELCOME_TEXT = `# Welcome to TakeNote!

TakeNote is a free, open-source notes app for the web, created by Tania Rascia and contributors. Sign in with Holm to save your notes and categories to your account. Your saved notes are available across browsers and can be downloaded or exported.

View the original source on [GitHub](https://github.com/taniarascia/takenote).

## Features

- **Plain text notes** - take notes in an IDE-like environment that makes no assumptions
- **Markdown preview** - view rendered HTML
- **Linked notes** - use \`{{uuid}}\` syntax to link to notes within other notes
- **Syntax highlighting** - light and dark mode available (based on the beautiful [New Moon theme](https://taniarascia.github.io/new-moon/))
- **Keyboard shortcuts** - use the keyboard for all common tasks - creating notes and categories, toggling settings, and other options
- **Drag and drop** - drag a note or multiple notes to categories, favorites, or trash
- **Multi-cursor editing** - supports multiple cursors and other [Codemirror](https://codemirror.net/) options
- **Search notes** - easily search all notes, or notes within a category
- **Prettify notes** - use Prettier on the fly for your Markdown
- **No WYSIWYG** - made for developers, by developers
- **Private storage** - notes and categories are saved to your account on Holm and are available for download and export
- **No added analytics scripts** - analytics-script injection is disabled for this build
- **Holm sign-in** - use the node's login without setting up a separate GitHub OAuth app or granting private-repository access
`

export const PREVIOUS_FEATURE_WELCOME_TEXT = `# Welcome to Notes!

Notes is a free, open-source notes app for the web, based on TakeNote by Tania Rascia and contributors. Sign in with Holm to save your notes and categories to your account. Your saved notes are available across browsers and can be downloaded or exported.

View the original source on [GitHub](https://github.com/taniarascia/takenote).

## Features

- **Plain text notes** - take notes in an IDE-like environment that makes no assumptions
- **Markdown preview** - view rendered HTML
- **Linked notes** - use \`{{uuid}}\` syntax to link to notes within other notes
- **Syntax highlighting** - light and dark mode available (based on the beautiful [New Moon theme](https://taniarascia.github.io/new-moon/))
- **Keyboard shortcuts** - use the keyboard for all common tasks - creating notes and categories, toggling settings, and other options
- **Drag and drop** - drag a note or multiple notes to categories, favorites, or trash
- **Multi-cursor editing** - supports multiple cursors and other [Codemirror](https://codemirror.net/) options
- **Search notes** - easily search all notes, or notes within a category
- **Prettify notes** - use Prettier on the fly for your Markdown
- **No WYSIWYG** - made for developers, by developers
- **Private storage** - notes and categories are saved to your account on Holm and are available for download and export
- **No added analytics scripts** - analytics-script injection is disabled for this build
- **Holm sign-in** - use the node's login without setting up a separate GitHub OAuth app or granting private-repository access
`

export const PREVIOUS_WELCOME_TEXT = `# Welcome to Notes

Your notes are saved privately to your account on this Holm node. Wait for the saved timestamp before closing the tab.

This is an independent deployment of [TakeNote](https://github.com/taniarascia/takenote), created by Tania Rascia and contributors.

Use Settings → Data management to export Markdown or a JSON backup. Preferences stay in this browser.`

export const LEGACY_WELCOME_TEXT = `# Welcome to Merin Notes

Your notes are saved privately to your account on this Holm node. Wait for Saved before closing the tab.

This is an independent deployment of [TakeNote](https://github.com/taniarascia/takenote), created by Tania Rascia and contributors.

Use Settings → Data management to export Markdown or a JSON backup. Preferences stay in this browser. The node operator can access stored data; this is not end-to-end encrypted.

Limit: 512 KiB per workspace. Editing the same workspace in two tabs can produce a conflict: export unsaved work before reloading.`

export function refreshGeneratedWelcome(note) {
  return note.id === WELCOME_NOTE_ID &&
    (note.text === LEGACY_WELCOME_TEXT ||
      note.text === PREVIOUS_WELCOME_TEXT ||
      note.text === PREVIOUS_FEATURE_WELCOME_TEXT ||
      note.text === PREVIOUS_TAKENOTE_WELCOME_TEXT)
    ? { ...note, text: WELCOME_TEXT }
    : note
}
