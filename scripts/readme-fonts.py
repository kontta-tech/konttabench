"""Builds the font subsets embedded in the README graphics (.github/assets/fonts/).

Run only when the set of characters or weights changes; `npm run readme:assets` reads the committed subsets and needs
no Python. Requires fontTools and brotli (`pip install fonttools brotli`).

    python scripts/readme-fonts.py

Source files are the Latin subsets the website self-hosts (site/static/fonts). Each variable font is pinned to one
static weight, then cut down to the characters below. All three families are under the SIL Open Font License 1.1
(.github/assets/fonts/OFL.txt).
"""
import json
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "site" / "static" / "fonts"
OUT = ROOT / ".github" / "assets" / "fonts"

# Printable ASCII, Latin-1 and the punctuation the graphics use (euro, middle dot, dashes, curly quotes, ellipsis).
CHARS = "".join(chr(c) for c in range(0x20, 0x7F)) + "".join(chr(c) for c in range(0xA0, 0x100)) + "€·–—‘’“”…"

FONTS = [
    ("stix-600", "v18-YA9Vr02F12Xkf5whdwKf11l0p76Mi93T_dE.woff2", 600),
    ("hanken-400", "v12-ieVn2YZDLWuGJpnzaiwFXS9tYtpd59CxCis4.woff2", 400),
    ("hanken-600", "v12-ieVn2YZDLWuGJpnzaiwFXS9tYtpd59CxCis4.woff2", 600),
    ("spline-mono-500", "v13-R70BjzAei_CDNLfgZxrW6wrZOF2WX5KZmE-Z-lw.woff2", 500),
]


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    metrics = {}
    for name, file, weight in FONTS:
        font = TTFont(SRC / file)
        if "fvar" in font:
            font = instancer.instantiateVariableFont(font, {"wght": weight})
        options = subset.Options()
        options.flavor = "woff2"
        options.layout_features = ["kern", "liga", "tnum", "lnum"]
        options.name_IDs = [0, 1, 2]
        options.notdef_outline = True
        sub = subset.Subsetter(options)
        sub.populate(text=CHARS)
        sub.subset(font)
        font.flavor = "woff2"
        target = OUT / f"{name}.woff2"
        font.save(target)
        print(f"{target.relative_to(ROOT)}  {target.stat().st_size} bytes")
        # Advance widths (per 1000 units of the em) so the generator can measure and wrap text without a renderer.
        cmap = font.getBestCmap()
        scale = 1000 / font["head"].unitsPerEm
        metrics[name] = {chr(cp): round(font["hmtx"][glyph][0] * scale) for cp, glyph in sorted(cmap.items())}
    (OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, sort_keys=True) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
