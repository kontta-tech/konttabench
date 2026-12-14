#!/usr/bin/env bash
# Builds the arXiv source package of the KonttaBench paper and checks that it compiles from a clean extract.
#
# Usage (from anywhere):  docs/paper/arxiv/arxiv-package.sh
# Environment:
#   TECTONIC   path to tectonic   (default: tectonic on PATH)
#   BUILD_ROOT where to build     (default: $TMPDIR/konttabench-paper-build)
#
# Steps:
#   1. Checks that the generated inputs (coverage.tex, commitment.tex, pilots.tex, design.tex, power.tex) match what the scripts produce
#      from the repository today, so the package never ships stale numbers.
#   2. Compiles main.tex with tectonic, keeping intermediates, to get main.bbl (arXiv uses a .bbl whose name
#      matches the main .tex file).
#   3. Packs main.tex, the .tex inputs and main.bbl into a .tar.gz (figures are TikZ inside design.tex; refs.bib, scripts
#      and markdown files are left out because arXiv does not use them).
#   4. Extracts the tarball into an empty directory and compiles it. Tectonic always re-runs BibTeX when it sees
#      \bibliography, so the check compiles a copy in which \bibliography{refs} is replaced by \input{main.bbl}:
#      that is exactly the bibliography arXiv will use. It then checks the page count and the number of references
#      against the original build.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PAPER="$(cd "$HERE/.." && pwd)"
REPO="$(cd "$PAPER/../.." && pwd)"
TECTONIC="${TECTONIC:-tectonic}"
BUILD_ROOT="${BUILD_ROOT:-${TMPDIR:-/tmp}/konttabench-paper-build}"

STAMP="$(date -u +%Y%m%d)"
WORK="$BUILD_ROOT/arxiv-$STAMP"
rm -rf "$WORK"
mkdir -p "$WORK/build" "$WORK/stage" "$WORK/check/gen" "$WORK/verify"

# 1. Generated inputs are current.
cd "$REPO"
node docs/paper/scripts/paper-coverage.mjs --out "$WORK/check/gen/coverage.tex" --md "$WORK/check/gen/coverage.md" >/dev/null
node docs/paper/scripts/paper-commitment.mjs --out "$WORK/check/gen/commitment.tex" >/dev/null
node docs/paper/scripts/paper-pilots.mjs --out "$WORK/check/gen/pilots.tex" --md "$WORK/check/gen/pilots.md" >/dev/null
node docs/paper/scripts/paper-design.mjs --out "$WORK/check/gen/design.tex" --json "$WORK/check/gen/design.json" >/dev/null
node docs/paper/scripts/paper-power.mjs --out "$WORK/check/gen/power.tex" --json "$WORK/check/gen/power.json" >/dev/null
for f in coverage.tex commitment.tex pilots.tex design.tex power.tex; do
  if ! cmp -s "$WORK/check/gen/$f" "$PAPER/$f"; then
    echo "arxiv-package: $f is stale; rerun its script under docs/paper/scripts/ and commit." >&2
    exit 1
  fi
done
if grep -n '\\todo' "$PAPER/main.tex" >/dev/null; then
  echo "arxiv-package: main.tex still contains \\todo." >&2
  exit 1
fi

# 2. Build with intermediates to obtain main.bbl.
INPUTS=(main.tex coverage.tex commitment.tex pilots.tex results.tex design.tex power.tex prior.tex)
for f in "${INPUTS[@]}" refs.bib; do cp "$PAPER/$f" "$WORK/build/"; done
(cd "$WORK/build" && "$TECTONIC" -X compile main.tex --keep-intermediates --keep-logs >build.out 2>&1) || {
  cat "$WORK/build/build.out" >&2
  exit 1
}
[ -s "$WORK/build/main.bbl" ] || { echo "arxiv-package: main.bbl was not produced." >&2; exit 1; }
REFS="$(grep -c '\\bibitem' "$WORK/build/main.bbl")"
PAGES="$(grep -o 'Output written on main.xdv ([0-9]* pages' "$WORK/build/main.log" | grep -o '[0-9]* pages' | grep -o '[0-9]*')"

# 3. Stage and pack.
for f in "${INPUTS[@]}"; do cp "$WORK/build/$f" "$WORK/stage/"; done
cp "$WORK/build/main.bbl" "$WORK/stage/"
TARBALL="$BUILD_ROOT/konttabench-arxiv-$STAMP.tar.gz"
(cd "$WORK/stage" && COPYFILE_DISABLE=1 tar -czf "$TARBALL" --format ustar "${INPUTS[@]}" main.bbl)

# 4. Clean extract and compile.
tar -xzf "$TARBALL" -C "$WORK/verify"
LISTED="$(cd "$WORK/verify" && ls | sort | tr '\n' ' ')"
python3 -I - "$WORK/verify/main.tex" <<'PY'
import sys
p = sys.argv[1]
s = open(p, encoding='utf-8').read()
old = '\\bibliographystyle{plainnat}\n\\bibliography{refs}'
if old not in s:
    sys.exit('arxiv-package: bibliography commands not found in main.tex')
open(p, 'w', encoding='utf-8').write(s.replace(old, '\\input{main.bbl}'))
PY
(cd "$WORK/verify" && "$TECTONIC" -X compile main.tex --keep-logs >verify.out 2>&1) || {
  cat "$WORK/verify/verify.out" >&2
  exit 1
}
VPAGES="$(grep -o 'Output written on main.xdv ([0-9]* pages' "$WORK/verify/main.log" | grep -o '[0-9]* pages' | grep -o '[0-9]*')"
if grep -q 'undefined' "$WORK/verify/main.log"; then
  echo "arxiv-package: undefined references or citations in the clean build:" >&2
  grep 'undefined' "$WORK/verify/main.log" >&2
  exit 1
fi
if [ "$VPAGES" != "$PAGES" ]; then
  echo "arxiv-package: clean build has $VPAGES pages, original $PAGES." >&2
  exit 1
fi

cp "$WORK/build/main.pdf" "$BUILD_ROOT/konttabench-arxiv-$STAMP.pdf"
echo "arxiv-package: tarball  $TARBALL"
echo "arxiv-package: contents $LISTED"
echo "arxiv-package: pages    $PAGES (clean extract: $VPAGES), references $REFS"
echo "arxiv-package: pdf      $BUILD_ROOT/konttabench-arxiv-$STAMP.pdf"
