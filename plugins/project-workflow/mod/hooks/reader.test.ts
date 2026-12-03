import { expect, test } from 'claude-code/testing'

import { failed, interpret, readerPath } from './reader'

const READER = '/clone/plugins/project-workflow/bin/pw-board'

const PROJECT = {
  folder: 'GH-12-sync',
  root: 'GH-12',
  title: 'Sync',
  tracker: '/repo/scratch/GH-12-sync/tracker.md',
  decomposition: '/repo/scratch/GH-12-sync/decomposition.md',
  tracker_mtime: '2026-11-26T10:00:00',
}

const BOARD = {
  verified: null,
  verified_age_days: null,
  critical_path: null,
  rows: [],
  next_actions: [],
  queue: { count: 0, handles: [] },
  decisions: [],
  messages: { unread: 0, oldest: null },
}

const ran = (exitCode: number, stdout: string, stderr = '') =>
  ({ kind: 'ran', exitCode, stdout, stderr }) as const

test('the reader sits beside the mod folder, in the plugin bin', async () => {
  expect(readerPath('/clone/plugins/project-workflow/mod')).toBe('/clone/plugins/project-workflow/mod/../bin/pw-board')
})

test('python3 that cannot start names python3', async () => {
  const state = interpret({ kind: 'rejected', message: 'spawn python3 ENOENT', elapsedMs: 5, timeoutMs: 10000 }, READER)
  expect(state.kind).toBe('error')
  expect(state.kind === 'error' && state.message).toContain('python3')
})

test('a run killed at its timeout says so and does not blame python3', async () => {
  const state = interpret({ kind: 'rejected', message: 'process killed', elapsedMs: 10003, timeoutMs: 10000 }, READER)
  expect(state.kind).toBe('error')
  const message = state.kind === 'error' ? state.message : ''
  expect(message).toContain('timed out')
  expect(message).not.toContain('python3')
})

test('a missing reader names its path', async () => {
  const state = interpret({ kind: 'missing' }, READER)
  expect(state.kind === 'error' && state.message).toBe(`reader not found at ${READER}`)
})

test('exit 0 with pw-board/1 JSON is a board', async () => {
  const json = JSON.stringify({ schema: 'pw-board/1', project: PROJECT, raw: true, board: BOARD })
  const state = interpret(ran(0, json), READER)
  expect(state.kind).toBe('board')
  expect(state.kind === 'board' && state.project.root).toBe('GH-12')
})

test('exit 0 with another schema or broken JSON is an error', async () => {
  const other = JSON.stringify({ schema: 'pw-board/2', project: PROJECT, board: BOARD })
  expect(interpret(ran(0, other), READER).kind).toBe('error')
  expect(interpret(ran(0, '{"schema": "pw-board/1",'), READER).kind).toBe('error')
})

test('exit 1 with a reason is an old-shape tracker', async () => {
  const json = JSON.stringify({ schema: 'pw-board/1', project: PROJECT, board: null, reason: 'old-shape tracker' })
  expect(interpret(ran(1, json), READER)).toEqual({ kind: 'old', reason: 'old-shape tracker' })
})

test('any other exit carries the reader stderr', async () => {
  const state = interpret(ran(2, '', 'no project matches GH-77'), READER)
  expect(state.kind).toBe('error')
  expect(state.kind === 'error' && state.message).toContain('no project matches GH-77')
})

test('a refresh that throws becomes an error that carries the message', async () => {
  const state = failed(new Error('boom'))
  expect(state.kind).toBe('error')
  expect(state.kind === 'error' && state.message).toContain('boom')
})
