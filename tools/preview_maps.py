"""Rend un aperçu PNG de chaque zone (contrôle visuel des cartes).  python tools/preview_maps.py [dossier]"""
import json
import sys
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
A = ROOT / "public" / "assets"
world = json.loads((ROOT / "public" / "shared" / "world.json").read_text(encoding="utf-8"))
out_dir = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "_tmp"
out_dir.mkdir(parents=True, exist_ok=True)

SHEETS = [  # (début du code, image, colonnes, espacement) — même ordre que public/js/world.js
    (24000, Image.open(A / "critters.png").convert("RGBA"), 22, 0),
    (23000, Image.open(A / "animals.png").convert("RGBA"), 15, 0),
    (22000, Image.open(A / "dragon.png").convert("RGBA"), 8, 0),
    (21000, Image.open(A / "gems.png").convert("RGBA"), 9, 0),
    (20000, Image.open(A / "items.png").convert("RGBA"), 39, 0),
    (10000, Image.open(A / "rogue.png").convert("RGBA"), 57, 1),
    (1000, Image.open(A / "dungeon.png").convert("RGBA"), 12, 0),
    (0, Image.open(A / "town.png").convert("RGBA"), 12, 0),
]


def tile(code):
    base, im, cols, sp = next(s for s in SHEETS if code >= s[0])
    n = code - base
    sz = 32 if base == 24000 else 16
    x, y = (n % cols) * (sz + sp), (n // cols) * (sz + sp)
    return im.crop((x, y, x + sz, y + sz)).resize((16, 16))


def h2(x, y):
    h = (x * 374761393 + y * 668265263) & 0xFFFFFFFF
    h = ((h ^ (h >> 13)) * 1274126177) & 0xFFFFFFFF
    return (h ^ (h >> 16)) & 0xFFFFFFFF


for zid, z in world["zones"].items():
    legend = world["legends"][z["legend"]]
    w, h = len(z["rows"][0]), len(z["rows"])
    img = Image.new("RGBA", (w * 16, h * 16), (0, 0, 0, 255))
    stamps = {}
    for st in z["stamps"]:
        for yy, row in enumerate(world["stamps"][st["s"]]):
            for xx, code in enumerate(row):
                stamps[(st["x"] + xx, st["y"] + yy)] = code
    for y, row in enumerate(z["rows"]):
        for x, ch in enumerate(row):
            c = legend[ch]
            g = c["g"][h2(x, y) % len(c["g"])]
            img.alpha_composite(tile(g), (x * 16, y * 16))
            d = stamps.get((x, y), c.get("d"))
            if d is not None:
                img.alpha_composite(tile(d), (x * 16, y * 16))
    for n in world["npcs"]:
        if n["zone"] == zid:
            img.alpha_composite(tile(n["sprite"]), (int(n["x"] * 16 - 8), int(n["y"] * 16 - 8)))
    for nd in z["nodes"]:
        img.alpha_composite(tile(world["items"][nd["kind"]]["sprite"]), (nd["x"] * 16, nd["y"] * 16))
    img.save(out_dir / f"map_{zid}.png")
    print(zid, w, h)
