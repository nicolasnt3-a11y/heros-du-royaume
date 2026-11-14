"""Atlas isométrique (directive #14) : public/assets/iso.png + public/shared/iso.json

- pièces 64×64 du Kenney Retro Fantasy Kit (CC0) : murs, toits, tours, arbres, caisses, pontons… ;
- dalles de terrain générées dans le même style (losange 50×25 + tranche de 5 px) pour chaque biome ;
- variantes teintées des arbres (automne, sombre, enneigé, jungle, mort).
Lancer :  python tools/iso_atlas.py
"""
import json
import random
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
KIT = ROOT / "_dl" / "kenney_retro-fantasy-kit" / "Previews"
OUT_PNG = ROOT / "public" / "assets" / "iso.png"
OUT_JSON = ROOT / "public" / "shared" / "iso.json"
S = 96          # case de l'atlas ; ancrage commun : centre du losange au sol en (48, 72)
SRC = 64
COLS = 16
AX, AY = 48, 72
CX, CY, HW, HH, SIDE = 32, 29, 25, 12.5, 5     # losange du dessus d'une dalle

KIT_PIECES = [
    "floor-flat", "floor", "wood-floor", "water", "bricks", "barrels", "detail-barrel", "detail-crate", "detail-crate-small",
    "fence-wood", "fence", "dock-side", "dock-corner", "stairs-stone", "column", "column-damaged",
    "wall", "wall-half", "wall-low", "wall-door", "wall-window", "wall-gate", "wall-detail",
    "wall-fortified", "wall-fortified-gate", "wall-fortified-window", "battlement", "tower", "tower-top", "tower-base",
    "wall-pane-wood", "wall-pane-wood-door", "wall-pane-wood-window", "wall-paint", "wall-paint-door", "wall-paint-window",
    "roof", "roof-high-side", "roof-side", "roof-corner", "tree-large", "tree-shrub", "structure", "structure-poles", "pulley-crate",
]

# terrain : (dessus, moucheture claire, moucheture sombre, tranche)
TERRAINS = {
    "grass":   ("#3f7a45", "#5c9a55", "#2f5e3a", "#5a4630"),
    "grass2":  ("#43804a", "#6aa860", "#2f5e3a", "#5a4630"),
    "dusk":    ("#2c4636", "#3d5c47", "#1d3227", "#33281f"),
    "sand":    ("#c9a35a", "#e2c27c", "#a8823f", "#8a6a3a"),
    "field":   ("#b8903e", "#d8b25a", "#8e6a2a", "#7a5a2e"),
    "dirt":    ("#75583c", "#8a6949", "#5e4430", "#4a3424"),
    "ember":   ("#5a3a2e", "#6e4a38", "#45291f", "#3a2420"),
    "snow":    ("#e6edf7", "#ffffff", "#c6d4e8", "#9fb0c8"),
    "swamp":   ("#4a5a36", "#5c6c42", "#34402a", "#3a3020"),
    "jungle":  ("#2f7a3a", "#45a04c", "#1f5a2a", "#4a3a24"),
    "slate":   ("#3a3450", "#4a4266", "#2a243b", "#1e1a2c"),
    "lava":    ("#e0601e", "#ffd166", "#a8380e", "#5a1e0a"),
    "void":    ("#120e1c", "#16121f", "#0e0b16", "#0b0812"),
}

# largeur cible (px) de chaque pièce une fois posée sur une case de 50 px ; "floor" = posée à plat
TARGET = {"floor-flat": "floor", "floor": "floor", "wood-floor": "floor", "water": "floor", "dock-side": "floor", "dock-corner": "floor",
          "bricks": 38, "barrels": 36, "detail-barrel": 22, "detail-crate": 28, "detail-crate-small": 20, "fence-wood": 50, "fence": 50,
          "stairs-stone": 50, "column": 16, "column-damaged": 16, "tree-large": 46, "tree-shrub": 34, "structure": 50,
          "structure-poles": 40, "pulley-crate": 30}
TREE_TINTS = {"tree-large": None, "tree-green": "#4caf5a", "tree-autumn": "#ffb04a", "tree-dark": "#3a6a52", "tree-snow": "snow",
              "tree-jungle": "#2fd06a", "tree-dead": "dead", "tree-teal": "#3fb0a0"}


def hexrgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i:i + 2], 16) for i in (0, 2, 4))


def diamond(cx, cy, hw, hh):
    return [(cx - hw, cy), (cx, cy - hh), (cx + hw, cy), (cx, cy + hh)]


def terrain_tile(top, light, dark, side, seed, water=False):
    rng = random.Random(seed)
    im = Image.new("RGBA", (SRC, SRC), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    # tranche (côtés gauche et droit, plus sombres)
    sd = hexrgb(side)
    d.polygon([(CX - HW, CY), (CX, CY + HH), (CX, CY + HH + SIDE), (CX - HW, CY + SIDE)], fill=sd)
    d.polygon([(CX + HW, CY), (CX, CY + HH), (CX, CY + HH + SIDE), (CX + HW, CY + SIDE)], fill=tuple(int(c * 0.78) for c in sd))
    d.polygon(diamond(CX, CY, HW, HH), fill=hexrgb(top))
    # mouchetures (brins d'herbe, cailloux, flocons…)
    for _ in range(46):
        u, v = rng.random() * 2 - 1, rng.random() * 2 - 1
        if abs(u) + abs(v) > 0.92:
            continue
        x, y = CX + u * HW, CY + v * HH
        col = hexrgb(light if rng.random() < 0.55 else dark)
        if water:
            d.line([(x - 2, y), (x + 2, y)], fill=col)
        else:
            d.point((x, y), fill=col)
            if rng.random() < 0.35:
                d.point((x, y - 1), fill=col)
    # liseré du bord avant (lumière douce)
    d.line([(CX - HW, CY), (CX, CY + HH), (CX + HW, CY)], fill=tuple(min(255, int(c * 1.12)) for c in hexrgb(top)))
    return im


def tint(im, color):
    im = im.convert("RGBA")
    px = im.load()
    w, h = im.size
    if color == "snow":
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a and g > r and y < h * 0.62:
                    lum = (r + g + b) / 3
                    px[x, y] = (int(lum * 0.6 + 100), int(lum * 0.6 + 105), int(lum * 0.6 + 115), a)
        return im
    if color == "dead":
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a and g > r:
                    lum = (r + g + b) / 3
                    px[x, y] = (int(lum * 0.9 + 20), int(lum * 0.7 + 10), int(lum * 0.5), a)
        return im
    tr, tg, tb = hexrgb(color)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and g >= r and g >= b:                  # feuillage seulement
                lum = (r + g + b) / 3 / 255
                px[x, y] = (int(tr * (0.35 + lum)), int(tg * (0.35 + lum)), int(tb * (0.35 + lum)), a)
    return im


def tint_all(im, color, strength=0.65):
    im = im.convert("RGBA")
    px = im.load()
    tr, tg, tb = hexrgb(color)
    for y in range(im.size[1]):
        for x in range(im.size[0]):
            r, g, b, a = px[x, y]
            if a:
                px[x, y] = (int(r * (1 - strength) + tr * strength * (r + g + b) / 382),
                            int(g * (1 - strength) + tg * strength * (r + g + b) / 382),
                            int(b * (1 - strength) + tb * strength * (r + g + b) / 382), a)
    return im


def place(im, target):
    """Met une pièce du kit à l'échelle et la pose sur l'ancrage commun de la case 96×96."""
    im = im.convert("RGBA")
    box = im.getbbox()
    im = im.crop(box)
    w = target if isinstance(target, int) else 50
    f = w / im.width
    im = im.resize((max(1, round(im.width * f)), max(1, round(im.height * f))), Image.NEAREST)
    cell = Image.new("RGBA", (S, S))
    x = AX - im.width // 2
    y = (AY - 12) if target == "floor" else round(AY + 12.5 - im.height)
    cell.paste(im, (x, max(-im.height, y)), im)
    return cell, im.height


def from_tile(im):
    """Dalle générée (case 64, centre en (32,29)) -> case 96 avec l'ancrage commun."""
    cell = Image.new("RGBA", (S, S))
    cell.paste(im, (AX - CX, AY - CY), im)
    return cell


def main():
    frames = []
    heights = {}
    for name in KIT_PIECES:
        cell, h = place(Image.open(KIT / f"{name}.png"), TARGET.get(name, 50))
        frames.append((name, cell)); heights[name] = h
    for name, color in TREE_TINTS.items():
        if color:
            frames.append((name, place(tint(Image.open(KIT / "tree-large.png"), color), TARGET["tree-large"])[0]))
            frames.append((name.replace("tree", "shrub"), place(tint(Image.open(KIT / "tree-shrub.png"), color), TARGET["tree-shrub"])[0]))
    for name, (top, light, dark, side) in TERRAINS.items():
        for v in range(3):
            frames.append((f"t-{name}-{v}", from_tile(terrain_tile(top, light, dark, side, hash((name, v)) & 0xffff))))
    flat = lambda c, k: place(tint_all(Image.open(KIT / "floor-flat.png"), c, k), "floor")[0]
    frames.append(("path-0", flat("#8a6949", 0.55)))
    frames.append(("path-1", flat("#7a5c40", 0.55)))
    frames.append(("cobble-0", place(Image.open(KIT / "floor-flat.png"), "floor")[0]))
    frames.append(("slate-floor", flat("#3a3450", 0.6)))
    frames.append(("water-swamp", place(tint_all(Image.open(KIT / "water.png"), "#8a6ab0", 0.55), "floor")[0]))
    frames.append(("water-ice", place(tint_all(Image.open(KIT / "water.png"), "#cfeeff", 0.6), "floor")[0]))
    frames.append(("water-lava", from_tile(terrain_tile(*TERRAINS["lava"], 99, water=True))))
    rows = (len(frames) + COLS - 1) // COLS
    atlas = Image.new("RGBA", (COLS * S, rows * S))
    index = {}
    for i, (name, im) in enumerate(frames):
        atlas.paste(im, ((i % COLS) * S, (i // COLS) * S), im)
        index[name] = i
    atlas.save(OUT_PNG)
    OUT_JSON.write_text(json.dumps({"size": S, "cols": COLS, "anchor": [AX, AY], "frames": index, "heights": heights}, indent=0), encoding="utf-8")
    print("OK", OUT_PNG, atlas.size, len(frames), "images")


if __name__ == "__main__":
    main()
