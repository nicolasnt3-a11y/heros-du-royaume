"""Reconstruit public/assets/*.png depuis les packs originaux (_dl/) avec une direction artistique unifiée
façon « Drakantos » (directive #6) :
  - contour pixel-art sombre unique #161122 sur personnages, monstres, objets ;
  - ombres tirées vers le prune/indigo, lumières légèrement réchauffées.

Lancer :  python tools/harmonize_art.py
"""
import os
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "_dl"
OUT = ROOT / "public" / "assets"
OUTLINE = (22, 17, 34)        # #161122


def grade(im, warm=1.0):
    """Ombres vers l'indigo, lumières un peu plus chaudes. Les pixels très sombres deviennent la couleur de contour."""
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            lum = 0.299 * r + 0.587 * g + 0.114 * b
            if lum < 46:
                r, g, b = OUTLINE
            else:
                k = max(0.0, (110 - lum) / 110) * 0.22           # ombres -> prune
                r = r + (58 - r) * k; g = g + (36 - g) * k; b = b + (78 - b) * k
                if lum > 150:                                     # lumières -> or doux
                    r = min(255, r * (1 + 0.04 * warm)); b = b * (1 - 0.04 * warm)
            px[x, y] = (int(r), int(g), int(b), a)
    return im


def remap_fluo(im):
    """Directive #12 : herbe vert pomme fluo -> vert forêt émeraude, chemins orange fluo -> terre ambrée."""
    px = im.load()
    w, h = im.size
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if not a:
                continue
            if g > 150 and g > r * 1.25 and g > b * 1.6:            # vert pomme
                k = g / 214
                px[x, y] = (int(47 * k + 12), int(110 * k + 6), int(62 * k + 4), a)
            elif r > 200 and 120 < g < 190 and b < 110:               # orange des chemins
                k = (r + g) / 400
                px[x, y] = (int(138 * k), int(105 * k), int(73 * k), a)
    return im


def outline(im, cell, spacing=0):
    """Ajoute un contour 1 px #161122 autour des pixels opaques, sans déborder d'une case à l'autre."""
    w, h = im.size
    src = im.copy().load()
    px = im.load()
    step = cell + spacing
    for y in range(h):
        for x in range(w):
            if src[x, y][3] > 0:
                continue
            cx, cy = x % step, y % step
            if cx >= cell or cy >= cell:
                continue
            for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                nx, ny = x + dx, y + dy
                if 0 <= nx < w and 0 <= ny < h and 0 <= nx % step < cell and 0 <= ny % step < cell \
                        and (nx // step, ny // step) == (x // step, y // step) and src[nx, ny][3] > 128:
                    px[x, y] = (*OUTLINE, 255)
                    break
    return im


def strip(paths, cell=16):
    out = Image.new("RGBA", (cell * len(paths), cell))
    for i, p in enumerate(paths):
        im = Image.open(p).convert("RGBA")
        w, h = im.size
        out.paste(im, (i * cell + (cell - w) // 2, cell - h), im)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    jobs = []
    # tuiles de décor : étalonnage seulement (elles ont déjà leurs contours)
    jobs.append(("town.png", grade(remap_fluo(Image.open(SRC / "kenney_tiny-town/Tilemap/tilemap_packed.png").convert("RGBA")))))
    dungeon = grade(Image.open(SRC / "kenney_tiny-dungeon/Tilemap/tilemap_packed.png").convert("RGBA"))
    # personnages / monstres (lignes 7 à 10) : contour unifié
    chars = outline(dungeon.crop((0, 7 * 16, 192, 11 * 16)), 16)
    dungeon.paste(chars, (0, 7 * 16))
    # dalles de sol (48-53) : du beige sable vers l'ardoise indigo
    dp = dungeon.load()
    for idx in range(48, 54):
        cx, cy = (idx % 12) * 16, (idx // 12) * 16
        for y in range(cy, cy + 16):
            for x in range(cx, cx + 16):
                r, g, b_, a = dp[x, y]
                if a and (r + g + b_) > 200:
                    lum = (r + g + b_) / 3
                    dp[x, y] = (int(lum * 0.42 + 30), int(lum * 0.40 + 24), int(lum * 0.48 + 44), a)
    jobs.append(("dungeon.png", dungeon))
    jobs.append(("rogue.png", grade(remap_fluo(Image.open(SRC / "kenney_roguelike-rpg-pack/Spritesheet/roguelikeSheet_transparent.png").convert("RGBA")))))
    # objets : fond magenta -> transparent, puis contour
    items = Image.open(SRC / "16x16Items.png").convert("RGBA")
    ip = items.load()
    for y in range(items.size[1]):
        for x in range(items.size[0]):
            if ip[x, y][:3] == (243, 30, 255):
                ip[x, y] = (0, 0, 0, 0)
    jobs.append(("items.png", outline(grade(items), 16)))
    gems = ["heart", "large_red", "large_purple", "large_white", "small_red", "small_purple", "small_white", "teardrop", "escutcheon"]
    jobs.append(("gems.png", outline(grade(strip([SRC / f"gem-ettingrinder/16x16/{n}.png" for n in gems])), 16)))
    animals = "bear boa boar buffalo caterpillar deer duck eagle fox goat horse mouse rabbit sheep wolf".split()
    jobs.append(("animals.png", outline(grade(strip([SRC / f"animal_icons/{n}.png" for n in animals])), 16)))
    jobs.append(("dragon.png", outline(grade(Image.open(SRC / "nes_rpg_dragon/NES RPG DRagon/NES Dragon Sprite Sheet.png").convert("RGBA")), 16)))
    base = SRC / "forest_animals"
    frames = []
    for n in ["frog", "fox"]:
        for anim in ["idle_front", "run_front", "run_right"]:
            i = 0
            while (base / n / f"{anim}_frame_{i}.png").exists():
                frames.append(base / n / f"{anim}_frame_{i}.png")
                i += 1
    jobs.append(("critters.png", outline(grade(strip(frames, 32)), 32)))
    for name, im in jobs:
        im.save(OUT / name)
        print("ok", name, im.size)


if __name__ == "__main__":
    main()
