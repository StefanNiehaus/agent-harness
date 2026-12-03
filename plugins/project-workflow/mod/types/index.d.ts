// The JSON `pw-board json` prints (schema "pw-board/1"), and the mod's own state around it.

export type Chip = '⬜' | '🟡' | '🟢' | '🔴' | '⚪' | '❌'

export type ReaderRow = {
  id: string
  parent: string | null
  kind: 'deliverable' | 'sub'
  ticket: string
  what: string
  chip: Chip
  rollup: string | null
  clause: string
  /** `line`: one dispatch line; `pick`: one candidate line per skill; `none`: nothing to dispatch. */
  status: 'line' | 'pick' | 'none'
  skill: string | null
  line: string | null
  choices: string[]
  choice_lines: string[]
}

export type NextAction = { text: string; skill: string | null; line: string | null }

export type Decision = {
  text: string
  /** Relative to the project folder, e.g. `briefs/d1-merge.md`. */
  brief: string | null
  brief_path: string | null
  exists: boolean
}

export type Messages = { unread: number; oldest: string | null }

export type ReaderBoard = {
  verified: string | null
  verified_age_days: number | null
  critical_path: string | null
  rows: ReaderRow[]
  next_actions: NextAction[]
  queue: { count: number; handles: string[] }
  decisions: Decision[]
  messages: Messages
}

export type ReaderProject = {
  folder: string
  root: string
  title: string
  tracker: string
  decomposition: string
  tracker_mtime: string
}

export type ReaderJson = {
  schema: 'pw-board/1'
  project: ReaderProject
  raw?: boolean
  /** Null for an old-shape tracker, which carries `reason` instead. */
  board: ReaderBoard | null
  reason?: string
}

export type BoardState =
  | { kind: 'board'; project: ReaderProject; board: ReaderBoard }
  | { kind: 'old'; reason: string }
  | { kind: 'error'; message: string }

export type BoardSlot = { dir: string; signature: string; state: BoardState }

export type Project = { dir: string; folder: string; mtimeMs: number }

export type Repo = { main: string | null; isOptedIn: boolean }

declare module 'claude-code' {
  interface PluginState {
    'pw-board': {
      repo: Shaped<Repo>
      projects: Shaped<Project[]>
      board: Shaped<BoardSlot | null>
      selected: string | null
      brief: string | null
      isBandHidden: boolean
    }
  }
}
