#!/bin/sh
# Creates the permanent key that signs the Android app and stores it in GitHub's secrets.
# Run once, yourself. Every future update must be signed with the same key: back up the folder.
set -eu
dir="${1:-$HOME/setbget-signing}"
if [ -e "$dir/setbget.p12" ]; then
  echo "A key already exists in $dir. Not replacing it." >&2
  exit 1
fi
umask 077
mkdir -p "$dir"
openssl rand -hex 24 > "$dir/password.txt"
openssl req -x509 -newkey rsa:4096 -nodes -days 10000 -subj "/CN=Set Become Get" \
  -keyout "$dir/key.pem" -out "$dir/cert.pem" 2>/dev/null
openssl pkcs12 -export -name setbget -inkey "$dir/key.pem" -in "$dir/cert.pem" \
  -out "$dir/setbget.p12" -passout "file:$dir/password.txt"
rm "$dir/key.pem" "$dir/cert.pem"
if [ "${SKIP_GITHUB:-}" = "1" ]; then
  echo "Key created in $dir (GitHub secrets not set)."
  exit 0
fi
base64 < "$dir/setbget.p12" | gh secret set ANDROID_KEYSTORE_BASE64
tr -d '\n' < "$dir/password.txt" | gh secret set ANDROID_KEYSTORE_PASSWORD
echo "Done. Now copy the folder $dir somewhere safe (a USB drive or password manager)."
