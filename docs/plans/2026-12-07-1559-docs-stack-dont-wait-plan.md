---
title: Stack on an open PR - Plan
type: docs
date: 2026-12-07
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# Stack on an open PR - Plan

## Goal Capsule

- Objective: an agent running a project starts the next piece of work on an open PR's branch straight away, and every agent involved knows who starts a layer, who watches CI, who restacks after a rewrite or a merge, and where the stack is recorded.
- Means: four wording edits in `plugins/project-workflow` (KTD1).
- Authority: the settled decisions below (KTD2 to KTD6), then the repo `CLAUDE.md`, then this plan.
- Stop conditions: any edit outside the four files in U1 and U2; a `tests/run` failure the wording causes that cannot be fixed without changing the wording's meaning.
- Execution profile: one PR for issue #30, branch `feat/gh-30-stack-dont-wait`, body `Refs #30` with no closing keyword. The implementer opens the PR and does not merge it.

## Product Contract

### Summary

The rules doc gains a `Stacking.` paragraph in "Dispatch and threads". The tracker template's bridge bullet, `/pw-land` step 7 and the `/pw-status` reconcile step each gain one clause so a stack in flight is recorded, landed and checked the same way everywhere.

### Problem Frame

Under heavy automation the next deliverable should start on the open PR instead of waiting for CI, review or merge. The rules doc says nothing about it, so each session improvised: who starts the next layer, what a running CI watch does when the lower branch is force-pushed, how the upper branch is restacked, and how the tracker reads meanwhile. One improvised run had to stop a watch by hand before a rename could be pushed.

### Requirements

- R1. The rules doc states when a layer may start, who dispatches it, who owns watches, merges and restacks, where the stack is recorded, how a CI watch behaves, how a rewrite and a merge of a lower PR are handled, and that a stack may be any depth.
- R2. The rules read correctly for three or more layers: a restack of one layer is a rewrite for the layer above it, and restacks run bottom-up from the layer directly above the change.
- R3. Anything with its own PR and bridge may stack: deliverables, sub-deliverables and ladder steps.
- R4. The tracker template's bridge bullet shows how a stacked base is written.
- R5. `/pw-land` restacks and repoints any task stacked on the branch it is about to remove.
- R6. `/pw-status` flags a bridge whose base branch no longer exists on the remote.
- R7. The rules doc, skills and template stay portable: no agent-specific tool, hook, environment variable or host stacking extension is named.

### Scope Boundaries

- No change to `plugins/project-workflow/bin/pw-board`, any test, the template's `Shape:` version or any tracker op sheet. The reader does not parse bridge text.
- The project owner's own global instructions live outside this repo and are not edited.
- Considered and not built: a test pinning the new wording. It would assert prose, not behaviour (KTD6).
- Considered and not built: a depth cap. The owner removed it (KTD5).

## Planning Contract

### Key Technical Decisions

- KTD1. **Apply the agreed wording, amended for depth.** The texts under "Wording" come from a design comparison made for issue #30. Three sentences of the rules-doc paragraph differ from that comparison's text, all for R2: the rewrite sentence names "the layer directly above" and adds the cascade, the merge sentence speaks of "the lowest PR" and adds "the layers above restack in turn", and the closing sentence replaces the two-layer cap. The `/pw-land` clause also differs: the comparison's text told land to repoint the upper PR, which contradicts the rules doc's repoint-before-merge order and the skill's own rule that land touches only the task's surfaces, so it is reworded as a catch for a missed restack and the surfaces rule names the exception (R5).
- KTD2. **The orchestrating session dispatches each layer as its own thread and owns watches, merges and restacks.** (session-settled: user-approved — chosen over one session carrying the whole stack: its context grows with every layer and the restack anchor is lost with the session.)
- KTD3. **The upper bridge's `base` field is the only record of the stack.** (session-settled: user-approved — chosen over a stack column or table in the tracker: a second home for one fact, and a `Shape:` bump.)
- KTD4. **A layer starts on an open, unbuilt PR; a CI watch is read-only and bound to one commit.** (session-settled: user-approved — chosen over stacking only on a green lower PR: it brings the waiting back.)
- KTD5. **No cap on depth; restacks run bottom-up, one per layer above a rewrite.** (session-settled: user-directed — chosen over a two-layer cap: the owner's own work ran four deep.)
- KTD6. **No new test, and no host stacking extension named.** (session-settled: user-directed — chosen over a test per wording change: one check per new behaviour, no clutter.) `tests/structure.test.sh` already guards portability.

### Wording

Rules doc, "Dispatch and threads", a new paragraph directly after the `**Subagents:**` paragraph:

> **Stacking.** The next deliverable, sub-deliverable or ladder step with its own PR starts on an open PR's branch as soon as that PR exists; it does not wait for checks, review or merge. The orchestrating session dispatches each layer as its own thread and owns the watches, the merges and the restack after each merge; a layer's thread stops at an open PR. Each upper bridge records ``base `<lower branch>` @ `<sha>` ``, the commit of the layer directly below that its branch sits on: the only record of the stack and the anchor of every restack. A lower row never names a layer above it. A CI watch is read-only and bound to one commit: it replies green, red with the failing names, or superseded when the branch head has moved, and whoever pushes starts the next one. A branch with a layer above it takes new commits, not rewritten history; when a rewrite cannot be avoided, the layer directly above restacks with `git rebase --onto <new lower head> <recorded sha>`, pushes with `--force-with-lease` and rewrites the sha in its bridge. That push rewrites the restacked layer, so the layer above it restacks the same way, and so on to the top. A live thread on a layer is told by a Message and restacks itself between stages; otherwise the orchestrating session does it. PRs merge bottom-up. To merge the lowest PR: point the PR directly above it at the lowest's base, merge, then restack that layer onto that base from its recorded sha and set its bridge `base` to it; the layers above restack in turn. A stack may be any depth: restacks run bottom-up from the layer directly above the change, and each layer adds one restack per rewrite below it.

Template `Dispatch bridge` bullet, after ``base `<origin/dev>` ``:

> (stacked on an open PR: ``base `<lower branch>` @ `<sha>` ``, the lower commit this branch sits on, rewritten on every restack)

`/pw-land` Land step 7, at the start of the step's text:

> If another row's bridge still names this branch as its base, the restack the rules doc asks for at the merge was missed: restack that row onto this task's base from its recorded sha, point its PR at that base and set its bridge `base` to it, then restack any row stacked above it in turn.

`/pw-land` Land mode, appended to the closing sentence "Land touches only the task's own surfaces: …":

> The one exception is step 7's restack of a row stacked on the landed branch.

`/pw-status` step 3 "Reconcile reality", appended:

> An in-flight row whose bridge `base` names a branch that no longer exists on the remote → flag it: the row needs a restack.

## Implementation Units

### U1. Rules doc and template wording

- **Goal:** the rules doc carries the stacking rule and a new tracker shows where a stacked base is written.
- **Requirements:** R1, R2, R3, R4, R7.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/docs/project-workflow.md`, `plugins/project-workflow/templates/tracker.md`.
- **Approach:** insert the `Stacking.` paragraph and the template clause from "Wording" (KTD1 to KTD5). Wrap lines to each file's existing width. The template's `Shape:` line stays `project-workflow/v1`.
- **Test scenarios:** Test expectation: none -- prose only; the reader does not parse the bridge bullet (KTD6).
- **Verification:** both passages read as under "Wording"; nothing else in either file changes.

### U2. Skill wording

- **Goal:** landing and status checks know about stacks.
- **Requirements:** R5, R6, R7.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/skills/pw-land/SKILL.md`, `plugins/project-workflow/skills/pw-status/SKILL.md`.
- **Approach:** add the three texts from "Wording" (KTD1, KTD3). The `/pw-land` clause is a catch for a missed restack, because land runs after the merge and the rules doc repoints the upper PR before it. Frontmatter and every other step stay as they are.
- **Test scenarios:** Test expectation: none -- skill prose only (KTD6).
- **Verification:** the three texts read as under "Wording"; `tests/structure.test.sh` still accepts both skills.

## Verification Contract

- `tests/run` passes from the worktree, including `tests/structure.test.sh` (portability, R7) and `tests/pw-board.test.sh` (the reader still parses the template).

## Definition of Done

- U1 and U2 are committed on `feat/gh-30-stack-dont-wait` and the diff touches only their four files and this plan.
- `tests/run` passes.
- A PR referencing #30 is open and its CI is green.
