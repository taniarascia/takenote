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

test('optional sign-in management link stays in the sidebar without becoming a panel', () => {
  const { getByRole, getByText } = render(
    <Tabs
      extraNavigation={
        <a className="tab" href="/auth/account?redirect=/app">
          Your Sign-Ins
        </a>
      }
    >
      {panels}
    </Tabs>
  )
  const link = getByRole('link', { name: 'Your Sign-Ins' })
  expect(link.closest('.tab-list')).not.toBeNull()
  expect(link).toHaveAttribute('href', '/auth/account?redirect=/app')
  expect(getByText('Preference controls')).toBeInTheDocument()
  fireEvent.click(getByRole('button', { name: 'Keyboard shortcuts' }))
  expect(getByText('Shortcut controls')).toBeInTheDocument()
})
