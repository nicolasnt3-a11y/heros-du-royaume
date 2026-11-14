"""Boîte à outils des cartes : codes de sprites, grille ASCII, légendes des biomes, bâtiments.

Codes des tuiles / sprites (un entier) :
    n          tuile n de town.png      (Kenney Tiny Town)
    1000 + n   tuile n de dungeon.png   (Kenney Tiny Dungeon)
    10000 + n  tuile n de rogue.png     (Kenney Roguelike RPG, n = ligne*57 + colonne)
    20000 + n  objet n de items.png     (16x16 Items, patvanmackelberg)
    21000 + n  gemme n de gems.png      (gemmes ETTiNGRiNDER)
    22000 + n  image n de dragon.png    (NES dragon, Chasersgaming)
    23000 + n  animal n de animals.png  (Animal Icons, Ydo4ki)
    24000 + n  image n de critters.png  (cases 32 px : crapaud, renard — Seasons of Forest)
Pour trouver un numéro : python tools/preview_maps.py puis regarder les planches dans _dl/.
"""

D = 1000


def R(c, r):
    return 10000 + r * 57 + c


def I(n):
    return 20000 + n


def GEM(n):
    return 21000 + n


def DR(n):
    return 22000 + n


def AN(n):
    return 23000 + n


def CR(n):
    return 24000 + n


class Grid:
    """Carte en caractères : chaque caractère renvoie à une entrée de la légende du biome."""

    def __init__(self, w, h, fill):
        self.w, self.h = w, h
        self.c = [[fill] * w for _ in range(h)]

    def get(self, x, y):
        if 0 <= x < self.w and 0 <= y < self.h:
            return self.c[y][x]
        return None

    def set(self, x, y, ch):
        if 0 <= x < self.w and 0 <= y < self.h:
            self.c[y][x] = ch

    def rect(self, x0, y0, x1, y1, ch):
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                self.set(x, y, ch)

    def hline(self, x0, x1, y, ch, thick=2):
        for x in range(min(x0, x1), max(x0, x1) + 1):
            for t in range(thick):
                self.set(x, y + t, ch)

    def vline(self, x, y0, y1, ch, thick=2):
        for y in range(min(y0, y1), max(y0, y1) + 1):
            for t in range(thick):
                self.set(x + t, y, ch)

    def scatter(self, rng, chars, count, on=".", area=None, keep=()):
        x0, y0, x1, y1 = area or (0, 0, self.w - 1, self.h - 1)
        tries = 0
        while count > 0 and tries < count * 300:
            tries += 1
            x, y = rng.randint(x0, x1), rng.randint(y0, y1)
            if self.get(x, y) != on or (x, y) in keep:
                continue
            self.set(x, y, rng.choice(chars))
            count -= 1

    def fill_forest(self, rng, chars, density, area, keep):
        x0, y0, x1, y1 = area
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                if self.get(x, y) == "." and (x, y) not in keep and rng.random() < density:
                    self.set(x, y, rng.choice(chars))

    def cells(self, ch):
        return {(x, y) for y in range(self.h) for x in range(self.w) if self.c[y][x] == ch}

    def autotile(self, src="~", wet=("~", "w", "p", "l")):
        """Remplace src par 1..9 (disposition du pavé numérique) selon les bords : eau, lave, glace."""
        def is_wet(x, y):
            v = self.get(x, y)
            return v is None or v in wet or v in "123456789"
        out = []
        for y in range(self.h):
            for x in range(self.w):
                if self.c[y][x] != src:
                    continue
                n, s = not is_wet(x, y - 1), not is_wet(x, y + 1)
                w, e = not is_wet(x - 1, y), not is_wet(x + 1, y)
                row = 7 if n else (1 if s else 4)
                col = 0 if w else (2 if e else 1)
                out.append((x, y, str(row + col)))
        for x, y, ch in out:
            self.c[y][x] = ch

    def rows(self):
        return ["".join(r) for r in self.c]


def border(g, rng, chars, thick, gaps=()):
    for y in range(g.h):
        for x in range(g.w):
            if (x < thick or y < thick or x >= g.w - thick or y >= g.h - thick) and (x, y) not in gaps:
                g.set(x, y, rng.choice(chars))


def near(cells, x, y, d=1):
    return any((x + dx, y + dy) in cells for dx in range(-d, d + 1) for dy in range(-d, d + 1))


def rect_cells(x0, y0, x1, y1):
    return {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}


# ---------------------------------------------------------------- légendes des biomes
def nine(tiles, **extra):
    """Bords 1..9 (pavé numérique) pour l'eau / la lave."""
    return {str(k): {"g": [v], "s": 1, **extra} for k, v in tiles.items()}


WATER = nine({1: R(2, 2), 2: R(3, 2), 3: R(4, 2), 4: R(2, 1), 5: R(3, 1), 6: R(4, 1), 7: R(2, 0), 8: R(3, 0), 9: R(4, 0)}, water=1)
LAVA = nine({1: R(2, 20), 2: R(3, 20), 3: R(4, 20), 4: R(2, 19), 5: R(3, 19), 6: R(4, 19), 7: R(2, 18), 8: R(3, 18), 9: R(4, 18)}, lava=1)
SWAMPWATER = nine({1: R(2, 23), 2: R(3, 23), 3: R(4, 23), 4: R(2, 22), 5: R(3, 22), 6: R(4, 22), 7: R(2, 21), 8: R(3, 21), 9: R(4, 21)}, water=1)

# éléments communs à tous les biomes extérieurs (portes, ponts, coffres, panneaux…)
COMMON = {
    "s": {"g": [25], "d": 83, "s": 1},                  # panneau
    "B": {"g": [0], "d": D + 82, "s": 1},               # tonneau
    "C": {"g": [0], "d": D + 63, "s": 1},               # caisse
    "k": {"g": [D + 9]},                                # entrée de grotte / passage sombre
    "n": {"g": [R(6, 2)]},                              # pont de pierre
    "N": {"g": [R(8, 2)]},                              # ponton de bois
    "w": {"g": [R(3, 1)], "gOpen": [R(8, 2)], "s": 1, "gate": "pont_bois"},
    "p": {"g": [R(3, 1)], "gOpen": [R(6, 2)], "s": 1, "gate": "pont_pierre"},
    "Q": {"g": [0], "d": 97, "s": 1},                   # muraille (haut)
    "q": {"g": [0], "d": 109, "s": 1},                  # muraille
    "G": {"g": [25], "d": 111, "dOpen": 113, "s": 1, "gate": "shards2"},
    "g": {"g": [25], "d": 112, "dOpen": 114, "s": 1, "gate": "shards2"},
}

TOWN = {
    **COMMON,
    ".": {"g": [0, 0, 0, 0, 0, 1, 1, 2]},
    ",": {"g": [1]},
    ":": {"g": [25]},
    "T": {"g": [0], "d": 16, "s": 1},
    "P": {"g": [0], "d": 28, "s": 1},
    "A": {"g": [0], "d": 27, "s": 1},
    "O": {"g": [0], "d": 15, "s": 1},
    "b": {"g": [0], "d": 5, "s": 1},
    "a": {"g": [0], "d": R(23, 10), "s": 1},            # pommier
    "v": {"g": [0], "d": 17},
    "F": {"g": [0], "d": R(29, 9)},
    "u": {"g": [0], "d": R(28, 9)},
    "m": {"g": [0], "d": R(48, 3)},
    "f": {"g": [0], "d": 45, "s": 1},
    "W": {"g": [25], "d": 104, "s": 1},
    "Y": {"g": [25], "d": D + 56, "s": 1},              # socle du cristal
    "L": {"g": [0], "d": 106, "s": 1},
    "h": {"g": [0], "d": 94, "s": 1},
    "y": {"g": [0], "d": 95, "s": 1},
    "K": {"g": [25], "d": D + 74, "s": 1},
    "t": {"g": [0], "d": D + 64, "s": 1},
    "r": {"g": [0], "d": R(54, 19), "s": 1},
    "R": {"g": [0], "d": R(54, 21), "s": 1},
    "c": {"g": [25], "d": R(14, 8), "s": 1},
    **WATER,
}

WESTFALL = {
    **COMMON,
    ".": {"g": [R(8, 0), R(8, 0), R(8, 0), 39, 40, 41]},
    ",": {"g": [42]},
    ":": {"g": [25]},
    "A": {"g": [R(8, 0)], "d": 27, "s": 1},
    "O": {"g": [R(8, 0)], "d": 15, "s": 1},
    "r": {"g": [R(8, 0)], "d": R(54, 19), "s": 1},
    "R": {"g": [R(8, 0)], "d": R(54, 21), "s": 1},
    "f": {"g": [R(8, 0)], "d": 45, "s": 1},
    "H": {"g": [R(8, 0)], "d": R(13, 4), "s": 1},       # meule de foin
    "w": {"g": [25], "d": R(25, 10)},                   # épis de blé
    "v": {"g": [25], "d": 17},
    "c": {"g": [25], "d": R(14, 8), "s": 1},
    "y": {"g": [R(8, 0)], "d": 95, "s": 1},
    **WATER,
}

DUSKWOOD = {
    **COMMON,
    ".": {"g": [0, 0, 0, 1]},
    ",": {"g": [1]},
    ":": {"g": [25]},
    "P": {"g": [0], "d": 28, "s": 1},
    "T": {"g": [0], "d": R(15, 9), "s": 1},
    "d": {"g": [0], "d": R(27, 10), "s": 1},            # arbre mort
    "t": {"g": [0], "d": D + 64, "s": 1},               # tombe
    "u": {"g": [0], "d": D + 65, "s": 1},
    "x": {"g": [0], "d": R(53, 10), "s": 1},            # croix
    "l": {"g": [25], "d": R(17, 8), "s": 1, "glow": 1, "light": "#ffb04a"},   # lanterne
    "m": {"g": [0], "d": R(48, 3)},
    "R": {"g": [0], "d": R(54, 21), "s": 1},
    **WATER,
}

SWAMP = {
    **COMMON,
    ".": {"g": [R(0, 15), R(1, 15), R(0, 15), 0]},
    ",": {"g": [1]},
    ":": {"g": [25]},
    "v": {"g": [R(0, 15)], "d": 17},                    # roseaux
    "m": {"g": [R(0, 15)], "d": R(48, 3), "glow": 1, "light": "#c8ff8a"},
    "d": {"g": [R(0, 15)], "d": R(27, 10), "s": 1},
    "T": {"g": [R(0, 15)], "d": R(15, 9), "s": 1},
    "b": {"g": [R(0, 15)], "d": R(19, 9), "s": 1},
    "R": {"g": [R(0, 15)], "d": R(54, 22), "s": 1},
    **SWAMPWATER,
}

JUNGLE = {
    **COMMON,
    ".": {"g": [R(5, 0), R(5, 0), R(5, 0), 0]},
    ",": {"g": [1]},
    ":": {"g": [R(6, 0)]},
    "T": {"g": [R(5, 0)], "d": R(13, 9), "s": 1},
    "J": {"g": [R(5, 0)], "d": R(15, 9), "s": 1},
    "b": {"g": [R(5, 0)], "d": R(19, 9), "s": 1},
    "v": {"g": [R(5, 0)], "d": 17},
    "F": {"g": [R(5, 0)], "d": R(30, 9)},
    "c": {"g": [R(5, 0)], "d": R(22, 9), "s": 1},
    "#": {"g": [D + 40], "s": 1},                        # ruines
    "_": {"g": [R(9, 1), R(9, 0)]},                      # dallage du temple
    "S": {"g": [R(9, 0)], "d": D + 41, "s": 1},          # statue
    **WATER,
}

SNOW = {
    **COMMON,
    ".": {"g": [R(45, 27)]},
    ",": {"g": [R(45, 27)]},
    ":": {"g": [R(7, 0)]},
    "P": {"g": [R(45, 27)], "d": R(18, 9), "s": 1},
    "p2": {"g": [R(45, 27)], "d": R(16, 9), "s": 1},
    "R": {"g": [R(45, 27)], "d": R(54, 21), "s": 1},
    "c": {"g": [R(7, 0)], "d": R(14, 8), "s": 1, "glow": 1, "light": "#ffb04a"},
    **nine({1: R(10, 12), 2: R(11, 12), 3: R(12, 12), 4: R(10, 11), 5: R(11, 11), 6: R(12, 11), 7: R(10, 10), 8: R(11, 10), 9: R(12, 10)}, water=1),
}
SNOW["Z"] = SNOW.pop("p2")

VOLCANO = {
    **COMMON,
    ".": {"g": [R(6, 0), R(6, 0), R(6, 0), R(6, 1)]},
    ",": {"g": [R(7, 0)]},
    ":": {"g": [R(7, 0)]},
    "d": {"g": [R(6, 0)], "d": R(27, 10), "s": 1},
    "r": {"g": [R(6, 0)], "d": R(54, 19), "s": 1},
    "R": {"g": [R(6, 0)], "d": R(54, 21), "s": 1},
    "c": {"g": [R(6, 0)], "d": R(14, 8), "s": 1},
    "#": {"g": [D + 40], "s": 1},
    "_": {"g": [D + 48, D + 48, D + 48, D + 49]},
    "S": {"g": [D + 48], "d": D + 41, "s": 1},
    "k": {"g": [D + 48], "d": D + 29, "s": 1},
    **LAVA,
}

DUNGEON = {
    "X": {"g": [D + 0], "s": 1},
    "#": {"g": [D + 40], "s": 1},
    "_": {"g": [D + 48, D + 48, D + 48, D + 48, D + 49]},
    "S": {"g": [D + 48], "d": D + 41, "s": 1},
    "k": {"g": [D + 48], "d": D + 29, "s": 1},
    "B": {"g": [D + 48], "d": D + 82, "s": 1},
    "C": {"g": [D + 48], "d": D + 63, "s": 1},
    "t": {"g": [D + 48], "d": D + 64, "s": 1},
    "u": {"g": [D + 48], "d": D + 65, "s": 1},
    "m": {"g": [D + 48], "d": R(48, 4), "glow": 1},
    "M": {"g": [D + 48], "d": R(48, 2), "glow": 1},
    "v": {"g": [D + 48], "d": R(28, 9), "glow": 1},
    "x": {"g": [D + 9]},
    "l": {"g": [R(3, 1)], "gOpen": [R(8, 2)], "s": 1, "gate": "pont_levis"},
    "r": {"g": [D + 48], "d": D + 46, "dOpen": D + 34, "s": 1, "gate": "porte_fees"},
    **WATER,
}

INTERIOR = {
    "X": {"g": [D + 0], "s": 1},
    "#": {"g": [R(35, 13)], "s": 1},                     # mur en bois
    "_": {"g": [R(8, 2), R(8, 2), R(8, 2), R(9, 2)]},    # plancher
    "x": {"g": [D + 9]},                                 # porte de sortie
    "T": {"g": [R(8, 2)], "d": D + 72, "s": 1},          # table
    "s": {"g": [R(8, 2)], "d": D + 73},                  # tabouret
    "B": {"g": [R(8, 2)], "d": D + 82, "s": 1},
    "C": {"g": [R(8, 2)], "d": D + 63, "s": 1},
    "K": {"g": [R(8, 2)], "d": D + 74, "s": 1},          # enclume
    "k": {"g": [R(8, 2)], "d": R(43, 12), "s": 1},       # bibliothèque
    "f": {"g": [R(8, 2)], "d": R(54, 7), "s": 1, "glow": 1, "light": "#ffb04a"},   # cheminée
    "b": {"g": [R(8, 2)], "d": R(15, 2), "s": 1},        # lit
    "p": {"g": [R(8, 2)], "d": R(19, 9), "s": 1},        # plante
    "c": {"g": [R(8, 2)], "d": R(10, 4), "s": 1},        # comptoir
}

LEGENDS = {"town": TOWN, "westfall": WESTFALL, "duskwood": DUSKWOOD, "swamp": SWAMP, "jungle": JUNGLE, "snow": SNOW,
           "volcano": VOLCANO, "dungeon": DUNGEON, "interior": INTERIOR}

STAMPS = {
    "house_red": [[52, 53, 54], [64, 65, 66], [84, 86, 87]],
    "house_red2": [[52, 53, 54], [64, 67, 66], [72, 74, 75]],
    "house_grey": [[48, 49, 50], [60, 61, 62], [88, 90, 91]],
    "tent_green": [[R(45, 10), R(46, 10)], [R(45, 11), R(46, 11)]],
    "tent_beige": [[R(47, 10), R(48, 10)], [R(47, 11), R(48, 11)]],
    "stall": [[R(10, 0), R(11, 0)], [R(10, 4), R(12, 4)]],
}


def stamp_cells(stamps):
    cells = set()
    for st in stamps:
        for yy, row in enumerate(STAMPS[st["s"]]):
            for xx, _ in enumerate(row):
                cells.add((st["x"] + xx, st["y"] + yy))
    return cells


# ---------------------------------------------------------------- rendu isométrique (directive #14)
# Pour chaque biome : terrain par défaut, terrain des chemins, eau, et les caractères dessinés avec une pièce du
# Kenney Retro Fantasy Kit (voir public/shared/iso.json, généré par tools/iso_atlas.py). Les autres décors
# (fleurs, panneaux, puits, coffres…) restent des petits sprites pixel-art posés debout sur la case.
_TREES = {"T": "tree-green", "P": "tree-dark", "A": "tree-autumn", "O": "shrub-autumn", "b": "shrub-green",
          "r": "bricks", "R": "bricks", "B": "detail-barrel", "C": "detail-crate", "f": "fence-wood",
          "Q": "wall-fortified", "q": "wall-fortified", "G": "wall-fortified-gate", "g": "wall-fortified-gate"}
ISO = {
    "town":     {"ground": "grass", "path": "dirt", "water": "water", "objects": dict(_TREES)},
    "westfall": {"ground": "sand", "path": "dirt", "water": "water", "fields": {"w": "field"},
                 "objects": {**_TREES, "A": "tree-autumn", "O": "shrub-autumn"}},
    "duskwood": {"ground": "dusk", "path": "dirt", "water": "water",
                 "objects": {**_TREES, "P": "tree-dark", "T": "tree-dark", "d": "tree-dead"}},
    "swamp":    {"ground": "swamp", "path": "dirt", "water": "water-swamp",
                 "objects": {**_TREES, "d": "tree-dead", "T": "tree-dark", "b": "shrub-dark"}},
    "jungle":   {"ground": "jungle", "path": "dirt", "water": "water",
                 "objects": {**_TREES, "T": "tree-jungle", "J": "tree-jungle", "b": "shrub-jungle", "#": "wall", "S": "column-damaged"},
                 "floors": {"_": "cobble-0"}},
    "snow":     {"ground": "snow", "path": "cobble", "water": "water-ice",
                 "objects": {**_TREES, "P": "tree-snow", "Z": "shrub-snow"}},
    "volcano":  {"ground": "ember", "path": "dirt", "water": "water-lava",
                 "objects": {**_TREES, "d": "tree-dead", "#": "wall-fortified", "S": "column"}, "floors": {"_": "slate-floor"}},
    "dungeon":  {"ground": "slate", "path": "slate", "water": "water", "void": "X",
                 "objects": {"#": "wall", "S": "column", "B": "detail-barrel", "C": "detail-crate", "r": "wall-door"},
                 "floors": {"_": "slate-floor"}},
    "interior": {"ground": "wood-floor", "path": "wood-floor", "water": "water", "void": "X",
                 "objects": {"#": "wall-paint", "B": "detail-barrel", "C": "detail-crate"}, "floors": {"_": "wood-floor"}},
}
BRIDGES = {"n": "dock-side", "N": "dock-side", "w": "dock-side", "l": "dock-side", "p": "cobble-0"}
BUILDINGS = {"house_red": ("wall-paint", "wall-paint-door", "roof-high-side"),
             "house_red2": ("wall-pane-wood", "wall-pane-wood-door", "roof-high-side"),
             "house_grey": ("wall", "wall-door", "roof")}
