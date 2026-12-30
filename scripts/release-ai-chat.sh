#!/usr/bin/env bash
# Builds packages/ai-chat and pushes it as the tag ai-chat-v<version>, which the apps install from GitHub.
# The tag points to a commit of its own that holds only the built package.
set -euo pipefail
root="$(cd "$(dirname "$0")/.." && pwd)"
pkg="$root/packages/ai-chat"
tag="ai-chat-v$(node -p "require('$pkg/package.json').version")"

if [ -n "$(git -C "$root" ls-remote --tags origin "refs/tags/$tag")" ]; then
  echo "$tag is already released: raise the version in packages/ai-chat/package.json" >&2
  exit 1
fi

pnpm --dir "$pkg" typecheck
pnpm --dir "$pkg" test
pnpm --dir "$pkg" build

out="$(mktemp -d)"
trap 'rm -rf "$out"' EXIT
mkdir -p "$out/src"
cp -R "$pkg/dist" "$pkg/README.md" "$out/"
cp "$pkg/src/ai-chat.css" "$out/src/"
# Scripts and dev dependencies are of no use to the apps.
node -e '
  const p = require(process.argv[1]);
  delete p.scripts; delete p.devDependencies;
  require("node:fs").writeFileSync(process.argv[2], JSON.stringify(p, null, 2) + "\n");
' "$pkg/package.json" "$out/package.json"

export GIT_INDEX_FILE="$out/.index"
git -C "$root" --work-tree="$out" add -f package.json README.md dist src
commit="$(git -C "$root" commit-tree "$(git -C "$root" write-tree)" -m "release: $tag")"
unset GIT_INDEX_FILE
git -C "$root" tag "$tag" "$commit"
git -C "$root" push origin "refs/tags/$tag"
echo "Released $tag"
