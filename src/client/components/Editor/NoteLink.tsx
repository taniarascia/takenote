import React from 'react'

import { NoteItem } from '@/types'
import { Errors } from '@/utils/enums'
import { TestID } from '@resources/TestID'

import { getDisplayTitle, getActiveNoteFromShortUuid } from '../../utils/helpers'

export interface NoteLinkProps {
  uuid: string
  notes: NoteItem[]
  handleNoteLinkClick: (e: React.SyntheticEvent, note: NoteItem) => void
}

const NoteLink: React.FC<NoteLinkProps> = ({ notes, uuid, handleNoteLinkClick }) => {
  const note = getActiveNoteFromShortUuid(notes, uuid)
  const title = note !== undefined ? getDisplayTitle(note) : null

  if (note && title)
    return (
      <button
        type="button"
        className="reference-link-button"
        data-testid={TestID.NOTE_LINK_SUCCESS}
        onClick={(e) => handleNoteLinkClick(e, note)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            handleNoteLinkClick(e, note)
          }
        }}
      >
        {title}
      </button>
    )

  return (
    <span data-testid={TestID.NOTE_LINK_ERROR} className="error">
      {Errors.INVALID_LINKED_NOTE_ID}
    </span>
  )
}

export default NoteLink
