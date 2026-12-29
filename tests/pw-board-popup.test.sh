#!/usr/bin/env bash
# The tmux popup example in project-workflow's extras: everything it does after a key press, run without
# fzf, tmux or a clipboard. Fixtures are copied into temp folders; nothing in the clone is written.
set -u

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
clone="$(cd -P "$here/.." && pwd -P)"
popup="$clone/plugins/project-workflow/extras/pw-board-popup"
export PW_BOARD_TODAY=2026-11-26

bad=0
ok() { echo "ok - $1"; }
not_ok() { echo "not ok - $1"; [ -n "${2:-}" ] && printf '%s\n' "$2" | sed 's/^/    /'; bad=$((bad + 1)); }
check() { if [ "$2" = "$3" ]; then ok "$1"; else not_ok "$1" "expected: $3 / got: $2"; fi; }

work=$(cd -P "$(mktemp -d)" && pwd -P)
trap 'rm -rf "$work"' EXIT

cp -R "$here/fixtures/pw-board/GH-12-stoep-sync" "$work/"
fx="$work/GH-12-stoep-sync"
line="/ce-work GH-12-stoep-sync, D3 — first read the tracker at $fx/tracker.md"

# No clipboard but a fake pbcopy, and a fake hook that records its arguments one per line.
unset TMUX WAYLAND_DISPLAY DISPLAY PW_BOARD_LAUNCH
bin="$work/bin"
mkdir "$bin"
printf '#!/bin/sh\ncat > "%s/copied"\n' "$work" > "$bin/pbcopy"
printf '#!/bin/sh\nprintf "%%s\\n" "$@" > "%s/hooked"\n' "$work" > "$bin/hook"
chmod +x "$bin/pbcopy" "$bin/hook"
export PATH="$bin:$PATH"

"$popup" bogus >/dev/null 2>&1
check "an unknown action exits 2" "$?" 2

out=$(cd "$work" && "$popup" dispatch "$fx" D3 2>/dev/null)
check "with no hook, dispatch prints the line" "$out" "$line"
check "with no hook, dispatch copies the line" "$(cat "$work/copied" 2>/dev/null)" "$line"

# wl-copy and xclip leave a child serving the clipboard. A fake that does the same and writes to its stdout
# later shows whether copy hands it the caller's pipe, which would hang $(...) and a display-popup -E.
for tool in wl-copy xclip; do
  printf '#!/bin/sh\ncat > /dev/null\n(sleep 1; echo leaked) &\n' > "$bin/$tool"
  chmod +x "$bin/$tool"
done
out=$(WAYLAND_DISPLAY=w "$popup" copy "$fx" D3 2>/dev/null)
check "copy never hands wl-copy its stdout" "$out" "$line"
out=$(DISPLAY=:0 "$popup" copy "$fx" D3 2>/dev/null)
check "copy never hands xclip its stdout" "$out" "$line"

(cd "$work" && PW_BOARD_LAUNCH="$bin/hook" "$popup" dispatch "$fx" D3 >/dev/null 2>&1)
check "the hook gets the line, the working directory and the task id" "$(cat "$work/hooked" 2>/dev/null)" \
  "$line"$'\n'"$work"$'\n'"D3"

rm -f "$work/hooked"
(cd "$work" && PW_BOARD_LAUNCH="$bin/hook" "$popup" dispatch "$fx" D4 >/dev/null 2>&1 </dev/null)
rc=$?
check "a row with no line fails and never calls the hook" "$rc $([ -e "$work/hooked" ] && echo hooked)" "1 "

(cd "$work" && PW_BOARD_LAUNCH="$bin/hook" "$popup" reconcile "$fx" >/dev/null 2>&1)
check "reconcile hands /pw-status <project> to the hook" "$(cat "$work/hooked" 2>/dev/null)" \
  "/pw-status GH-12-stoep-sync"$'\n'"$work"$'\n'"reconcile"

out=$("$popup" preview "$fx" D3)
check "preview starts with the row's line" "${out%%$'\n'*}" "$line"
out=$(PAGER=cat "$popup" brief "$fx" decision-1 2>&1)
check "brief opens the row's brief" "$(printf '%s' "$out" | grep -c 'Merge strategy brief')" 1

html="$fx/briefs/d6-archive-format.html"
echo '<title>Archive format brief</title>' > "$html"
printf '#!/bin/sh\nsleep 1\nprintf "%%s\\n" "$1" > "%s/opened"\n' "$work" > "$bin/xdg-open"
printf '#!/bin/sh\necho Linux\n' > "$bin/uname"
chmod +x "$bin/xdg-open" "$bin/uname"
out=$(PAGER=cat "$popup" brief "$fx" decision-2 2>&1)
check "with no display, an HTML brief goes to the pager" "$out" "<title>Archive format brief</title>"
# Run in a terminal of its own that hangs up when the script exits, as a popup's does. The fake opener is still
# sleeping then, so it records its argument only if it survives.
out=$(DISPLAY=:0 PAGER=cat python3 -c 'import pty, sys; pty.spawn(sys.argv[1:])' "$popup" brief "$fx" decision-2 </dev/null 2>&1)
for _ in 1 2 3 4 5 6 7 8 9 10; do [ -s "$work/opened" ] && break; sleep 0.5; done
check "with a display, an HTML brief opens in the default app and outlives the popup" \
  "$(cat "$work/opened" 2>/dev/null)|$out" "$html|"

repo="$work/repo"
git init -q "$repo"
mkdir -p "$repo/scratch"
cp -R "$fx" "$repo/scratch/GH-12-stoep-sync"
out=$(cd "$repo" && "$popup" status)
check "status prints one line naming the newest project" "$(printf '%s\n' "$out" | wc -l | tr -d ' ') $(printf '%s' "$out" | grep -c 'GH-12')" "1 1"

echo
[ "$bad" -eq 0 ] && echo "pw-board-popup: all checks passed" || echo "pw-board-popup: $bad check(s) failed"
[ "$bad" -eq 0 ]
