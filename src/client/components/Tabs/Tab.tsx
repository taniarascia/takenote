import React from 'react'
import { Icon } from 'react-feather'

export interface TabProps {
  label: string
  activeTab: string
  onClick: (label: string) => void
  icon: Icon
}

export const Tab: React.FC<TabProps> = ({ activeTab, label, icon: IconCmp, onClick }) => {
  const className = activeTab === label ? 'tab active' : 'tab'

  return (
    <div
      role="button"
      key={label}
      className={className}
      onClick={() => onClick(label)}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onClick(label)
        }
      }}
      tabIndex={0}
      aria-selected={activeTab === label}
    >
      <IconCmp size={18} className="mr-1" aria-hidden="true" focusable="false" /> {label}
    </div>
  )
}
