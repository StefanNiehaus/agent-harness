/** The markdown brief pane draws at most this much; the app draws 100,000 characters per drawing. */
export const BRIEF_LIMIT = 90000

export const clipBrief = (text: string, limit = BRIEF_LIMIT) =>
  text.length > limit ? { text: text.slice(0, limit), isCut: true } : { text, isCut: false }
