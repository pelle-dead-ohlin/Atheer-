#!/data/data/com.termux/files/usr/bin/bash
# Runs Atheer on an Android phone, inside the Termux app.
# The first run installs it. After that, type "atheer" to see the commands.
set -euo pipefail
umask 077

die() { echo "$*" >&2; exit 1; }
[[ "${PREFIX:-}" == *com.termux* ]] || die "Run this inside the Termux app on your Android phone."

package="${ATHEER_PACKAGE:-https://github.com/pelle-dead-ohlin/Atheer-/releases/download/phone/atheer-phone.tar.gz}"
base="$HOME/atheer"
settings="$base/settings.env"
token_file="$base/tunnel-token"
boot_file="$HOME/.termux/boot/atheer"
export SVDIR="$PREFIX/var/service" LOGDIR="$PREFIX/var/log"

setting() { if [ -f "$settings" ]; then sed -n "s/^$1=//p" "$settings"; fi; }

save_setting() {
  touch "$settings"
  { grep -v "^$1=" "$settings" || true; echo "$1=$2"; } > "$settings.new"
  mv "$settings.new" "$settings"
}

# Reads a pasted secret into $reply without showing it
ask() {
  reply=
  read -rsp "$1" reply || true
  echo
  reply="${reply//[[:space:]]/}"
}

need_tools() {
  local missing=()
  command -v node > /dev/null || missing+=(nodejs-lts)
  command -v sv-enable > /dev/null || missing+=(termux-services)
  [ ${#missing[@]} -eq 0 ] || pkg install -y "${missing[@]}"
  node -e 'process.exit(parseInt(process.versions.node) >= 22 ? 0 : 1)' ||
    die "Node.js is too old or did not start. Run this, then try again: pkg upgrade"
}

free_port() {
  node -e '
    const net = require("net");
    const attempt = (port) => net.createServer()
      .once("error", () => attempt(port + 1))
      .listen(port, "127.0.0.1", function () { this.close(() => console.log(port)); });
    attempt(3000);'
}

# Termux keeps a service running, restarts it after a crash, and stores its messages
write_service() {
  local dir="$SVDIR/$1"
  mkdir -p "$dir/log"
  printf '%s\n' "#!$PREFIX/bin/sh" "exec 2>&1" "$2" > "$dir/run"
  chmod 700 "$dir/run"
  ln -sf "$PREFIX/share/termux-services/svlogger" "$dir/log/run"
}

# Turns a service on, now and after every reboot. The second word can be "restart".
start_service() {
  rm -f "$SVDIR/$1/down"
  termux-wake-lock > /dev/null 2>&1 || true # keeps the server awake while the screen is off
  service-daemon start > /dev/null 2>&1 || true # fails harmlessly when it already runs
  for _ in $(seq 20); do
    [ ! -e "$SVDIR/$1/supervise/ok" ] || break
    sleep 1
  done
  sv -w 20 "${2:-up}" "$1" > /dev/null || true # the callers check whether it really works
}

# Turns a service off, also after a reboot. The second word can be "exit", to end its supervisor too.
stop_service() {
  [ -d "$SVDIR/$1" ] || return 0
  touch "$SVDIR/$1/down"
  sv -w 20 "${2:-down}" "$1" > /dev/null || true
}

start_all() {
  start_service atheer
  [ ! -d "$SVDIR/atheer-tunnel" ] || start_service atheer-tunnel
}

page_opens() { curl -fs -m 5 -o /dev/null "http://127.0.0.1:$(setting ATHEER_PORT)/"; }
tunnel_ready() { curl -fs -m 5 -o /dev/null http://127.0.0.1:20240/ready; }

# wait_for <seconds> <check>
wait_for() {
  local end=$((SECONDS + $1))
  until "$2"; do
    [ "$SECONDS" -lt "$end" ] || return 1
    sleep 1
  done
}

ask_key() {
  ask "Paste your Gemini API key and press Enter (it stays hidden): "
  if [ -z "$reply" ]; then
    echo "No key saved. Everything except the AI replies works without one. Add it later with: atheer key"
    return
  fi
  save_setting GEMINI_API_KEY "$reply"
  echo "Saved. The key ends in ${reply: -4}."
}

install_app() {
  need_tools
  mkdir -p "$base"
  if [ -z "$(setting ATHEER_PORT)" ]; then
    save_setting ATHEER_HOST 127.0.0.1
    save_setting ATHEER_PORT "$(free_port)"
    ask_key
  fi

  echo "Downloading Atheer..."
  rm -rf "$base/app.new"
  mkdir -p "$base/app.new"
  if ! { curl -fsSL "$package" | tar -xz -C "$base/app.new" &&
    node --check "$base/app.new/server.cjs" && [ -s "$base/app.new/dist/index.html" ]; }; then
    die "The download failed, so nothing was changed. Check the internet connection and try again."
  fi
  rm -rf "$base/app.old"
  [ ! -d "$base/app" ] || mv "$base/app" "$base/app.old"
  mv "$base/app.new" "$base/app"

  write_service atheer "cd $base/app && NODE_ENV=production exec $PREFIX/bin/node --env-file=$settings server.cjs"
  mkdir -p "$(dirname "$boot_file")"
  printf '%s\n' "#!$PREFIX/bin/sh" "termux-wake-lock" ". $PREFIX/etc/profile.d/start-services.sh" > "$boot_file"
  chmod 700 "$boot_file"

  start_service atheer restart
  if ! wait_for 30 page_opens; then
    if [ -d "$base/app.old" ]; then
      rm -rf "$base/app"
      mv "$base/app.old" "$base/app"
      start_service atheer restart
      die "The new version did not start, so the previous one is running again."
    fi
    show_logs
    die "Atheer did not start. The messages above say why."
  fi

  # Last, so a failed first install can simply be run again
  cp "$base/app/atheer.sh" "$PREFIX/bin/atheer.new"
  chmod 700 "$PREFIX/bin/atheer.new"
  mv "$PREFIX/bin/atheer.new" "$PREFIX/bin/atheer"
}

connect_tunnel() {
  local token
  command -v cloudflared > /dev/null || pkg install -y cloudflared
  ask "Paste the install command or token from Cloudflare and press Enter (it stays hidden): "
  token="$(grep -oE 'eyJ[A-Za-z0-9+/=_-]+' <<< "$reply" | tail -n 1 || true)"
  [ -n "$token" ] || die "There is no tunnel token in that. A token starts with eyJ."
  printf '%s' "$token" > "$token_file"
  write_service atheer-tunnel "exec $PREFIX/bin/cloudflared tunnel --no-autoupdate --metrics 127.0.0.1:20240 run --token-file $token_file"
  echo "Connecting to Cloudflare. This can take a minute..."
  start_service atheer-tunnel restart
  if ! wait_for 90 tunnel_ready; then
    show_logs
    stop_service atheer-tunnel exit
    rm -rf "$SVDIR/atheer-tunnel" "$token_file"
    die "The tunnel did not connect. Check the internet connection, copy the token from Cloudflare again, and rerun: atheer tunnel"
  fi
  echo "Connected. Two steps are left, in a browser:"
  echo "  1. Cloudflare: in this tunnel's Routes, add a published application with the"
  echo "     Service URL http://127.0.0.1:$(setting ATHEER_PORT)"
  echo "  2. Firebase: add that web address under Authentication > Settings > Authorized domains."
  echo "     Without this, nobody can sign in there."
}

show_logs() {
  local name
  for name in atheer atheer-tunnel; do
    [ -f "$LOGDIR/sv/$name/current" ] || continue
    echo "--- $name"
    tail -n 25 "$LOGDIR/sv/$name/current"
  done
}

show_status() {
  local key
  key="$(setting GEMINI_API_KEY)"
  if page_opens; then
    echo "Atheer is running on this phone (version $(cat "$base/app/VERSION"))."
  else
    echo "Atheer is not running. Start it with: atheer start"
  fi
  echo "  Local address  http://127.0.0.1:$(setting ATHEER_PORT)"
  echo "  AI key         $(if [ -n "$key" ]; then echo "saved, ends in ${key: -4}"; else echo "none, add it with: atheer key"; fi)"
  echo "  Web address    $(if [ ! -f "$token_file" ]; then echo "none, add it with: atheer tunnel"
    elif tunnel_ready; then echo "connected through Cloudflare"
    else echo "not connected, see: atheer logs"; fi)"
  echo "Commands: atheer update, key, tunnel, logs, stop, start, remove"
}

main() {
  if [ ! -x "$PREFIX/bin/atheer" ]; then
    install_app
    show_status
    return
  fi
  case "${1:-status}" in
    status) show_status ;;
    update)
      install_app
      start_all
      show_status
      ;;
    key)
      ask_key
      start_service atheer restart
      wait_for 30 page_opens || true
      show_status
      ;;
    tunnel) connect_tunnel ;;
    logs) show_logs ;;
    start)
      start_all
      wait_for 30 page_opens || true
      show_status
      ;;
    stop)
      stop_service atheer
      stop_service atheer-tunnel
      echo "Atheer is stopped, also after a reboot. Start it again with: atheer start"
      ;;
    remove)
      stop_service atheer exit
      stop_service atheer-tunnel exit
      rm -rf "$SVDIR/atheer" "$SVDIR/atheer-tunnel" "$base/app" "$base/app.old" "$boot_file" "$PREFIX/bin/atheer"
      echo "Atheer is removed. Your keys are still in $base. Delete that folder if you no longer need them."
      ;;
    *) die "Unknown command: $1. Try: atheer update, key, tunnel, logs, stop, start or remove" ;;
  esac
}

main "$@"
