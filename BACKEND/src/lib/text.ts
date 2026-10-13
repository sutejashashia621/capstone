// Normalisation for free-text input. PostgreSQL cannot store NUL characters (they would
// surface as a 500), and control or bidirectional-override characters are a hazard wherever
// the text is shown later (an admin view, an email). They are removed, not rejected.
//
// This file is deliberately ASCII-only: the characters are written as escapes, so no invisible
// control character can hide in the source itself.

/** Bidirectional overrides/isolates (can visually reorder text) and line/paragraph separators. */
const BIDI_AND_SEPARATORS = /[\u202A-\u202E\u2066-\u2069\u2028\u2029]/g
/** C0/C1 controls except tab, line feed and carriage return. */
// eslint-disable-next-line no-control-regex -- matching control characters is the purpose here
const CONTROLS_KEEP_LAYOUT = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/g
// eslint-disable-next-line no-control-regex -- matching control characters is the purpose here
const ALL_CONTROLS = /[\u0000-\u001F\u007F-\u009F]/g

/** For names, subjects, etc.: one line, single spaces. */
export function singleLine(value: string): string {
  return value.replace(BIDI_AND_SEPARATORS, ' ').replace(ALL_CONTROLS, ' ').replace(/\s+/g, ' ').trim()
}

/** For messages: keeps line breaks, normalises them to "\n", removes everything unsafe. */
export function multiLine(value: string): string {
  return value
    .replace(/\r\n?/g, '\n')
    .replace(BIDI_AND_SEPARATORS, '')
    .replace(CONTROLS_KEEP_LAYOUT, '')
    .trim()
}
