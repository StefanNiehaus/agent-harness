import type { BoardState, ReaderJson } from '../types'

export const SCHEMA = 'pw-board/1'

export type ReaderRun =
  | { kind: 'missing' }
  | { kind: 'ran'; exitCode: number; stdout: string; stderr: string }
  | { kind: 'rejected'; message: string; elapsedMs: number; timeoutMs: number }

export const join = (...parts: string[]) => parts.join('/').replace(/[\\/]+/g, '/')

export const readerPath = (modRoot: string): string => join(modRoot, '..', 'bin', 'pw-board')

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

/** A look at the board that threw: shown as an error so the pane does not wait forever. */
export const failed = (error: unknown): BoardState => ({
  kind: 'error',
  message: `the board refresh failed: ${error instanceof Error ? error.message : String(error)}`,
})
