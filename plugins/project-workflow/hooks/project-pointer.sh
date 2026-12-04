#!/usr/bin/env bash
# Optional Claude Code extra: at session start and subagent start, points the thread at the rules doc and the
# repo's live trackers, so a subagent started mid-session knows where they are. It speaks only in a repo whose
# main checkout has opted in and holds a project; elsewhere it prints nothing. Nothing depends on it: the
# skills read the rules themselves and every tracker header carries their path. Writes nothing, always exits 0.
set -u

src="$(readlink -f "${BASH_SOURCE[0]}" 2>/dev/null || printf '%s' "${BASH_SOURCE[0]}")"
plugin="$(cd -P "$(dirname "$src")/.." 2>/dev/null && pwd -P)" || exit 0

# The payload names the event and the session's cwd; without python3, fall back to the process cwd.
payload=""
[ -t 0 ] || payload="$(cat)"
event=""
cwd="$PWD"
if command -v python3 >/dev/null 2>&1; then
  fields="$(printf '%s' "$payload" | python3 -c '
import json, sys
try:
    d = json.load(sys.stdin)
except ValueError:
    d = {}
print(d.get("hook_event_name") or "")
print(d.get("cwd") or "")' 2>/dev/null)"
  event="$(printf '%s\n' "$fields" | sed -n 1p)"
  given="$(printf '%s\n' "$fields" | sed -n 2p)"
  [ -n "$given" ] && cwd="$given"
fi

# The main checkout is the first entry git lists, whichever worktree the session runs in.
main="$(git -C "$cwd" worktree list --porcelain 2>/dev/null | sed -n '1s/^worktree //p')"
[ -n "$main" ] || exit 0
[ -f "$main/.project-workflow.yml" ] || [ -f "$main/.project-workflow.local.yml" ] || exit 0
trackers="$(ls -t "$main"/scratch/*/tracker.md 2>/dev/null | head -n 3 | awk 'NR > 1 { printf " · " } { printf "%s", $0 }')"
[ -n "$trackers" ] || exit 0

text="project-workflow: read the rules at $plugin/docs/project-workflow.md before project work. Trackers: $trackers. Write repo files on a git worktree at .worktrees/<branch>; the main checkout holds only scratch/."

if [ "$event" = "SubagentStart" ]; then
  python3 -c 'import json, sys
print(json.dumps({"hookSpecificOutput": {"hookEventName": "SubagentStart", "additionalContext": sys.argv[1]}}))' "$text"
else
  printf '%s\n' "$text"
fi
exit 0
