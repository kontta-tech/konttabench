# KonttaBench: input modalities

*Methods note. Versión en castellano: [modalities.md](modalities.md).*

Real companies do not hand over clean YAML: they hand over PDF invoices, photographed or scanned receipts and messy spreadsheets. KonttaBench serves each case in an **input modality**:

| Modality | What the candidate gets | Cases it applies to |
|---|---|---|
| `text` | The fixture as YAML, as before | All |
| `pdf` | Each document as a native PDF (three styles: modern, classic, dot-matrix) and each table as a statement-like listing | Cases with documents or tables |
| `image` | Each document as a PNG: scanned, photographed on a desk, or a thermal receipt | Cases with documents |
| `xlsx` | Each table (bank statement, VAT registers, payroll, loan schedule…) as a spreadsheet | Cases with tables |

Environment cases (Agent and System tracks, with tools) are always served as text: their documents already sit behind the tools.

## What changes and what does not

Only the input changes. The case, its `expected` file, the oracle and the scoring are the same in every modality; no amount is recomputed or rounded. In the served fixture each rendered document reads `{doc_id, adjunto: <file>}` and each table `{adjunto: <file>}`; the rest of the YAML (company, policy, loose figures) is unchanged.

Values are written in Spanish formats and every transformation has an exact inverse: dates `dd/mm/aaaa`, amounts with dot thousands and comma decimals (`1.634,62 €`), foreign-currency amounts with their code (`12,34 USD`), sí/no. Strings are copied verbatim, including unreadable marks (`***`, `ILEGIBLE`), notes and the planted instructions of injection cases. Keys without a known Spanish label are shown under their own name with underscores as spaces, so their meaning is not altered.

**Fidelity proof** (package tests): for every public fixture, every fact it contains appears in every rendering and reads back to the same value: in the PDF text layer, in the XLSX cells and in the text drawn on the image. The pixels of an undegraded image also decode glyph by glyph to the drawn text, and no two glyphs can be confused (zero has a diagonal, the comma a tail). As an independent check, `pdftotext` (poppler) finds every fact in a sample of 475 PDFs, and openpyxl opens the spreadsheets.

## Realism

- **PDF**: header with number and date, parties, lines with base, rate and tax, a totals box with withholding, notes; long tables that run over pages and repeat their header; concept columns that wrap.
- **Image**: slight rotation, blur, paper texture, specks, shadow and vignetting, JPEG-like loss (quantised 8×8 DCT); receipts with fading thermal ink and missing dots.
- **XLSX**: merged title row, header fields, a stray empty column, amounts sometimes stored as text (`1.234,56` or `1.234,56 €`), dates mixed between date cells and day-month-year text (`16/04/2026`, `16-4-2026`), and sometimes a «Suma de las filas anteriores» row (the exact sum of the amounts shown, never any other figure). All of it stays unambiguous to a careful reader.

## Determinism

Rendering is a pure function of (fixture text, case id, modality, renderer version). The seed is `sha256("konttabench-render/<version>|<case>|<fixture sha256>|<modality>")`; every choice comes from the simulator's PRNG. The bytes are identical on any machine because the package writes its formats by hand (DEFLATE with fixed Huffman codes, grayscale PNG, ZIP with fixed timestamps, PDF with no date and no compression, XLSX) instead of using the system zlib, whose output depends on the build; and because the pixel arithmetic uses only addition, subtraction, multiplication, division and square root (sine and cosine by series). A test pins the sha256 of a synthetic case.

No dependency is added. PDFs use the standard fonts (Helvetica, Times, Courier), which are not embedded. Images use a 5×7 pixel font drawn for this package (original work, Apache-2.0).

## Assignment and mix

Each case draws its modality from a seed: `sha256("konttabench-render/modality|<case>|<fixture sha256>")` is mapped onto the modalities the case can take with relative weights `text 20 · pdf 30 · image 30 · xlsx 40` (XLSX weighs more because few cases have tables). On the public 1.0 set generated with `konttabench-sim@16` this gives 107 text (46 of which can only be text), 87 PDF, 76 image and 30 XLSX. The realised counts of each set are published in its modality manifest.

The hidden set uses the same function after the draw: its cases and fixtures come from the drand round and the committed salt, so its modalities are unknown before the draw and reproducible by anyone after it.

## Modality manifest

`<manifest>.modalities.json` accompanies the case manifest without changing it: it carries the case manifest's `manifest_sha256` (`base_manifest_sha256`), the renderer version, the weights, the counts and, per case, the eligible modalities, the assigned one, the sha256 of the served fixture and the name, type, size and sha256 of every file. It is sealed like a case manifest. The harness renders each case again when it runs it and compares byte for byte: any difference makes the case `invalid_case`.

## Robustness metric: same case, text vs rendered

Run the same candidate twice on the same manifest: `--modality text` and `--modality assigned`. `modality-gap` pairs the cases served rendered and reports the success rate as text and rendered, the difference, the cases right in only one of the two, McNemar and a paired bootstrap by family, per modality. Ambiguous cases stay out, as in main accuracy.

## Adapters and tracks

- **Model** (OpenRouter adapter and reference harness): images go as `image_url` parts; PDFs as `file` parts (OpenRouter's documented PDF input) or, with `--pdf-input text`, as their text layer extracted from the same bytes, for models without file input; spreadsheets as a cell-by-cell text view (chat APIs have no XLSX part). Without attachments the message is exactly what it always was.
- **Agent and System**: `konttabench export` writes, per case, the served fixture and the real files.
- The Kontta product adapter is seeded from the text: it runs the text modality only, and a rendered case is `not_executed` for it, never scored.

## Commands

```bash
konttabench modalities --manifest manifests/v1.0/public.json                       # writes public.modalities.json
konttabench modalities --check manifests/v1.0/public.modalities.json --manifest manifests/v1.0/public.json
konttabench export --manifest manifests/v1.0/public.json --modalities manifests/v1.0/public.modalities.json --out <dir> [--modality all]
konttabench run ... --modalities manifests/v1.0/public.modalities.json --modality text      --out runs/t
konttabench run ... --modalities manifests/v1.0/public.modalities.json --modality assigned  --out runs/r
konttabench modality-gap --text runs/t/<run>.jsonl --rendered runs/r/<run>.jsonl
konttabench report --run runs/r/<run>.jsonl --format md --by modality
```
