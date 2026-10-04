/** Shared display-name rules for multiplayer and public leaderboards. */
import { containsProfanity } from '../profanity'

export const MAX_NAME_LENGTH = 12

export type NameCheck = { ok: true; name: string } | { ok: false; message: string }

export function validateName(raw: string): NameCheck {
  const name = raw.trim()
  if (name.length === 0) return { ok: false, message: 'Please enter a name.' }
  if (name.length > MAX_NAME_LENGTH) {
    return { ok: false, message: `Name must be ${MAX_NAME_LENGTH} characters or fewer.` }
  }
  if (containsProfanity(name)) {
    return { ok: false, message: 'Please choose a different name.' }
  }
  return { ok: true, name }
}

/** Older clients or stored records may contain a name the current app rejects. */
export function safePlayerName(raw: string): string {
  const check = validateName(raw)
  return check.ok ? check.name : 'Player'
}
