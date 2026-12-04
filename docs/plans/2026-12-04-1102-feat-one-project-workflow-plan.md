---
title: One project-workflow for all sessions - Plan
type: feat
date: 2026-12-04
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# One project-workflow for all sessions - Plan

## Goal Capsule

- **Objective:** A session or subagent started in a repo that runs projects with this plugin learns where the rules and the live trackers are without anyone naming them, and the rules doc carries the two working rules other sessions already rely on, so work sessions can switch to this plugin without losing rules.
- **Means:** an optional pointer extra plus rules-doc, skill and reader edits (KTD1, KTD2).
- **Authority:** this plan, then the design in the project's bake-off note (`scratch/GH-4-pw-board-cli/docs/2026-12-04-d9-bakeoff.md`, main checkout, gitignored), then the repo `CLAUDE.md` rules.
- **Execution profile:** one PR on `feat/gh-23-one-project-workflow`; body says `Refs #23`, no closing keyword.
- **Stop conditions:** a change that would need a hook or agent-specific name in a skill body, the rules doc or a template; any employer value in a tracked file; any write outside this repo.
- **Finishes and ships:** the calling `lfg` run (review, PR, CI). The owner's orchestrating session merges.

---

## Product Contract

### Summary

Add an optional session-start and subagent-start extra that prints a short pointer to the rules doc and the repo's trackers in opted-in project repos. Reword the rules doc's claim that nothing injects it, and teach `/pw-status sweep` to add a missing or pathless `Rules:` line. Carry two rules sections ("Owning the code", "Closing a design conversation") into the rules doc in generic form. Let the board reader take any `<Name> verified <date>` line as the verified date.

### Problem Frame

Work sessions are moving onto this plugin. Its rules reach a thread only when a skill runs or a tracker's `Rules:` line is followed, so a subagent started mid-session never sees them. The trackers being switched over write `Jira verified <date>`, which the reader ignores, so their boards show "verified: never". Two rules the owner already works by are missing from this plugin's rules doc.

### Requirements

**Pointer extra**

- R1. In a repo whose main checkout has `.project-workflow.yml` or `.project-workflow.local.yml` and at least one `scratch/*/tracker.md`, the extra prints the absolute rules-doc path, the absolute tracker paths (at most 3, newest first), and the worktree rule in one line, about 80 tokens in all.
- R2. Anywhere else (no opt-in file, no tracker, not a git repo) it prints nothing.
- R3. It always exits 0 and writes no file.
- R4. At subagent start its output is the hook JSON envelope carrying the pointer as additional context; at session start it is plain text.
- R5. Nothing depends on the extra: skills, rules doc and templates name no hook or agent-specific tool.

**Rules doc and skills**

- R6. The rules doc's opening no longer says nothing injects it; it says nothing depends on injection and how each kind of thread reaches it, naming no hook.
- R7. `/pw-status` reports a `Rules:` line with no path as drift, like a missing one; `sweep` adds the template's `Rules:` line with the current real path under the `Shape:` line when it is missing or pathless.
- R8. The rules doc carries an "Owning the code" section and a "Closing a design conversation" paragraph, generic, using this plugin's skill names.

**Reader**

- R9. `bin/pw-board` takes the date from any `<Name> verified <YYYY-MM-DD>` line (Tracker, Jira, GitHub) as the board's verified date.

**Docs**

- R10. The plugin README says in one sentence that the extra points sessions and subagents at the rules in opted-in project repos and that nothing depends on it.

### Key Decisions

- **A thin pointer, not the rules doc itself.** (session-settled: user-approved — chosen over injecting the whole rules doc at session start: about 2.5k tokens a session in every repo and it still misses subagents.) Governs R1, R4.
- **Gate on opt-in plus a tracker.** (session-settled: user-approved — chosen over gating on the tracker glob alone: matches the skills' opt-in refusal; work repos opt in through the local file.) Governs R1, R2.
- **Sweep adds the `Rules:` line only, never the `Tracker:` line.** (session-settled: user-approved — chosen over sweep writing both lines: the root key cannot be read reliably and nothing parses the `Tracker:` line.) Governs R7.

### Scope Boundaries

- No legacy `pages/` folder support and no `/pw-page` or `/pw-check` aliases or regexes; that is a one-time hand migration at switch-over. (session-settled: user-approved — chosen over alias skills or read-only legacy acceptance: permanent code for four projects that will close.)
- No config change: `jira.land_status` already exists in `trackers/jira.md` and `docs/config.md` and covers the landed-ticket walk. (session-settled: user-directed — chosen over a new `land_path` key: the existing key covers the walk.)
- No backfill of existing trackers' headers; the owner does that by hand at switch-over.
- Not built: a dispatch log or any other write from the extra (the bake-off rejected it: a write on every spawn, for a question already answered).
- Not built: reading the cwd with `jq`; `jq` is not a test dependency, and a missing `python3` falls back to the process cwd (see KTD3).

---

## Planning Contract

### Key Technical Decisions

- KTD1. **One script for both events, branching on the payload's `hook_event_name`.** SubagentStart output must be the JSON envelope `{"hookSpecificOutput":{"hookEventName":"SubagentStart","additionalContext":"…"}}`; SessionStart plain stdout is added to context as is. One script keeps the gate and the pointer text in one place. (session-settled: user-approved — chosen over a SubagentStart-only pointer: a session the owner types by hand would get no path until a skill runs.)
- KTD2. **Main checkout from the first `worktree` entry of `git worktree list --porcelain` run in the payload cwd**, not by stripping `.worktrees/` from the path. This holds for any worktree location and matches how the reader resolves a repo.
- KTD3. **Parse the payload with `python3` when present, else use `$PWD`.** The tests already need `python3`, and Claude Code runs hooks in the session cwd, so the fallback is usually the same directory. The JSON envelope is also built with `python3` (json-safe escaping of paths); without `python3`, the SubagentStart case prints nothing rather than malformed JSON.
- KTD4. **Tracker paths newest first, at most 3**, by mtime, the same order as `pw-board projects`. A repo with many old projects still gets a short pointer.
- KTD5. **Reader regex `\b\w+ verified (\d{4}-\d{2}-\d{2})`.** It keeps "verified: never" out (no date) and accepts any one-word tracker name.
- KTD6. **"Owning the code" becomes its own `##` section after "Dispatch and threads"; "Closing a design conversation" a bold-led paragraph right after "Routing new work".** That mirrors where each sits in the source, and the closing paragraph's "routed as above" points at Routing new work.

### Pointer shape (directional)

```text
project-workflow: rules <abs>/plugins/project-workflow/docs/project-workflow.md — read before project work.
Trackers: <main>/scratch/<A>/tracker.md · <main>/scratch/<B>/tracker.md
Work on a git worktree at .worktrees/<branch>, never in the main checkout.
```

### Assumptions

- The payload carries `cwd` and `hook_event_name` on both events (documented Claude Code hook input). Unverified for SubagentStart from this plugin's own install; the owner's switch-over probe checks delivery.

---

## Implementation Units

### U1. Pointer extra and its wiring

- **Goal:** the extra that prints the pointer, registered for both events.
- **Requirements:** R1, R2, R3, R4, R5; KTD1 to KTD4.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/hooks/project-pointer.sh` (new, executable), `plugins/project-workflow/hooks/hooks.json`, `tests/project-pointer.test.sh` (new).
- **Approach:**
  1. Resolve the script's real path (`cd -P` / `pwd -P` on its folder), walk up one level to the plugin, and form `docs/project-workflow.md`.
  2. Read stdin; take `cwd` and `hook_event_name` with `python3` when present.
  3. Find the main checkout (KTD2); exit 0 silently on any failure.
  4. Gate on the opt-in files and the tracker glob; list trackers newest first, cap 3.
  5. Print plain text, or the JSON envelope when the event is SubagentStart.
  6. Add a SubagentStart group to `hooks.json` and a second SessionStart command beside `brief-format.sh`, both using `${CLAUDE_PLUGIN_ROOT}` as the existing entry does.
- **Patterns to follow:** `hooks/brief-format.sh` (header comment naming it an optional extra, `set -u`, explicit `exit 0`); `tests/brief-format.test.sh` (clean `env -i`, `check` helper, `hooks.json` registration check, executable check).
- **Test scenarios:** one check each, against a temp git repo with a worktree.
  - Opted in with a tracker, SessionStart payload: output names an existing rules-doc path and the tracker path.
  - Run from the temp repo's worktree: output names the main checkout's tracker.
  - No opt-in file: output is empty.
  - SubagentStart payload: output parses as JSON with `hookSpecificOutput.hookEventName == "SubagentStart"`.
  - Exit status is 0.
  - `hooks.json` registers the script under SessionStart and SubagentStart.
- **Verification:** `tests/run` passes, including `structure.test.sh` (the hooks folder may name agent-specific tools; skill bodies may not).

### U2. Rules doc, pw-status and README

- **Goal:** the rules doc and skill prose match the new delivery and carry the two sections.
- **Requirements:** R6, R7, R8, R10; KTD6.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/docs/project-workflow.md`, `plugins/project-workflow/skills/pw-status/SKILL.md`, `plugins/project-workflow/README.md`.
- **Approach:**
  1. Rules doc lines 3–4: "Nothing depends on injection: each `pw-*` skill reads it when it starts, a thread dispatched from a tracker finds it through the `Rules:` line in the tracker header, and an optional extra may point sessions to it." Keep the Dispatch section's Subagents sentence.
  2. Add "Closing a design conversation" after Routing new work (source text in the Appendix, adapted; points to Queue, Not in this project, or a `findings-`/`future-` note).
  3. Add `## Owning the code` between Dispatch and threads and Skills, from the Appendix source text. Adapt: say "a subagent" generically; keep `/lfg`, `/ce-bakeoff`, `/ce-pov` (Compound Engineering is a stated prerequisite); no repo-specific doc names beyond generic "component doc, the repo's concepts glossary, the project's end state".
  4. pw-status step 4: a `Rules:` line that names no path counts as drift like a missing one. Sweep's Rules pointer bullet: rewrite a broken path, and add the template's line (from `templates/tracker.md`) with the current real path under the `Shape:` line when the line is missing or pathless. Never the `Tracker:` line.
  5. README: rewrite "Nothing injects them into a session" to match, and add one sentence on the extra beside the brief-format paragraph.
- **Patterns to follow:** the rules doc's terse one-rule-per-sentence style; existing pw-status bullets.
- **Test scenarios:** Test expectation: none -- prose only; `structure.test.sh` already rejects agent-specific names in the rules doc and skills.
- **Verification:** `tests/run` passes; `grep -n "Nothing injects"` finds nothing in the plugin.

### U3. Reader accepts any `<Name> verified` line

- **Goal:** boards of trackers that write `Jira verified` or `GitHub verified` show the date.
- **Requirements:** R9; KTD5.
- **Dependencies:** none.
- **Files:** `plugins/project-workflow/bin/pw-board`, `tests/pw-board.test.sh` (append at the end only).
- **Approach:** widen the one regex in the board builder; nothing else reads the verified line.
- **Test scenarios:**
  - A copy of the fixture tracker with `Tracker verified 2026-11-22` changed to `Jira verified 2026-11-22`: `json` reports `verified` `2026-11-22`.
- **Execution note:** append the new check after the read-only block and before the final `[ "$bad" -eq 0 ]`; do not touch the helper or stdlib check at the top of the file (open PR #22 rewrites them).
- **Verification:** `tests/run` passes.

---

## Verification Contract

| Gate | Command | Proves |
|---|---|---|
| All tests | `tests/run` | structure, denylist, install, reader, popup, brief-format and the new pointer test |
| Denylist | `.denylist.local` symlinked into the worktree before running `tests/run` | no employer values in tracked files |
| No stale claim | `grep -rn "Nothing injects" plugins/project-workflow README.md` | R6 |

---

## Definition of Done

- U1–U3 merged into one branch; `tests/run` passes with the denylist present.
- The extra is executable, prints nothing outside opted-in project repos, and always exits 0.
- No agent-specific names in the rules doc, skills or templates; no employer values anywhere tracked.
- No abandoned-attempt code left in the diff; the denylist symlink is removed from the worktree before finishing.

---

## Appendix

Source text of the two carried rules, as the owner's other sessions run them today. Adapt, do not paste.

**Owning the code.** The agent driving project work owns the code and the system; it is not a guest in them. Before changing a component, learn its intent: its component doc, the repo's concepts glossary, the project's end state. Judge the code against that intent, not against how it happens to look. Older code bases carry many oddities: misplaced logic, names that mislead, files and folders that do not match the system's parts, interfaces wider than their use. Reorganising them is the agent's call, and so is a functional change that clearly follows from a component's intent; the PR body names each one. Drive deliverables with `/lfg`. Where an interface or a component's organisation has more than one sensible shape, settle it with `/ce-bakeoff` (or `/ce-pov` on a supplied set) in a subagent, and pick the simplest winner yourself. Stop only for a change to what an external consumer receives that the owner did not ask for, or for a settled decision it would undo. The tracker's order, invariants and the bridge's scope fence still bound the work: a reorganisation rides the deliverable it simplifies, never a PR of its own.

**Closing a design conversation.** Once the owner has settled what they wanted settled: the decision goes to `archive/decisions.md` and its owning surface; anything found but not done is routed as above (Queue, Not in this project, or a `findings-`/`future-` note with a pointer); the bridge takes the remaining scope; then give the dispatch line and stop.
