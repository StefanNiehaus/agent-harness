import { atom, read, update } from 'claude-code'
import type { EngineInterface, RenderSurface, Register } from 'claude-code'

import type { BoardSlot, BoardState, Chip, Project, ReaderBoard, Repo } from '../types'
import { clipBrief } from './brief'
import { failed, interpret, join, readerPath } from './reader'
import type { ReaderRun } from './reader'

const PANE = 'pw-board'
const TITLE = 'Project board'
const BRIEF_PANE = 'pw-board-brief'
const POLL_MS = 4000
const READER_TIMEOUT_MS = 10000
const BRIEF_RE = /[\\/]scratch[\\/]([^\\/]+)[\\/]briefs[\\/]([^\\/]+\.(?:md|html))$/

const CHIP_LOOK: Record<Chip, { word: string; color: string }> = {
  '⬜': { word: 'todo', color: 'inactive' },
  '🟡': { word: 'in progress', color: 'warning' },
  '🟢': { word: 'done', color: 'success' },
  '🔴': { word: 'blocked', color: 'error' },
  '⚪': { word: 'folded', color: 'subtle' },
  '❌': { word: 'cancelled', color: 'subtle' },
}

// Change a tag when that value's fields change: it declines what an earlier
// version stored, which outlives a reload.
const projects = atom({ plugin: 'pw-board', key: 'projects' } as const, [], {
  shape: 'projects-2',
})
const boardSlot = atom({ plugin: 'pw-board', key: 'board' } as const, null, { shape: 'board-1' })
const repo = atom(
  { plugin: 'pw-board', key: 'repo' } as const,
  { main: null, isOptedIn: false },
  { shape: 'repo-1' },
)
const selected = atom({ plugin: 'pw-board', key: 'selected' } as const, null)
const brief = atom({ plugin: 'pw-board', key: 'brief' } as const, null)
const isBandHidden = atom({ plugin: 'pw-board', key: 'isBandHidden' } as const, false)

const mainCheckout = async ($: EngineInterface): Promise<string | null> => {
  const root = await $.session.root()
  const run = await $.process
    .run(['git', 'worktree', 'list', '--porcelain'], { cwd: root })
    .catch(() => null)
  if (!run || run.exitCode !== 0) return null
  return /^worktree (.+)$/m.exec(run.stdout)?.[1]?.trim() ?? null
}

const readOr = async ($: EngineInterface, path: string, fallback: string) =>
  $.fs.read(path).then(t => (typeof t === 'string' ? t : fallback)).catch(() => fallback)

const mtime = async ($: EngineInterface, path: string) =>
  $.fs.stat(path).then(s => String(s.mtimeMs)).catch(() => '-')

const today = (now: number) => {
  const d = new Date(now)
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`
}

/** What the reader's answer depends on: the tracker, the Queue, the briefs folder and the date. */
const signature = async ($: EngineInterface, dir: string) =>
  (
    await Promise.all([
      mtime($, join(dir, 'tracker.md')),
      mtime($, join(dir, 'decomposition.md')),
      mtime($, join(dir, 'briefs')),
      $.clock.now().then(today),
    ])
  ).join('|')

const runReader = async ($: EngineInterface, dir: string): Promise<BoardState> => {
  const reader = readerPath($.plugin.root)
  const isThere = await $.fs.stat(reader).then(s => s.kind === 'file').catch(() => false)
  if (!isThere) return interpret({ kind: 'missing' }, reader)
  const started = Date.now()
  const run: ReaderRun = await $.process
    .run(['python3', reader, 'json', dir], { cwd: dir, timeoutMs: READER_TIMEOUT_MS })
    .then(r => ({ kind: 'ran' as const, exitCode: r.exitCode, stdout: r.stdout, stderr: r.stderr }))
    .catch((error: unknown) => ({
      kind: 'rejected' as const,
      message: error instanceof Error ? error.message : String(error),
      elapsedMs: Date.now() - started,
      timeoutMs: READER_TIMEOUT_MS,
    }))
  return interpret(run, reader)
}

const look = async ($: EngineInterface, isForced: boolean) => {
  const main = await mainCheckout($)
  const configs = main
    ? await Promise.all(
        ['.project-workflow.yml', '.project-workflow.local.yml'].map(name => readOr($, join(main, name), '')),
      )
    : []
  const isOptedIn = configs.some(text => /^tracker:\s*\S/m.test(text))
  const before = await read($, repo)
  if (before.main !== main || before.isOptedIn !== isOptedIn) {
    const next: Repo = { main, isOptedIn }
    await update($, repo, () => next)
  }

  const scratch = main ? join(main, 'scratch') : null
  const entries = scratch ? await $.fs.list(scratch).catch(() => []) : []
  const scanned = await Promise.all(
    entries.map(async (entry): Promise<Project | null> => {
      if (entry.kind !== 'dir' || scratch === null) return null
      const dir = join(scratch, entry.name)
      const stat = await $.fs.stat(join(dir, 'tracker.md')).catch(() => null)
      return stat ? { dir, folder: entry.name, mtimeMs: stat.mtimeMs } : null
    }),
  )
  const found = scanned.filter((p): p is Project => p !== null)
  const known = await read($, projects)
  const isSame =
    found.length === known.length &&
    found.every(p => known.some(k => k.dir === p.dir && k.mtimeMs === p.mtimeMs))
  if (!isSame) await update($, projects, () => found)

  let pick = await read($, selected)
  if (found.length > 0 && !found.some(p => p.dir === pick)) {
    const newest = [...found].sort((a, b) => b.mtimeMs - a.mtimeMs)[0]
    pick = newest ? newest.dir : null
    await update($, selected, () => pick)
  }
  if (found.length === 0) {
    if (pick !== null) await update($, selected, () => null)
    if ((await read($, boardSlot)) !== null) await update($, boardSlot, () => null)
    return
  }
  if (pick === null) return

  const sig = await signature($, pick)
  const slot = await read($, boardSlot)
  if (!isForced && slot?.dir === pick && slot.signature === sig) return
  const state = await runReader($, pick)
  const next: BoardSlot = { dir: pick, signature: state.kind === 'error' ? '' : sig, state }
  await update($, boardSlot, () => next)
}

let inFlight: Promise<void> | null = null

/** One look at a time: a poll during a run is dropped, a forced look waits for the run and then goes. */
const refresh = async ($: EngineInterface, isForced = false): Promise<void> => {
  if (inFlight && !isForced) return inFlight
  while (inFlight) await inFlight
  const run = look($, isForced)
    .catch((error: unknown) => showFailure($, error).catch(() => undefined))
    .finally(() => {
      if (inFlight === run) inFlight = null
    })
  inFlight = run
  return run
}

const current = async ($: EngineInterface): Promise<Project | null> => {
  const list = await read($, projects)
  const pick = await read($, selected)
  return list.find(p => p.dir === pick) ?? list[0] ?? null
}

/** An empty signature makes the next poll look again. */
const showFailure = async ($: EngineInterface, error: unknown) => {
  const project = await current($)
  if (!project) return
  const next: BoardSlot = { dir: project.dir, signature: '', state: failed(error) }
  await update($, boardSlot, () => next)
}

const stateOf = async ($: EngineInterface, project: Project): Promise<BoardState | null> => {
  const slot = await read($, boardSlot)
  return slot && slot.dir === project.dir ? slot.state : null
}

const openFile = async ($: EngineInterface, path: string) => {
  const isWindows = /^[A-Za-z]:/.test(path)
  if (isWindows) {
    await $.process.run(['cmd', '/c', 'start', '', path.replace(/\//g, '\\')]).catch(() => null)
    return
  }
  const uname = await $.process.run(['uname']).catch(() => null)
  const opener = uname?.stdout.trim() === 'Darwin' ? 'open' : 'xdg-open'
  await $.process.run([opener, path]).catch(() => null)
}

const isMarkdown = (path: string) => /\.md$/i.test(path)

const openBrief = async ($: EngineInterface, path: string, title: string) => {
  if (!isMarkdown(path)) return openFile($, path)
  await update($, brief, () => path)
  await $.ui.open({ id: BRIEF_PANE, title })
}

const copyLine = async ($: EngineInterface, line: string, surface: RenderSurface) => {
  const copied = await $.ui.copy({ text: line, surface }).catch(() => null)
  if (!copied?.isCopied) $.ui.toast(line)
}

const fillLine = ($: EngineInterface, line: string) => void $.prompt.fill({ text: line, mode: 'insert' })

const briefTitle = (text: string, path: string): string => {
  const found = isMarkdown(path) ? /^#\s+(.+)$/m.exec(text) : /<title>([^<]*)<\/title>/i.exec(text)
  return found?.[1]?.trim() || path.replace(/^.*[\\/]/, '')
}

const ago = (now: number, then: number): string => {
  const minutes = Math.round((now - then) / 60000)
  if (minutes < 1) return 'just now'
  if (minutes < 60) return `${minutes} min ago`
  const hours = Math.round(minutes / 60)
  return hours < 48 ? `${hours} h ago` : `${Math.round(hours / 24)} days ago`
}

const rootOf = (project: Project, state: BoardState | null) =>
  (state?.kind === 'board' && state.project.root) || project.folder

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const result = await next(e)
    await $.command.register({ name: 'pw-board', description: 'Show the project board pane' })
    await refresh($)
    $.clock.every(POLL_MS, () => void refresh($))
    return result
  })

  on('command.run', { command: 'pw-board' }, async $ => {
    await refresh($, true)
    await update($, isBandHidden, () => false)
    await $.ui.open({ id: PANE, title: TITLE })
    return { text: 'Project board opened.' }
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    await refresh($)
    return result
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button, Select, Code } = $.ui.resolve(e)
    const list = await read($, projects)
    const project = await current($)

    if (!project) {
      const { main, isOptedIn } = await read($, repo)
      if (main === null) {
        return (
          <Box flexDirection="column" gap={1}>
            <Text bold>No repo here</Text>
            <Text dimColor>Open a session inside a git repo to see its projects.</Text>
          </Box>
        )
      }
      if (!isOptedIn) {
        return (
          <Box flexDirection="column" gap={1}>
            <Text bold>Set this repo up first</Text>
            <Text dimColor>
              Commit a .project-workflow.yml at the repo root naming your ticket tracker, for example:
            </Text>
            <Code language="yaml" source={'tracker: github\ndone: owner\ngithub:\n  repo: your-org/your-repo'} />
            <Text dimColor>Jira works too: see the project-workflow README. Then open a project here.</Text>
          </Box>
        )
      }
      return (
        <Box flexDirection="column" gap={1}>
          <Box flexDirection="column">
            <Text bold>Start your first project</Text>
            <Text dimColor>
              A project groups several deliverables under one root ticket, tracked in one file.
            </Text>
          </Box>
          <Box flexDirection="column">
            <Text>Run /pw-open and describe in brief what you want to accomplish, or your problem:</Text>
            <Code source="/pw-open add offline sync to the mobile app" />
            <Text dimColor>
              {'It cuts the root ticket for you (say GH-12), creates scratch/GH-12-<short-name>/ with its tracker, and the board shows it here.'}
            </Text>
          </Box>
          <Box flexDirection="row">
            <Button
              key="start"
              label="Start a project"
              variant="primary"
              onPress={() => fillLine($, '/pw-open ')}
            />
          </Box>
          <Box flexDirection="column">
            <Text bold>Then</Text>
            <Text dimColor>1. Check where it stands with Reconcile, here or /pw-status</Text>
            <Text dimColor>2. Start each deliverable in a fresh session with its start line</Text>
            <Text dimColor>3. Ask for decisions with /pw-brief; they show under Needs you</Text>
            <Text dimColor>4. Land merged work with /pw-land, and close the project when done</Text>
          </Box>
        </Box>
      )
    }

    const picker =
      list.length > 1 ? (
        <Select
          key="project"
          value={project.dir}
          options={list.map(p => ({ value: p.dir, label: p.folder }))}
          onSelect={value => {
            void update($, selected, () => value).then(() => refresh($, true))
          }}
        />
      ) : null

    const state = await stateOf($, project)
    if (!state || state.kind !== 'board') {
      return (
        <Box flexDirection="column" gap={1}>
          {picker}
          <Text bold>{project.folder}</Text>
          {!state && <Text dimColor>Reading the tracker…</Text>}
          {state?.kind === 'old' && <Text color="warning">Old-shape tracker, so there's no board.</Text>}
          {state?.kind === 'old' && <Text dimColor>{state.reason}</Text>}
          {state?.kind === 'error' && <Text color="error">No board: {state.message}.</Text>}
          {state?.kind === 'error' && (
            <Text dimColor>The board comes from the plugin's tracker reader, bin/pw-board, run with python3.</Text>
          )}
        </Box>
      )
    }

    const { board } = state
    const now = await $.clock.now()
    const root = rootOf(project, state)
    const verified = board.verified
      ? `verified ${board.verified} (${board.verified_age_days ?? '?'} d ago)`
      : 'never verified'

    const dispatch = (key: string, line: string) => (
      <Box flexDirection="column">
        <Code source={line} />
        <Box flexDirection="row" gap={1}>
          <Button
            key={`copy-${key}`}
            label="Copy"
            variant="primary"
            onPress={press => copyLine($, line, press.surface)}
          />
          <Button key={`fill-${key}`} label="Fill" variant="secondary" onPress={() => fillLine($, line)} />
        </Box>
      </Box>
    )

    return (
      <Box flexDirection="column" gap={1}>
        {picker}
        <Box flexDirection="column">
          <Text bold>
            {state.project.title} ({root})
          </Text>
          <Text dimColor>
            Raw file · {verified} · tracker edited {ago(now, project.mtimeMs)}
          </Text>
        </Box>

        {board.decisions.length > 0 && (
          <Box flexDirection="column" borderStyle="round" borderColor="warning" paddingX={1}>
            <Text color="warning" bold>
              Needs you
            </Text>
            {board.decisions.map((d, i) => (
              <Box flexDirection="row" gap={1} alignItems="center">
                <Text color="warning">{d.text}</Text>
                {d.brief && !d.exists && <Text dimColor>{d.brief} (missing)</Text>}
                {d.brief_path && d.exists && (
                  <Button
                    key={`brief-${i}`}
                    label={isMarkdown(d.brief_path) ? 'View brief' : 'Open brief'}
                    variant="secondary"
                    onPress={() => openBrief($, d.brief_path ?? '', d.text)}
                  />
                )}
              </Box>
            ))}
          </Box>
        )}

        <Box flexDirection="column" gap={1}>
          {board.rows.length === 0 && <Text dimColor>No deliverable has started yet.</Text>}
          {board.rows.map(row => (
            <Box flexDirection="column" paddingLeft={row.kind === 'sub' ? 2 : 0}>
              <Box flexDirection="row" gap={1}>
                <Text bold>{row.id}</Text>
                <Box flexDirection="column" flexGrow={1} flexShrink={1}>
                  <Text>{row.what}</Text>
                  {row.clause !== '' && <Text dimColor>{row.clause}</Text>}
                </Box>
                <Text color={CHIP_LOOK[row.chip].color}>
                  {row.chip} {row.rollup ?? CHIP_LOOK[row.chip].word}
                </Text>
              </Box>
              {row.status === 'line' && row.line && dispatch(row.id, row.line)}
              {row.status === 'pick' && row.choice_lines.length > 0 && (
                <Select
                  key={`pick-${row.id}`}
                  label="Pick the next skill to copy its line"
                  options={row.choice_lines.map((line, i) => ({ value: line, label: row.choices[i] ?? line }))}
                  onSelect={(line, picked) => void copyLine($, line, picked.surface)}
                />
              )}
            </Box>
          ))}
        </Box>

        <Box flexDirection="column" gap={1}>
          {board.critical_path && <Text>Critical path: {board.critical_path}</Text>}
          {board.next_actions.map((action, i) => (
            <Box flexDirection="column">
              <Text>
                Next {i + 1}. {action.text}
              </Text>
              {action.line && dispatch(`next-${i + 1}`, action.line)}
            </Box>
          ))}
          <Text>
            Queue: {board.queue.count} waiting
            {board.queue.count > 0 ? ` · next: ${board.queue.handles.slice(0, 2).join(', ')}` : ''}
          </Text>
          {board.messages.unread > 0 && (
            <Text>
              Messages: {board.messages.unread} unread
              {board.messages.oldest ? `, oldest ${board.messages.oldest}` : ''}
            </Text>
          )}
        </Box>

        <Box flexDirection="column" gap={1}>
          <Box flexDirection="row" gap={1} alignItems="center">
            <Button
              key="reconcile"
              label="Reconcile"
              variant="primary"
              onPress={() => void $.prompt.submit({ text: `/pw-status ${root}` })}
            />
            <Text dimColor>Check against live tickets, PRs and worktrees. Read-only.</Text>
          </Box>
          <Box flexDirection="row" gap={1} alignItems="center">
            <Box borderStyle="single" borderColor="inactive" padding={0}>
              <Button
                key="sweep"
                label="Sweep"
                variant="secondary"
                onPress={() => void $.prompt.submit({ text: `/pw-status ${root} sweep` })}
              />
            </Box>
            <Text dimColor>Reconcile, then fix tracker drift and stale tickets. Can write.</Text>
          </Box>
        </Box>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: BRIEF_PANE }, async ($, e) => {
    const { Box, Text, Button, Markdown } = $.ui.resolve(e)
    const path = await read($, brief)
    const text = path ? await readOr($, path, '') : ''
    if (!path || text === '') {
      return (
        <Box flexDirection="column">
          <Text dimColor>{path ? `Can't read ${path}.` : 'No brief chosen.'}</Text>
        </Box>
      )
    }
    const shown = clipBrief(text)
    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>{path}</Text>
        {shown.isCut && (
          <Box flexDirection="row" gap={1} alignItems="center">
            <Text color="warning">
              Showing the first {shown.text.length.toLocaleString('en-US')} of {text.length.toLocaleString('en-US')}{' '}
              characters.
            </Text>
            <Button key="open-whole" label="Open file" variant="secondary" onPress={() => openFile($, path)} />
          </Box>
        )}
        <Markdown text={shown.text} />
      </Box>
    )
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const project = await current($)
    if (e.props.hasSurvey || !project || (await read($, isBandHidden))) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    const state = await stateOf($, project)
    const board: ReaderBoard | null = state?.kind === 'board' ? state.board : null

    return (
      <Box flexDirection="row" gap={1} alignItems="center" flexWrap="wrap">
        <Text bold>{rootOf(project, state)}</Text>
        {board &&
          board.rows
            .filter(row => row.kind === 'deliverable')
            .map(row => (
              <Text color={CHIP_LOOK[row.chip].color}>
                {row.chip}
                {row.id}
                {row.rollup ? ` ${row.rollup}` : ''}
              </Text>
            ))}
        {state?.kind === 'old' && <Text color="warning">old-shape tracker</Text>}
        {state?.kind === 'error' && <Text color="error">no board</Text>}
        {board && board.decisions.length > 0 && (
          <Text color="warning">
            · {board.decisions.length} decision{board.decisions.length > 1 ? 's' : ''}
          </Text>
        )}
        {board && board.messages.unread > 0 && <Text dimColor>· {board.messages.unread} unread</Text>}
        <Button key="board" label="Board" variant="secondary" onPress={() => void $.ui.open({ id: PANE, title: TITLE })} />
        <Button key="hide" label="Hide" variant="secondary" onPress={() => update($, isBandHidden, () => true)} />
      </Box>
    )
  })

  on('ui.render', { component: 'ToolUse' }, async ($, e, next) => {
    const input = e.props.input as { file_path?: unknown } | undefined
    const path = typeof input?.file_path === 'string' ? input.file_path : ''
    const match = BRIEF_RE.exec(path)
    if (e.props.tool !== 'Write' || !match || e.props.isRunning || e.props.isErrored) return next(e)

    const { Box, Text, Button } = $.ui.resolve(e)
    const row = await next(e)
    const title = briefTitle(await readOr($, path, ''), path)
    const isMarkdownBrief = isMarkdown(path)

    return (
      <Box flexDirection="column" borderStyle="round" borderDimColor paddingX={1}>
        {row}
        <Box flexDirection="row" gap={1} alignItems="center">
          <Box flexDirection="column" flexGrow={1} flexShrink={1}>
            <Text bold>{title}</Text>
            <Text dimColor>
              Brief for {match[1]} · briefs/{match[2]}
            </Text>
          </Box>
          <Button
            key="open-brief"
            label={isMarkdownBrief ? 'View' : 'Open'}
            variant="secondary"
            onPress={() => openBrief($, path, title)}
          />
        </Box>
      </Box>
    )
  })
}
