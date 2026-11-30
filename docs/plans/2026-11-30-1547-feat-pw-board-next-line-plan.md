---
title: pw-board Next-actions Dispatch Line - Plan
type: feat
date: 2026-11-30
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# pw-board Next-actions Dispatch Line - Plan

## Goal Capsule

- **Objective:** an orchestrating session can copy a ready dispatch line for the tracker's Next-actions item, the same way it already can for a board row.
- **Means:** extend the stdlib reader `plugins/project-workflow/bin/pw-board` to derive the line from the first backticked skill in each Next-actions item (KTD1).
- **Authority:** issue #11 and this plan's Requirements; the settled decisions below win over research preferences.
- **Execution profile:** one PR, references #11 without a closing keyword.
- **Stop conditions:** a change outside the fence (mod, popup, Queue handles) is needed; `tests/run` cannot pass without breaking an existing check's meaning.

## Product Contract

### Summary

`pw-board` derives a dispatch line for every Next-actions item that names a skill in backticks, using task id `next`. `show` prints the line under its item, `line <project> next` returns the first one, and `rows` and `json` carry each item's line.

### Problem Frame

Today only board rows get a derived line. A Next-actions item, which is what an orchestrating session acts on, gets nothing to paste, so the session hand-writes the dispatch pointer the rules doc defines.

### Key Decisions

- **Task id is the literal `next`.** (session-settled: user-directed — chosen over numbered ids like `next1`/`next2`: the bridge specifies `line <project> next`.) Governs R1, R3.
- **Only the first skill in an item counts; an item naming none gets no line.** (session-settled: user-directed — chosen over one line per skill: the bridge says so.) Governs R2.
- **Fence: the reader, `tests/pw-board.test.sh` and its fixture `tests/fixtures/pw-board/GH-12-stoep-sync/tracker.md`, the rules doc and `templates/tracker.md`.** (session-settled: user-directed — chosen over also touching the mod, the tmux popup or Queue-handle lines: those are later deliverables.)
- **Tests minimal: one check for `line … next`, one for an item with no skill.** (session-settled: user-directed — chosen over broader coverage: the owner wants no test clutter.) Governs U2.

### Requirements

**Derivation**

- R1. A Next-actions item whose text names a skill in backticks gets the line `/<skill> <project>, next — first read the tracker at <abs tracker path>`, built by the same function as a row's line. The skill token is captured with its slash, as rows already do, so the line carries one slash.
- R2. Only the first backticked skill in an item counts; an item with none gets no line.

**Outputs**

- R3. `pw-board line <project> next` prints the line of the first Next-actions item that has one and exits 0; with no such item it exits 4 with a message on stderr.
- R4. `pw-board show` prints each item's line on its own line directly under the item.
- R5. `pw-board json` carries each item's skill and line; `pw-board rows` emits one row per Next-actions item carrying its line.

**Docs**

- R6. The rules doc's Dispatch paragraph and the tracker template's Next-actions note say that an item naming its skill in backticks gets a derived line with task id `next`, first skill only. The rules doc also says how a receiving session resolves `next`: it works the first Next-actions item that names the skill it was started with, then that item's handle, row and bridge. Neither names an agent-specific tool or env var.

### Scope Boundaries

- No changes under `plugins/project-workflow/mod/`, no tmux popup, no lines for Queue handles.
- `line <project> next-2` (selecting a later item) is not built; nothing asks for it yet.

## Planning Contract

### Key Technical Decisions

- KTD1. **Reuse `skills_in` and the row line formatter.** Next-actions parsing in `load()` already captures each item; run `skills_in` on the raw item text (before `plain()` strips backticks) and format with the same `"{skill} {project}, {id} — first read the tracker at {tracker}"` shape, id `next`. Factor the formatter out of `dispatch()` so rows and items share one owner. Covers R1, R2.
- KTD2. **`json` `board.next_actions` becomes a list of objects `{text, skill, line}`** (skill and line null when none). No consumer reads this field today (the mod parses the tracker itself), so the schema id stays `pw-board/1`. Covers R5.
- KTD3. **`rows` emits Next-actions items as kind `next`, id `next-<n>`**, mirroring `decision-<n>`; status `line` or `none`. Placed after board rows and before Queue handles. The `next-<n>` ids are display-only: `line` accepts only the literal `next`. Covers R5.
- KTD4. **`show` prints the dispatch line in full, not cut to `--width`.** A cut line cannot be pasted, which defeats the feature; it is indented under its item. The existing narrow-width check excludes dispatch lines. Covers R4.
- KTD5. **`line <project> next` resolves before row lookup** and is case-insensitive like row ids. No board row can be called `next`. Covers R3.
- KTD6. **`next` resolves by skill, not by position.** Every skill-naming item keeps its line, as the issue asks, and the receiving session takes the first item naming its own skill (R6). That makes R3's "first item with a line" exactly the item a session started from that line will pick. Two items naming the same skill resolve to the first; that is accepted. Covers R3, R6.

### Risks

- KTD2 reshapes `pw-board json` under the unchanged `pw-board/1` id. No consumer in the repo reads `next_actions`, and the reader is days old; an out-of-repo script reading it as strings would break.

## Implementation Units

### U1. Reader: derive, print and return the Next-actions line

- **Goal:** R1–R5 in `pw-board`.
- **Requirements:** R1, R2, R3, R4, R5.
- **Files:** `plugins/project-workflow/bin/pw-board`.
- **Approach:** per KTD1–KTD5. Update the header usage comment for `line` (`<id>` may be `next`) and the exit-4 note.
- **Patterns:** `dispatch()` for derivation, `decisions()`/`items()` for numbered pseudo-rows, `find_row()` exit-4 handling for Queue handles.
- **Test Scenarios:** see U2.
- **Verification:** `tests/run` passes.

### U2. Tests and fixture

- **Goal:** pin R3 and R2 with exactly two new checks.
- **Requirements:** R2, R3.
- **Files:** `tests/pw-board.test.sh`, `tests/fixtures/pw-board/GH-12-stoep-sync/tracker.md`.
- **Approach:** give fixture Next action 1 a backticked skill mid-item, not at its end (for example `**D3 — run the plan** with `/ce-work` once CI is green`), so the existing "D3 — run the plan" and "D3 ends with its skill" glance checks still pass; leave item 2 without one. Exclude dispatch lines from the `--width 80` max-width check (KTD4).
- **Test Scenarios:**
  - `line <fx> next` prints `/ce-work GH-12-stoep-sync, next — first read the tracker at <fx tracker>`.
  - In `json`, fixture Next action 2 (no skill) has a null line.
- **Verification:** `tests/run` passes.

### U3. Rules doc and template

- **Goal:** R6.
- **Files:** `plugins/project-workflow/docs/project-workflow.md` (Dispatch and threads paragraph), `plugins/project-workflow/templates/tracker.md` (Next-actions note).
- **Approach:** one sentence each; keep the template note's line shape so the reader's raw-template checks still pass.
- **Verification:** `tests/run` (structure test enforces no agent-specific names).

## Verification Contract

| Gate | Command | Proves |
|---|---|---|
| All tests | `tests/run` | reader behavior, raw templates still parse, structure and denylist rules |

## Definition of Done

- R1–R6 hold; `tests/run` passes; only fenced files changed besides this plan; no abandoned-attempt code left in the diff.
