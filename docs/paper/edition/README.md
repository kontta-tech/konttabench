# KonttaBench paper, journal edition

A designed edition of the KonttaBench paper: an online HTML version and a print PDF (A4, two columns), with a
summary page, pull quotes, margin notes and ten figures. The arXiv LaTeX (`../main.tex`) is the source of
truth and is not modified: the edition reads it, with its inputs (`coverage.tex`, `commitment.tex`, `pilots.tex`,
`results.tex`, `design.tex`, `power.tex`, `prior.tex`), the data files `design.json` and `power.json` written by the
same scripts, and `refs.bib`, every time it is built.

## Files

| File | What it is |
|---|---|
| `build.mjs` | Builds `index.html` (self-contained: fonts and CSS inlined) and, with `--pdf`, the print PDF. Exports `renderEdition()` for the site build. |
| `tex.mjs` | Reader for the LaTeX subset `main.tex` uses (sections, run-in paragraphs, lists, tables, figure macros, the significance statement, citations, refs, footnote, inline math). It stops on any command it does not know, so no text is lost silently. |
| `figures.mjs` | The figures, drawn from data with code (SVG, and HTML for the worked cases). |
| `edition.css` | Screen and print styles, scoped to `.ed`. |
| `index.html` | Built output (standalone). |

## Rebuild

From the repository root:

```sh
node docs/paper/edition/build.mjs                  # index.html
node docs/paper/edition/build.mjs --pdf out.pdf    # + PDF with headless Chrome
node docs/paper/edition/build.mjs --publish        # + PDF to $TMPDIR/kb-edition/ and
                                                   #   site/static/paper/konttabench-edition.pdf
node site/src/build.mjs && node site/src/check.mjs   # site: /paper/edition
```

Chrome is taken from `/Applications/Google Chrome.app` (override with `CHROME=`); its profile lives in
`$TMPDIR/kb-edition/chrome-profile` (override with `KB_EDITION_TMP=`). Rebuild the PDF with
`--publish` whenever the paper, the data or the styles change, and commit `site/static/paper/`.

On konttabench.org the edition is served at `/paper/edition` (English only; the language switch goes to `/es/paper`)
with `/css/edition.css`, and the PDF at `/paper/konttabench-edition.pdf`. Both `/paper` and `/es/paper` link to them.

## Faithfulness

- Text, numbers, sections, tables and references come from the LaTeX source at build time. Citations are numbered in
  order of first citation (journal style); the reference list holds exactly the cited entries of `refs.bib`.
- Added for this edition only: the standfirst, the structured summary (every sentence quoted verbatim from the abstract
  and the introduction; the build fails if a quoted sentence is no longer in the paper), pull quotes (verbatim),
  margin notes, figures and their captions, and a colophon.
- One wording change, for the konttabench.org copy rules: "pending invoices" (§4, Levels) reads "unpaid invoices"
  (`COPY_RULES` in `build.mjs`). The arXiv text keeps its wording.

## Figures and their data

Every number in a figure is read from a repository file, and `loadData()` / `loadDesign()` stop the build if the files
disagree with the paper's generated macros. Figures are numbered in order of appearance when the page is assembled.
Three of them render figures of `main.tex` (TikZ there, SVG or HTML here) and use the paper's own caption; the others
exist only in this edition.

| Figure | Content | Data |
|---|---|---|
| 1 | How a case works (illustration, edition only) | the §1 example (7,650 € stated, 7,560 € correct) |
| 2 | Three worked public cases (`\kbCasesFigure`) | `design.json`, from the committed case, fixture, expected and environment files |
| 3 | The autonomy ladder L1–L7 with public counts (`\kbLadderFigure`) | `design.json` (`coverage.json`) |
| 4 | Pipeline: generator, hidden world, oracle, renderer, harness, reference solvers, scoring, metrics | none (schematic of §3–§6) |
| 5 | Coverage matrix, 52 generators × 6 territories | `coverage.json` |
| 6 | What makes the cases hard: planted difficulties by class (`\kbHardnessFigure`) | `design.json` (mutation labels of the regenerated public set) |
| 7 | Input modalities and the public mix | `manifests/v1.0/public.modalities.json` |
| 8 | Commit–reveal timeline, drand round 6819446 | `manifests/v1.0/commitment.json` |
| 9 | Governance safeguards (schematic) | none (schematic of §9) |
| 10 | Cost pilots: truncation, cost against projection, cost by level | `pilots.tex` (from `runs/pilot-1.0-cost*/`) |

Figure 10 shows cost, tokens and truncation only: no pass rates and no comparison between models, as both
preregistrations require. Its panel C sums the two model runs of the pilot cost table per level.
