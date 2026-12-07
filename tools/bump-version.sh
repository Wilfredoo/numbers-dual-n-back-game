#!/usr/bin/env bash
# Set the app version everywhere it appears. Usage: tools/bump-version.sh 1.13
# Run it for every release: the new number also renames the service worker cache,
# so installed apps download the new files and show the "new version" banner.
set -euo pipefail
cd "$(dirname "$0")/.."
NEW="${1:?usage: tools/bump-version.sh <version, e.g. 1.13>}"
[[ "$NEW" =~ ^[0-9]+\.[0-9]+$ ]] || { echo "version must look like 1.13" >&2; exit 1; }
OLD=$(sed -n "s/^export const VERSION = '\(.*\)';/\1/p" js/version.js)
sed -i.bak "s/^export const VERSION = '.*';/export const VERSION = '$NEW';/" js/version.js
printf '{ "version": "%s" }\n' "$NEW" > version.json
sed -i.bak "s/^const VERSION = '.*';/const VERSION = '$NEW';/" sw.js
sed -i.bak "s/Orca Smart $OLD/Orca Smart $NEW/g" manifest.webmanifest index.html
rm -f js/version.js.bak sw.js.bak manifest.webmanifest.bak index.html.bak
echo "Version $OLD -> $NEW"
