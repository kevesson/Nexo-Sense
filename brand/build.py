"""Gera os SVGs da marca. Uso: python brand/build.py (requer fonttools e brotli)."""
from pathlib import Path

from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parent.parent
GRAPHITE, WHITE = "#172033", "#FFFFFF"

# Coordenadas do logo oficial, em um quadro de 1024 x 1024.
NODES = {
    1: (469, 215), 2: (582, 224), 3: (679, 282), 4: (737, 382), 5: (719, 494),
    6: (643, 570), 7: (555, 601), 8: (558, 680), 9: (479, 583), 10: (388, 565),
    11: (302, 491), 12: (287, 382), 13: (369, 261), 14: (403, 360), 15: (515, 325),
    16: (622, 355), 17: (642, 449), 18: (570, 467), 19: (451, 464), 20: (515, 528),
}
LARGE = {1, 14, 15, 16, 18, 19}
EDGES = """1-2 2-3 3-4 4-5 5-6 6-7 7-8 8-9 9-10 10-11 11-12 12-13 13-1 7-9 13-14 1-14 1-15
2-15 2-16 3-16 4-16 4-17 5-17 6-17 12-14 11-14 11-19 14-19 14-15 15-16 15-19 15-18 16-18
16-17 17-18 18-19 10-19 9-19 19-20 18-20 20-9 20-10 20-7 20-6 18-6""".split()

# Versão reduzida para favicon: mesma silhueta, menos nós.
SMALL_NODES = {
    1: (452, 222), 3: (655, 262), 4: (734, 420), 6: (640, 566),
    8: (560, 690), 10: (400, 566), 12: (290, 400), 15: (512, 410),
}
SMALL_EDGES = "1-3 3-4 4-6 6-8 8-10 10-12 12-1 1-15 3-15 4-15 6-15 10-15 12-15 6-10".split()

GRADIENT = (
    '<defs><linearGradient id="nexo" x1="290" y1="270" x2="735" y2="600" gradientUnits="userSpaceOnUse">'
    '<stop stop-color="#16C7E8"/><stop offset=".42" stop-color="#2868E8"/>'
    '<stop offset=".72" stop-color="#7652E8"/><stop offset="1" stop-color="#A52BE2"/>'
    "</linearGradient></defs>"
)


def symbol(color="url(#nexo)", nodes=NODES, edges=EDGES, width=16, radius=18, large=21):
    pairs = [tuple(map(int, e.split("-"))) for e in edges]
    lines = "".join("M%d %dL%d %d" % (*nodes[a], *nodes[b]) for a, b in pairs)
    dots = "".join(
        f'<circle cx="{x}" cy="{y}" r="{large if n in LARGE else radius}"/>' for n, (x, y) in nodes.items()
    )
    return f'<path d="{lines}" stroke="{color}" stroke-width="{width}" fill="none"/><g fill="{color}">{dots}</g>'


def wordmark(color, center=512, baseline=829, cap=80, tracking=0.07):
    font = TTFont(ROOT / "node_modules/@fontsource-variable/inter/files/inter-latin-wght-normal.woff2")
    font = instantiateVariableFont(font, {"wght": 700})
    glyphs, cmap = font.getGlyphSet(), font.getBestCmap()
    scale = cap / font["OS/2"].sCapHeight
    gap = tracking * font["head"].unitsPerEm
    names = [cmap[ord(c)] for c in "NEXO SENSE"]
    total = sum(glyphs[n].width + gap for n in names) - gap
    x, pen = center - total * scale / 2, SVGPathPen(glyphs, ntos=lambda v: f"{v:.1f}".rstrip("0").rstrip("."))
    for n in names:
        glyphs[n].draw(TransformPen(pen, (scale, 0, 0, -scale, x, baseline)))
        x += (glyphs[n].width + gap) * scale
    return f'<path fill="{color}" d="{pen.getCommands()}"/>'


def save(path, view, body, title="Nexo Sense"):
    (ROOT / path).write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{view}" role="img"><title>{title}</title>{body}</svg>\n'
    )


SQUARE = "248 183 528 528"
save("public/symbol.svg", SQUARE, GRADIENT + symbol())
save("public/favicon.svg", "226 168 572 572", GRADIENT + symbol(nodes=SMALL_NODES, edges=SMALL_EDGES, width=34, radius=42, large=46))
save("brand/nexo-sense-symbol-mono-dark.svg", SQUARE, symbol(GRAPHITE))
save("brand/nexo-sense-symbol-mono-white.svg", SQUARE, symbol(WHITE))
save("brand/nexo-sense-logo.svg", "0 0 1024 1024", GRADIENT + symbol() + wordmark(GRAPHITE))
save("brand/nexo-sense-logo-dark-background.svg", "0 0 1024 1024", GRADIENT + symbol() + wordmark(WHITE))
# Ícone do app: símbolo 20% maior, centralizado no fundo grafite.
ICON = GRADIENT + '<g transform="translate(-102.4 -25) scale(1.2)">' + symbol() + "</g>"
save("brand/nexo-sense-app-icon.svg", "0 0 1024 1024", f'<rect width="1024" height="1024" rx="220" fill="{GRAPHITE}"/>' + ICON)
save("brand/nexo-sense-app-icon-full.svg", "0 0 1024 1024", f'<rect width="1024" height="1024" fill="{GRAPHITE}"/>' + ICON)
