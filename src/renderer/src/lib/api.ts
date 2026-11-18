import { tm } from './i18n'

export const api = window.api
export const events = window.wordloomEvents

/** An error to show, in the interface's language. */
export function errorText(err: unknown): string {
  return tm(err instanceof Error ? err.message : String(err))
}
