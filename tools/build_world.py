"""Assemble public/shared/world.json à partir des modules de contenu :

    tools/mapkit.py    codes des sprites, grille, légendes des biomes, bâtiments
    tools/zones.py     cartes des zones (niveaux 1 → 60), donjons, intérieurs
    tools/story.py     PNJ, quêtes, énigmes
    tools/bestiary.py  monstres, objets, boutiques
    tools/content.py   8 classes et arbres de talents (Étoiles d'Or)

Lancer :  python tools/build_world.py      (puis python tools/preview_maps.py pour voir les cartes)
Les zones extérieures sont dessinées « en petit » puis agrandies (×SCALE) : routes, rivières et clairières
gardent leur forme, les forêts restent touffues et le nombre de monstres augmente avec la surface.
"""
import json
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from mapkit import LEGENDS, STAMPS, ISO, BRIDGES, BUILDINGS, Grid  # noqa: E402
from zones import ZONES  # noqa: E402
from story import NPCS, QUESTS, COMPOSITE  # noqa: E402
from bestiary import ENEMIES, ITEMS, SHOP, PICKUPS, HERO_SPRITES  # noqa: E402
from content import CLASSES, TALENTS, PETS, FORMS, ANCIENT  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "shared" / "world.json"
SCALE = 2
UNSCALED = {"interiors", "cave"}
WET = ("~", "w", "p", "l", "n", "N")
STRUCTURE = set(".,:~wpnNlkx#_X") | set("123456789")


def scale_zone(zid, z, legend):
    """Agrandit une carte ×2 et recale tout ce qui a une position."""
    rng = random.Random(hash(zid) & 0xffff)
    src = [list(r.replace("1", "~").replace("2", "~").replace("3", "~").replace("4", "~").replace("5", "~")
                .replace("6", "~").replace("7", "~").replace("8", "~").replace("9", "~")) for r in z["rows"]]
    h, w = len(src), len(src[0])
    g = Grid(w * SCALE, h * SCALE, ".")
    path_g = legend.get(":", {}).get("g")

    def solid_decor(ch):
        c = legend.get(ch, {})
        return c.get("s") and c.get("d") is not None and not c.get("gate")

    for y in range(h):
        for x in range(w):
            ch = src[y][x]
            block = [(x * 2 + dx, y * 2 + dy) for dy in (0, 1) for dx in (0, 1)]
            if ch in STRUCTURE and not (legend.get(ch, {}).get("d") is not None and ch not in "wpnNl"):
                for (bx, by) in block:
                    g.set(bx, by, ch)
                continue
            filler = ":" if legend.get(ch, {}).get("g") == path_g else "."
            dense = solid_decor(ch) and sum(1 for dx in (-1, 0, 1) for dy in (-1, 0, 1)
                                            if 0 <= x + dx < w and 0 <= y + dy < h and solid_decor(src[y + dy][x + dx])) >= 6
            if dense:
                for (bx, by) in block:
                    g.set(bx, by, rng.choice([ch, ch, src[y][x]]))
            else:
                for (bx, by) in block:
                    g.set(bx, by, filler)
                bx, by = block[0] if ch in "WYsKhyHcLt" else rng.choice(block)
                g.set(bx, by, ch)
    # bâtiments : recentrés dans leur bloc agrandi, avec un petit chemin jusqu'à la porte
    stamps = []
    for st in z["stamps"]:
        tiles = STAMPS[st["s"]]
        ox, oy = st["x"] * 2, st["y"] * 2
        g.rect(ox, oy, ox + len(tiles[0]) * 2 - 1, oy + len(tiles) * 2 - 1, ".")
        nst = {**st, "x": ox + 1, "y": oy + 1}
        stamps.append(nst)
        if len(tiles) == 3:
            for yy in range(oy + 4, oy + 6):
                g.set(ox + 2, yy, ":")
    g.autotile(wet=WET)
    z["rows"] = g.rows()
    z["stamps"] = stamps

    def P(v):
        return v * SCALE

    z["spawn"] = [P(z["spawn"][0]), P(z["spawn"][1])]
    for e in z["exits"]:
        if e.get("door"):
            e["x"], e["y"] = e["x"] * 2, e["y"] * 2 - 2
        else:
            e["x"], e["y"], e["w"], e["h"] = e["x"] * 2, e["y"] * 2, e["w"] * 2, e["h"] * 2
    for s in z["spawners"]:
        s["x"], s["y"], s["r"] = P(s["x"]), P(s["y"]), s["r"] * SCALE
        if s["n"] > 1:
            s["n"] = s["n"] * 2
    for lst in ("nodes", "secrets", "items"):
        for n in z[lst]:
            n["x"], n["y"] = P(n["x"]), P(n["y"])
    for hl in z["healers"]:
        hl["x"], hl["y"], hl["r"] = P(hl["x"]), P(hl["y"]), hl["r"] * SCALE


def main():
    zones = {}
    for zid, build in ZONES.items():
        zones[zid] = build()
    npcs = [dict(n) for n in NPCS]
    scaled = {zid for zid in zones if zid not in UNSCALED}
    for zid in scaled:
        scale_zone(zid, zones[zid], LEGENDS[zones[zid]["legend"]])
    for n in npcs:
        if n["zone"] in scaled:
            n["x"], n["y"] = n["x"] * SCALE, n["y"] * SCALE
    # arrivées vers les zones agrandies
    for zid, z in zones.items():
        for e in z["exits"]:
            if e["to"] in scaled:
                if e.get("to") and z["legend"] == "interior" and e["label"] == "Sortir":
                    e["tx"], e["ty"] = e["tx"] * 2 - 0.5, e["ty"] * 2 - 3.6
                else:
                    e["tx"], e["ty"] = e["tx"] * SCALE, e["ty"] * SCALE

    # ne jamais poser un PNJ, un objet ou un coffre sur une case bloquée
    for zid, z in zones.items():
        legend = LEGENDS[z["legend"]]
        floor = "_" if z["legend"] in ("dungeon", "interior") else "."
        rows = [list(r) for r in z["rows"]]
        pts = [(n["x"], n["y"]) for n in z["nodes"] + z["secrets"] + z["items"]] + [(n["x"], n["y"]) for n in npcs if n["zone"] == zid]
        for (x, y) in pts:
            x, y = int(x), int(y)
            c = legend[rows[y][x]]
            if c.get("s") and not c.get("gate"):
                rows[y][x] = floor
        z["rows"] = ["".join(r) for r in rows]

    world = {
        "title": "Les Gardiens du Cristal",
        "tile": 16, "maxLevel": 60, "talentLevel": 5,
        "legends": LEGENDS, "stamps": STAMPS, "iso": ISO, "bridges": BRIDGES, "buildings": BUILDINGS, "zones": zones, "start": "village", "composite": COMPOSITE,
        "classes": CLASSES, "talents": TALENTS, "heroSprites": HERO_SPRITES, "pets": PETS, "forms": FORMS, "ancient": ANCIENT,
        "enemies": ENEMIES, "npcs": npcs, "quests": QUESTS, "items": ITEMS, "shop": SHOP, "pickups": PICKUPS,
    }
    check(world)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(world, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("OK", OUT, OUT.stat().st_size // 1024, "Ko")
    for zid, z in zones.items():
        print(f"  {zid:10s} {len(z['rows'][0]):3d}×{len(z['rows']):<3d} niv {z['levels'][0]}-{z['levels'][1]}  {z['name']}")


def check(world):
    """Vérifications : cartes rectangulaires, légende complète, arrivées et départs sur des cases libres, références valides."""
    zones = world["zones"]
    for zid, z in zones.items():
        legend = world["legends"][z["legend"]]
        w = len(z["rows"][0])
        assert all(len(r) == w for r in z["rows"]), zid
        bad = {ch for r in z["rows"] for ch in r if ch not in legend}
        assert not bad, (zid, bad)

        def blocked(x, y, z=z, legend=legend):
            c = legend[z["rows"][int(y)][int(x)]]
            return c.get("s") and not c.get("gate")
        assert not blocked(*z["spawn"]), (zid, "spawn")
        for oz in zones.values():
            for e in oz["exits"]:
                if e["to"] == zid:
                    assert not blocked(e["tx"], e["ty"]), (zid, "arrivée depuis", oz["name"], e["tx"], e["ty"])
        for s in z["spawners"]:
            assert s["type"] in world["enemies"], (zid, s["type"])
    for n in world["npcs"]:
        assert n["zone"] in zones, n["id"]
    ids = {n["id"] for n in world["npcs"]}
    for q in world["quests"]:
        assert q["giver"] in ids, q["id"]
        if q["goal"]["type"] == "talk":
            assert q["goal"]["what"] in ids, q["id"]
        if q["goal"]["type"] in ("kill", "hit"):
            assert q["goal"]["what"] in world["enemies"], q["id"]


if __name__ == "__main__":
    main()
