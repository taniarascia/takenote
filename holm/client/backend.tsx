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

// Shared account controls; the sidebar placement opens upward instead of below the avatar.
export const BackendAccountMenu = ({
  placement = 'landing',
}: {
  placement?: 'landing' | 'sidebar'
}) => {
  const { isAuthenticated, currentUser } = useSelector(getAuth)
  const { pendingSync, syncing } = useSelector(getSync)
  const dispatch = useDispatch()
  const [open, setOpen] = useState(false)
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const menuId = 'holm-' + placement + '-account-menu'
  const hasPhoto = isAuthenticated && Boolean(currentUser.avatar_url)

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
    <div
      className={'holm-account holm-' + placement + '-account'}
      ref={container}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) setOpen(false)
      }}
    >
      <button
        type="button"
        className={'holm-avatar-button' + (hasPhoto ? ' holm-avatar-photo' : '')}
        aria-label="Account menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((current) => !current)}
        ref={trigger}
      >
        {hasPhoto ? (
          <img src={currentUser.avatar_url} width="40" height="40" alt="" />
        ) : (
          <User size={20} aria-hidden="true" />
        )}
      </button>
      {open && (
        <nav id={menuId} className="holm-account-panel" aria-label="Account">
          {isAuthenticated ? (
            <>
              <span className="holm-account-name">{currentUser.name || 'Your account'}</span>
              {placement === 'landing' && <a href="/app">Open notes</a>}
              {currentUser.accountURL && (
                <a
                  href={currentUser.accountURL}
                  onClick={(event) => {
                    if (
                      (pendingSync || syncing) &&
                      !window.confirm('There are unsaved changes. Leave the editor?')
                    )
                      event.preventDefault()
                  }}
                >
                  Your Sign-Ins
                </a>
              )}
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
                  setOpen(false)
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

export const BackendSidebarAccountMenu = () => <BackendAccountMenu placement="sidebar" />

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
