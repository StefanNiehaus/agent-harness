---
title: pw-board Reader Test Gaps - Plan
type: test
date: 2026-12-03
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# pw-board Reader Test Gaps - Plan

## Goal Capsule

- **Objective:** a change to the `pw-board` reader that breaks a tracker-path argument, a decision without a brief, the old-shape pointer, or bad-argument handling fails `tests/run` instead of reaching a user.
- **Means:** add one check per uncovered path to `tests/pw-board.test.sh`, reusing the existing fixtures (KTD1, KTD2).
- **Authority:** issue #15 and this plan's Requirements; the session-settled decisions below win over research preferences.
- **Execution profile:** one PR, body `Refs #15`, no closing keyword.
- **Stop conditions:** a check exposes a reader bug whose fix would change the `pw-board/1` JSON shape; a needed change falls outside the fence.

## Product Contract

### Summary

Add checks to `tests/pw-board.test.sh` for four reader paths the PR #8 review left untested. The reader already behaves correctly on all four (probed before planning), so this is a test-only change unless a check fails.

### Problem Frame

Since D5 the app mod renders `pw-board json` and the tmux popup will consume `rows` and `line`, so the reader is the one parser every surface depends on. Four of its paths have no test, so a regression there would surface only when a user hits it.

### Key Decisions

- **Tests stay minimal: one check per uncovered path, kept only if it guards a real failure.** (session-settled: user-directed — chosen over exhaustive case matrices per path: the owner asked for no test clutter.) Governs R1–R4.
- **The reader never writes and the `pw-board/1` JSON shape does not change.** (session-settled: user-directed — chosen over extending the JSON for tests: the mod renders `pw-board json` and has no parser of its own.) Governs R5.
- **Fence: `tests/pw-board.test.sh`, fixtures under `tests/fixtures/pw-board/`, and `bin/pw-board` only for a bug a check exposes; no mod or popup work.** (session-settled: user-directed — chosen over touching the mod or popup: those are other deliverables.) Governs R5.

### Requirements

- R1. Passing a `tracker.md` file path as `<project>` resolves to its folder: `line <tracker.md> D3` prints the same line as the folder argument.
- R2. An open decision with no brief pointer shows in the glance with no `→` pointer and no `(missing)` marker.
- R3. `show` and `rows` on an old-shape tracker exit 1, print nothing on stdout, and print the `/pw-land <folder> close` pointer on stderr.
- R4. Bad CLI arguments exit 2 with a message on stderr and no Python traceback: an unknown command, `--width` with no value, and `--width` with a non-number.
- R5. Any reader fix stays inside `bin/pw-board` and leaves the JSON shape unchanged.

### Scope Boundaries

- No new subcommands, flags, or JSON fields.
- Not covered, considered and not built: every arity error per subcommand (`show a b`, `line x`, `projects extra`). They share one `limits` check with the unknown-command case, so one case guards the branch; add more only if that check is ever split.
- Not covered: `rows` and `json` output for the no-brief decision. Both read the same `brief_path` value the glance branches on; the glance is where a `None` would leak visibly.

## Planning Contract

### Key Technical Decisions

- KTD1. **Add the no-brief decision to the existing `GH-12-stoep-sync` fixture** rather than a new fixture or a `sed` mutation of a temp copy. One appended bullet after the struck decision keeps the existing decision indexes 0 and 1 stable; the only existing expectation that moves is the open-decision count (2 → 3). Fixture text must pass the denylist.
- KTD2. **Old-shape and bad-argument checks reuse the existing `old-shape` fixture and the `$fx` fixture**; no new fixture folders. Each old-shape subcommand folds exit code, empty stdout and the stderr pointer into one `check`, so a run prints one line per path.
- KTD3. **The traceback guard greps stderr for `Traceback`**, the marker Python prints for any uncaught exception, so it catches a crash regardless of which exception it is.

### Assumptions

- The pre-plan probe holds: all four paths behave as R1–R4 state on `origin/main`, so no reader change is expected. If a check fails, the fix goes in `bin/pw-board` under R5.

## Implementation Units

### U1. Checks for the four uncovered reader paths

- **Goal:** pin R1–R4 in `tests/pw-board.test.sh`.
- **Requirements:** R1–R5; KTD1–KTD3.
- **Dependencies:** none.
- **Files:**
  - `tests/pw-board.test.sh` (modify)
  - `tests/fixtures/pw-board/GH-12-stoep-sync/tracker.md` (modify: one open decision with no brief pointer)
  - `plugins/project-workflow/bin/pw-board` (only if a check exposes a bug)
- **Approach:**
  1. Under "dispatch lines", add the tracker-path check next to the existing folder-argument D3 check, comparing against `line_for /ce-work D3`.
  2. Append an open decision with no `→ briefs/…` pointer to the fixture's Open decisions, after the struck line. Update the "open decisions skip the struck one" count to 3.
  3. Under "show", assert the glance's line for that decision ends with its text and carries no `→`.
  4. Under "old shape", loop over `show` and `rows` on `$old`, one check each.
  5. Add a short "bad arguments" block with the three R4 cases, one check each.
- **Patterns to follow:** the existing `check`/`has`/`lacks` helpers; the `2>&1 >/dev/null` stderr capture used by the old-shape `line` check; the `for id in …` loop style.
- **Test scenarios:**
  - `line "$tracker" D3` (the `tracker.md` file path) prints `line_for /ce-work D3` and exits 0.
  - `show "$fx" --width 100` lists the no-brief decision with no `→` and no `(missing)` on its line.
  - `show "$old"` exits 1, prints nothing on stdout, and stderr contains `/pw-land old-shape close`.
  - `rows "$old"` exits 1, prints nothing on stdout, and stderr contains `/pw-land old-shape close`.
  - `bogus` exits 2, stderr is non-empty, and stderr has no `Traceback`.
  - `show "$fx" --width` exits 2 with `--width needs a value` and no `Traceback`.
  - `show "$fx" --width abc` exits 2 with `--width takes a positive number` and no `Traceback`.
  - Existing checks still pass after the fixture edit, with the decision count now 3.
- **Verification:** `tests/run` passes; temporarily breaking each guarded path (for example, dropping the `tracker.md` branch in `resolve`) turns its check red.

## Verification Contract

| Gate | Command | Proves |
|---|---|---|
| Reader tests | `bash tests/pw-board.test.sh` | R1–R4 checks pass alongside the existing ones |
| Full suite | `tests/run` | structure, denylist and every other test still pass (required before each commit by the repo CLAUDE.md) |

## Definition of Done

- U1's checks are in `tests/pw-board.test.sh` and pass.
- `tests/run` passes with the fixture edit; no personal or employer values added.
- `bin/pw-board` is unchanged unless a check exposed a bug, and the JSON shape is unchanged either way.
- No leftover debugging edits or abandoned fixture copies in the diff.
