import {
  all,
  put,
  takeLatest,
  select,
  call,
  take,
  race,
  delay,
  actionChannel,
  fork,
} from 'redux-saga/effects'
import { buffers } from 'redux-saga'
import dayjs from 'dayjs'

import { requestSettings, saveSettings } from '@/api'
import { loadCategoriesError, loadCategoriesSuccess } from '@/slices/category'
import { loadNotes, loadNotesError, loadNotesSuccess } from '@/slices/note'
import { sync, syncError, syncSuccess, setPendingSync, holmSyncStarted } from '@/slices/sync'
import { login, loginSuccess, loginError, logout } from '@/slices/auth'
import {
  loadSettings,
  loadSettingsSuccess,
  loadSettingsError,
  toggleDarkTheme,
  togglePreviewMarkdown,
  toggleSettingsModal,
  updateCodeMirrorOption,
  updateNotesSortStrategy,
} from '@/slices/settings'
import { getSettings } from '@/selectors'
import { client, projectWorkspace } from './transport.mjs'

function* loginUser() {
  try {
    const session = yield call([client, client.me])
    yield put(
      loginSuccess({
        ...session.member,
        avatar_url: session.member.picture,
        accountURL: session.accountURL,
      })
    )
  } catch (error) {
    yield put(loginError(error.status === 401 ? '' : error.message))
  }
}

function* logoutUser() {
  try {
    yield call([client, client.logout])
    window.location.replace('/')
  } catch (error) {
    window.alert('Sign-out could not be confirmed: ' + error.message)
    window.location.reload()
  }
}

function* fetchSettings() {
  try {
    yield put(loadSettingsSuccess(yield call(requestSettings)))
  } catch {
    yield put(loadSettingsError())
  }
}
function* syncSettings() {
  try {
    yield call(saveSettings, yield select(getSettings))
  } catch {}
}

// One worker owns hydration, debouncing and saving. No cancelled-but-still-running writes.
function* workspaceWorker() {
  const channel = yield actionChannel('*', buffers.expanding())
  let ready = false
  let saved = ''
  let attempted = ''
  while (true) {
    const { action, idle } = yield race({ action: take(channel), idle: delay(1000) })
    if (action && action.type === logout.type) {
      ready = false
      continue
    }
    if (action && action.type === loadNotes.type) {
      // The editor mounts once after sign-in. Never rehydrate over live unsaved edits.
      if (ready) continue
      try {
        const workspace = yield call([client, client.load])
        saved = JSON.stringify(workspace)
        attempted = saved
        yield put(
          loadNotesSuccess({
            notes: workspace.notes,
            sortOrderKey: (yield select(getSettings)).notesSortKey,
          })
        )
        yield put(loadCategoriesSuccess(workspace.categories))
        yield put(syncSuccess(client.savedAt || ''))
        ready = true
      } catch (error) {
        yield put(loadNotesError(error.message))
        yield put(loadCategoriesError(error.message))
        yield put(syncError('Could not load notes. Saving is disabled. ' + error.message))
      }
      continue
    }
    if (!ready || client.closed) {
      if (action && action.type === sync.type)
        yield put(syncError('Notes have not loaded. Reload to try again; no data was overwritten.'))
      continue
    }
    const state = yield select()
    const snapshot = projectWorkspace(state)
    const signature = JSON.stringify(snapshot)
    const manual = action && action.type === sync.type
    if (client.blocked) {
      if (manual)
        yield put(
          syncError(state.syncState.error || 'Saving is paused. Export unsaved work, then reload.')
        )
      continue
    }
    if (signature !== saved && !state.syncState.pendingSync) yield put(setPendingSync())
    if (signature === saved) {
      if (manual || state.syncState.pendingSync) {
        yield put(holmSyncStarted())
        yield put(syncSuccess(client.savedAt || ''))
      }
      continue
    }
    if (!manual && (!idle || signature === attempted)) continue
    attempted = signature
    yield put(holmSyncStarted())
    try {
      yield call([client, client.save], snapshot)
      saved = signature
      yield put(syncSuccess(client.savedAt || dayjs().format()))
      const newest = projectWorkspace(yield select())
      if (JSON.stringify(newest) !== saved) yield put(setPendingSync())
    } catch (error) {
      yield put(syncError(error.message))
      yield put(setPendingSync())
    }
  }
}

export default function* rootSaga() {
  yield all([
    fork(workspaceWorker),
    takeLatest(login.type, loginUser),
    takeLatest(logout.type, logoutUser),
    takeLatest(loadSettings.type, fetchSettings),
    takeLatest(
      [
        toggleDarkTheme.type,
        togglePreviewMarkdown.type,
        toggleSettingsModal.type,
        updateCodeMirrorOption.type,
        updateNotesSortStrategy.type,
      ],
      syncSettings
    ),
  ])
}
