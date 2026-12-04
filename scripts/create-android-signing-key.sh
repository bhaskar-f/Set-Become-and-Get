#!/bin/sh
# Creates the permanent key that signs the Android app and stores it in GitHub's secrets.
# Run it yourself. Every future update must be signed with the same key: back up the folder.
# Running it again keeps the existing key and only stores it in GitHub again.
set -eu
dir="${1:-$HOME/setbget-signing}"
# The GitHub tool needs to know which repository this is, wherever the script is started from.
cd "$(dirname "$0")/.."

if [ -f "$dir/setbget.p12" ] && [ -f "$dir/password.txt" ]; then
  echo "Using the key already in $dir."
else
  umask 077
  mkdir -p "$dir"
  openssl rand -hex 24 > "$dir/password.txt"
  openssl req -x509 -newkey rsa:4096 -nodes -days 10000 -subj "/CN=Set Become Get" \
    -keyout "$dir/key.pem" -out "$dir/cert.pem" 2>/dev/null
  openssl pkcs12 -export -name setbget -inkey "$dir/key.pem" -in "$dir/cert.pem" \
    -out "$dir/setbget.p12" -passout "file:$dir/password.txt"
  rm "$dir/key.pem" "$dir/cert.pem"
fi
if [ "${SKIP_GITHUB:-}" = "1" ]; then
  echo "Key ready in $dir (GitHub secrets not set)."
  exit 0
fi
base64 < "$dir/setbget.p12" | gh secret set ANDROID_KEYSTORE_BASE64
tr -d '\n' < "$dir/password.txt" | gh secret set ANDROID_KEYSTORE_PASSWORD
echo "Done. Now copy the folder $dir somewhere safe (a USB drive or password manager)."
