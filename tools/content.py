"""Classes jouables (8, façon WoW) et arbres de talents « Étoiles d'Or ».

Importé par build_world.py. Codes des sprites : voir l'en-tête de build_world.py.
"""

D = 1000


def R(c, r):
    return 10000 + r * 57 + c


def I(n):
    return 20000 + n


def GEM(n):
    return 21000 + n


def AN(n):  # animals.png : 0 ours, 1 boa, 2 sanglier, 3 buffle, 4 chenille, 5 cerf, 6 canard, 7 aigle, 8 renard, 9 chèvre, 10 cheval, 11 souris, 12 lapin, 13 mouton, 14 loup
    return 23000 + n


def CR(n):  # critters.png (cases de 32 px) : 0-9 crapaud, 10-21 renard
    return 24000 + n


# Familiers proposés à la création
PETS = {
    "hunter": [
        {"id": "wolf", "name": "Loup", "sprite": AN(14)},
        {"id": "lynx", "name": "Lynx", "sprite": AN(8), "tint": "#e8c27a"},
        {"id": "bear", "name": "Petit ours", "sprite": AN(0)},
    ],
    "warlock": [
        {"id": "imp", "name": "Gnome enflammé", "sprite": D + 110, "tint": "#ffb36a", "scale": 0.8, "ranged": True},
        {"id": "golem", "name": "Petit golem", "sprite": D + 109, "tint": "#b0b0b0", "scale": 0.8},
    ],
}

FORMS = {
    "bear": {"name": "Ours tout poilu", "sprite": AN(0), "scale": 1.3},
    "cat": {"name": "Panthère rapide", "sprite": AN(8), "tint": "#5a4a7a", "scale": 1.1},
}


def melee(name, dmg, rng, arc, cd, icon, sfx="knifeSlice"):
    return {"name": name, "kind": "melee", "range": rng, "arc": arc, "dmg": dmg, "cd": cd, "icon": icon, "sfx": sfx}


def shot(name, proj, dmg, cd, icon, sfx, speed=170, rng=150):
    return {"name": name, "kind": "proj", "proj": proj, "speed": speed, "range": rng, "dmg": dmg, "cd": cd, "icon": icon, "sfx": sfx}


CLASSES = {
    "warrior": {
        "name": "Guerrier", "nl": "Krijger", "role": "Le champion en armure de fer. Il court devant et protège tout le monde.",
        "tag": "Tank", "hp": 32, "en": 10, "speed": 62, "armor": 0.25, "icon": D + 104, "color": "#e8b04a",
        "attack": melee("Coup d'épée", 5, 26, 130, 0.4, D + 104),
        "spells": [
            {"name": "Charge héroïque", "desc": "Un grand bond vers les monstres !", "kind": "dash", "dist": 80, "width": 18,
             "dmg": 6, "stun": 1, "cost": 3, "cd": 6, "lvl": 3, "icon": D + 117, "color": "#ff9c40", "sfx": "cloth3"},
            {"name": "Coup de bouclier", "desc": "Assomme les monstres devant toi.", "kind": "bash", "range": 32, "arc": 120,
             "dmg": 6, "stun": 2, "cost": 3, "cd": 5, "lvl": 6, "icon": D + 102, "color": "#9fd8ff", "sfx": "metalLatch"},
            {"name": "Cri de guerre rigolo", "desc": "Les monstres ne regardent plus que toi, et tes amis deviennent plus forts !",
             "kind": "taunt", "radius": 100, "dur": 4, "buff": 0.3, "buffDur": 6, "cost": 4, "cd": 12, "lvl": 10,
             "icon": I(5), "color": "#ffd34d", "sfx": "question_001"},
        ],
    },
    "paladin": {
        "name": "Paladin", "nl": "Heilige Ridder", "role": "Le chevalier de lumière : moitié guerrier, moitié soigneur.",
        "tag": "Tank / Soin", "hp": 30, "en": 12, "speed": 60, "armor": 0.2, "icon": D + 117, "color": "#ffe27a",
        "attack": melee("Marteau étincelant", 4.5, 24, 120, 0.45, D + 117, "chop"),
        "spells": [
            {"name": "Éclair de lumière", "desc": "Soigne l'ami le plus blessé (ou toi).", "kind": "healTarget", "range": 120,
             "heal": 0.3, "cost": 3, "cd": 4, "lvl": 3, "icon": GEM(3), "color": "#fff6a0", "sfx": "confirmation_003"},
            {"name": "Marteau magique", "desc": "Un marteau de lumière tombe du ciel et étourdit.", "kind": "nova", "radius": 40,
             "dmg": 6, "stun": 1, "cost": 4, "cd": 7, "lvl": 6, "icon": D + 117, "color": "#ffe27a", "sfx": "chop"},
            {"name": "Bulle dorée", "desc": "Une bulle magique : plus rien ne fait mal !", "kind": "bubble", "range": 100, "dur": 4,
             "cost": 5, "cd": 25, "lvl": 10, "icon": GEM(8), "color": "#ffd34d", "sfx": "metalLatch"},
        ],
    },
    "hunter": {
        "name": "Chasseur", "nl": "Jager", "role": "L'ami des bêtes : son animal se bat avec lui !",
        "tag": "Distance + Familier", "hp": 26, "en": 12, "speed": 70, "armor": 0.05, "icon": 118, "color": "#7fe07a", "pet": True,
        "attack": shot("Flèche", "arrow", 3.5, 0.35, 119, "drawKnife1", 230, 190),
        "spells": [
            {"name": "Flèches rapides", "desc": "Une salve de flèches.", "kind": "proj", "proj": "arrow", "count": 5, "spread": 36,
             "speed": 230, "range": 170, "dmg": 3.5, "cost": 3, "cd": 3, "lvl": 3, "icon": 118, "color": "#ffe08a", "sfx": "drawKnife2"},
            {"name": "Piège givrant", "desc": "Un piège qui gèle les monstres qui marchent dessus.", "kind": "trap", "ahead": 22,
             "radius": 24, "root": 3, "life": 25, "dmg": 3, "cost": 3, "cd": 8, "lvl": 6, "icon": D + 116, "color": "#9fe8ff", "sfx": "metalClick"},
            {"name": "Friandise", "desc": "Soigne ton animal et toi, et le rend plus fort.", "kind": "pettreat", "heal": 0.25,
             "dur": 8, "cost": 3, "cd": 12, "lvl": 10, "icon": I(13), "color": "#ffb04a", "sfx": "pluck_001"},
        ],
    },
    "rogue": {
        "name": "Voleur", "nl": "Sluwe Schobbejak", "role": "Le petit ninja farceur : ultra rapide, il trouve les coffres cachés.",
        "tag": "Mêlée rapide", "hp": 24, "en": 12, "speed": 78, "armor": 0.05, "icon": D + 103, "color": "#b48aff", "finder": True,
        "attack": melee("Double dague", 3, 22, 100, 0.25, D + 103),
        "spells": [
            {"name": "Mode invisible", "desc": "Tu deviens transparent ! Ton prochain coup fait très mal.", "kind": "stealth", "dur": 5,
             "speed": 0.4, "bonus": 3, "cost": 3, "cd": 12, "lvl": 3, "icon": D + 121, "color": "#c8b8ff", "sfx": "cloth3"},
            {"name": "Coup de dague", "desc": "Une cabriole surprise qui étourdit.", "kind": "bash", "range": 26, "arc": 100,
             "dmg": 5, "stun": 2, "cost": 3, "cd": 6, "lvl": 6, "icon": D + 105, "color": "#e0d0ff", "sfx": "knifeSlice2"},
            {"name": "Fumigène", "desc": "Un nuage de fumée : les monstres ne voient plus rien.", "kind": "smoke", "radius": 50,
             "dur": 5, "slow": 0.5, "cost": 4, "cd": 14, "lvl": 10, "icon": I(2), "color": "#a890c8", "sfx": "glitch_001"},
        ],
    },
    "mage": {
        "name": "Mage", "nl": "Tovernaar", "role": "Le maître des feux d'artifice et de la glace.",
        "tag": "Distance", "hp": 20, "en": 14, "speed": 62, "armor": 0, "icon": D + 129, "color": "#c58bff",
        "attack": shot("Étoile filante", "bolt", 4.5, 0.45, D + 129, "maximize_003"),
        "spells": [
            {"name": "Boule de feu géante", "desc": "Explose sur les monstres !", "kind": "proj", "proj": "fireball", "speed": 140,
             "range": 170, "dmg": 9, "aoe": 32, "cost": 3, "cd": 3, "lvl": 3, "icon": D + 115, "color": "#ff8a2a", "sfx": "maximize_008"},
            {"name": "Vague de givre", "desc": "Colle les monstres au sol autour de toi.", "kind": "frost", "ahead": 0, "radius": 56,
             "root": 2.5, "dmg": 4, "cost": 4, "cd": 8, "lvl": 6, "icon": D + 116, "color": "#9fe8ff", "sfx": "glass_002"},
            {"name": "Mouton !", "desc": "Transforme un monstre en petit mouton. Bêêê !", "kind": "polymorph", "range": 140, "dur": 6,
             "cost": 4, "cd": 12, "lvl": 10, "icon": AN(13), "color": "#ffffff", "sfx": "pluck_001"},
        ],
    },
    "priest": {
        "name": "Prêtre", "nl": "Priester", "role": "Le docteur bienveillant : il soigne et protège toute la famille.",
        "tag": "Soin", "hp": 22, "en": 16, "speed": 62, "armor": 0.05, "icon": D + 114, "color": "#fff6a0",
        "attack": shot("Étincelle sacrée", "spark", 3.5, 0.45, D + 125, "maximize_003"),
        "spells": [
            {"name": "Vague de soin", "desc": "Des étincelles dorées soignent tout le groupe.", "kind": "heal", "radius": 130, "heal": 0.3,
             "cost": 4, "cd": 6, "lvl": 3, "icon": D + 114, "color": "#6cff8f", "sfx": "confirmation_003"},
            {"name": "Bouclier d'étoiles", "desc": "Un bouclier qui avale les coups.", "kind": "absorb", "radius": 100, "amount": 0.35,
             "dur": 10, "cost": 4, "cd": 12, "lvl": 6, "icon": GEM(8), "color": "#9fd8ff", "sfx": "metalLatch"},
            {"name": "Plume magique", "desc": "Tout le monde court deux fois plus vite !", "kind": "feather", "radius": 110, "speed": 0.8,
             "dur": 6, "cost": 3, "cd": 15, "lvl": 10, "icon": I(27), "color": "#ffffff", "sfx": "jingles_PIZZI01"},
        ],
    },
    "warlock": {
        "name": "Démoniste", "nl": "Kleine Tovenaar van de Schaduw", "role": "L'invocateur : un petit compagnon farceur se bat avec lui.",
        "tag": "Distance + Compagnon", "hp": 22, "en": 14, "speed": 62, "armor": 0.05, "icon": D + 110, "color": "#a06aff", "pet": True,
        "attack": shot("Flamme violette", "shadow", 4, 0.45, D + 130, "maximize_003", 160),
        "spells": [
            {"name": "Étincelles d'ombre", "desc": "Fatigue les monstres : ils vont moins vite et tapent moins fort.", "kind": "curse",
             "ahead": 50, "radius": 48, "dmg": 6, "slow": 0.5, "weaken": 0.3, "dur": 5, "cost": 3, "cd": 6, "lvl": 3,
             "icon": D + 130, "color": "#b06aff", "sfx": "glitch_001"},
            {"name": "Pierre de bonbon", "desc": "Des bonbons magiques qui redonnent de la vie à tous.", "kind": "heal", "radius": 100,
             "heal": 0.3, "cost": 4, "cd": 10, "lvl": 6, "icon": GEM(1), "color": "#ff9ad5", "sfx": "confirmation_003"},
            {"name": "Portail magique", "desc": "Ouvre un portail vers le village.", "kind": "portal", "life": 20, "cost": 5, "cd": 45,
             "lvl": 10, "icon": R(50, 9), "color": "#7fd4ff", "sfx": "maximize_008"},
        ],
    },
    "druid": {
        "name": "Druide", "nl": "Natuurbeschermer", "role": "Le magicien de la nature qui se transforme en animal.",
        "tag": "Couteau suisse", "hp": 26, "en": 14, "speed": 64, "armor": 0.05, "icon": AN(0), "color": "#8fd25a",
        "attack": shot("Feuille magique", "leaf", 3.5, 0.45, 17, "pluck_001"),
        "formAttack": {
            "bear": melee("Coup de patte", 5, 24, 120, 0.5, AN(0), "chop"),
            "cat": melee("Griffure", 4, 22, 100, 0.25, AN(8), "knifeSlice"),
        },
        "spells": [
            {"name": "Ours tout poilu", "desc": "Deviens un gros ours solide qui grogne !", "kind": "form", "form": "bear", "armor": 0.35,
             "hp": 0.4, "taunt": 60, "cost": 3, "cd": 2, "lvl": 3, "icon": AN(0), "color": "#c8a070", "sfx": "chop"},
            {"name": "Panthère rapide", "desc": "Deviens une panthère qui court très vite !", "kind": "form", "form": "cat", "speed": 0.45,
             "cost": 3, "cd": 2, "lvl": 6, "icon": AN(8), "color": "#7a6aa8", "sfx": "cloth3"},
            {"name": "Rayon de lune", "desc": "Un rayon de lune soigne les amis et fait pousser des fleurs.", "kind": "dome", "radius": 48,
             "dur": 6, "heal": 0.06, "cost": 5, "cd": 14, "lvl": 10, "icon": GEM(6), "color": "#cfe6ff", "sfx": "confirmation_003"},
        ],
    },
}

ANCIENT = {"knight": "warrior", "archer": "hunter"}   # anciens héros éventuellement sauvegardés


# ---------------------------------------------------------------- talents
def T(tid, name, desc, eff, icon, mx=5):
    return {"id": tid, "name": name, "desc": desc, "eff": eff, "icon": icon, "max": mx}


def V(name, sub, color, icon, talents):
    """Une voie : 4 talents, le palier n s'ouvre quand 5×n étoiles sont posées dans la voie."""
    return {"name": name, "sub": sub, "color": color, "icon": icon, "tiers": [[t] for t in talents]}


TALENTS = {
    "warrior": [
        V("Voie du Rocher", "Protection", "#7fb6ff", D + 102, [
            T("w_r1", "Grand bouclier", "+{v}% de vie.", {"hpPct": 0.05}, D + 102),
            T("w_r2", "Peau de pierre", "Tu prends {v}% de dégâts en moins.", {"armor": 0.03}, R(54, 21)),
            T("w_r3", "Bloque-boss", "{v}% de chances de bloquer un coup.", {"dodge": 0.03}, GEM(8)),
            T("w_r4", "Cri géant", "Le cri de guerre porte {v}% plus loin.", {"radiusPct": 0.08}, I(5))]),
        V("Voie de l'Épée Géante", "Armes", "#ff8a6a", D + 104, [
            T("w_e1", "Épée étincelante", "+{v}% de dégâts à l'épée.", {"atkPct": 0.06}, D + 104),
            T("w_e2", "Grand tourbillon", "L'épée touche {v}% plus loin.", {"reachPct": 0.06}, D + 106),
            T("w_e3", "Coup double", "{v}% de chances de coup double.", {"crit": 0.03}, D + 107),
            T("w_e4", "Force de géant", "+{v}% de dégâts des pouvoirs.", {"spellPct": 0.06}, D + 119)]),
        V("Voie du Taureau Furieux", "Fureur", "#ffb04a", D + 117, [
            T("w_t1", "Bottes ailées", "+{v}% de vitesse.", {"speedPct": 0.03}, I(18)),
            T("w_t2", "Grande charge", "La charge va {v}% plus loin.", {"dashPct": 0.08}, D + 117),
            T("w_t3", "Rage", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, D + 105),
            T("w_t4", "Soif de victoire", "Récupère {v}% des dégâts infligés.", {"lifesteal": 0.02}, D + 115)]),
    ],
    "paladin": [
        V("Voie de la Bulle Dorée", "Protection", "#ffd34d", GEM(8), [
            T("p_b1", "Armure dorée", "Tu prends {v}% de dégâts en moins.", {"armor": 0.03}, D + 102),
            T("p_b2", "Longue bulle", "Les pouvoirs durent {v}% plus longtemps.", {"durPct": 0.08}, GEM(8)),
            T("p_b3", "Cœur vaillant", "+{v}% de vie.", {"hpPct": 0.05}, GEM(0)),
            T("p_b4", "Lumière piquante", "Renvoie {v}% des dégâts reçus.", {"thorns": 0.06}, GEM(3))]),
        V("Voie du Marteau Céleste", "Vindicte", "#ff8a6a", D + 117, [
            T("p_m1", "Marteau lourd", "+{v}% de dégâts au marteau.", {"atkPct": 0.06}, D + 117),
            T("p_m2", "Marteau géant", "Zones {v}% plus grandes.", {"radiusPct": 0.08}, D + 117),
            T("p_m3", "Éclairs dorés", "+{v}% de dégâts des pouvoirs.", {"spellPct": 0.06}, GEM(7)),
            T("p_m4", "Coup béni", "{v}% de chances de coup double.", {"crit": 0.03}, D + 119)]),
        V("Voie du Cœur Pur", "Sacré", "#ff9ad5", GEM(0), [
            T("p_c1", "Mains douces", "+{v}% de soins.", {"healPct": 0.08}, GEM(0)),
            T("p_c2", "Réserve sacrée", "+{v} énergie max.", {"enMax": 1}, D + 116),
            T("p_c3", "Prière", "+{v} énergie par seconde.", {"enRegen": 0.15}, D + 114),
            T("p_c4", "Main tendue", "Relève les amis {v}% plus vite.", {"reviveSpeed": 0.12}, GEM(3))]),
    ],
    "hunter": [
        V("Voie du Super-Compagnon", "Maîtrise des bêtes", "#c8a070", AN(14), [
            T("h_c1", "Compagnon costaud", "+{v}% de dégâts du familier.", {"petPct": 0.1}, AN(14)),
            T("h_c2", "Foulard rouge", "Le familier grandit (+{v}% de taille).", {"petSize": 0.06}, AN(0)),
            T("h_c3", "Rugissement", "Le familier attire les monstres ({v}% de chances).", {"petTaunt": 0.08}, AN(8)),
            T("h_c4", "Meilleurs amis", "+{v}% de soins.", {"healPct": 0.08}, I(13))]),
        V("Voie de la Flèche Dorée", "Précision", "#ffd34d", 119, [
            T("h_f1", "Flèches brillantes", "+{v}% de dégâts des flèches.", {"atkPct": 0.06}, 119),
            T("h_f2", "Flèche perçante", "Les flèches traversent {v} monstre(s).", {"pierce": 1}, 119, 3),
            T("h_f3", "Œil de lynx", "{v}% de chances de coup double.", {"crit": 0.03}, AN(8)),
            T("h_f4", "Grand arc", "Les flèches vont {v}% plus loin.", {"rangePct": 0.06}, 118)]),
        V("Voie des Pièges Rigolos", "Survie", "#9fe8ff", D + 116, [
            T("h_p1", "Glace solide", "Les pièges durent {v}% plus longtemps.", {"durPct": 0.08}, D + 116),
            T("h_p2", "Peau de banane", "Pièges {v}% plus grands.", {"radiusPct": 0.08}, I(29)),
            T("h_p3", "Agile", "{v}% de chances d'esquiver.", {"dodge": 0.03}, I(18)),
            T("h_p4", "Débrouillard", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, D + 105)]),
    ],
    "rogue": [
        V("Voie du Passe-Muraille", "Discrétion", "#c8b8ff", D + 121, [
            T("r_p1", "Ombre légère", "Invisible {v}% plus longtemps.", {"durPct": 0.08}, D + 121),
            T("r_p2", "Pas de velours", "+{v}% de vitesse.", {"speedPct": 0.03}, I(18)),
            T("r_p3", "Esquive", "{v}% de chances d'esquiver.", {"dodge": 0.03}, D + 103),
            T("r_p4", "Attaque surprise", "+{v}% de dégâts des pouvoirs.", {"spellPct": 0.08}, D + 105)]),
        V("Voie de la Toupie Rapide", "Combat", "#ff8a6a", D + 103, [
            T("r_t1", "Dagues aiguisées", "+{v}% de dégâts des dagues.", {"atkPct": 0.06}, D + 103),
            T("r_t2", "Cabriole", "{v}% de chances de coup double.", {"crit": 0.04}, D + 105),
            T("r_t3", "Rapidité", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, D + 106),
            T("r_t4", "Vol de vie", "Récupère {v}% des dégâts infligés.", {"lifesteal": 0.02}, D + 115)]),
        V("Voie du Nuage de Fumée", "Finesse", "#a890c8", I(2), [
            T("r_n1", "Pouf !", "{v}% de chances de disparaître quand on te tape.", {"blink": 0.06}, I(2)),
            T("r_n2", "Gros nuage", "Fumée {v}% plus grande.", {"radiusPct": 0.08}, I(2)),
            T("r_n3", "Petit malin", "+{v}% de pièces.", {"goldPct": 0.1}, 93),
            T("r_n4", "Robuste", "+{v}% de vie.", {"hpPct": 0.05}, GEM(0))]),
    ],
    "mage": [
        V("Voie de la Météorite", "Feu", "#ff8a2a", D + 115, [
            T("m_f1", "Grosse boule", "Explosions {v}% plus grandes.", {"radiusPct": 0.08}, D + 115),
            T("m_f2", "Feu ardent", "+{v}% de dégâts des pouvoirs.", {"spellPct": 0.06}, D + 115),
            T("m_f3", "Étoile brûlante", "+{v}% de dégâts de l'étoile filante.", {"atkPct": 0.06}, D + 129),
            T("m_f4", "Supernova", "{v}% de chances de coup double.", {"crit": 0.03}, GEM(7))]),
        V("Voie du Bonhomme de Neige", "Givre", "#9fe8ff", D + 116, [
            T("m_g1", "Grand froid", "Le givre dure {v}% plus longtemps.", {"durPct": 0.08}, D + 116),
            T("m_g2", "Armure de glace", "Tu prends {v}% de dégâts en moins.", {"armor": 0.03}, GEM(6)),
            T("m_g3", "Cœur de glace", "+{v}% de vie.", {"hpPct": 0.05}, GEM(0)),
            T("m_g4", "Flocons", "+{v} énergie par seconde.", {"enRegen": 0.2}, D + 116)]),
        V("Voie des Farces Magiques", "Arcanes", "#ff7af0", AN(13), [
            T("m_a1", "Long mouton", "Le mouton dure {v}% plus longtemps.", {"durPct": 0.08}, AN(13)),
            T("m_a2", "Mouton à bonbons", "Le mouton lâche des bonbons ({v}% de chances).", {"sheepCandy": 0.15}, GEM(1)),
            T("m_a3", "Grande réserve", "+{v} énergie max.", {"enMax": 1.5}, D + 116),
            T("m_a4", "Esprit vif", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, D + 130)]),
    ],
    "priest": [
        V("Voie du Rayon Chaleureux", "Discipline", "#9fd8ff", GEM(8), [
            T("pr_r1", "Bouclier solide", "Les boucliers avalent {v}% de plus.", {"absorbPct": 0.1}, GEM(8)),
            T("pr_r2", "Lumière", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, GEM(3)),
            T("pr_r3", "Armure de foi", "Tu prends {v}% de dégâts en moins.", {"armor": 0.03}, D + 102),
            T("pr_r4", "Étincelle vive", "+{v}% de dégâts.", {"atkPct": 0.06}, D + 125)]),
        V("Voie de la Fontaine de Soin", "Sacré", "#6cff8f", D + 114, [
            T("pr_f1", "Grands soins", "+{v}% de soins.", {"healPct": 0.08}, D + 114),
            T("pr_f2", "Fleurs soignantes", "Zones {v}% plus grandes.", {"radiusPct": 0.08}, R(29, 9)),
            T("pr_f3", "Source", "+{v} énergie par seconde.", {"enRegen": 0.2}, D + 116),
            T("pr_f4", "Ange gardien", "Relève les amis {v}% plus vite.", {"reviveSpeed": 0.12}, GEM(0))]),
        V("Voie de la Plume Légère", "Support", "#ffffff", I(27), [
            T("pr_p1", "Plume rapide", "La plume dure {v}% plus longtemps.", {"durPct": 0.08}, I(27)),
            T("pr_p2", "Pieds légers", "+{v}% de vitesse.", {"speedPct": 0.03}, I(18)),
            T("pr_p3", "Réserve", "+{v} énergie max.", {"enMax": 1.5}, D + 116),
            T("pr_p4", "Sagesse", "+{v}% d'expérience.", {"xpPct": 0.05}, D + 129)]),
    ],
    "warlock": [
        V("Voie du Lutin Enflammé", "Démonologie", "#ffb36a", D + 110, [
            T("wl_l1", "Lutin pirate", "+{v}% de dégâts du compagnon.", {"petPct": 0.1}, D + 110),
            T("wl_l2", "Étincelles rapides", "Le compagnon attaque {v}% plus vite.", {"petSpeed": 0.08}, D + 130),
            T("wl_l3", "Flamme violette", "+{v}% de dégâts.", {"atkPct": 0.06}, D + 130),
            T("wl_l4", "Grand compagnon", "Le compagnon grandit (+{v}% de taille).", {"petSize": 0.06}, D + 109)]),
        V("Voie de la Marmite à Friandises", "Affliction", "#ff9ad5", GEM(1), [
            T("wl_m1", "Gros bonbons", "+{v}% de soins.", {"healPct": 0.08}, GEM(1)),
            T("wl_m2", "Ombre lourde", "Les pouvoirs durent {v}% plus longtemps.", {"durPct": 0.08}, D + 130),
            T("wl_m3", "Vol de vie", "Récupère {v}% des dégâts infligés.", {"lifesteal": 0.02}, D + 115),
            T("wl_m4", "Gourmand", "+{v}% de vie.", {"hpPct": 0.05}, GEM(0))]),
        V("Voie du Téléporteur Rigolo", "Destruction", "#7fd4ff", R(50, 9), [
            T("wl_t1", "Ombre brûlante", "+{v}% de dégâts des pouvoirs.", {"spellPct": 0.06}, D + 130),
            T("wl_t2", "Portail rapide", "Pouvoirs prêts {v}% plus vite.", {"cdr": 0.03}, R(50, 9)),
            T("wl_t3", "Grande ombre", "Zones {v}% plus grandes.", {"radiusPct": 0.08}, D + 130),
            T("wl_t4", "Coup du sort", "{v}% de chances de coup double.", {"crit": 0.03}, GEM(7))]),
    ],
    "druid": [
        V("Voie du Gros Ours Poilu", "Gardien", "#c8a070", AN(0), [
            T("d_o1", "Pelage épais", "Tu prends {v}% de dégâts en moins.", {"armor": 0.03}, AN(0)),
            T("d_o2", "Gros ours", "+{v}% de vie.", {"hpPct": 0.05}, AN(0)),
            T("d_o3", "Rugissement", "Le grognement porte {v}% plus loin.", {"radiusPct": 0.08}, AN(0)),
            T("d_o4", "Griffes", "Renvoie {v}% des dégâts reçus.", {"thorns": 0.05}, AN(0))]),
        V("Voie du Lynx Bondissant", "Farouche", "#7a6aa8", AN(8), [
            T("d_l1", "Griffes lumineuses", "+{v}% de dégâts.", {"atkPct": 0.06}, AN(8)),
            T("d_l2", "Bond", "+{v}% de vitesse.", {"speedPct": 0.03}, AN(8)),
            T("d_l3", "Félin", "{v}% de chances de coup double.", {"crit": 0.03}, AN(8)),
            T("d_l4", "Agilité", "{v}% de chances d'esquiver.", {"dodge": 0.03}, AN(8))]),
        V("Voie du Petit Arbre Dansant", "Restauration", "#8fd25a", 16, [
            T("d_a1", "Feuilles soignantes", "+{v}% de soins.", {"healPct": 0.08}, 17),
            T("d_a2", "Lune longue", "Le rayon de lune dure {v}% plus longtemps.", {"durPct": 0.08}, GEM(6)),
            T("d_a3", "Sève", "+{v} énergie par seconde.", {"enRegen": 0.2}, 16),
            T("d_a4", "Racines amies", "Relève les amis {v}% plus vite.", {"reviveSpeed": 0.12}, 16)]),
    ],
}
