#!/bin/zsh
# pty journey: TUI practice screen — category + sub-group cycling.
# Recreated per LEARNINGS §5.1 (the old driver was never committed).
# Drives the real TUI through a pseudo-terminal and captures every frame.
# Usage: scripts/tui-journey.sh [output-log]

set -e
cd "$(dirname "$0")/.."
exec python3 - "$1" <<'PY'
import os, pty, select, sys, time, termios

out_path = sys.argv[1] or "/tmp/tui-journey.log"
KEY_SECS = 1.6

pid, fd = pty.fork()
if pid == 0:  # child: run the real TUI
    os.execvp("npx", ["npx", "tsx", "src/tui/main.tsx"])

# Force the pty line discipline raw (no echo, no canonical buffering) so the
# app receives each key immediately. Ink's own setRawMode is best-effort.
attrs = termios.tcgetattr(fd)
attrs[0] &= ~(termios.BRKINT | termios.ICRNL | termios.INPCK | termios.ISTRIP | termios.IXON)
attrs[1] &= ~termios.OPOST
attrs[2] &= ~(termios.CSIZE | termios.PARENB)
attrs[2] |= termios.CS8
attrs[3] &= ~(termios.ECHO | termios.ICANON | termios.IEXTEN | termios.ISIG)
termios.tcsetattr(fd, termios.TCSANOW, attrs)

frames = bytearray()

def drain(sec):
    # continuously DRAIN while waiting so the pty buffer can never fill
    # (a full buffer blocks Ink's stdout writes and drops subsequent keys)
    out = bytearray()
    end = time.time() + sec
    while True:
        left = end - time.time()
        if left <= 0:
            break
        if select.select([fd], [], [], min(left, 0.2))[0]:
            try:
                chunk = os.read(fd, 65536)
            except OSError:
                break
            if not chunk:
                break
            frames.extend(chunk)
            out.extend(chunk)
    return bytes(out)

def send(seq):
    for key in seq:
        drain(KEY_SECS)          # wait for the current render to settle
        os.write(fd, key.encode())

try:
    drain(5)                    # tsx cold start is slow (~3s); wait it out
    send(["p"])                      # menu -> practice
    send(list("sssss"))
    # ^ movement: all -> Basic & word movement -> Within a line ->
    send(["c"])                      # -> insertion
    send(["s"])                      # -> Insert & append
    send(["c"])                      # -> editing
    send(["s"])                      # -> Characters & words
    send(["c"])                      # -> text objects
    send(["s"])                      # -> Words
    send(["c"])                      # -> visual
    send(["s"])                      # -> Character selections
    send(["j"])                      # move down once
    send(["k"])                      # back up
    send(["q"])                      # quit (kills the app)
    drain(1.0)
finally:
    try:
        os.close(fd)
    except OSError:
        pass
    try:
        os.waitpid(pid, 0)
    except ChildProcessError:
        pass

with open(out_path, "wb") as f:
    f.write(bytes(frames))
print(f"journey complete: {out_path} ({len(frames)} bytes captured)")
PY
# commit-187: chore: TUI pty journey script for E2E testing

# commit-184: chore: TUI pty journey script for E2E testing

# c184: chore: TUI pty journey script for E2E testing
