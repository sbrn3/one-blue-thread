"""Cut the static font instances the app ships from the variable sources.

Usage (a dev tool, never a project dependency; any Python 3 with fontTools):

    python -m pip install fonttools        # once, in a venv outside the repo
    python scripts/fonts/instance.py       # run from the repo root

Reads the upstream variable TTFs in assets/fonts/ and writes one static file
per (family, weight, style) to assets/fonts/static/. Android draws only a
variable font's default instance and expo-font registers a runtime-loaded
family at its normal style only, so any other weight fell back to Roboto.
The static files are registered per weight and style through the expo-font
config plugin in app.json; test/fonts.test.ts ties app.json, these files and
every fontWeight / fontStyle in src together. Change the table below and
app.json in the same commit.

Each output gets its own name table (typographic family = the app.json
fontFamily, so iOS resolves the same names) and an OS/2 weight class and
style bits that match its app.json definition.
"""

from __future__ import annotations

import os
import sys

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets", "fonts")
OUT = os.path.join(SRC, "static")

STYLE_NAMES = {
    100: "Thin",
    200: "ExtraLight",
    300: "Light",
    400: "Regular",
    500: "Medium",
    600: "SemiBold",
    700: "Bold",
    800: "ExtraBold",
    900: "Black",
}

# (family, source file, file prefix, fixed axes, weights, italic weights)
FAMILIES = [
    ("Schibsted Grotesk", "SchibstedGrotesk", "SchibstedGrotesk", {}, [400, 500, 600, 700, 800], [400, 700]),
    ("Newsreader", "Newsreader", "Newsreader", {"opsz": 18}, [400, 500, 600], [400, 500]),
    ("Newsreader Display", "Newsreader", "NewsreaderDisplay", {"opsz": 72}, [400, 500, 600], [400, 500]),
    ("JetBrains Mono", "JetBrainsMono", "JetBrainsMono", {}, [400, 500, 700], []),
]


def style_name(weight: int, italic: bool) -> str:
    """Typographic subfamily: 'Medium Italic', 'Italic', 'Bold'."""
    base = STYLE_NAMES[weight]
    if not italic:
        return base
    return "Italic" if weight == 400 else f"{base} Italic"


def ps_style(weight: int, italic: bool) -> str:
    return style_name(weight, italic).replace(" ", "")


def rename(font: TTFont, family: str, weight: int, italic: bool) -> None:
    name = font["name"]
    typo_sub = style_name(weight, italic)
    ribbi = weight in (400, 700)
    # Legacy (RIBBI) family/subfamily: only Regular/Bold/Italic/Bold Italic.
    legacy_family = family if ribbi else f"{family} {STYLE_NAMES[weight]}"
    legacy_sub = ("Bold " if weight == 700 else "") + ("Italic" if italic else "Regular")
    legacy_sub = legacy_sub.replace("Bold Regular", "Bold")
    full = f"{family} {typo_sub}"
    postscript = f"{family.replace(' ', '')}-{ps_style(weight, italic)}"
    version = name.getDebugName(5) or "Version 1.000"

    # STAT describes the variable design space and points at name records
    # dropped below; a static file doesn't need it.
    if "STAT" in font:
        del font["STAT"]
    keep = {0, 7, 8, 9, 11, 12, 13, 14}
    name.names = [n for n in name.names if n.nameID in keep]
    for name_id, value in (
        (1, legacy_family),
        (2, legacy_sub),
        (3, f"{version};{postscript}"),
        (4, full),
        (5, version),
        (6, postscript),
        (16, family),
        (17, typo_sub),
    ):
        name.setName(value, name_id, 3, 1, 0x409)

    os2 = font["OS/2"]
    os2.usWeightClass = weight
    # fsSelection: bit 0 italic, bit 5 bold, bit 6 regular; keep 7 (typo metrics).
    fs = os2.fsSelection & ~0b1100001
    if italic:
        fs |= 1 << 0
    if weight == 700:
        fs |= 1 << 5
    if not italic and weight != 700:
        fs |= 1 << 6
    os2.fsSelection = fs
    font["head"].macStyle = (1 if weight == 700 else 0) | (2 if italic else 0)


def main() -> int:
    os.makedirs(OUT, exist_ok=True)
    for family, source, prefix, fixed, weights, italic_weights in FAMILIES:
        for italic, ws in ((False, weights), (True, italic_weights)):
            src = os.path.join(SRC, f"{source}-Italic.ttf" if italic else f"{source}.ttf")
            for weight in ws:
                font = TTFont(src)
                axes = {a.axisTag for a in font["fvar"].axes}
                location = {"wght": weight, **fixed}
                missing = set(location) - axes
                if missing:
                    raise SystemExit(f"{src} has no {missing} axis")
                # Pin every axis, so the result is static (no fvar).
                for axis in font["fvar"].axes:
                    location.setdefault(axis.axisTag, axis.defaultValue)
                static = instantiateVariableFont(font, location)
                rename(static, family, weight, italic)
                out = os.path.join(OUT, f"{prefix}-{ps_style(weight, italic)}.ttf")
                static.save(out)
                where = ", ".join(f"{k} {v:g}" for k, v in sorted(location.items()))
                print(f"{os.path.relpath(out, ROOT)}  ({where})  {os.path.getsize(out):,} bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
