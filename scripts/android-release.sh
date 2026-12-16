#!/usr/bin/env bash
# Publie une release GitHub par version Android (tag v0.<build>) et garde tout l'historique.
# Les nouveautés sont les titres des commits (= PR fusionnées) depuis la version précédente.
# Elles vont dans les notes de la release et dans version.json, que l'app lit pour annoncer
# la mise à jour et ce qu'elle apporte.
#
# Usage : scripts/android-release.sh <build> <sha>   (robliv.apk dans le dossier courant)
# Variables : GH_TOKEN, GITHUB_REPOSITORY.
set -euo pipefail

build="$1"
sha="$2"
repo="$GITHUB_REPOSITORY"
tag="v0.$build"
apk_url="https://github.com/$repo/releases/download/$tag/robliv.apk"
work="$(mktemp -d)"

git fetch --quiet --unshallow --tags 2>/dev/null || git fetch --quiet --tags

# Version précédente : dernier tag v0.* ; avant la première, l'ancienne release unique.
prev="$(git tag --list 'v0.*' --sort=-v:refname --merged "$sha" | head -1)"
if [ -z "$prev" ] && git rev-parse -q --verify refs/tags/android-latest >/dev/null; then
  prev=android-latest
fi
if [ -n "$prev" ]; then
  git log --no-merges --format=%s "$prev..$sha" >"$work/changes.txt"
else
  git log --no-merges --format=%s -n 1 "$sha" >"$work/changes.txt"
fi
# « Titre de la PR (#42) » -> « Titre de la PR »
sed -i -E 's/ \(#[0-9]+\)$//' "$work/changes.txt"

# Historique des nouveautés : on repart du version.json de la dernière release (40 versions).
mkdir -p "$work/prev"
gh release download --repo "$repo" --pattern version.json --dir "$work/prev" 2>/dev/null ||
  echo '{}' >"$work/prev/version.json"
jq -n \
  --argjson build "$build" \
  --arg url "$apk_url" \
  --arg date "$(date -u +%F)" \
  --rawfile items "$work/changes.txt" \
  --slurpfile prev "$work/prev/version.json" '
  {
    build: $build,
    url: $url,
    changes: (
      [{ build: $build, date: $date, items: ($items | split("\n") | map(select(length > 0))) }]
      + ([($prev[0].changes // [])[] | select(.build < $build)])
    )[:40]
  }' >version.json

{
  echo "## Nouveautés"
  echo
  if [ -s "$work/changes.txt" ]; then sed 's/^/- /' "$work/changes.txt"; else echo "- Corrections internes"; fi
  echo
  echo "APK généré automatiquement depuis \`main\` (${sha:0:7})."
} >"$work/notes.md"

gh release create "$tag" robliv.apk version.json \
  --repo "$repo" \
  --title "Robliv 0.$build" \
  --notes-file "$work/notes.md" \
  --target "$sha" \
  --latest

# Compatibilité : les versions de l'app d'avant la v0.$build lisent
# releases/download/android-latest/version.json. On met cette release à jour sur place
# (pré-version, pour ne pas passer devant la dernière version dans la liste).
if gh release view android-latest --repo "$repo" >/dev/null 2>&1; then
  gh release upload android-latest robliv.apk version.json --repo "$repo" --clobber
  gh release edit android-latest --repo "$repo" --prerelease --latest=false \
    --title "Lien stable pour les anciennes versions de l'app" \
    --notes "Gardée pour les versions de Robliv qui cherchent leurs mises à jour ici. La dernière version est toujours sur https://github.com/$repo/releases/latest."
fi
