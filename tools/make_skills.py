"""Build the skills card as one self-contained SVG, in the site's navy palette.

A window card (three dots + mono title) with three columns: what I have, what I'm
learning, and down-time. Brand glyphs are embedded from tools/icons (monochrome,
simple-icons 24x24). Items with no clean glyph are shown as mono chips.

Usage: python3 tools/make_skills.py assets
Output: assets/skills.svg
"""
import os
import re
import sys

ICONS = os.path.join(os.path.dirname(__file__), "icons")

# Albert palette, lifted from the personal site (app/globals.css).
CARD = "#0f1536"      # surface navy, the card
SCREEN = "#0a0f2c"    # a step darker, the inner screen
LINE = "rgba(223,230,241,0.10)"
LINE2 = "rgba(223,230,241,0.18)"
INK = "#f4f6fb"
PALE = "#dfe6f1"
MUTED = "#a7b0cb"
FAINT = "#6e7799"
SKY = "#76beea"
ALBERT = "#2daee0"
TILE = "rgba(255,255,255,0.03)"

FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Helvetica, Arial, sans-serif"
MONO = "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace"

W = 900
PAD = 28
BAR = 40           # window chrome height
TILE_SZ = 46
CAP_DY = 15        # caption baseline below tile
CELL_H = TILE_SZ + 26   # tile + caption block

# columns: (slug, label); a slug of None means a mono chip with that label.
HAVE = [
    ("python", "Python"), ("typescript", "TypeScript"), ("pytorch", "PyTorch"),
    ("git", "Git"), ("github", "GitHub"), ("githubactions", "Actions"),
    ("numpy", "NumPy"), ("pandas", "pandas"),
]
HAVE_CHIPS = ["Lean 4", "VBA"]
LEARNING = [("postgresql", "PostgreSQL")]
LEARNING_CHIPS = ["Quant finance"]
DOWNTIME = [("steam", "Steam"), ("spotify", "Spotify"), ("strava", "Strava")]


def glyph(slug):
    s = open(os.path.join(ICONS, slug + ".svg")).read()
    return re.search(r'<path[^>]*\bd="([^"]+)"', s).group(1)


def tile(cx, y, slug, label, color):
    """A 46px glyph tile centred on cx, with a mono caption under it."""
    x = cx - TILE_SZ / 2
    g = glyph(slug)
    # glyph is 24x24; scale to 22 and centre in the tile
    sc = 22.0 / 24.0
    gx = cx - 11
    gy = y + (TILE_SZ - 22) / 2
    return f"""<g>
<rect x="{x:.1f}" y="{y}" width="{TILE_SZ}" height="{TILE_SZ}" rx="10" fill="{TILE}" stroke="{LINE2}" stroke-width="1"/>
<g transform="translate({gx:.1f} {gy:.1f}) scale({sc:.4f})"><path d="{g}" fill="{color}"/></g>
<text x="{cx:.1f}" y="{y + TILE_SZ + CAP_DY}" font-family="{MONO}" font-size="10.5" fill="{MUTED}" text-anchor="middle">{label}</text>
</g>"""


def chip(cx, y, label, color):
    """A mono key chip (the site's .chip), centred on cx."""
    w = 11 + len(label) * 7.1 + 11
    x = cx - w / 2
    ty = y + 16
    return f"""<g>
<rect x="{x:.1f}" y="{y}" width="{w:.1f}" height="24" rx="5" fill="{TILE}" stroke="{LINE2}" stroke-width="1"/>
<text x="{cx:.1f}" y="{ty}" font-family="{MONO}" font-size="11" letter-spacing="0.3" fill="{color}" text-anchor="middle">{label}</text>
</g>"""


def col_header(x, label):
    return (f'<text x="{x}" y="{BAR + 30}" font-family="{MONO}" font-size="11" '
            f'letter-spacing="1.5" fill="{ALBERT}" text-anchor="start">{label.upper()}</text>'
            f'<line x1="{x}" y1="{BAR + 40}" x2="{x + 26}" y2="{BAR + 40}" '
            f'stroke="{ALBERT}" stroke-width="2"/>')


def build():
    # geometry: wide left column, two narrow columns on the right
    L0, L1 = PAD, 452          # "I have"
    M0, M1 = 476, 636          # "I'm learning"
    R0, R1 = 660, W - PAD      # "Down-time"

    row_y = BAR + 58           # first tile row baseline (top)
    parts = []

    # --- I have: 4 tiles per row ---
    per = 4
    cellw = (L1 - L0) / per
    for i, (slug, label) in enumerate(HAVE):
        r, c = divmod(i, per)
        cx = L0 + cellw * (c + 0.5)
        parts.append(tile(cx, row_y + r * CELL_H, slug, label, PALE))
    # chips under the two rows
    chip_y = row_y + 2 * CELL_H + 4
    cx = L0 + cellw * 0.5
    for j, label in enumerate(HAVE_CHIPS):
        parts.append(chip(L0 + cellw * (j + 0.5), chip_y, label, SKY))

    # --- I'm learning ---
    mcx = (M0 + M1) / 2
    for i, (slug, label) in enumerate(LEARNING):
        parts.append(tile(M0 + 23 + i * 92, row_y, slug, label, SKY))
    for j, label in enumerate(LEARNING_CHIPS):
        parts.append(chip(mcx, row_y + CELL_H + 2, label, SKY))

    # --- Down-time ---
    for i, (slug, label) in enumerate(DOWNTIME):
        parts.append(tile(R0 + 23 + i * 78, row_y, slug, label, MUTED))

    body_h = row_y + 2 * CELL_H + 40
    H = body_h

    dots = "".join(
        f'<circle cx="{PAD + 4 + i * 16}" cy="{BAR/2:.0f}" r="4.5" fill="rgba(255,255,255,0.16)"/>'
        for i in range(3))

    dividers = (
        f'<line x1="{(L1 + M0)/2:.0f}" y1="{BAR + 16}" x2="{(L1 + M0)/2:.0f}" y2="{H - 18}" stroke="{LINE}" stroke-width="1"/>'
        f'<line x1="{(M1 + R0)/2:.0f}" y1="{BAR + 16}" x2="{(M1 + R0)/2:.0f}" y2="{H - 18}" stroke="{LINE}" stroke-width="1"/>'
    )

    headers = col_header(L0, "I have") + col_header(M0, "I'm learning") + col_header(R0, "Down-time")

    svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" role="img" aria-label="Skills">
<title>Skills</title>
<rect x="0.5" y="0.5" width="{W-1}" height="{H-1}" rx="14" fill="{CARD}" stroke="{LINE2}" stroke-width="1"/>
<path d="M0.5 14 a13.5 13.5 0 0 1 13.5 -13.5 h{W-28} a13.5 13.5 0 0 1 13.5 13.5 v{BAR-14} h-{W-1} Z" fill="{SCREEN}"/>
<line x1="0.5" y1="{BAR}" x2="{W-0.5}" y2="{BAR}" stroke="{LINE}" stroke-width="1"/>
{dots}
<text x="{PAD + 56}" y="{BAR/2 + 4:.0f}" font-family="{MONO}" font-size="12" letter-spacing="0.4" fill="{FAINT}">~ / skills</text>
{dividers}
{headers}
{"".join(parts)}
</svg>
"""
    return svg


def main():
    out = sys.argv[1] if len(sys.argv) > 1 else "assets"
    os.makedirs(out, exist_ok=True)
    with open(os.path.join(out, "skills.svg"), "w") as f:
        f.write(build())
    print("wrote", os.path.join(out, "skills.svg"))


if __name__ == "__main__":
    main()
