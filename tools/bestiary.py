"""Monstres, objets, boutiques.

Ajouter un monstre : une entrée dans ENEMIES (statistiques au niveau 1, multipliées ensuite par le niveau
du spawner), puis l'utiliser dans les "spawners" d'une zone (tools/zones.py).
    disp  : "neutral" = n'attaque que si on le tape (nom jaune) ; sinon hostile (nom rouge)
    ai    : hopper (slime bleu), bat (piqué), mushroom (onde de choc), toad (Koning Pad), dragon (Grigri) ;
            par défaut : poursuite simple
"""
from mapkit import D, R, I, GEM, DR, AN, CR

# sprites que les joueurs peuvent choisir pour leur héros
HERO_SPRITES = [D + 96, D + 97, D + 98, D + 87, D + 84, D + 99, D + 100, D + 111, D + 112, D + 88, D + 85, D + 86]


def mob(name, sprite, hp, dmg, speed, xp, aggro=85, **kw):
    return {"name": name, "sprite": sprite, "hp": hp, "dmg": dmg, "speed": speed, "xp": xp, "aggro": aggro, **kw}


ENEMIES = {
    # zone de départ
    "dummy":      mob("Mannequin d'entraînement", 95, 9999, 0, 0, 0, 0, disp="neutral", dummy=True, radius=7, noKnock=True),
    "lapin":      mob("Lapin", AN(12), 5, 1, 46, 3, 50, disp="neutral"),
    "mulot":      mob("Mulot gourmand", D + 124, 8, 2, 40, 6, 70, disp="neutral"),
    # Forêt des Lucioles
    "renardeau":  mob("Renardeau", D + 123, 12, 3, 50, 8, 80, disp="neutral"),
    "slime":      mob("Gluant", D + 108, 12, 3, 26, 8, 75),
    "loup":       mob("Loup en peluche", D + 123, 16, 4, 46, 10, 85, tint="#a9a9c8"),
    "bat":        mob("Chauve-souris", D + 120, 12, 3, 55, 10, 105, fly=True),
    # Donjon 1 — Grotte aux Champignons (directive #4)
    "batgold":    mob("Chauve-souris dorée", D + 120, 10, 2, 65, 10, 160, nl="Gouden Vleermuis", fly=True, tint="#ffd84a", ai="bat", radius=7),
    "slimeb":     mob("Slime bleu", D + 108, 15, 3, 30, 9, 120, nl="Blauwe Slijmpje", tint="#6cb8ff", ai="hopper", radius=8),
    "champi":     mob("Champignon sauteur", R(48, 2), 25, 4, 0, 16, 100, nl="Springende Champignon", ai="mushroom", scale=1.6, radius=10, noKnock=True),
    "koning":     mob("Koning Pad, le Roi Crapaud", CR(0), 200, 5, 20, 250, 220, nl="Koning Pad", anim=[CR(0), CR(1)], ai="toad", scale=2,
                      radius=22, boss=True, elite=True, big=True),
    # Marche de l'Ouest
    "cerf":       mob("Cerf", AN(5), 12, 2, 50, 6, 70, disp="neutral"),
    "sanglier":   mob("Sanglier vorace", AN(2), 16, 4, 46, 10, 80, disp="neutral"),
    "coyote":     mob("Coyote", AN(14), 14, 4, 54, 10, 95, tint="#d8b070"),
    "golemh":     mob("Golem des moissons", D + 109, 26, 5, 26, 14, 90, tint="#e8c050", scale=1.2, radius=7),
    # La Baie des Pirates / Port-aux-Mouettes
    "crabe":      mob("Crabe pinceur", D + 124, 18, 4, 38, 9, 75, tint="#ff6a55"),
    "mouette":    mob("Mouette chapardeuse", AN(7), 12, 3, 58, 8, 85, fly=True, tint="#f0f4ff"),
    "pirate":     mob("Matelot farceur", D + 87, 24, 5, 42, 12, 95, tint="#ff4a4a"),
    # Bois de la Pénombre
    "loupo":      mob("Loup d'ombre", AN(14), 18, 5, 52, 12, 100, tint="#6a6a9a"),
    "araignee":   mob("Araignée des ombres", D + 122, 16, 5, 42, 12, 95, tint="#8a6ab0"),
    "fantome":    mob("Fantôme du cimetière", D + 121, 18, 5, 34, 13, 110, ghost=True, tint="#9fb0ff"),
    # Marais des Brumes
    "serpent":    mob("Serpent des marais", AN(1), 14, 5, 40, 11, 90),
    "crapaud":    mob("Crapaud glouton", CR(0), 18, 5, 30, 12, 85, anim=[CR(0), CR(1)], scale=0.55),
    "slimev":     mob("Gluant violet", D + 108, 16, 4, 30, 11, 80, tint="#c77dff"),
    # Jungle de Strangleronce
    "panthere":   mob("Panthère", AN(8), 18, 6, 60, 13, 100, tint="#3a3050"),
    "aigle":      mob("Aigle de la jungle", AN(7), 14, 5, 62, 12, 110, fly=True),
    "gardien":    mob("Gardien du temple", D + 96, 28, 6, 34, 16, 95, tint="#7fe07a"),
    "ancestral":  mob("Gardien Ancestral", D + 109, 140, 8, 28, 140, 130, tint="#50d080", scale=2, radius=12, elite=True),
    # Pics Enneigés
    "ours":       mob("Ours polaire", AN(0), 26, 7, 44, 15, 95, tint="#f0f4ff", scale=1.2, radius=7),
    "loupb":      mob("Loup blanc", AN(14), 18, 6, 56, 13, 100, tint="#e8f0ff"),
    "golemg":     mob("Golem de glace", D + 109, 30, 7, 26, 16, 90, tint="#a8e0ff", scale=1.3, radius=7),
    # Volcan Fumant
    "demon":      mob("Diablotin", D + 110, 20, 5, 42, 14, 95),
    "sootghost":  mob("Fantôme de suie", D + 121, 18, 5, 34, 14, 105, ghost=True, tint="#6d6d80"),
    "grigri":     mob("Grigri le Dragon d'Ombre", DR(0), 400, 8, 22, 300, 170, anim=[DR(0), DR(1), DR(2), DR(3)], tint="#5a4a80",
                      scale=3, radius=18, boss=True, elite=True, ai="dragon"),
}

ITEMS = {
    "apple":  {"name": "Pomme rouge",      "nl": "rode appel",        "sprite": I(15), "price": 1},
    "flower": {"name": "Fleur jaune",      "nl": "gele bloem",        "sprite": R(42, 23), "price": 1},
    "redcap": {"name": "Champignon rouge", "nl": "rode paddenstoel",  "sprite": I(4), "price": 1},
    "berry":  {"name": "Baie bleue",       "nl": "blauwe bes",        "sprite": I(26), "price": 1},
    "stick":  {"name": "Branche cassée",   "nl": "tak",               "sprite": I(35), "price": 1},
    "rock":   {"name": "Vieux caillou",    "nl": "steen",             "sprite": I(24), "price": 1},
    "nut":    {"name": "Noisette dorée",   "nl": "gouden noot",       "sprite": I(17), "price": 3, "tint": "#ffd84a"},
    "wheat":  {"name": "Épi de blé",       "nl": "tarwe",             "sprite": I(10), "price": 2},
    "feather": {"name": "Plume",           "nl": "veer",              "sprite": I(27), "price": 3},
    "gem":    {"name": "Pierre précieuse", "nl": "edelsteen",         "sprite": GEM(2), "price": 8},
    "dew":    {"name": "Fiole de rosée",   "nl": "dauwflesje",        "sprite": D + 128, "price": 2, "energy": 6},
    "potion": {"name": "Potion de vie",    "nl": "toverdrank",        "sprite": D + 115, "price": 3},
}

# boutiques : Barnabé (marché, sacs), le Tavernier (potions, Gomme Magique), le Forgeron (armures colorées)
SHOP = {
    "bags": [{"id": "bag2", "name": "Sac de voyage (Reistas)", "slots": 10, "price": 15, "sprite": I(18)},
             {"id": "bag3", "name": "Grand sac", "slots": 16, "price": 40, "sprite": I(18)},
             {"id": "bag4", "name": "Sac de héros", "slots": 24, "price": 120, "sprite": I(18)}],
    "potion": {"price": 6},
    "armors": [{"id": "none", "name": "Sans armure", "tint": None, "price": 0},
               {"id": "red", "name": "Armure rouge", "tint": "#ff8080", "price": 12},
               {"id": "blue", "name": "Armure bleue", "tint": "#80b0ff", "price": 12},
               {"id": "green", "name": "Armure verte", "tint": "#90ff90", "price": 12},
               {"id": "pink", "name": "Armure rose", "tint": "#ffa8e0", "price": 12},
               {"id": "purple", "name": "Armure violette", "tint": "#c09aff", "price": 12},
               {"id": "gold", "name": "Armure dorée", "tint": "#ffe066", "price": 30},
               {"id": "ice", "name": "Armure de givre", "tint": "#bfeaff", "price": 60}],
}

PICKUPS = {"coin": 93, "heart": GEM(0), "shard": GEM(3), "chest": D + 89, "secret": D + 91}
