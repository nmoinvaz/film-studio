#!/bin/bash
# commit.sh message.txt path[=source] ... [-d path]: one signed commit on main of just these paths, made without
# touching the working tree or anything another session has staged. A path's content is its working file, or
# `source` when given. Give a source when another session has uncommitted changes in the same file, such as
# README.md: a copy of HEAD's version with only your own edit applied. -d removes a path.
#
# The tree is built on a temporary index read from HEAD and committed with commit-tree -S. main moves with a checked
# update-ref, so if another session committed first it fails and changes nothing: run it again. The real index is
# then pointed at the new blobs for these paths, so git status stays clean. A path keeps the mode it has in HEAD.
#
#   .claude/commit.sh /tmp/msg.txt js/turn.js README.md=/tmp/README.mine -d js/old.js
set -euo pipefail
[ $# -ge 2 ] || { echo "usage: commit.sh message.txt path[=source] ... [-d path]" >&2; exit 2; }
msg=$(cd "$(dirname "$1")" && pwd)/$(basename "$1"); shift
cd "$(git rev-parse --show-toplevel)"
[ "$(git symbolic-ref --short HEAD)" = main ] || { echo "commit.sh: not on main" >&2; exit 1; }
old=$(git rev-parse refs/heads/main)
tmp=$(mktemp -t commit-index.XXXXXX); rm -f "$tmp"
export GIT_INDEX_FILE=$tmp
git read-tree "$old"
adds=(); dels=()
while [ $# -gt 0 ]; do
  if [ "$1" = "-d" ]; then git update-index --force-remove "$2"; dels+=("$2"); shift 2; continue; fi
  path=${1%%=*}; src=${1#*=}; shift
  [ -f "$src" ] || { echo "commit.sh: no such file: $src" >&2; rm -f "$tmp"; exit 1; }
  mode=$(git ls-tree "$old" -- "$path" | cut -d' ' -f1)
  [ -n "$mode" ] || { [ -x "$src" ] && mode=100755 || mode=100644; }
  blob=$(git hash-object -w --path "$path" "$src")
  git update-index --add --cacheinfo "$mode,$blob,$path"
  adds+=("$mode,$blob,$path")
done
tree=$(git write-tree)
[ "$tree" != "$(git rev-parse "$old^{tree}")" ] || { echo "commit.sh: nothing to commit" >&2; rm -f "$tmp"; exit 1; }
new=$(git commit-tree -S "$tree" -p "$old" -F "$msg")
rm -f "$tmp"; unset GIT_INDEX_FILE
git update-ref refs/heads/main "$new" "$old"
for a in ${adds[@]+"${adds[@]}"}; do git update-index --add --cacheinfo "$a"; done
for d in ${dels[@]+"${dels[@]}"}; do git update-index --force-remove "$d"; done
git log --format='%h %G? %s' -1
