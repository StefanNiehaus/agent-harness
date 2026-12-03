---
title: Board mod polish and /pw-open root cut - Plan
type: feat
date: 2026-12-03
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Board mod polish and /pw-open root cut - Plan

## Goal Capsule

- Objective: someone starting a project-workflow project can do it from a one-line description (the root ticket is cut for them, also in a GitHub issues repo shared by several code repos), and the board mod in the Claude app never hides a problem from them: a long brief says it was cut, a failed refresh says it failed, and "Start a project" never wipes a half-typed prompt.
- Means: cherry-pick PR #3 (NicoN13) onto today's `main` (KTD1), then three small fixes in `plugins/project-workflow/mod/hooks/` (KTD3–KTD5).
- Authority: the settled decisions below, then the repo `CLAUDE.md`, then this plan.
- Stop conditions: a cherry-pick conflict that cannot keep PR #3's behaviour on today's `main`; any change that would touch `bin/pw-board`'s JSON shape or issue #16 (one project per repo).
- Execution profile: one PR, issue #20 (D8 of GH-4), branch `feat/gh-20-board-mod-polish`, `Refs #20`, credits PR #3 and NicoN13. Not merged by the implementer.

## Product Contract

### Summary

Fold the closed PR #3 into the tree with its author kept, adapt its board empty-state text to the D5 mod (a thin view over `pw-board json`), and fix three D5 follow-ups in the mod.

### Problem Frame

PR #3 was written before PR #14 rebuilt the mod, so its `register.tsx` hunk targets code that moved. The D5 review left three rough edges in the mod: briefs over 90,000 characters are cut with no sign; an unexpected throw inside the board refresh is swallowed and the pane stays on "Reading the tracker…"; the empty state's "Start a project" button replaces whatever the user had typed, unlike Fill.

### Requirements

- R1. `fae8744` then `ef2ba9d` land on the branch as cherry-picks with NicoN13 as author, conflicts resolved against today's `main`.
- R2. `/pw-open` keeps PR #3's behaviour: no argument asks for a one-line description; it drafts a `bug` or `task` root ticket and cuts it only after every check passes; a failure after the cut reports the key and the rerun line `/pw-open <ROOT>`; `/pw-open <root key>` still uses an existing ticket.
- R3. Optional `github.labels` config: `cut` adds each label, the many-ticket `read-ticket` list filters by them (PR #3 wording).
- R4. `skills/pw-open/SKILL.md` stays portable: no agent-specific tool, hook or env var (`tests/structure.test.sh`).
- R5. The mod's empty state shows the new `/pw-open` prompt (describe what you want; it cuts the root ticket).
- R6. A markdown brief longer than the cut limit shows a visible notice that it was cut, with a button that opens the whole file in the default app.
- R7. An unexpected error during a board refresh shows as the existing error state for the selected project, not a permanent "Reading the tracker…".
- R8. "Start a project" inserts `/pw-open ` at the cursor the way Fill does, keeping a half-typed draft.

### Scope Boundaries

- In: `skills/pw-open/`, files PR #3 touched (`README.md`, `docs/adding-a-tracker.md`, `docs/project-workflow.md`, `docs/config.md`, `trackers/github.md`, `skills/pw-status/SKILL.md`, `mod/hooks/register.tsx`), the mod and its tests, `mod/README.md`.
- Out: `bin/pw-board` and its JSON shape; issue #16 (one project per repo); a mod type-check in `tests/run`; any live `/pw-open` run that creates a real issue (that test-plan item stays for the owner).

### Sources

- PR #3 (closed, NicoN13), branch `origin/feat/pw-open-cuts-root-ticket`.
- D5 plan `docs/plans/2026-12-03-1400-feat-pw-board-app-view-plan.md`; mod API `claude-code.d.ts` (plugin-authoring skill): `prompt.fill` modes `replace | append | insert` (default `replace`); `Markdown` draws at most 100,000 characters per drawing.

## Planning Contract

### Key Technical Decisions

- KTD1. Fold PR #3 by plain `git cherry-pick fae8744 ef2ba9d` (session-settled: user-directed — chosen over reimplementing PR #3 or merging it as its own PR: credit Nico and keep his reviewed wording). Resolve conflicts by keeping today's `main` structure and re-applying PR #3's wording on top; `--continue` keeps the author.
- KTD2. Keep PR #3's `/pw-open` flow unchanged (session-settled: user-directed — chosen over changing the flow: already agreed in PR #3). Only adapt text that moved.
- KTD3. Brief cut: a pure helper `clipBrief(text, limit)` returning `{ text, isCut }`, in a small testable `.ts` module (for example `hooks/brief.ts`), used by the brief pane. When `isCut`, draw a warning line above the markdown ("Showing the first 90,000 of N characters.") and an "Open file" button that calls the existing `openFile`. Keep the limit at 90,000 (under the 100,000-per-drawing budget, leaving room for the notice).
- KTD4. Refresh error: in `refresh()`, replace `.catch(() => undefined)` with a handler that writes a `boardSlot` for the project the pane shows (the one `current()` resolves: the selected one, else the first listed; none when no project exists) with `{ kind: 'error', message }` and an empty signature (so the next poll retries, as reader errors already do). Build the state through a pure helper beside `interpret` in `hooks/reader.ts` (for example `failed(error: unknown): BoardState`, message like "the board refresh failed: <message>"). The pane and band already draw `kind: 'error'`; no new atom, no new UI branch. The handler itself must not throw (guard its own reads/writes).
- KTD5. "Start a project" calls `$.prompt.fill({ text: '/pw-open ', mode: 'insert' })`, the same call `fillLine` makes; reuse `fillLine`.
- KTD6. Tests minimal (session-settled: user-directed — chosen over broad suites or a type-check step: owner's minimal-tests decision): one `claude plugin test` check for `clipBrief` (cut and not cut in one test, or one test for the cut case) and one for the refresh-failure helper. The fill mode and the empty-state text are not checkable without loading the mod; verify by reading.
- KTD7. The mod stays a thin view over `pw-board json` (session-settled: user-approved — chosen over a TS tracker parser: single parser). Nothing here parses the tracker.

### Assumptions

- Conflicts are expected in `README.md` (skills table and day-to-day guide changed on `main`), `docs/config.md`, `docs/project-workflow.md`, and certainly `mod/hooks/register.tsx` (rewritten in PR #14). `skills/pw-open/SKILL.md`, `skills/pw-status/SKILL.md`, `trackers/github.md`, `docs/adding-a-tracker.md` are unchanged on `main` since PR #3's base and should apply cleanly.
- If the D5 empty state's wording differs from PR #3's base, take PR #3's new prompt text and keep D5's surrounding layout.

### Sequencing

U1 then U2 (cherry-picks, separate commits authored by NicoN13), then U3–U5 in one or more commits of our own, then U6 docs.

## Implementation Units

### U1. Cherry-pick the shared-tracker-repo commit

- Goal: land `fae8744` (R3).
- Files: `plugins/project-workflow/docs/config.md`, `plugins/project-workflow/trackers/github.md`.
- Approach: `git cherry-pick fae8744`; on conflict in `docs/config.md`, keep `main`'s lines and add PR #3's `labels:` example line and the shared-repo paragraph.
- Test scenarios: none new; `tests/run` stays green (denylist: the `repo:octo-repo` / `repo:my-service` examples are generic).
- Verification: `git log -1 --format=%an` is NicoN13.

### U2. Cherry-pick the /pw-open root-cut commit

- Goal: land `ef2ba9d` (R2, R4, R5).
- Files: `plugins/project-workflow/README.md`, `docs/adding-a-tracker.md`, `docs/project-workflow.md`, `mod/hooks/register.tsx`, `skills/pw-open/SKILL.md`, `skills/pw-status/SKILL.md`.
- Approach: `git cherry-pick ef2ba9d`. For `register.tsx`, resolve onto today's empty-state block (the `isOptedIn` branch's "Start your first project" box): replace the "For example, for GitHub issue 12" text, code sample and dim line with PR #3's three lines. For `README.md` and `project-workflow.md`, keep `main`'s current rows/lines and swap only the `/pw-open` row/line and day-to-day step 1 for PR #3's.
- Test scenarios: `tests/structure.test.sh` passes on `skills/pw-open/SKILL.md` (portable frontmatter and body).
- Verification: author NicoN13; reading `SKILL.md` shows the no-argument question, validate-before-cut, cut-after-checks, and the rerun line.

### U3. Visible brief cut

- Goal: R6.
- Files: new `plugins/project-workflow/mod/hooks/brief.ts` (or similar), new `plugins/project-workflow/mod/hooks/brief.test.ts`, `mod/hooks/register.tsx` (brief pane).
- Approach: KTD3. The brief pane imports `Button`, shows the notice with `color="warning"` and an "Open file" button (`onPress={() => openFile($, path)}`) when `isCut`.
- Test scenarios: a text longer than the limit comes back cut to the limit with `isCut: true`; a short text comes back whole with `isCut: false`.
- Verification: `claude plugin test plugins/project-workflow/mod`.

### U4. Refresh errors show

- Goal: R7.
- Files: `mod/hooks/reader.ts`, `mod/hooks/reader.test.ts`, `mod/hooks/register.tsx` (`refresh`).
- Approach: KTD4.
- Test scenarios: the failure helper turns a thrown `Error('boom')` into `{ kind: 'error' }` whose message contains `boom` (and a non-Error value into a string message).
- Verification: `claude plugin test plugins/project-workflow/mod`; reading `refresh()` shows no swallowed rejection.

### U5. Start a project inserts

- Goal: R8.
- Files: `mod/hooks/register.tsx`.
- Approach: KTD5.
- Test scenarios: none (not checkable without loading the mod); verify by reading.

### U6. Docs

- Goal: the mod README matches (brief cut notice and Open file; a failed refresh shows as an error; Start a project inserts).
- Files: `plugins/project-workflow/mod/README.md`.
- Test scenarios: none.

## Verification Contract

- `bash tests/run` from the worktree root before every commit (structure, denylist, install, reader, popup tests).
- `claude plugin test plugins/project-workflow/mod` when the `claude` CLI supports it (runs `hooks/*.test.ts`).
- Optional, not in `tests/run`: the scratch-folder `tsc --noEmit` described in `mod/README.md` to catch a misused mod API.
- No live `/pw-open`.

## Definition of Done

- R1–R8 met; both cherry-picks authored by NicoN13; our commits end with the Co-Authored-By trailer.
- `tests/run` and `claude plugin test` pass.
- No personal or employer values in tracked files; no change to `bin/pw-board`.
- No abandoned-attempt code left in the diff.
