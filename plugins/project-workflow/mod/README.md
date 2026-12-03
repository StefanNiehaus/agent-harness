# pw-board

An optional Claude Code mod that shows a project-workflow tracker while you work. It only reads files: the
skills write the tracker, and the board shows it. Nothing in the skills depends on it.

- **Board pane** (`/pw-board`): the project's title and root, when the tracker was last verified and edited,
  each deliverable and sub-deliverable with its plain-English outcome, state chip and clause, then the critical
  path, every next action, the Queue and unread Messages. A "Needs you" box lists open decisions: **View** opens a
  `.md` brief in a pane beside the chat, **Open** opens a `.html` brief in your default app, and a brief that is
  not on disk shows "(missing)". **Reconcile** runs `/pw-status <project>` (read-only); **Sweep** runs
  `/pw-status <project> sweep` (may write). With several projects, a picker chooses one.
- **Dispatch lines:** a row or next action that names its next skill shows its start line with **Copy** (where
  the app cannot reach a clipboard, a notice shows the line to copy by hand) and **Fill** (puts the line in this
  session's prompt at the cursor, keeping what you had typed). A row whose next skill is yours to pick offers one
  line per candidate skill; picking one copies it.
- **Band above the prompt:** the active project's chips, open decisions and unread messages, with Board and
  Hide buttons. It hides itself when the repo has no project.
- **Brief card:** when `/pw-brief` writes `scratch/<project>/briefs/<id>-<topic>.md` or `.html`, a card under
  that tool call shows the brief's title with **View** (markdown) or **Open** (HTML).

It finds projects in `scratch/*/tracker.md` under the repo's main checkout. The board itself comes from the
plugin's tracker reader, [`bin/pw-board`](../bin/pw-board): the mod runs `python3 ../bin/pw-board json
<project folder>` and draws its JSON, rerunning it when the tracker, the Queue, the briefs folder or the date
changes (checked every 4 seconds and after each turn). An old-shape tracker gets the reader's pointer to
`/pw-land <project> close` instead of a board.

**Needs `python3` on `PATH`** and the reader beside this folder at `../bin/pw-board`, as it is in a clone.
Without either, or when the reader times out or fails, the pane says which instead of drawing a board.

## Install

Mods are an early-access Claude Code feature. Point Claude Code at this folder in your clone:

- **For one session:** `claude --plugin-dir <clone>/plugins/project-workflow/mod`
- **For every session, the desktop app included:** add the folder to `CLAUDE_CODE_PLUGIN_DIRS` in the `env`
  block of `~/.claude/settings.json`:

  ```json
  { "env": { "CLAUDE_CODE_PLUGIN_DIRS": "<clone>/plugins/project-workflow/mod" } }
  ```

Claude Code writes generated type files into `.claude-plugin/types/` when it loads the mod. They are gitignored.

## Changing it

- The mod has no tracker parser. The tracker layout is read by `bin/pw-board`, tested by
  [`tests/pw-board.test.sh`](../../../tests/pw-board.test.sh); when a template changes, update those. The mod
  draws the reader's `pw-board/1` JSON, typed in `types/index.d.ts`, and `hooks/reader.ts` turns one reader run
  into a board, an old-shape notice or an error.
- `claude plugin validate <this folder>` checks the manifest and module; `claude plugin test <this folder>`
  runs the tests of how a reader run is read (`hooks/reader.test.ts`). `tests/run` checks that the reader is
  where the mod looks for it.
