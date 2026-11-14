"""Zones du monde (niveaux 1 → 60), donjons et intérieurs de bâtiments.

Ajouter une zone :
  1. écrire une fonction build_xxx() qui renvoie un dict (voir zone() plus bas) ;
  2. l'ajouter dans ZONES en bas du fichier ;
  3. relier les zones par des "exits" (sortie d'un côté, arrivée tx/ty de l'autre) ;
  4. python tools/build_world.py  (vérifie que rien n'est posé sur un mur), puis python tools/preview_maps.py
Chaque zone a : un biome (légende), une fourchette de niveaux, une faction ennemie (expliquée aux enfants),
une musique, une ambiance visuelle (grade + météo), des spawners de monstres, des ressources à ramasser (nodes)
et des coffres cachés (secrets).
"""
import random

from mapkit import Grid, border, near, rect_cells, stamp_cells

INTERIOR_ROOMS = ["mairie", "chaumiere", "auberge", "forge", "ferme"]


def room_x(name):
    return 1 + INTERIOR_ROOMS.index(name) * 12


def door(st, label, room, back_zone):
    """Porte d'une maison (tampon 3×3) : on entre en marchant sur le seuil, devant la porte."""
    x, y = st["x"] + 1, st["y"] + 3
    rx = room_x(room)
    return ({"x": x, "y": y, "w": 1, "h": 1, "to": "interiors", "tx": rx + 5.0, "ty": 9.5, "label": label, "door": True},
            {"x": rx + 4, "y": 11, "w": 2, "h": 1, "to": back_zone, "tx": x + 0.5, "ty": y + 1.6, "label": "Sortir"})


def zone(name, levels, legend, rows, spawn, exits, faction=None, why=None, **kw):
    z = {"name": name, "levels": levels, "legend": legend, "tiles": legend, "rows": rows, "spawn": spawn, "exits": exits,
         "faction": faction, "factionWhy": why, "stamps": [], "healers": [], "spawners": [], "items": [], "nodes": [], "secrets": []}
    z.update(kw)
    z["pad"] = kw.get("pad", rows[0][0])
    return z


def S(type_, x, y, r, n, lvl, respawn=12, **kw):
    return {"type": type_, "x": x, "y": y, "r": r, "n": n, "respawn": respawn, "lvl": list(lvl), **kw}


def nodes(kind, pts):
    return [{"kind": kind, "x": x, "y": y} for (x, y) in pts]


# ---------------------------------------------------------------- Fleur-des-Bois (zone de départ sûre)
VILLAGE_HOUSES = [
    ({"s": "house_red", "x": 6, "y": 4}, "Mairie", "mairie"),
    ({"s": "house_red2", "x": 11, "y": 4}, "Chaumière de Mamie Rose", "chaumiere"),
    ({"s": "house_red", "x": 29, "y": 4}, "Auberge du Cristal Joyeux", "auberge"),
    ({"s": "house_red2", "x": 34, "y": 4}, "Forge d'Hector", "forge"),
]


def build_village():
    rng = random.Random(7)
    g = Grid(44, 30, ".")
    exit_cells = {(x, y) for x in (42, 43) for y in range(13, 17)}
    border(g, rng, "TPPTbO", 2, exit_cells)
    g.hline(2, 43, 14, ":")
    g.vline(21, 3, 27, ":")
    g.rect(16, 10, 27, 19, ":")
    g.set(21, 12, "Y")
    g.set(18, 17, "W")
    for (x, y) in exit_cells:
        g.set(x, y, ":")
    g.set(40, 12, "s")
    stamps = [h[0] for h in VILLAGE_HOUSES] + [
        {"s": "house_red", "x": 34, "y": 20},
        {"s": "tent_green", "x": 24, "y": 21}, {"s": "tent_beige", "x": 28, "y": 21},
        {"s": "stall", "x": 26, "y": 22},
    ]
    for x in (7, 12, 30, 35):
        g.vline(x, 7, 13, ":", 1)
    g.rect(23, 23, 31, 25, ":")
    for x in range(5, 16):
        g.set(x, 21, "f")
    for y in range(22, 27):
        for x in range(6, 15):
            if (x + y) % 3 == 0:
                g.set(x, y, "v")
    g.set(4, 9, "h")
    g.set(41, 24, "y")
    g.set(32, 25, "B"); g.set(33, 25, "C")
    keep = stamp_cells(stamps) | rect_cells(15, 9, 28, 20) | rect_cells(4, 20, 16, 27)
    g.scatter(rng, "TOba", 10, area=(3, 3, 40, 27), keep=keep | rect_cells(5, 7, 39, 12))
    g.scatter(rng, "FFu,,,", 40, area=(2, 2, 41, 27), keep=keep)
    exits = [{"x": 43, "y": 13, "w": 1, "h": 4, "to": "forest", "tx": 3.5, "ty": 22.5, "label": "Forêt des Lucioles"}]
    for st, label, room in VILLAGE_HOUSES:
        exits.append(door(st, label, room, "village")[0])
    return zone("Fleur-des-Bois", [1, 6], "town", g.rows(), [21.5, 16.5], exits,
                faction="Le Gang des Mulots Chapardeurs",
                why="Ils volent les carottes et les pommes de Mamie Rose avant le goûter du village !",
                safe=True, music="village", stamps=stamps, pad="T",
                healers=[{"x": 18.5, "y": 17.5, "r": 1.8}],
                spawners=[S("mulot", 10, 24, 3, 4, (1, 3)), S("lapin", 38, 26, 3, 3, (1, 2), 15),
                          S("dummy", 25.5, 17.5, 0, 1, (1, 1), 3), S("dummy", 26.5, 15.0, 0, 1, (1, 1), 3),
                          S("dummy", 25.5, 12.5, 0, 1, (1, 1), 3)],
                nodes=nodes("stick", [(38, 9), (15, 27)]) + nodes("rock", [(4, 18), (39, 26)]) + nodes("apple", [(25, 8), (3, 12)]),
                secrets=[{"x": 3.5, "y": 26.5}])


# ---------------------------------------------------------------- intérieurs des bâtiments
def build_interiors():
    W, H = 12 * len(INTERIOR_ROOMS) + 1, 13
    g = Grid(W, H, "X")
    furniture = {
        "mairie": [(1, 1, "k"), (2, 1, "k"), (8, 1, "k"), (9, 1, "k"), (4, 4, "T"), (5, 4, "T"), (4, 5, "s"), (5, 5, "s"), (1, 9, "p"), (9, 9, "p")],
        "chaumiere": [(1, 1, "b"), (9, 1, "f"), (4, 5, "T"), (4, 6, "s"), (8, 8, "B"), (1, 9, "p")],
        "auberge": [(9, 1, "f"), (1, 2, "c"), (2, 2, "c"), (3, 2, "c"), (1, 1, "B"), (2, 1, "B"), (6, 5, "T"), (6, 6, "s"), (8, 5, "T"), (8, 6, "s"), (3, 7, "T"), (3, 8, "s")],
        "forge": [(2, 2, "K"), (7, 2, "K"), (9, 1, "f"), (1, 8, "C"), (2, 8, "C"), (9, 8, "B"), (5, 1, "k")],
        "ferme": [(1, 1, "b"), (9, 1, "f"), (4, 4, "T"), (4, 5, "s"), (1, 8, "C"), (8, 8, "B"), (9, 8, "B")],
    }
    exits = []
    for name, st_label in [("mairie", 0), ("chaumiere", 1), ("auberge", 2), ("forge", 3), ("ferme", 4)]:
        x0 = room_x(name)
        g.rect(x0 - 1, 0, x0 + 10, 12, "#")
        g.rect(x0, 1, x0 + 9, 10, "_")
        g.rect(x0 + 4, 11, x0 + 5, 11, "x")
        for (dx, dy, ch) in furniture[name]:
            g.set(x0 + dx, 1 + dy - 1 if dy else 1, ch)
    for st, label, room in VILLAGE_HOUSES:
        exits.append(door(st, label, room, "village")[1])
    exits.append(door(WESTFALL_FARM, "Ferme de Marthe", "ferme", "westfall")[1])
    return zone("Intérieurs", [1, 60], "interior", g.rows(), [room_x("mairie") + 5.0, 9.5], exits,
                safe=True, music="inn", indoor=True, pad="X")


# ---------------------------------------------------------------- Forêt des Lucioles
def build_forest():
    rng = random.Random(11)
    W, H = 64, 44
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(0, 3) for y in (22, 23)} | {(x, y) for x in range(58, 64) for y in (26, 27)}
    border(g, rng, "PPTTb", 3, gaps)
    for y in range(H):
        g.set(33, y, "~"); g.set(34, y, "~")
        for x in range(57, 61):
            g.set(x, y, "~")
    clear_rects = [(3, 17, 11, 28), (12, 5, 23, 14), (12, 29, 25, 39), (14, 16, 28, 27), (37, 3, 52, 12), (38, 15, 54, 34)]
    for r in clear_rects:
        g.rect(*r, ".")
    g.hline(0, 32, 22, ":")
    g.hline(35, 56, 22, ":")
    g.vline(46, 6, 22, ":")
    g.vline(54, 23, 27, ":")
    g.vline(18, 14, 22, ":", 1)
    g.vline(18, 24, 30, ":", 1)
    for y in (22, 23):
        g.set(33, y, "w"); g.set(34, y, "w")
    for y in (26, 27):
        for x in range(57, 61):
            g.set(x, y, "n")
        for x in (55, 56, 61, 62, 63):
            g.set(x, y, ":")
    for x in range(44, 50):
        g.set(x, 3, "R")
        g.set(x, 4, "r" if x in (44, 49) else ".")
    g.set(46, 3, "k"); g.set(47, 3, "k")
    g.set(46, 4, ":"); g.set(47, 4, ":")
    for (x, y) in [(14, 31), (18, 31), (22, 31), (14, 35), (18, 35), (22, 35), (16, 38), (20, 38)]:
        g.set(x, y, "a")
    for (x, y) in [(5, 18), (10, 27), (40, 33), (52, 33)]:
        g.set(x, y, "t")
    g.set(24, 30, "L"); g.set(13, 24, "L")
    g.set(4, 20, "s")
    paths = g.cells(":") | g.cells("w") | g.cells("n")
    keep = set()
    for r in clear_rects:
        keep |= rect_cells(*r)
    keep |= {(x, y) for y in range(H) for x in range(W) if near(paths, x, y)}
    keep |= rect_cells(31, 0, 36, H - 1) | rect_cells(55, 0, 63, H - 1)
    g.fill_forest(rng, "PPTTAOb", 0.55, (3, 3, W - 4, H - 4), keep)
    g.scatter(rng, "TPb", 5, area=(14, 17, 27, 26), keep=paths)
    g.scatter(rng, "TOA", 6, area=(38, 16, 53, 33), keep=paths)
    g.scatter(rng, "Fuvm,,", 70, area=(3, 3, 55, 40), keep=paths)
    g.autotile()
    flowers = [(13, 6), (15, 8), (17, 6), (20, 7), (22, 9), (14, 11), (19, 12), (22, 13), (16, 13), (12, 9)]
    apples = [(15, 32), (19, 32), (21, 32), (15, 36), (19, 36), (23, 36), (17, 39), (21, 39)]
    return zone("Forêt des Lucioles", [6, 12], "town", g.rows(), [3.5, 22.5], [
        {"x": 0, "y": 22, "w": 1, "h": 2, "to": "village", "tx": 41.0, "ty": 15.0, "label": "Fleur-des-Bois"},
        {"x": 46, "y": 3, "w": 2, "h": 1, "to": "cave", "tx": 19.9, "ty": 58.5, "label": "Grotte aux Champignons",
         "needs": "grotte", "closed": ["Un esprit magique garde l'entrée de la grotte.", "Va lui parler !"]},
        {"x": 63, "y": 26, "w": 1, "h": 2, "to": "westfall", "tx": 2.5, "ty": 20.5, "label": "Marche de l'Ouest"},
    ], faction="La Bande des Gluants Gobe-Lumière",
        why="Ils enferment les lucioles dans de la gelée pour éteindre la forêt !",
        music="forest", weather="fireflies", pad="P",
        spawners=[S("renardeau", 8, 32, 4, 3, (6, 7), 15), S("slime", 20, 21, 5, 6, (6, 8), 10), S("slime", 17, 9, 4, 3, (6, 7)),
                  S("loup", 19, 34, 5, 5, (8, 10)), S("loup", 46, 28, 6, 4, (10, 11)), S("bat", 45, 8, 5, 4, (11, 12), 14)],
        nodes=nodes("flower", flowers) + nodes("apple", apples) + nodes("stick", [(8, 25), (26, 18), (40, 10), (50, 30), (44, 26)])
        + nodes("rock", [(10, 19), (27, 25), (51, 8), (39, 30)]) + nodes("nut", [(24, 34), (42, 18), (52, 17)]),
        secrets=[{"x": 4.5, "y": 38.5}, {"x": 51.5, "y": 5.5}, {"x": 26.5, "y": 38.5}])


# ---------------------------------------------------------------- Donjon 1 : Grotte aux Champignons Lumineux
def build_cave():
    """Directives #3 et #4 : Porche Mousseux (Pim) → Antre des Slimes Fluo → Porte des 3 Fées
    → Ravin aux Cristaux Sonores (Golem 4×3=12) → Clairière de Koning Pad → portail bleu."""
    W, H = 40, 63
    g = Grid(W, H, "X")
    for r in [(6, 2, 33, 15), (8, 20, 31, 33), (10, 38, 29, 50), (14, 55, 25, 60)]:
        g.rect(*r, "_")
    g.vline(19, 16, 19, "_")
    g.vline(19, 34, 37, "_")
    g.vline(19, 51, 54, "_")
    for x in range(8, 32):
        g.set(x, 26, "~"); g.set(x, 27, "~")
    for y in (26, 27):
        g.set(19, y, "l"); g.set(20, y, "l")
    g.set(19, 37, "r"); g.set(20, 37, "r")
    for y in range(g.h):
        for x in range(g.w):
            if g.get(x, y) == "X" and any(g.get(x + dx, y + dy) not in ("X", "#", None) for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
                g.set(x, y, "#")
    g.set(19, 61, "x"); g.set(20, 61, "x")
    g.set(19, 1, "x"); g.set(20, 1, "x")
    for y in range(55, 58):
        g.set(14, y, "~"); g.set(15, y, "~")
    rng = random.Random(3)
    keep = rect_cells(17, 0, 22, H - 1) | rect_cells(9, 3, 30, 13)
    for (x, y) in rng.sample(sorted(g.cells("_")), 70):
        if (x, y) not in keep:
            g.set(x, y, rng.choice("mmMv"))
    for (x, y, ch) in [(6, 2, "S"), (33, 2, "S"), (14, 2, "k"), (25, 2, "k"), (10, 38, "B"), (29, 38, "C"), (8, 20, "S"), (31, 20, "S")]:
        g.set(x, y, ch)
    g.autotile(wet=("~", "l"))
    return zone("Grotte aux Champignons Lumineux", [10, 16], "dungeon", g.rows(), [19.5, 58.0], [
        {"x": 19, "y": 61, "w": 2, "h": 1, "to": "forest", "tx": 46.9, "ty": 5.5, "label": "Forêt des Lucioles"},
        {"x": 19, "y": 1, "w": 2, "h": 1, "to": "village", "tx": 21.5, "ty": 16.5, "label": "Portail : Fleur-des-Bois",
         "needs": "pad_pacified", "portal": True, "closed": ["Le passage est bloqué…"]},
    ], faction="La Cour du Roi Crapaud Glouton",
        why="Koning Pad a pris le 1er morceau du Cristal pour un gros bonbon, et il bouche l'eau pure du village !",
        nl="De Lichtgevende Paddestoelengrot", music="cave", dark=0.66, dungeon=True, pad="X",
        lilypads=[[11.5, 10.0], [19.5, 5.5], [28.5, 10.0]], arenaCenter=[19.5, 8.5],
        spawners=[S("slimeb", 19, 43, 5, 4, (10, 11), 25), S("batgold", 19, 41, 5, 2, (11, 12), 25),
                  S("champi", 13, 30, 0, 1, (13, 13), 30), S("champi", 26, 30, 0, 1, (13, 13), 30), S("champi", 24, 22, 0, 1, (14, 14), 30),
                  S("koning", 19.5, 8.5, 0, 1, (16, 16), 20, quest="q_cristal", noflag="pad_pacified")],
        items=[{"kind": "shard", "x": 19.5, "y": 11.5, "quest": "q_cristal", "id": "shard1", "flag": "pad_pacified"}],
        nodes=nodes("redcap", [(12, 41), (27, 41), (13, 48), (26, 47)]) + nodes("flower", [(11, 45), (28, 44)])
        + nodes("berry", [(15, 49), (24, 49), (12, 39), (27, 39), (17, 46)]) + nodes("dew", [(10, 50), (29, 50), (9, 32), (30, 21)])
        + nodes("nut", [(23, 44), (11, 30)]),
        secrets=[{"x": 28.5, "y": 49.5}, {"x": 9.5, "y": 21.5}, {"x": 32.5, "y": 14.5}])


# ---------------------------------------------------------------- Marche de l'Ouest (ambiance Texas)
WESTFALL_FARM = {"s": "house_red2", "x": 8, "y": 5}


def build_westfall():
    rng = random.Random(41)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(0, 3) for y in (20, 21)} | {(x, y) for x in range(53, 56) for y in (20, 21)} | {(x, y) for x in range(27, 30) for y in (38, 39)}
    border(g, rng, "ARrO", 2, gaps)
    g.hline(0, 55, 20, ":")
    g.vline(28, 3, 39, ":")
    g.vline(9, 8, 19, ":", 1)
    fields = [(13, 5, 24, 12), (32, 5, 46, 13), (13, 26, 24, 34), (34, 26, 48, 35)]
    for (x0, y0, x1, y1) in fields:
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                g.set(x, y, "w" if (y - y0) % 2 == 0 else ":")
        for x in range(x0 - 1, x1 + 2):
            g.set(x, y0 - 1, "f"); g.set(x, y1 + 1, "f")
        g.set((x0 + x1) // 2, y1 + 1, ":")
    g.rect(3, 26, 8, 31, "~")
    for (x, y) in [(26, 15), (30, 16), (11, 23), (50, 24), (5, 15)]:
        g.set(x, y, "H")
    keep = stamp_cells([WESTFALL_FARM]) | g.cells(":") | g.cells("w") | g.cells("f")
    keep |= {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y)}
    g.fill_forest(rng, "rRAO", 0.06, (2, 2, W - 3, H - 3), keep)
    g.scatter(rng, ",", 50, area=(2, 2, 53, 37), keep=keep)
    g.autotile()
    farm_door, _ = door(WESTFALL_FARM, "Ferme de Marthe", "ferme", "westfall")
    return zone("Marche de l'Ouest", [15, 24], "westfall", g.rows(), [2.5, 20.5], [
        {"x": 0, "y": 20, "w": 1, "h": 2, "to": "forest", "tx": 61.5, "ty": 26.9, "label": "Forêt des Lucioles"},
        {"x": 55, "y": 20, "w": 1, "h": 2, "to": "duskwood", "tx": 2.5, "ty": 19.5, "label": "Bois de la Pénombre"},
        {"x": 27, "y": 39, "w": 3, "h": 1, "to": "cove", "tx": 28.5, "ty": 3.5, "label": "Port-aux-Mouettes"},
        farm_door,
    ], faction="La Confrérie du Foulard Rouge",
        why="Ces bandits cow-boys et leurs épouvantails mécaniques volent tout le blé des fermiers pour se faire une montagne de crêpes !",
        music="westfall", grade="warm", stamps=[WESTFALL_FARM], pad="A",
        spawners=[S("cerf", 22, 23, 5, 3, (15, 16), 15), S("sanglier", 40, 22, 6, 4, (16, 18)), S("coyote", 18, 30, 6, 5, (18, 20)),
                  S("coyote", 45, 17, 5, 3, (19, 20)), S("golemh", 39, 9, 5, 4, (21, 23), 14), S("golemh", 41, 30, 5, 3, (22, 24), 14)],
        nodes=nodes("wheat", [(14, 5), (18, 7), (22, 9), (33, 5), (40, 7), (45, 11), (16, 28), (38, 30)])
        + nodes("rock", [(6, 12), (50, 33)]) + nodes("feather", [(24, 37), (51, 6)]) + nodes("nut", [(30, 33)]),
        secrets=[{"x": 52.5, "y": 36.5}, {"x": 3.5, "y": 3.5}])


# ---------------------------------------------------------------- Port-aux-Mouettes (côte & baie pirate)
def build_cove():
    rng = random.Random(88)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(26, 31) for y in (0, 1)}
    border(g, rng, "ARrO", 2, gaps)
    # Chemin venant du nord
    g.vline(28, 0, 20, ":")
    g.hline(10, 46, 20, ":")
    # Au sud : plage de sable doux et grand océan
    for y in range(25, 40):
        for x in range(W):
            if y >= 32:
                g.set(x, y, "~")
            elif y >= 25:
                g.set(x, y, ",")
    # Pontons en bois (docks) s'avançant dans l'eau
    g.vline(20, 24, 35, "N")
    g.vline(36, 24, 35, "N")
    g.hline(18, 22, 35, "N")
    g.hline(34, 38, 35, "N")
    # Tonneaux et caisses de provisions
    for (x, y) in [(19, 23), (21, 23), (35, 23), (37, 23), (27, 19), (29, 19), (12, 19), (44, 19)]:
        g.set(x, y, "B")
    for (x, y) in [(18, 24), (38, 24), (26, 21), (30, 21)]:
        g.set(x, y, "C")
    keep = g.cells(":") | g.cells("N") | g.cells("B") | g.cells("C") | g.cells("~")
    keep |= {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y)}
    g.fill_forest(rng, "rRAO", 0.05, (2, 2, W - 3, 24), keep)
    g.scatter(rng, ",", 40, area=(2, 2, 53, 24), keep=keep)
    g.autotile()
    return zone("Port-aux-Mouettes", [20, 28], "westfall", g.rows(), [28.5, 3.5], [
        {"x": 27, "y": 0, "w": 3, "h": 1, "to": "westfall", "tx": 28.5, "ty": 37.5, "label": "Marche de l'Ouest"},
    ], faction="Les Pirates de la Baie Perdue",
        why="Ces corsaires maladroits enterrent leurs trésors volés sur la plage mais ont peur des crabes !",
        music="village", grade="warm", weather="wind", pad="A",
        spawners=[S("crabe", 16, 28, 6, 4, (20, 22)), S("crabe", 40, 28, 6, 4, (20, 22)),
                  S("mouette", 28, 26, 6, 3, (21, 23)), S("pirate", 24, 16, 5, 3, (22, 25)), S("pirate", 32, 16, 5, 3, (23, 26))],
        nodes=nodes("rock", [(10, 26), (46, 26)]) + nodes("feather", [(26, 30), (32, 30)]),
        secrets=[{"x": 19.5, "y": 36.5}, {"x": 37.5, "y": 36.5}])


# ---------------------------------------------------------------- Bois de la Pénombre (forêt sombre)
def build_duskwood():
    rng = random.Random(51)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(0, 3) for y in (19, 20)} | {(x, y) for x in (27, 28) for y in range(37, 40)}
    border(g, rng, "PPdT", 3, gaps)
    g.hline(0, 40, 19, ":")
    g.vline(27, 19, 39, ":")
    g.vline(40, 8, 20, ":")
    g.rect(35, 5, 50, 15, ".")
    for y in range(6, 15, 2):
        for x in range(36, 50, 2):
            g.set(x, y, rng.choice("tux"))
    g.rect(41, 9, 43, 11, ":")
    for (x, y) in g.cells(":"):
        if (x % 7 == 0 and y == 18) or (y % 7 == 0 and x == 26):
            g.set(x, y, "l")
    for x in range(3, 41, 7):
        g.set(x, 18, "l")
    for y in range(22, 38, 6):
        g.set(26, y, "l")
    keep = rect_cells(34, 4, 51, 16) | {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y)}
    g.fill_forest(rng, "PPdTd", 0.42, (3, 3, W - 4, H - 4), keep)
    g.scatter(rng, "m,", 30, area=(3, 3, 52, 36), keep=keep)
    return zone("Bois de la Pénombre", [24, 33], "duskwood", g.rows(), [2.5, 19.5], [
        {"x": 0, "y": 19, "w": 1, "h": 2, "to": "westfall", "tx": 53.5, "ty": 20.5, "label": "Marche de l'Ouest"},
        {"x": 27, "y": 39, "w": 2, "h": 1, "to": "swamp", "tx": 28.0, "ty": 2.5, "label": "Marais des Brumes"},
    ], faction="Le Clan des Tisse-Nuit",
        why="Leurs araignées et leurs fantômes farceurs éteignent toutes les lanternes de la route avec leurs toiles !",
        music="duskwood", dark=0.55, grade="night", weather="mist", pad="P",
        spawners=[S("loupo", 14, 26, 6, 5, (24, 27)), S("loupo", 34, 28, 5, 4, (25, 28)), S("araignee", 12, 9, 6, 5, (27, 30)),
                  S("araignee", 46, 28, 5, 4, (28, 30)), S("fantome", 43, 10, 6, 6, (30, 33), 14)],
        nodes=nodes("nut", [(8, 23), (33, 33), (48, 22)]) + nodes("gem", [(44, 6), (16, 34)]) + nodes("stick", [(20, 12), (37, 24)]),
        secrets=[{"x": 50.5, "y": 34.5}, {"x": 5.5, "y": 5.5}])


# ---------------------------------------------------------------- Marais des Brumes
def build_swamp():
    rng = random.Random(61)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in (27, 28) for y in range(0, 3)} | {(x, y) for x in range(53, 56) for y in (20, 21)}
    border(g, rng, "dTb", 2, gaps)
    for _ in range(14):
        cx, cy = rng.randint(6, 44), rng.randint(6, 34)
        g.rect(cx - rng.randint(1, 3), cy - rng.randint(1, 2), cx + rng.randint(1, 3), cy + rng.randint(1, 2), "~")
    for y in range(H):
        for x in range(48, 52):
            g.set(x, y, "~")
    g.vline(27, 0, 20, "N")
    g.hline(5, 47, 20, "N")
    g.vline(14, 21, 34, "N")
    for y in (20, 21):
        for x in range(48, 52):
            g.set(x, y, "p")
        for x in (52, 53, 54, 55):
            g.set(x, y, ":")
    for (x, y) in g.cells("N"):
        if g.get(x, y) == "N" and all(g.get(x + dx, y + dy) != "~" for dx in (-1, 0, 1) for dy in (-1, 0, 1)):
            g.set(x, y, ":")
    keep = g.cells("N") | g.cells(":") | g.cells("~") | g.cells("p")
    keep |= {(x, y) for y in range(H) for x in range(W) if near(g.cells("N") | g.cells(":"), x, y)}
    g.fill_forest(rng, "dTbR", 0.14, (2, 2, W - 3, H - 3), keep)
    g.scatter(rng, "vvm,", 70, area=(2, 2, 47, 37), keep=keep)
    g.autotile(wet=("~", "p"))
    return zone("Marais des Brumes", [33, 42], "swamp", g.rows(), [28.0, 2.5], [
        {"x": 27, "y": 0, "w": 2, "h": 1, "to": "duskwood", "tx": 28.0, "ty": 37.0, "label": "Bois de la Pénombre"},
        {"x": 55, "y": 20, "w": 1, "h": 2, "to": "jungle", "tx": 2.5, "ty": 20.5, "label": "Jungle de Strangleronce"},
    ], faction="La Tribu des Bourbeux",
        why="Ils versent de la boue violette dans la rivière de Paul le Pêcheur : les poissons ne peuvent plus nager !",
        music="swamp", grade="swamp", weather="fog", pad="d",
        spawners=[S("serpent", 10, 12, 6, 5, (33, 36)), S("serpent", 38, 30, 6, 4, (34, 36)), S("crapaud", 22, 28, 6, 5, (36, 39)),
                  S("crapaud", 40, 10, 5, 4, (37, 39)), S("slimev", 33, 16, 5, 5, (39, 42), 14)],
        nodes=nodes("berry", [(6, 18), (30, 9), (44, 26)]) + nodes("dew", [(17, 30), (41, 6)]) + nodes("gem", [(9, 35), (45, 34)]),
        secrets=[{"x": 4.5, "y": 36.5}, {"x": 45.5, "y": 3.5}])


# ---------------------------------------------------------------- Jungle de Strangleronce
def build_jungle():
    rng = random.Random(71)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(0, 3) for y in (20, 21)} | {(x, y) for x in (27, 28) for y in range(0, 3)}
    border(g, rng, "TJb", 3, gaps)
    g.hline(0, 30, 20, ":")
    g.vline(27, 0, 21, ":")
    g.vline(43, 15, 30, ":")
    g.hline(28, 44, 29, ":")
    # temple antique (ruines)
    g.rect(35, 3, 52, 14, "#")
    g.rect(36, 4, 51, 13, "_")
    g.rect(43, 14, 44, 14, "_")
    for (x, y) in [(36, 4), (51, 4), (40, 8), (47, 8), (36, 13), (51, 13)]:
        g.set(x, y, "S")
    g.rect(6, 28, 12, 33, "~")
    keep = rect_cells(34, 2, 53, 15) | {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y)} | g.cells("~")
    g.fill_forest(rng, "TJJbbc", 0.5, (3, 3, W - 4, H - 4), keep)
    g.scatter(rng, "vF,", 60, area=(3, 3, 52, 36), keep=keep)
    g.autotile()
    return zone("Jungle de Strangleronce", [42, 50], "jungle", g.rows(), [2.5, 20.5], [
        {"x": 0, "y": 20, "w": 1, "h": 2, "to": "swamp", "tx": 53.0, "ty": 21.0, "label": "Marais des Brumes"},
        {"x": 27, "y": 0, "w": 2, "h": 1, "to": "snow", "tx": 28.0, "ty": 37.0, "label": "Pics Enneigés"},
    ], faction="Les Pirates de la Voile Noire",
        why="Ils ont volé le 2e morceau du Cristal en haut du Temple Antique pour faire marcher leur canon à noix de coco !",
        music="jungle", grade="lush", weather="fireflies", pad="T",
        spawners=[S("panthere", 14, 12, 6, 5, (42, 45)), S("panthere", 18, 30, 6, 4, (43, 45)), S("aigle", 30, 35, 6, 4, (44, 47), 14),
                  S("gardien", 43, 22, 5, 5, (47, 50)), S("gardien", 44, 9, 5, 3, (48, 50)), S("ancestral", 43.5, 6, 0, 1, (50, 50), 120)],
        items=[{"kind": "shard", "x": 43.5, "y": 5.0, "quest": "q_cristal", "id": "shard2"}],
        nodes=nodes("feather", [(20, 7), (33, 24)]) + nodes("nut", [(9, 15), (48, 33), (22, 34)]) + nodes("gem", [(38, 12), (50, 5)]),
        secrets=[{"x": 50.5, "y": 36.5}, {"x": 5.5, "y": 5.5}])


# ---------------------------------------------------------------- Pics Enneigés
def build_snow():
    rng = random.Random(81)
    W, H = 56, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in (27, 28) for y in range(37, 40)} | {(x, y) for x in range(52, 56) for y in (10, 11)}
    border(g, rng, "PZR", 3, gaps)
    g.vline(27, 10, 39, ":")
    g.hline(27, 55, 10, ":")
    g.rect(8, 6, 18, 12, "~")
    g.rect(34, 24, 44, 31, "~")
    g.set(25, 33, "c")
    keep = {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y)} | g.cells("~")
    g.fill_forest(rng, "PZRP", 0.2, (3, 3, W - 4, H - 4), keep)
    g.autotile()
    return zone("Pics Enneigés", [50, 56], "snow", g.rows(), [28.0, 37.0], [
        {"x": 27, "y": 39, "w": 2, "h": 1, "to": "jungle", "tx": 28.0, "ty": 2.5, "label": "Jungle de Strangleronce"},
        {"x": 55, "y": 10, "w": 1, "h": 2, "to": "volcano", "tx": 2.5, "ty": 34.5, "label": "Volcan Fumant",
         "needs": "shards2", "closed": ["Une barrière magique de glace bloque le chemin du volcan.",
                                        "Il faut au moins 2 morceaux du Cristal pour la faire fondre !"]},
    ], faction="La Horde du Yéti Givré",
        why="Ils déclenchent des avalanches pour bloquer le Col des Montagnes et gèlent le chocolat chaud des voyageurs !",
        music="snow", grade="cold", weather="snow", pad="P",
        spawners=[S("loupb", 15, 25, 6, 5, (50, 52)), S("ours", 40, 16, 6, 4, (52, 54)), S("golemg", 14, 15, 5, 4, (54, 56), 14),
                  S("loupb", 45, 34, 5, 3, (51, 53))],
        nodes=nodes("gem", [(6, 30), (48, 5), (22, 20)]) + nodes("feather", [(35, 6)]) + nodes("rock", [(10, 35), (50, 30)]),
        secrets=[{"x": 50.5, "y": 35.5}, {"x": 4.5, "y": 4.5}])


# ---------------------------------------------------------------- Volcan Fumant
def build_volcano():
    rng = random.Random(31)
    W, H = 48, 40
    g = Grid(W, H, ".")
    gaps = {(x, y) for x in range(0, 3) for y in (34, 35)}
    border(g, rng, "Rrd", 2, gaps)
    g.rect(12, 2, 36, 15, "#")
    g.rect(13, 3, 35, 14, "_")
    g.rect(22, 15, 25, 15, "_")
    for (x, y, ch) in [(13, 3, "S"), (35, 3, "S"), (18, 3, "k"), (24, 3, "k"), (30, 3, "k")]:
        g.set(x, y, ch)
    for (x0, y0, x1, y1) in [(4, 18, 9, 24), (30, 20, 38, 25), (16, 28, 22, 31), (38, 30, 44, 35), (5, 5, 9, 10)]:
        g.rect(x0, y0, x1, y1, "~")
    g.hline(0, 23, 34, ":")
    g.vline(23, 16, 35, ":")
    keep = g.cells(":") | rect_cells(11, 1, 37, 16)
    keep |= {(x, y) for y in range(H) for x in range(W) if near(g.cells(":"), x, y) or near(g.cells("~"), x, y)}
    g.fill_forest(rng, "dRrd", 0.12, (2, 2, W - 3, H - 3), keep)
    for (x, y) in [(20, 22), (27, 26), (8, 30)]:
        g.set(x, y, "c")
    g.autotile(wet=("~",))
    return zone("Volcan Fumant", [56, 60], "volcano", g.rows(), [2.5, 34.5], [
        {"x": 0, "y": 34, "w": 1, "h": 2, "to": "snow", "tx": 53.0, "ty": 11.0, "label": "Pics Enneigés"},
    ], faction="La Légion de Suie de Grigri",
        why="Les diablotins soufflent de la suie pour cacher le soleil, pendant que Grigri dort sur le 3e morceau du Cristal !",
        music="volcano", grade="ember", weather="embers", pad="R",
        spawners=[S("demon", 12, 28, 5, 4, (56, 58), 14), S("sootghost", 30, 30, 5, 4, (57, 59), 14), S("bat", 38, 14, 5, 3, (56, 57), 14),
                  S("demon", 24, 19, 3, 3, (58, 60), 14), S("grigri", 24, 8, 0, 1, (60, 60), 20, quest="q_cristal", noflag="grigri")],
        nodes=nodes("gem", [(10, 13), (42, 18), (28, 36), (4, 26)]) + nodes("rock", [(14, 36), (40, 8)]),
        secrets=[{"x": 44.5, "y": 37.5}, {"x": 3.5, "y": 3.5}])


ZONES = {
    "village": build_village,
    "interiors": build_interiors,
    "forest": build_forest,
    "cave": build_cave,
    "westfall": build_westfall,
    "cove": build_cove,
    "duskwood": build_duskwood,
    "swamp": build_swamp,
    "jungle": build_jungle,
    "snow": build_snow,
    "volcano": build_volcano,
}
