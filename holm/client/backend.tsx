import React, { useLayoutEffect, useRef, useState } from 'react'
import { useDispatch, useSelector } from 'react-redux'
import { User } from 'react-feather'
import { getAuth, getNotes, getCategories, getSync } from '@/selectors'
import { logout } from '@/slices/auth'
import { backupNotes } from '@/utils/helpers'
import { LastSyncedNotification } from '@/components/LastSyncedNotification'
import { client } from './transport.mjs'
import './holm.css'

export { mergeImportedWorkspace } from '../shared/import.mjs'

export const isHolm = true
export const displayName = 'TakeNote'
export const canonicalURL = window.location.origin
export const autosaveInterval = null

// The upstream LandingPage owns the layout. These slots only supply Holm account UI/copy.
export const BackendAccountMenu = () => {
  const { isAuthenticated, currentUser } = useSelector(getAuth)
  const { pendingSync, syncing } = useSelector(getSync)
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useLayoutEffect(() => {
    if (!open) return
    const onOutsideClick = (event: MouseEvent) => {
      if (!container.current?.contains(event.target as Node)) setOpen(false)
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('mousedown', onOutsideClick)
    document.addEventListener('keydown', onEscape)
    return () => {
      document.removeEventListener('mousedown', onOutsideClick)
      document.removeEventListener('keydown', onEscape)
    }
  }, [open])

  return (
    <div className="holm-landing-account" ref={container}>
      <button
        type="button"
        className="holm-avatar-button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls="holm-landing-account-menu"
        onClick={() => setOpen((current) => !current)}
        ref={trigger}
      >
        {isAuthenticated && currentUser.avatar_url ? (
          <img src={currentUser.avatar_url} width="24" height="24" alt="" />
        ) : (
          <User size={20} aria-hidden="true" />
        )}
      </button>
      {open && (
        <nav id="holm-landing-account-menu" className="holm-account-panel" aria-label="Account">
          {isAuthenticated ? (
            <>
              <span className="holm-account-name">{currentUser.name || 'Your account'}</span>
              <a href="/app">Open notes</a>
              {currentUser.accountURL && <a href={currentUser.accountURL}>Your Sign-Ins</a>}
              <button
                type="button"
                onClick={() => {
                  if (
                    (pendingSync || syncing) &&
                    !window.confirm(
                      'There are unsaved changes. Export a backup first. Sign out anyway?'
                    )
                  )
                    return
                  dispatch(logout())
                }}
              >
                Sign out
              </button>
            </>
          ) : (
            <a href={client.loginURL}>Sign in with Holm</a>
          )}
        </nav>
      )}
    </div>
  )
}

export const BackendSignup = () => {
  const { isAuthenticated, error } = useSelector(getAuth)
  return (
    <div className="new-signup">
      <div>
        <p>
          Your notes and categories are saved to your account on this Holm node. Sign in to access
          your notes.
        </p>
        <a className="button" href={isAuthenticated ? '/app' : client.loginURL}>
          Open notes
        </a>
        {error && <p role="alert">{error}</p>}
      </div>
    </div>
  )
}

export const BackendCredits = () => (
  <>
    <p className="holm-disclosure">
      Holm adapter preview of <a href="https://github.com/taniarascia/takenote">TakeNote</a>,
      created by Tania Rascia and contributors. Not an official TakeNote service.
    </p>
    <p className="holm-disclosure">Keep exported backups of important notes.</p>
  </>
)

export const BackendStatus = () => {
  const { error, syncing, pendingSync, lastSynced } = useSelector(getSync)
  const { notes, error: loadError } = useSelector(getNotes)
  const { categories } = useSelector(getCategories)
  return (
    <div className="holm-save-status" aria-live="polite">
      {error || loadError ? (
        <>
          <span role="alert">{error || loadError}</span>
          <button type="button" onClick={() => backupNotes(notes, categories)}>
            Export unsaved backup
          </button>
          <button
            type="button"
            onClick={() => {
              if (
                !pendingSync ||
                window.confirm('Reload replaces unsaved changes. Export a backup first. Continue?')
              )
                window.location.reload()
            }}
          >
            Reload
          </button>
        </>
      ) : (
        <LastSyncedNotification datetime={lastSynced} pending={pendingSync} syncing={syncing} />
      )}
    </div>
  )
}
