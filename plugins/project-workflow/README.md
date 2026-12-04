# project-workflow

<!-- tracker-specific -->

A workflow for efforts too big for one plan and one branch: several deliverables, several agent threads, one
root ticket. Each project lives in a gitignored `scratch/<root>-<short-name>/` folder whose `tracker.md` routes the
work, and four skills keep it honest against your ticket tracker.

| Skill | What it does |
|---|---|
| `/pw-open [<what you want to accomplish>]` | Asks for a short description if you give none, cuts the root ticket from it, creates the project folder from the templates and seeds its queue. `/pw-open <root key>` uses a ticket you already have. |
| `/pw-status <project> [sweep]` | Reconciles the tracker file against live tickets, PRs and worktrees and renders a plain-English board. `sweep` also fixes drift. |
| `/pw-land <project> <task-id>` | Lands a merged deliverable: flips its row, walks its ticket, cleans up its worktree. `/pw-land <project> close` closes and archives the project. |
| `/pw-brief <project> <id> <topic>` | Writes a decision brief for the project owner: markdown that reads in the terminal, or a self-contained HTML page outside one. Asking for a format wins. |

The rules every thread follows are in [`docs/project-workflow.md`](docs/project-workflow.md). Nothing depends on
injecting them into a session: each skill reads them when it starts, and every tracker file's header carries their
path.

**Optional, Claude Code only:** the [`pw-board` mod](mod/) shows a project's tracker beside the chat as a board,
with a one-line summary above the prompt and a card under each brief. The skills work without it.

**Optional, Claude Code only:** when the plugin is installed as a Claude Code plugin (not through `bin/install`),
its session-start hook tells `/pw-brief` whether the session is a terminal one: markdown in a terminal or tmux,
HTML in the desktop app, IDE or web. `brief_format: md` or `html` in the repo config (see
[`docs/config.md`](docs/config.md)) pins the format either way; without the hook and a pinned value, briefs are
markdown. Asking for a format always wins. A second hook, at session start and subagent start, points the thread
at the rules doc and the repo's newest trackers, but only in a repo that has opted in and holds a project; nothing
depends on it.

## Extras: the board in a tmux popup

[`extras/`](extras/) holds examples for reading the board between sessions, outside any agent. Nothing in the
plugin depends on them; copy and change them freely. They need tmux, fzf 0.38 or newer and python3, and glow
to read markdown briefs.

- [`pw-board-popup`](extras/pw-board-popup) lists the project's rows through fzf, with the glance as preview.
  `enter` dispatches the row's line, `ctrl-y` copies it, `ctrl-o` opens the row's brief, and `ctrl-r`
  dispatches `/pw-status <project>` for a reconciled board. It reads only.
- [`pw-board-launch.example`](extras/pw-board-launch.example) is a launch hook. Set `PW_BOARD_LAUNCH` to an
  executable and the popup runs it as `$PW_BOARD_LAUNCH <line> <cwd> <task-id>`. With no hook set, dispatch
  only copies the line (tmux buffer, wl-copy, xclip or pbcopy, whichever is there).
- [`status-right.tmux.conf`](extras/status-right.tmux.conf) shows the newest project's board in the tmux
  status line.

Open the popup on a key from `~/.tmux.conf`, starting in the pane's directory:

```tmux
bind-key B display-popup -E -w 90% -h 80% -d "#{pane_current_path}" /path/to/agent-harness/plugins/project-workflow/extras/pw-board-popup
```

## Using it day to day

1. **Open a project** with `/pw-open` and describe in brief what you want to accomplish, or your problem, for
   example `/pw-open add offline sync to the mobile app`. It cuts the root ticket for you (say `GH-12`), and you
   get `scratch/GH-12-<short-name>/` with a `tracker.md` (what is in flight) and a `decomposition.md` (scope, and
   a Queue of work not yet started). Already have a root ticket? `/pw-open GH-12` uses it instead.
2. **Check where things stand** with `/pw-status GH-12`. It reconciles the tracker against your tickets, PRs and
   worktrees and shows each deliverable in plain English, the critical path and the next actions. It changes
   nothing, so run it whenever you come back to the project.
3. **Start work** in a fresh session with the one-line pointer the rules doc gives, for example
   `/ce-plan GH-12, D2 — first read the tracker at <path>`. The deliverable's bridge in the tracker carries the
   rest; if you are writing a long hand-off, fix the bridge instead.
4. **Ask for a decision** with `/pw-brief GH-12 d2 merge-strategy` when a thread needs the owner to choose. The
   brief puts the decision first and is listed under Open decisions until it is settled.
5. **Land merged work** with `/pw-land GH-12 D2`: it flips the row, walks the ticket and cleans up the worktree.
6. **Tidy up** between sessions with `/pw-status GH-12 sweep`, which fixes drift it finds. Run it only when no
   thread is working on the project.
7. **Close the project** with `/pw-land GH-12 close` when the work is done. Nothing is closed or archived until
   you approve.

Stuck? `/pw-status` in a repo with no project prints this loop.

## Prerequisites

- **Compound Engineering.** The workflow's recipes are its `/ce-*` skills (`/ce-plan`, `/ce-work`, …).
- **`git`**, with worktrees.
- **`gh`**, logged in. Pull requests are read with it whichever ticket tracker you use.
- **Your ticket tracker's access**: for GitHub, `gh` 2.97.0 or newer; for Jira, an Atlassian MCP server in
  your agent, or `JIRA_EMAIL` and `JIRA_API_TOKEN` in your environment.

## Opt a repo in

Commit a `.project-workflow.yml` at the root of the repo's main checkout, and make sure `scratch/` is
gitignored:

```yaml
tracker: github
done: owner
github:
  repo: octo-org/octo-repo
```

```yaml
tracker: jira
done: owner
jira:
  site: example.atlassian.net
  project: ABC
```

`done` says who closes tickets. With `owner` (the default) agents advance and comment on a ticket but never
close it, and PR bodies reference tickets without closing keywords. With `agent`, `/pw-land` closes the ticket
when its work lands. An obsolete ticket is always cancelled as won't do, never closed as done.

Every key is listed in [`docs/config.md`](docs/config.md). A skill run in a repo without the file stops and
says what to add.

## Other trackers

The skills never name a tracker. They call a fixed set of ops ([`trackers/contract.md`](trackers/contract.md)),
and one markdown sheet per tracker says how to perform them. GitHub and Jira ship here. To add another, copy
[`trackers/_template.md`](trackers/_template.md) and follow [`docs/adding-a-tracker.md`](docs/adding-a-tracker.md).

## Where lessons go

Each skill appends recurring mistakes to the `learnings.md` in its own folder and reads that file at the start
of every run. Installed by symlink, that folder is your clone. Installed through the Claude marketplace, it is
the plugin cache and is lost on update: use the symlink install if you want to keep them.

## If another plugin already gives you `pw-*` skills

Two plugins with the same skill names both load, and a rules doc that one of them injects reaches every
session. In Claude Code, switch the other plugin off for a repo by setting it to `false` under
`enabledPlugins` in that repo's `.claude/settings.local.json`, or enable it per project instead of for your
whole user account.
