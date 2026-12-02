#!/usr/bin/env bash
# Build the GitHub Pages site into an output folder (default: _site).
# The site is static: this copies site/, examples/README.md and the example reports the viewer loads,
# so the page always shows the toolkit's own output for this commit. Run `npm run examples` first.
# It also checks that every local file index.html references and every report viewer.js names exists.
set -euo pipefail

script_dir="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd -P)"
repo_dir="$(cd -- "$script_dir/.." && pwd -P)"
out="${1:-$repo_dir/_site}"

case "$out" in
  ''|/|"$repo_dir"|"$repo_dir/") printf 'Refusing to build into %s\n' "$out" >&2; exit 2 ;;
esac

rm -rf -- "$out"
mkdir -p -- "$out/reports"
cp -R "$repo_dir/site/." "$out/"
# GitHub Pages: serve files as they are, without Jekyll.
touch "$out/.nojekyll"
cp "$repo_dir/examples/README.md" "$out/reports/examples.md"

missing=0
while IFS= read -r ref; do
  case "$ref" in
    ''|http://*|https://*|mailto:*|data:*|//*|\#*) continue ;;
  esac
  ref="${ref%%#*}"
  if [[ ! -e "$out/$ref" ]]; then
    printf 'Missing site file %s referenced from index.html\n' "$ref" >&2
    missing=1
  fi
done < <(grep -oE '(href|src)="[^"]*"' "$out/index.html" | sed -E 's/^(href|src)="//; s/"$//')

# The reports the viewer names: the first field of each EXAMPLES row, ['dir', ...].
dirs="$(sed -n "s/^ *\['\([^']*\)',.*\],\{0,1\}$/\1/p" "$out/viewer.js" | grep '/results/' || true)"
if [[ -z "$dirs" ]]; then
  printf 'No EXAMPLES reports found in viewer.js\n' >&2
  missing=1
fi
for dir in $dirs; do
  src="$repo_dir/examples/$dir/report.md"
  if [[ ! -f "$src" ]]; then
    printf 'Missing report examples/%s/report.md named in viewer.js (run npm run examples first)\n' "$dir" >&2
    missing=1
    continue
  fi
  mkdir -p -- "$out/reports/$dir"
  # Reports can name files by absolute path; publish them relative to the repository.
  sed "s#$repo_dir/##g" "$src" > "$out/reports/$dir/report.md"
done
[[ "$missing" -eq 0 ]] || exit 1

printf 'Built site into %s\n' "$out"
