#!/bin/sh
# Turns the computer's X display into a desktop someone can see and drive: a window manager, a
# terminal, a file manager, and a VNC server fronted by noVNC on port 6080.
#
# The display belongs to the app (Xvfb, allocated with -displayfd), so this waits for the socket
# rather than starting one of its own — two X servers on :0 would fight and the browser would lose.
set -u
exec >>/tmp/desktop.log 2>&1
echo "desktop: starting"

display=""
i=0
while [ "$i" -lt 120 ]; do
  for sock in /tmp/.X11-unix/X*; do
    [ -e "$sock" ] || continue
    display=":${sock##*X}"
    break 2
  done
  i=$((i + 1))
  sleep 1
done
if [ -z "$display" ]; then
  echo "desktop: no X display appeared; giving up"
  exit 1
fi
export DISPLAY="$display"
echo "desktop: using $display"

icewm --replace &
sleep 1
xterm -geometry 110x32+40+40 -T "Flag — Terminal" -e bash -l &
pcmanfm /workspace &
x11vnc -display "$display" -forever -shared -nopw -rfbport 5900 -localhost -quiet &
websockify --web=/usr/share/novnc 6080 127.0.0.1:5900 &

echo "desktop: up (vnc 5900, novnc 6080)"
wait
