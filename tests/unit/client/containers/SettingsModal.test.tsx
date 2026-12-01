import React from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { render, fireEvent } from '@testing-library/react'
import { Provider } from 'react-redux'

import { SettingsModal } from '@/containers/SettingsModal'
import rootReducer from '@/slices'
import { toggleSettingsModal } from '@/slices/settings'

const openSettings = () => {
  const store = configureStore({ reducer: rootReducer })
  store.dispatch(toggleSettingsModal())

  return {
    store,
    ...render(
      <Provider store={store}>
        <SettingsModal />
      </Provider>
    ),
  }
}

test('Settings close control is a named, focusable native button that closes the modal', () => {
  const { getByRole, queryByRole, store } = openSettings()
  const close = getByRole('button', { name: 'Close settings', exact: true })
  expect(close.tagName).toBe('BUTTON')
  expect(close).toHaveAttribute('type', 'button')
  expect(close.tabIndex).toBe(0)
  close.focus()
  expect(close).toHaveFocus()
  fireEvent.click(close)
  expect(store.getState().settingsState.isOpen).toBe(false)
  expect(queryByRole('button', { name: 'Close settings', exact: true })).toBeNull()
})

test('Escape continues to close Settings', () => {
  const { store } = openSettings()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(store.getState().settingsState.isOpen).toBe(false)
})

test('clicking outside Settings continues to close it', () => {
  const { store } = openSettings()
  fireEvent.mouseDown(document.body)
  expect(store.getState().settingsState.isOpen).toBe(false)
})
