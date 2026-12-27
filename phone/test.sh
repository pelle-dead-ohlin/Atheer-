#!/data/data/com.termux/files/usr/bin/bash
# Installs the packed phone version in a Termux container and tries every command.
# Run by .github/workflows/phone.yml.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
out="$HOME/output.txt"
key=made-up-key-1234
export ATHEER_PACKAGE="file://$repo/atheer-phone.tar.gz"
export SVDIR="$PREFIX/var/service" LOGDIR="$PREFIX/var/log"

fail() { echo "FAILED: $*"; cat "$out"; exit 1; }
says() { grep -qF -- "$1" "$out" || fail "this message is missing: $1"; }
hides() { ! grep -qF -- "$1" "$out" || fail "a secret was shown"; }
page_on() { curl -fs -m 5 "http://127.0.0.1:$1/" | grep -q 'id="root"'; }
closed() { ! page_on 3000; }
answer() { curl -s -m 5 -o /dev/null -w '%{http_code}' "$@" || true; }

# within <seconds> <check...>
within() {
  local end=$((SECONDS + $1))
  shift
  until "$@"; do
    [ "$SECONDS" -lt "$end" ] || return 1
    sleep 1
  done
}

echo "== First install"
pkg upgrade -y < <(yes "") > "$out" 2>&1 || fail "pkg upgrade stopped" # the README's first line, pressing Enter
bash "$repo/phone/atheer.sh" <<< "$key" > "$out" 2>&1 || fail "the install stopped"
says "Atheer is running on this phone"
says "saved, ends in 1234"
hides "$key"
page_on 3000 || fail "the page does not open"
[ "$(answer -X POST http://127.0.0.1:3000/api/gemini/chat)" = 401 ] || fail "the AI is open to people who are not signed in"
[ "$(stat -c %a "$HOME/atheer/settings.env")" = 600 ] || fail "the file with the key is readable by others"

echo "== After a crash"
old="$(cat "$SVDIR/atheer/supervise/pid")"
kill -9 "$old"
restarted() { [ "$(cat "$SVDIR/atheer/supervise/pid")" != "$old" ] && page_on 3000; }
within 20 restarted || fail "it did not restart after a crash"

echo "== After a reboot"
service-daemon stop > /dev/null
within 10 closed || fail "it kept running, so this check proves nothing"
sh "$HOME/.termux/boot/atheer" > /dev/null 2>&1
within 30 page_on 3000 || fail "it did not start after a reboot"

echo "== Stop, reboot, start"
atheer stop > "$out" 2>&1
within 10 closed || fail "it did not stop"
service-daemon restart > /dev/null
sleep 5
closed || fail "it came back after a reboot although it was stopped"
atheer start > "$out" 2>&1
says "Atheer is running on this phone"

echo "== Updates"
version="$(cat "$HOME/atheer/app/VERSION")"
mkdir "$HOME/pack"
tar -xzf "$repo/atheer-phone.tar.gz" -C "$HOME/pack"
update_with() { ATHEER_PACKAGE="file://$1" atheer update > "$out" 2>&1; }

echo "process.exit(1)" > "$HOME/pack/server.cjs"
tar -czf "$HOME/broken.tar.gz" -C "$HOME/pack" .
! update_with "$HOME/broken.tar.gz" || fail "a version that does not start was accepted"
says "the previous one is running again"
within 20 page_on 3000 || fail "the previous version is not running"

! update_with "$HOME/missing.tar.gz" || fail "a failed download was accepted"
says "nothing was changed"
atheer > "$out" 2>&1
says "Atheer is running on this phone (version $version)"

cp "$HOME/atheer/app/server.cjs" "$HOME/pack/"
echo "newer" > "$HOME/pack/VERSION"
tar -czf "$HOME/newer.tar.gz" -C "$HOME/pack" .
update_with "$HOME/newer.tar.gz" || fail "a good update stopped"
says "Atheer is running on this phone (version newer)"
says "saved, ends in 1234"

echo "== Tunnel"
! atheer tunnel <<< "not a token" > "$out" 2>&1 || fail "text without a token was accepted"
says "no tunnel token"
# Well formed but made up: cloudflared starts, and Cloudflare turns it away
token="$(printf '{"a":"%032d","t":"00000000-0000-4000-8000-000000000000","s":"bWFkZS11cA=="}' 0 | base64 -w 0)"
atheer tunnel <<< "cloudflared service install $token" > "$out" 2>&1 &
tunnel=$!
waiting() { [ "$(answer http://127.0.0.1:20240/ready)" = 503 ]; }
within 120 waiting || fail "cloudflared did not start"
! wait "$tunnel" || fail "a made-up token was accepted"
says "The tunnel did not connect"
hides "$token"
[ ! -e "$HOME/atheer/tunnel-token" ] || fail "the refused token was kept"
page_on 3000 || fail "the tunnel stopped Atheer itself"

echo "== Remove"
atheer remove > "$out" 2>&1
within 10 closed || fail "it kept running"
[ ! -e "$PREFIX/bin/atheer" ] || fail "the command is still there"
[ -s "$HOME/atheer/settings.env" ] || fail "the key was deleted"

echo "== Without a key, next to another server on port 3000"
rm -rf "$HOME/atheer"
node -e 'require("http").createServer((req, res) => res.end("other")).listen(3000)' &
within 10 curl -fs -o /dev/null http://127.0.0.1:3000/ || fail "the other server did not start"
bash "$repo/phone/atheer.sh" < /dev/null > "$out" 2>&1 || fail "the install stopped"
says "none, add it with: atheer key"
page_on 3001 || fail "it did not move to port 3001"

echo "All phone checks passed"
