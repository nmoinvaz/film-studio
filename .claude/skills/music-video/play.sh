#!/bin/bash
# play.sh film.mp4: play a video in QuickTime from the start, in its own window. Other open videos are paused,
# never restarted, and a stale window of the same file is closed first so the new render is the one that plays.
#
#   play.sh film/dist/film.mp4
set -e
file=$(cd "$(dirname "$1")" && pwd)/$(basename "$1")
name=$(basename "$1")
[ -f "$file" ] || { echo "no such file: $1" >&2; exit 1; }
open -a "QuickTime Player"
# QuickTime takes a moment to answer AppleScript after it launches
for i in $(seq 1 20); do osascript -e 'tell application "QuickTime Player" to count documents' >/dev/null 2>&1 && break; sleep 0.5; done
osascript >/dev/null <<EOF
tell application "QuickTime Player"
  repeat with d in documents
    pause d
  end repeat
  close (every document whose name is "$name")
  open POSIX file "$file"
end tell
EOF
# the document appears once the file has loaded
for i in $(seq 1 20); do
  osascript -e "tell application \"QuickTime Player\" to count (documents whose name is \"$name\")" 2>/dev/null | grep -q '^[1-9]' && break
  sleep 0.5
done
osascript <<EOF
tell application "QuickTime Player"
  set d to first document whose name is "$name"
  set current time of d to 0
  play d
  activate
  if playing of d then return "playing $name"
  return "opened $name, but it is not playing"
end tell
EOF
