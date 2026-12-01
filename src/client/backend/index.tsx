// Default deployment seam. The optional Holm build aliases only this module and the sagas.
// Existing demo/GitHub builds keep their original behavior and components.
import { SyncPayload } from '@/types'

export const mergeImportedWorkspace = (_current: SyncPayload, incoming: SyncPayload) => incoming
export const isHolm = false
export const displayName = 'TakeNote'
export const canonicalURL = 'https://takenote.dev'
export const autosaveInterval: number | null = 50000
export const BackendAccountMenu = () => null
export const BackendSidebarAccountMenu = () => null
export const BackendSignup = () => null
export const BackendStatus = () => null
