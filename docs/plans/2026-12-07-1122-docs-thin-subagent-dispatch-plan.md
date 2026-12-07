---
title: Thin subagent dispatch - Plan
type: docs
date: 2026-12-07
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Thin subagent dispatch - Plan

## Goal Capsule

- Objective: an agent orchestrating a project hands a subagent one short line, and the subagent still has the decisions that bind its work, the checks already failing on the base, and the shape of its reply.
- Means: three wording edits in `plugins/project-workflow` (KTD1).
- Authority: the settled decision below (KTD2), then the repo `CLAUDE.md`, then this plan.
- Stop conditions: any edit outside the two files in U1 and U2; a `tests/run` failure the wording causes that cannot be fixed without changing the wording's meaning.
- Execution profile: one PR for issue #28, branch `feat/gh-28-thin-subagent-dispatch`, body `Refs #28` with no closing keyword. The implementer opens the PR and does not merge it.

## Product Contract

### Summary

The rules doc says what a subagent on project work is handed, what it reads, and how it replies. The tracker template's bridge bullet gains the two clauses that make the short line sufficient.

### Problem Frame

The rules doc already asks for a thin dispatch pointer, yet orchestrating agents write 20 to 40 lines into each subagent prompt, restating facts the tracker and bridge hold. Nothing told them where the per-stage facts (binding decisions, reply shape, failures already on the base) live instead, so they kept copying them.

### Requirements

- R1. The rules doc's "Dispatch and threads" section states that a subagent gets the dispatch line unchanged, what it reads from there, the default reply, the one optional `Return:` line, and where a base-branch failure is recorded.
- R2. The rules doc's "Closing a design conversation" paragraph states the fields of a `archive/decisions.md` entry: the decision, who settled it, what it rejected and why.
- R3. The tracker template's `Dispatch bridge` bullet names the binding decisions entries and any check already failing on the base.
- R4. The rules doc and template stay portable: no agent-specific tool, hook or environment variable is named.

### Scope Boundaries

- No change to `plugins/project-workflow/bin/pw-board`, any skill, any test, or the template's `Shape:` version. The reader does not read the bridge bullet.
- The project owner's own global instructions live outside this repo and are not edited.
- Considered and not built: a test pinning the new wording. It would assert prose, not behaviour (KTD2).

## Planning Contract

### Key Technical Decisions

- KTD1. **Apply the agreed wording as written.** The three texts under "Wording" below are the outcome of a design comparison made for issue #28 and are copied, not rephrased. Checked against the repo: the new `Subagents:` text fits the section's existing "≤2-line pointer" rule (line plus one `Return:` line), and names nothing `tests/structure.test.sh` bans.
- KTD2. **No new test.** (session-settled: user-directed — chosen over broad test additions: one check per new behaviour, no clutter.) A wording change adds no behaviour to check.

### Wording

Subagents sentence (replaces the current `**Subagents:**` sentence, through the end of its paragraph):

> **Subagents:** a subagent started mid-session gets the same line and nothing else; a stage with no skill (a CI watch) is named in plain words in the skill's place. It reads the tracker header, this doc, its row and its detail, then the `archive/decisions.md` entries its bridge names. Before the first dispatch the bridge names what every stage needs: the decisions entries that bind the work (named, never copied) and any check already failing on the base branch (its name and the date seen; removed when its fix merges). Unless told otherwise a subagent replies in under about 150 words: what it produced (a path or URL), pass or fail with the failing names, and what it could not settle. Anything longer, or anything another subagent must read, goes in a file and the reply is its path. A dispatch that needs a different reply adds one `Return:` line, the only thing the line ever takes. Anything else you want to add belongs in the bridge or `archive/decisions.md`: write it there first. A failure a subagent finds on the base branch goes in its reply, and the session that dispatched it adds it to the bridge.

Closing a design conversation ("the decision goes to `archive/decisions.md`" becomes):

> the decision goes to `archive/decisions.md` (one entry: the decision, who settled it, what it rejected and why)

Template `Dispatch bridge` bullet:

```
- **Dispatch bridge:** pre-work → `docs/plans/<file>` (this dir; the branch copy from `/ce-work` until merge) ·
  repo <repo> · base `<origin/dev>` · fence: <in scope / adjacent work out> · decisions → `archive/decisions.md`
  (<the entries that bind this work, by date and title>) · failing on base: <check, date seen; omit when none>.
```

## Implementation Units

### U1. Rules doc wording

- **Goal:** the rules doc carries the subagent rule and the decisions-entry fields.
- **Requirements:** R1, R2, R4.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/docs/project-workflow.md`.
- **Approach:** replace the `**Subagents:**` sentence and extend the "Closing a design conversation" clause with the texts under "Wording" (KTD1). Wrap lines to the file's existing width.
- **Test scenarios:** Test expectation: none -- prose only (KTD2).
- **Verification:** the two passages read as under "Wording"; the rest of the file is unchanged.

### U2. Tracker template bridge bullet

- **Goal:** a new project's bridge has a place for the binding decisions and base-branch failures.
- **Requirements:** R3, R4.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/templates/tracker.md`.
- **Approach:** replace the D1 `Dispatch bridge` bullet with the text under "Wording" (KTD1). The `Shape:` line stays `project-workflow/v1`.
- **Test scenarios:** Test expectation: none -- the reader does not parse this bullet (KTD2).
- **Verification:** the bullet reads as under "Wording"; the `Journal` bullet after it is unchanged.

## Verification Contract

- `tests/run` passes from the worktree, including `tests/structure.test.sh` (portability, R4) and `tests/pw-board.test.sh` (the reader still parses the template).

## Definition of Done

- U1 and U2 are committed on `feat/gh-28-thin-subagent-dispatch` and the diff touches only their two files and this plan.
- `tests/run` passes.
- A PR referencing #28 is open and its CI is green.
