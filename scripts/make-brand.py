#!/usr/bin/env python3
"""Gera a marca do Pulse (SVG) em public/brand e o ícone do site em src/app/icon.svg.
Uso: pip install fonttools brotli && python3 scripts/make-brand.py
O nome "Pulse" é desenhado com o contorno da fonte Geist (a do app), então não depende de fonte instalada."""
import os
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "brand")
os.makedirs(OUT, exist_ok=True)

INK, PAPER, RED, RED_DK = "#17150F", "#F6F3EC", "#D33A1F", "#FF7358"

# ---- Nome "Pulse" em contornos (Geist, peso 800)
font = instancer.instantiateVariableFont(TTFont(os.path.join(ROOT, "node_modules/next/dist/next-devtools/server/font/geist-latin.woff2")), {"wght": 800})
gs, cmap, hmtx = font.getGlyphSet(), font.getBestCmap(), font["hmtx"]
TRACK = -34  # unidades de 1000: aperta um pouco as letras, como em títulos grandes
x, parts, ymin, ymax = 0, [], 0, 0
for ch in "Pulse":
    name = cmap[ord(ch)]
    pen = SVGPathPen(gs)
    gs[name].draw(TransformPen(pen, (1, 0, 0, -1, x, 0)))  # y para baixo
    parts.append(pen.getCommands())
    bp = BoundsPen(gs); gs[name].draw(bp)
    if bp.bounds: ymin, ymax = min(ymin, bp.bounds[1]), max(ymax, bp.bounds[3])
    x += hmtx[name][0] + TRACK
WORD_W, WORD_PATH = x - TRACK, "".join(parts)
CAP = 700  # altura da letra P (maiúscula) nesta fonte

def word(fill, scale, ox, oy):
    """Nome com a linha de base em oy (já em unidades finais)."""
    return f'<path transform="translate({ox:.2f} {oy:.2f}) scale({scale})" fill="{fill}" d="{WORD_PATH}"/>'

# ---- Símbolo: um P com um ponto de foco no meio (o pulso do seu dia, sem cara de aplicativo de saúde)
LINE = "M18 10V54M18 10H32A14 14 0 0 1 32 38H18"  # a letra P; o ponto dentro dela é o "agora" da sua rotina
def mark(line, dot, sw=8):
    return f'<path d="{LINE}" fill="none" stroke="{line}" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="24" r="5.5" fill="{dot}"/>'

def svg(w, h, body, title, vb=None):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vb or f"0 0 {w} {h}"}" width="{w}" height="{h}" role="img" aria-label="{title}">{body}</svg>\n'

def tile(bg, line, dot, rx=15, pad=0.8, border=None):
    stroke = f' stroke="{border}" stroke-width="1"' if border else ""
    inner = f'<g transform="translate(32 32) scale({pad}) translate(-32 -32)">{mark(line, dot)}</g>'
    return f'<rect x=".5" y=".5" width="63" height="63" rx="{rx}" fill="{bg}"{stroke}/>' + inner

def horizontal(line, dot, text):
    s = 52 / 1000  # escala do nome: letra P com ~36 unidades de altura
    base = 32 + (CAP * s) / 2
    w = 52 + 10 + WORD_W * s
    return svg(round(w), 64, f'<g transform="translate(-10 0)">{mark(line, dot)}</g>' + word(text, s, 52, base), "Pulse"), round(w)

def stacked(line, dot, text):
    s = 78 / 1000
    ww = WORD_W * s
    w = max(ww, 64 * 1.4) + 24
    k = 1.4  # o símbolo fica maior que no horizontal: sozinho em cima, precisa de mais peso
    base = 64 * k + 22 + CAP * s
    body = f'<g transform="translate({(w - 64 * k) / 2:.2f} 0) scale({k})">{mark(line, dot)}</g>' + word(text, s, (w - ww) / 2, base)
    return svg(round(w), round(base + 12), body, "Pulse")

files = {}
for tone, (line, dot, text) in {"": (INK, RED, INK), "-dark": (PAPER, RED_DK, PAPER)}.items():
    files[f"pulse-mark{tone}.svg"] = svg(64, 64, mark(line, dot), "Pulse")
    files[f"pulse-logo{tone}.svg"] = horizontal(line, dot, text)[0]
    files[f"pulse-logo-stacked{tone}.svg"] = stacked(line, dot, text)
    s = 90 / 1000
    files[f"pulse-wordmark{tone}.svg"] = svg(round(WORD_W * s), round(CAP * s), word(text, s, 0, CAP * s), "Pulse")
for name, c in {"black": INK, "white": "#FFFFFF"}.items():  # uma cor só (carimbo, bordado, fax)
    files[f"pulse-mark-mono-{name}.svg"] = svg(64, 64, mark(c, c), "Pulse")
    files[f"pulse-logo-mono-{name}.svg"] = horizontal(c, c, c)[0]
files["pulse-tile.svg"] = svg(64, 64, tile(INK, PAPER, RED_DK), "Pulse")                      # ícone do app, fundo escuro
files["pulse-tile-light.svg"] = svg(64, 64, tile(PAPER, INK, RED, border="#D9D2C0"), "Pulse")  # ícone do app, fundo claro
for n, c in files.items():
    open(os.path.join(OUT, n), "w").write(c)

# Ícone do site (aba do navegador): troca sozinho com o tema do sistema
icon = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><style>.t{{fill:{INK}}}.l{{stroke:{PAPER}}}.d{{fill:{RED_DK}}}@media (prefers-color-scheme:dark){{.t{{fill:{PAPER}}}.l{{stroke:{INK}}}.d{{fill:{RED}}}}}</style><rect width="64" height="64" rx="15" class="t"/><g transform="translate(32 32) scale(.88) translate(-32 -32)"><path d="{LINE}" fill="none" class="l" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle cx="32" cy="24" r="6" class="d"/></g></svg>\n'''
open(os.path.join(ROOT, "src/app/icon.svg"), "w").write(icon)

def img(n, bg, label):
    return f'<figure style="background:{bg[0]};color:{bg[1]}"><img src="{n}" alt="{label}"><figcaption>{label}<br><a href="{n}">SVG</a> · <a href="png/{n.replace(".svg", ".png")}">PNG</a></figcaption></figure>'
L, D = (PAPER, INK), (INK, PAPER)
groups = [
  ("Logo horizontal", [("pulse-logo.svg", L, "Fundo claro"), ("pulse-logo-dark.svg", D, "Fundo escuro")]),
  ("Logo empilhado", [("pulse-logo-stacked.svg", L, "Fundo claro"), ("pulse-logo-stacked-dark.svg", D, "Fundo escuro")]),
  ("Só o símbolo", [("pulse-mark.svg", L, "Fundo claro"), ("pulse-mark-dark.svg", D, "Fundo escuro")]),
  ("Só o nome", [("pulse-wordmark.svg", L, "Fundo claro"), ("pulse-wordmark-dark.svg", D, "Fundo escuro")]),
  ("Ícone do app", [("pulse-tile.svg", L, "Escuro"), ("pulse-tile-light.svg", D, "Claro")]),
  ("Uma cor só", [("pulse-logo-mono-black.svg", ("#fff", "#000"), "Preto"), ("pulse-logo-mono-white.svg", ("#555", "#fff"), "Branco")]),
]
html = '<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Marca Pulse</title><style>body{font-family:system-ui,sans-serif;margin:0;padding:40px;background:#e9e5da;color:#17150f}h1{font-size:40px;margin:0 0 6px}p{margin:0 0 30px;color:#5e594b}h2{font-size:14px;letter-spacing:.12em;text-transform:uppercase;color:#5e594b;margin:36px 0 12px}.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px}figure{margin:0;border-radius:18px;padding:34px 24px 16px;display:grid;justify-items:center;gap:22px;border:1px solid #0002}img{max-width:100%;max-height:120px}figcaption{font-size:12px;text-align:center;opacity:.8}a{color:inherit}</style><h1>Marca Pulse</h1><p>O pulso do seu dia. Todas as versões da marca: use a clara sobre fundos claros e a escura sobre fundos escuros.</p>' + "".join(f'<h2>{t}</h2><div class="g">' + "".join(img(*i) for i in items) + "</div>" for t, items in groups) + "</html>"
open(os.path.join(OUT, "index.html"), "w").write(html)
print(len(files), "arquivos em public/brand + src/app/icon.svg")
