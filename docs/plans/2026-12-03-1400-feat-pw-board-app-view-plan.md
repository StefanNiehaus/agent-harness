---
title: pw-board Mod as a Thin View over the Reader - Plan
type: feat
date: 2026-12-03
artifact_contract: ce-unified-plan/v1
product_contract_source: ce-plan-bootstrap
execution: code
---

# pw-board Mod as a Thin View over the Reader - Plan

## Goal Capsule

- **Objective:** a user in the Claude app (desktop Code tab, VS Code, terminal) sees the same board the CLI reader prints, including dispatch lines they can copy, and the board never again drifts from the tracker templates.
- **Means:** the optional `pw-board` mod (`plugins/project-workflow/mod/`) stops parsing trackers and renders `pw-board json` instead; the reader `plugins/project-workflow/bin/pw-board` gains one additive `board.messages` field.
- **Authority:** issue #13, the D5 bake-off (option A) and drift list in the project's scratch `docs/`, and the settled decisions below.
- **Execution profile:** one PR on `feat/gh-13-board-app-cli`, body `Refs #13`, never a closing keyword. Not merged by this run.
- **Stop conditions:** a change outside the fence is needed (skills, rules doc, templates, tmux popup); `tests/run` cannot pass without changing an existing check's meaning.

## Product Contract

### Summary

The mod runs `python3 <mod>/../bin/pw-board json <project> --repo <session root>` and draws the pane, band and brief card from that JSON. Its TypeScript tracker parser is deleted. Rows, sub-rows and Next actions show their dispatch lines with a Copy button; pick rows offer their candidate lines. Brief cards and "Needs you" work for `.md` and `.html` briefs. When python3 or the reader is unavailable the mod shows an empty state saying so.

### Problem Frame

The mod carries its own tracker parser (`mod/hooks/tracker.ts`), which has fallen behind the tested reader on every D1–D4 change: no dispatch lines, no sub-rows, `.html`-only briefs, a wrong root for some headers, and a Messages rule that disagrees with the rules doc. App users therefore see a stale, partial board, and every reader change has to be ported by hand into an untested second parser.

### Key Decisions

- **Option A: the mod is a thin view over `pw-board json`; `mod/hooks/tracker.ts` and `mod/hooks/tracker.test.ts` are deleted.** (session-settled: user-approved — chosen over B, patching `tracker.ts` to parity, and C, a `/pw-status` glance plus a band-only mod: A closes the drift by deletion and leaves one tested parser.) Governs R1, R2.
- **Keep the pane, band, brief card, Open/Reconcile/Sweep buttons and refresh; add copyable dispatch lines including the Next-actions `next` line.** (session-settled: user-approved — chosen over C's removal of pane and card: app users keep today's features.) Governs R3–R6.
- **The reader adds `board.messages` under the unchanged `pw-board/1` id; unread follows the rules doc (each reader strikes its own ID), not the mod's whole-line rule.** (session-settled: user-approved — chosen over the whole-line `- ~~` rule and a schema bump: the rules doc is authoritative and the field is additive.) Governs R7.
- **No python3 or no reader → an empty state that says so; the mod never crashes.** (session-settled: user-approved — chosen over a bundled TypeScript fallback parser: one parser only.) Governs R8.
- **The reader never writes; skills, rules doc and templates stay portable and nothing depends on the mod.** (session-settled: user-directed — project invariant; no alternative considered viable.)
- **Tests minimal, one check per new behavior; repo CLAUDE.md rule and mod README repointed.** (session-settled: user-directed — chosen over extra reader gap tests: those are the later `pw-board-test-gaps` deliverable.) Governs R9, R10.
- **Fence: the mod, `bin/pw-board` (messages plus what the mod strictly needs), their tests, the repo CLAUDE.md rule, the READMEs. No tmux popup work.** (session-settled: user-directed — chosen over touching `skills/pw-status` or the rules doc: scope.)

### Requirements

**Reader as the only parser**

- R1. `mod/hooks/tracker.ts` and `mod/hooks/tracker.test.ts` are gone; nothing in the mod reads `tracker.md` content except through the reader. (The brief card may still read a brief file to show its title and body: that is not tracker parsing.)
- R2. The mod finds the reader at `<$.plugin.root>/../bin/pw-board` and runs it with `$.process.run(['python3', reader, 'json', <project folder>], …)`. The reader output is accepted only when it parses and `schema === 'pw-board/1'`.

**What the app user sees**

- R3. The pane shows the project's title and root, the reader's raw-file stamp (verified date and age, tracker edited), each row and sub-row with chip, roll-up, plain-English outcome and clause, the critical path, every Next action, the Queue count and first handles, unread Messages, and "Needs you" decisions.
- R4. A row or Next action with a dispatch line shows that line and a **Copy** button (copies with `$.ui.copy` on the pressing surface; on failure a toast carries the line so it can still be copied by hand) and a **Fill** button that adds the line to this session's prompt without replacing a draft (`$.prompt.fill` with an append/insert mode). A pick row offers its `choice_lines` in a `Select`; choosing one copies it.
- R5. The brief card appears for a `Write` to `scratch/<project>/briefs/<file>.md|.html`. A `.md` brief's title is its first `# ` heading, a `.html` brief's its `<title>`. `.md` gets **View** (an in-app pane rendering the markdown); `.html` gets **Open** (host default app). "Needs you" uses the same pair per brief, and a brief the reader marks missing shows "(missing)" with no button.
- R6. Band above the prompt, picker over several projects, opt-in empty states, Reconcile (`/pw-status <root>`) and Sweep (`/pw-status <root> sweep`), the 4 s poll and after-turn refresh all stay. Reconcile/Sweep use the reader's `project.root` (folder-derived), falling back to the folder name.

**Reader change**

- R7. `pw-board json` adds `board.messages: {unread, oldest}`. A Messages line `- <date> <FROM>→<TO>[,<TO>…]: …` is unread while any of its recipient IDs is not struck (`~~ID~~`); a whole-line strike (`- ~~…~~`) counts as read. `oldest` is the earliest date among unread lines, or null. The schema id stays `pw-board/1`; no other output changes.

**Failure behavior**

- R8. The mod shows a named empty state instead of a board, and never throws out of a render or refresh, when: `python3` cannot be spawned ("needs python3 on PATH"); the run exceeds its timeout ("reader timed out"; `$.process.run` rejects on a timeout as it does on a failed spawn, so the runner must tell the two apart); the reader file is missing ("reader not found at <path>"); the reader exits 1 (old-shape tracker: show the reader's `reason`); the reader exits with any other non-zero code (show its stderr); or stdout is not `pw-board/1` JSON.

**Docs and tests**

- R9. Tests: one reader check for `board.messages` in `tests/pw-board.test.sh` (fixture gains a Messages section); one check that the mod's relative reader path resolves to an existing file; the mod's own test covers the reader-result interpretation for R8 (run by `claude plugin test`, not `tests/run`).
- R10. Repo `CLAUDE.md` (a symlink to `AGENTS.md`; edit `AGENTS.md`) "Where an observation goes" names `plugins/project-workflow/bin/pw-board` and `tests/pw-board.test.sh` as the parser to update with a template change, and says the mod only renders the reader's JSON. The mod README states the python3 requirement, the reader dependency, the `.md`/`.html` card, dispatch-line buttons, and the new test command. The plugin README's mod line stays accurate.

### Scope Boundaries

- No tmux popup, no `PW_BOARD_LAUNCH` hook, no changes to skills, the rules doc or templates.
- No new reader subcommands, no reader gap tests beyond R9, no ladder-index reading (a gap in both parsers today; left for later).
- A marketplace install that copies `mod/` without its sibling `bin/` is not handled beyond R8's "reader not found" state.

### Assumptions

- Mods load from the clone (`--plugin-dir` / `CLAUDE_CODE_PLUGIN_DIRS`), the README's only install path, so `../bin/pw-board` exists beside `mod/`.
- `$.process.run` works wherever today's mod shows a board (today's mod already needs it for `git worktree list`).
- Loading the rebuilt mod live in the desktop app is not verifiable in this run; `claude plugin validate` and `claude plugin test` are the available gates.

## Planning Contract

### Key Technical Decisions

- KTD1. **Pure interpreter, thin runner.** A small module `mod/hooks/reader.ts` exports `readerPath(pluginRoot)` and a pure `interpret(result | spawnError, readerExists)` returning a tagged state `{kind: 'board', data} | {kind: 'old', reason} | {kind: 'error', message}`. `register.tsx` does the I/O (stat the reader, `$.process.run` with a timeout around 10 s, `cwd` = project folder) and stores the state. This keeps R8 testable without the engine and keeps `register.tsx` a view. Covers R2, R8, R9.
- KTD2. **Run the reader only for the selected project, only when its inputs change.** The poll lists `scratch/*/tracker.md` with `$.fs.stat` (cheap, as today) for the picker, labelled by folder name. For the selected project it builds a signature from the mtimes of `tracker.md`, `decomposition.md` and `briefs/` plus today's date (the reader's `verified_age_days` and brief `exists` depend on these), and runs the reader only when the signature differs from the stored one, on `/pw-board`, or when the selection changes. The signature is stored only after a run that yields a board or an old-shape result, so a failed run is retried on the next poll. Covers R6.
- KTD3. **Types become `pw-board/1`.** `types/index.d.ts` declares the reader's JSON (`ReaderJson`, `ReaderBoard`, `ReaderRow`, `NextAction`, `Decision`, `Messages`) and the mod's own `Project {dir, folder, mtimeMs}` and `BoardState`; atom shape tags bump (`projects-2`, a new `board-1` atom) so stale stored values are declined. `CHIP_LOOK` moves into `register.tsx`. Covers R1, R2.
- KTD4. **Messages unread per reader ID.** In the reader: for each `- ` line under `## Messages`, the whole-line strike `- ~~…~~` is read; otherwise take the text between `→` and the first `:`, split on `,`, and the line is unread when any recipient is not wrapped in `~~`. Dates from `^- (~~)?(\d{4}-\d{2}-\d{2})`. Mirrors the rules doc sentence "each reader strikes its own ID". Covers R7.
- KTD5. **Dispatch UI.** Copy is the primary action (the rules dispatch into a fresh session); Fill is secondary. `$.ui.copy` rejection or a non-ok result falls back to `$.ui.toast(line)`. Lines render in `Code` so they wrap and stay selectable. Covers R4.
- KTD6. **`.md` brief viewer is one pane id** (`pw-board-brief`) whose content is the selected brief path held in an atom; it renders the file with `Markdown`. `.html` keeps the OS opener from today's `openFile`. Covers R5.
- KTD7. **Path coupling check lives in `tests/pw-board.test.sh`:** assert `plugins/project-workflow/mod/../bin/pw-board` is a file, and grep `reader.ts` for the `'..', 'bin', 'pw-board'` path pieces so moving either side fails `tests/run`. Covers R9.

### Risks

- python3 missing on a macOS GUI or Windows host turns the board into an empty state there (accepted in the bake-off; README says so).
- Without a live mod load, API misuse (prop names, `$.ui.copy` args) is not caught by `claude plugin validate` (it fails nothing on module code) nor by `claude plugin test` (only the interpreter test); the Mod typecheck gate below covers it.

## Implementation Units

### U1. Reader: `board.messages`

- **Goal:** R7.
- **Requirements:** R7.
- **Files:** `plugins/project-workflow/bin/pw-board`, `tests/pw-board.test.sh`, `tests/fixtures/pw-board/GH-12-stoep-sync/tracker.md`.
- **Approach:** per KTD4; a `messages(lines)` helper beside `decisions()`; add to the `board` dict in `load()`. Update the header comment only if it lists JSON fields (it does not today).
- **Patterns:** `decisions()` for section-line parsing.
- **Test Scenarios:** fixture gains a `## Messages` section with three lines: one with all recipients struck (`D2→~~D3~~`), one fully struck line, and one with one of two recipients struck (`D1→~~D2~~,D3`, dated earliest of the unread). Check: `board.messages` equals `{"unread": 1, "oldest": "<that date>"}`. Existing checks must still pass (place the section where the template places it, before `## Next actions`).
- **Verification:** `tests/run` passes.

### U2. Mod: thin view over the reader

- **Goal:** R1–R6, R8.
- **Requirements:** R1–R6, R8.
- **Dependencies:** U1 (messages field).
- **Files:** delete `plugins/project-workflow/mod/hooks/tracker.ts`, `plugins/project-workflow/mod/hooks/tracker.test.ts`; add `plugins/project-workflow/mod/hooks/reader.ts`, `plugins/project-workflow/mod/hooks/reader.test.ts`; rewrite `plugins/project-workflow/mod/hooks/register.tsx`, `plugins/project-workflow/mod/types/index.d.ts`. `hooks/hooks.json` keeps `./register.tsx` as its only module.
- **Approach:** KTD1–KTD3, KTD5, KTD6. Keep `mainCheckout`, opt-in check, `openFile`, `ago`, the empty states and the band. Read the bundled mod API types (`plugin-authoring` skill, `types/claude-code.d.ts`) for `$.plugin.root`, `$.process.run` options, `$.ui.copy`, `$.ui.toast`, `$.prompt.fill`, `Markdown`, `Code`, `Select`.
- **Patterns:** existing `register.tsx` structure; the `plugin-authoring` examples `pane.tsx`, `pane.test.tsx`.
- **Test Scenarios (`reader.test.ts`):**
  - spawn error → `{kind:'error'}` naming python3.
  - timeout rejection → `{kind:'error'}` saying the reader timed out, not naming python3.
  - reader missing → `{kind:'error'}` naming the path.
  - exit 0 with `pw-board/1` JSON → `{kind:'board'}`; exit 0 with another schema or bad JSON → error.
  - exit 1 with JSON carrying `reason` → `{kind:'old', reason}`.
  - exit 2 → error carrying stderr.
- **Verification:** `claude plugin validate plugins/project-workflow/mod` passes; `claude plugin test plugins/project-workflow/mod` passes; `tests/run` passes.

### U3. Path check, CLAUDE.md rule, READMEs

- **Goal:** R9 (path check), R10.
- **Requirements:** R9, R10.
- **Dependencies:** U2.
- **Files:** `tests/pw-board.test.sh`, `AGENTS.md`, `plugins/project-workflow/mod/README.md`, `plugins/project-workflow/README.md` (only if its mod line goes stale).
- **Approach:** KTD7 for the check. Rewrite the CLAUDE.md bullet: a template change updates `bin/pw-board` and `tests/pw-board.test.sh` in the same change; the optional board mod renders the reader's JSON and has no parser of its own. README per R10, and drop the "parser is `hooks/tracker.ts`" section.
- **Test Scenarios:** the mod's reader path resolves to an existing file.
- **Verification:** `tests/run` passes (structure and denylist checks included).

## Verification Contract

| Gate | Command | Proves |
|---|---|---|
| All repo tests | `tests/run` | reader incl. `board.messages`, mod path coupling, structure and denylist rules |
| Mod manifest and module | `claude plugin validate plugins/project-workflow/mod` | manifest only (fails nothing in module code) |
| Mod tests | `claude plugin test plugins/project-workflow/mod` | R8 interpretation |
| Mod typecheck | `tsc --noEmit` over `mod/hooks` and `mod/types` against the plugin-authoring skill's bundled `claude-code.d.ts`, from a scratch folder outside the repo | API use in `register.tsx` |

## Definition of Done

- R1–R10 hold; all three gates pass (or a gate that cannot run is reported with why); only fenced files and this plan changed; no `tracker.ts` reference remains in the repo outside history and this plan.

## Deferred / Open Questions

- Live smoke test of the mod in the desktop app (owner, after merge).
- Ladder index on the board (neither parser reads it; later deliverable).

### From 2026-12-03 review

All three items (mod typecheck gate, retry after a failed run, Fill never replaces a draft) were folded into R4, KTD2, Risks and the Verification Contract before implementation.
