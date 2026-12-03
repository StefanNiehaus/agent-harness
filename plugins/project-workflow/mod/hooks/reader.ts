// The board comes from the plugin's tracker reader, `bin/pw-board json`, the one parser of the tracker.
// This module turns one run of it into what the mod draws; register.tsx does the running.
import type { BoardState, ReaderJson } from '../types'

export const SCHEMA = 'pw-board/1'

/** How one attempt to run the reader ended. */
export type ReaderRun =
  | { kind: 'missing' }
  | { kind: 'ran'; exitCode: number; stdout: string; stderr: string }
  | { kind: 'rejected'; message: string; elapsedMs: number; timeoutMs: number }

/** The reader beside the mod: `<plugin>/mod` is the mod's root, the reader is `<plugin>/bin/pw-board`. */
export const readerPath = (modRoot: string): string =>
  [modRoot, '..', 'bin', 'pw-board'].join('/').replace(/[\\/]+/g, '/')

const parse = (stdout: string): ReaderJson | null => {
  try {
    const data: unknown = JSON.parse(stdout)
    if (typeof data !== 'object' || data === null) return null
    const json = data as Partial<ReaderJson>
    if (json.schema !== SCHEMA || typeof json.project !== 'object' || json.project === null) return null
    return json as ReaderJson
  } catch {
    return null
  }
}

export const interpret = (run: ReaderRun, reader: string): BoardState => {
  if (run.kind === 'missing') return { kind: 'error', message: `reader not found at ${reader}` }
  if (run.kind === 'rejected') {
    // process.run rejects both when the command cannot start and when it outlives its timeout.
    const isTimeout = run.elapsedMs >= run.timeoutMs || /timed? ?out/i.test(run.message)
    return isTimeout
      ? { kind: 'error', message: `reader timed out after ${Math.round(run.timeoutMs / 1000)} s` }
      : { kind: 'error', message: 'needs python3 on PATH to read the tracker' }
  }
  const json = run.exitCode === 0 || run.exitCode === 1 ? parse(run.stdout) : null
  if (run.exitCode === 0 && json?.board) return { kind: 'board', project: json.project, board: json.board }
  if (json && json.board === null) return { kind: 'old', reason: json.reason ?? 'old-shape tracker' }
  if (run.exitCode === 0) return { kind: 'error', message: `the reader did not print ${SCHEMA} JSON` }
  const stderr = run.stderr.trim()
  return { kind: 'error', message: stderr || `the reader exited ${run.exitCode}` }
}
