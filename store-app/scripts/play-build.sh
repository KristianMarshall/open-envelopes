#!/usr/bin/env bash
# Builds the file Google Play takes (an app bundle, for every kind of phone),
# signed with the upload key. For the "Store app" workflow, after `expo
# prebuild`: the key comes from the repository's secrets (docs/ops/google-play.md).
#   STORE_UPLOAD_KEY           the .p12 file, in base64
#   STORE_UPLOAD_KEY_PASSWORD  its password
# Anything after the script's name goes to Gradle.
set -euo pipefail
cd "$(dirname "$0")/../android"

key=$(mktemp)
trap 'rm -f "$key"' EXIT
base64 -d <<<"$STORE_UPLOAD_KEY" >"$key"

# Wrong password or a damaged key: say so before the long build
if ! keytool -list -keystore "$key" -storepass:env STORE_UPLOAD_KEY_PASSWORD -alias upload >/dev/null; then
  echo "The upload key can't be opened: check both secrets, and that its alias is upload" >&2
  exit 1
fi

./gradlew bundleRelease "$@" \
  -Pandroid.injected.signing.store.file="$key" \
  -Pandroid.injected.signing.store.password="$STORE_UPLOAD_KEY_PASSWORD" \
  -Pandroid.injected.signing.key.alias=upload \
  -Pandroid.injected.signing.key.password="$STORE_UPLOAD_KEY_PASSWORD"

# Play refuses a file signed with the debug key, so make sure it is ours
bundle=app/build/outputs/bundle/release/app-release.aab
fingerprint() { sed -n 's/^\s*SHA256: //p' | head -1; }
ours=$(keytool -list -v -keystore "$key" -storepass:env STORE_UPLOAD_KEY_PASSWORD -alias upload | fingerprint)
theirs=$(keytool -printcert -jarfile "$bundle" | fingerprint)
if [ -z "$ours" ] || [ "$ours" != "$theirs" ]; then
  echo "The bundle isn't signed with the upload key" >&2
  exit 1
fi
echo "Signed with the upload key, SHA-256 $ours"
