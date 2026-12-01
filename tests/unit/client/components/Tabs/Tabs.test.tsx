import React from 'react'
import { render, fireEvent } from '@testing-library/react'
import { Settings, Command } from 'react-feather'

import { Tabs } from '@/components/Tabs/Tabs'
import { TabPanel } from '@/components/Tabs/TabPanel'

const panels = [
  <TabPanel key="preferences" label="Preferences" icon={Settings}>
    <p>Preference controls</p>
  </TabPanel>,
  <TabPanel key="shortcuts" label="Keyboard shortcuts" icon={Command}>
    <p>Shortcut controls</p>
  </TabPanel>,
]

test('default tabs still work with no additional navigation', () => {
  const { getByRole, getByText, queryByRole } = render(<Tabs>{panels}</Tabs>)
  expect(getByRole('heading', { name: 'Preferences' })).toBeInTheDocument()
  expect(queryByRole('link')).not.toBeInTheDocument()
  fireEvent.click(getByRole('button', { name: 'Keyboard shortcuts' }))
  expect(getByText('Shortcut controls')).toBeInTheDocument()
})

test('settings navigation contains only the original tab buttons, not account links', () => {
  const { getByRole, queryByRole, getAllByRole } = render(<Tabs>{panels}</Tabs>)
  expect(getAllByRole('button').map((button) => button.textContent?.trim())).toEqual([
    'Preferences',
    'Keyboard shortcuts',
  ])
  expect(queryByRole('link')).not.toBeInTheDocument()
  fireEvent.click(getByRole('button', { name: 'Keyboard shortcuts' }))
  fireEvent.click(getByRole('button', { name: 'Preferences' }))
  expect(getByRole('heading', { name: 'Preferences' })).toBeInTheDocument()
})
