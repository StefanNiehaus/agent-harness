#!/usr/bin/env bash
# The optional hook that points sessions and subagents at the rules doc and the repo's trackers, run through
# its real entry point with a clean environment against a temp repo, opted in and not.
set -u

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
clone="$(cd -P "$here/.." && pwd -P)"
plugin="$clone/plugins/project-workflow"
script="$plugin/hooks/project-pointer.sh"
hooks="$plugin/hooks/hooks.json"
rules="$plugin/docs/project-workflow.md"

bad=0
ok() { echo "ok - $1"; }
not_ok() { echo "not ok - $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/    /'; bad=$((bad + 1)); }
check() { if [ "$2" = "$3" ]; then ok "$1"; else not_ok "$1" "expected: $3 / got: $2"; fi; }
has() { if printf '%s\n' "$2" | grep -qF -- "$3"; then ok "$1"; else not_ok "$1" "missing: $3"$'\n'"$2"; fi; }

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
main="$(cd -P "$tmp" && pwd -P)/main"
git init -q "$main"
git -C "$main" -c user.name=t -c user.email=t@example.com commit -q --allow-empty -m init
git -C "$main" worktree add -q "$main/.worktrees/x" -b x 2>/dev/null
mkdir -p "$main/scratch/GH-1-demo"
touch "$main/scratch/GH-1-demo/tracker.md"
tracker="$main/scratch/GH-1-demo/tracker.md"

# run <event> <cwd>: the hook with a payload naming that event and cwd, nothing ambient.
run() { printf '{"hook_event_name":"%s","cwd":"%s"}' "$1" "$2" | env -i PATH="$PATH" bash "$script" 2>/dev/null; }

check "a repo that has not opted in gets nothing" "$(run SessionStart "$main")" ""

echo "tracker: github" > "$main/.project-workflow.local.yml"
out=$(run SessionStart "$main")
if [ -f "$rules" ] && printf '%s' "$out" | grep -qF -- "$rules"; then ok "names the existing rules doc"
else not_ok "names the existing rules doc" "$out"; fi
has "names the project's tracker" "$out" "$tracker"
has "from a worktree, names the main checkout's tracker" "$(run SessionStart "$main/.worktrees/x")" "$tracker"
check "a folder outside any repo gets nothing" "$(run SessionStart "$tmp")" ""

event=$(run SubagentStart "$main" | python3 -c \
  'import json,sys; print(json.load(sys.stdin)["hookSpecificOutput"]["hookEventName"])' 2>/dev/null)
check "at subagent start the output is the hook JSON envelope" "$event" "SubagentStart"

printf '{}' | env -i PATH="$PATH" bash "$script" >/dev/null 2>&1
check "exits 0 on a payload without a cwd" "$?" "0"

if python3 - "$hooks" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))["hooks"]
ok = all(any("hooks/project-pointer.sh" in h["command"] for g in d.get(e, []) for h in g["hooks"])
         for e in ("SessionStart", "SubagentStart"))
sys.exit(0 if ok else 1)
PY
then ok "hooks.json runs project-pointer.sh at session and subagent start"
else not_ok "hooks.json runs project-pointer.sh at session and subagent start"; fi
if [ -x "$script" ]; then ok "project-pointer.sh is executable"; else not_ok "project-pointer.sh is executable"; fi

[ "$bad" -eq 0 ]
