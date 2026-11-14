"""PNJ, quêtes et énigmes.

Ajouter un PNJ : une entrée dans NPCS (zone, position en tuiles dans la carte d'origine, sprite, répliques).
    shop     : "market" (Barnabé), "tavern" (potions + Gomme Magique), "forge" (armures)
    wander   : rayon de promenade (en tuiles)      guard : attaque les monstres proches
    puzzle   : énigme en néerlandais ("give" = donner des objets, "riddle" = calcul avec des leviers)
    showIf   : n'apparaît que si le drapeau existe (ex. "grigri")
Ajouter une quête : une entrée dans QUESTS.
    goal.type : "kill" (monstre), "collect" (objet de quête), "hit" (taper le mannequin), "talk" (aller parler à un PNJ)
    requires  : quêtes à terminer avant ;  reward : xp, gold, flag (ouvre un passage…)
"""
from mapkit import D, I, GEM, DR, CR

ROOM = {"mairie": 1, "chaumiere": 13, "auberge": 25, "forge": 37, "ferme": 49}   # x de départ des pièces (voir zones.room_x)


def qxp(level):
    """Récompense d'XP d'une quête : un peu plus d'un niveau (montée 1 → 60 sans corvée)."""
    return int(1.2 * (60 + 28 * level ** 1.4))


NPCS = [
    # ---------------- Fleur-des-Bois
    {"id": "instructeur", "name": "Maître d'armes Bruno", "sprite": D + 98, "zone": "village", "x": 23.5, "y": 16.0,
     "lines": ["Continue à t'entraîner sur les mannequins quand tu veux !"]},
    {"id": "mamie", "name": "Mamie Rose", "sprite": D + 100, "zone": "village", "x": 16.5, "y": 22.5,
     "lines": ["Mes légumes poussent bien maintenant. Merci mes petits !"]},
    {"id": "barnabe", "name": "Barnabé le Blaireau", "sprite": D + 86, "zone": "village", "x": 27.5, "y": 24.5, "shop": "market",
     "lines": ["Bienvenue chez Barnabé ! J'achète tout ce que vous trouvez par terre !"]},
    {"id": "garde_v", "name": "Garde Hector", "sprite": D + 97, "zone": "village", "x": 40.5, "y": 17.5, "guard": True,
     "lines": ["La forêt est par là. Soyez prudents, petits héros !"]},
    {"id": "lucie", "name": "Lucie", "sprite": D + 99, "zone": "village", "x": 24.5, "y": 19.0, "wander": 4,
     "lines": ["Tu as vu le Cristal ? Il est tout cassé…", "On dit que Grigri le dragon habite dans un volcan !"]},
    {"id": "hugo", "name": "Hugo le fermier", "sprite": D + 85, "zone": "village", "x": 9.5, "y": 15.5, "wander": 5,
     "lines": ["Les mulots mangent toutes nos carottes !", "On peut entrer dans les maisons : marche sur le seuil de la porte !"]},
    # ---------------- intérieurs
    {"id": "maire", "name": "Maire Augustin", "sprite": D + 111, "zone": "interiors", "x": ROOM["mairie"] + 5.0, "y": 3.5,
     "lines": ["Le Cristal Magique brille à nouveau grâce à vous !"]},
    {"id": "leo", "name": "Petit Léo", "sprite": D + 85, "scale": 0.8, "zone": "interiors", "x": ROOM["chaumiere"] + 6.5, "y": 6.5,
     "lines": ["Mamie Rose fait les meilleures tartes du monde !", "Quand je serai grand, je serai un héros comme toi !"]},
    {"id": "tavernier", "name": "Gaston le Tavernier", "sprite": D + 86, "zone": "interiors", "x": ROOM["auberge"] + 2.5, "y": 3.5, "shop": "tavern",
     "lines": ["Bienvenue à l'Auberge du Cristal Joyeux ! Une potion ? Ou ma Gomme Magique pour reprendre tes Étoiles d'Or ?"]},
    {"id": "forgeron", "name": "Hector le Forgeron", "sprite": D + 87, "zone": "interiors", "x": ROOM["forge"] + 4.5, "y": 4.0, "shop": "forge",
     "lines": ["Ding ! Dong ! Des armures de toutes les couleurs !"]},
    {"id": "marthe", "name": "Fermière Marthe", "sprite": D + 100, "zone": "interiors", "x": ROOM["ferme"] + 6.0, "y": 5.5,
     "lines": ["Merci de protéger notre ferme !"]},
    # ---------------- Forêt des Lucioles
    {"id": "leon", "name": "Garde Léon", "sprite": D + 97, "zone": "forest", "x": 7.5, "y": 20.5, "guard": True,
     "lines": ["Les gluants enferment les lucioles dans leur gelée !", "Si vous êtes blessés, buvez au puits du village."]},
    {"id": "golem", "name": "Golem du Pont", "sprite": D + 109, "zone": "forest", "x": 31.5, "y": 20.5, "tint": "#b8b0a0", "scale": 1.4,
     "lines": ["Merci pour les fleurs ! Grrr… content !"],
     "puzzle": {"type": "give", "item": "flower", "n": 4, "flag": "pont_bois", "xp": 120,
                "intro": ["Grrr… Moi, Golem. Moi garder le pont.", "Moi parler néerlandais. Écoute bien !"],
                "nl": "Vier gele bloemen, alsjeblieft!", "fr": "Quatre fleurs jaunes, s'il te plaît !",
                "ok_nl": "Dank je wel! Je mag over de brug.", "ok_fr": "Merci beaucoup ! Tu peux passer sur le pont.",
                "ko_nl": "Nee, tel nog eens!", "ko_fr": "Non, compte encore !"}},
    {"id": "esprit", "name": "Esprit de la Forêt", "sprite": D + 121, "zone": "forest", "x": 48.5, "y": 6.0, "tint": "#9ff0ff",
     "lines": ["La grotte est ouverte. Les champignons y brillent comme des étoiles."],
     "puzzle": {"type": "give", "item": "apple", "n": 2, "flag": "grotte", "xp": 160,
                "intro": ["Bonjour, petit héros… Je suis l'Esprit de la Forêt.", "J'ai très faim. Écoute bien ce que je veux !"],
                "nl": "Geef mij twee rode appels!", "fr": "Donne-moi deux pommes rouges !",
                "ok_nl": "Dank je! De grot is open.", "ok_fr": "Merci ! La grotte est ouverte.",
                "ko_nl": "Nee, tel nog eens!", "ko_fr": "Non, compte encore !"}},
    # ---------------- Donjon 1
    {"id": "pim", "name": "Pim le Lutin Lanterne", "sprite": D + 85, "tint": "#a8ff9a", "scale": 0.8, "zone": "cave", "x": 22.5, "y": 57.5,
     "lines": ["Hallo helden! Welkom in de grot. Pas op voor de glibberige monsters!",
               "Bonjour les héros ! Bienvenue dans la grotte. Attention aux monstres gluants !"], "linesLang": ["nl", "fr"]},
    {"id": "fee1", "name": "Fée des champignons", "sprite": D + 121, "tint": "#ff9ad5", "scale": 0.9, "zone": "cave", "x": 16.5, "y": 39.5,
     "static": True, "lines": ["Dank je wel! Mijn ogen zijn groen!"],
     "puzzle": {"type": "give", "item": "redcap", "n": 2, "flag": "fee1", "xp": 200, "intro": ["Une fée de bois ouvre les yeux…"],
                "nl": "Geef mij twee rode paddenstoelen!", "fr": "Donne-moi deux champignons rouges !",
                "ok_nl": "Dank je wel!", "ok_fr": "Merci beaucoup !", "ko_nl": "Nee, tel nog eens!", "ko_fr": "Non, compte encore !"}},
    {"id": "fee2", "name": "Fée des fleurs", "sprite": D + 121, "tint": "#fff27a", "scale": 0.9, "zone": "cave", "x": 19.5, "y": 39.0,
     "static": True, "lines": ["Dank je wel! Mijn ogen zijn groen!"],
     "puzzle": {"type": "give", "item": "flower", "n": 1, "flag": "fee2", "xp": 200, "intro": ["Une fée de bois ouvre les yeux…"],
                "nl": "Geef mij één gele bloem!", "fr": "Donne-moi une fleur jaune !",
                "ok_nl": "Dank je wel!", "ok_fr": "Merci beaucoup !", "ko_nl": "Nee, tel nog eens!", "ko_fr": "Non, compte encore !"}},
    {"id": "fee3", "name": "Fée des baies", "sprite": D + 121, "tint": "#8ab8ff", "scale": 0.9, "zone": "cave", "x": 22.5, "y": 39.5,
     "static": True, "lines": ["Dank je wel! Mijn ogen zijn groen!"],
     "puzzle": {"type": "give", "item": "berry", "n": 3, "flag": "fee3", "xp": 200, "intro": ["Une fée de bois ouvre les yeux…"],
                "nl": "Geef mij drie blauwe bessen!", "fr": "Donne-moi trois baies bleues !",
                "ok_nl": "Dank je wel! De poort is open!", "ok_fr": "Merci ! La porte est ouverte !",
                "ko_nl": "Nee, tel nog eens!", "ko_fr": "Non, compte encore !"}},
    {"id": "golem_pont", "name": "Golem endormi", "sprite": D + 109, "tint": "#9a9a9a", "scale": 1.3, "zone": "cave", "x": 16.5, "y": 29.0,
     "static": True, "lines": ["Goed zo! Twaalf is het juiste getal!", "Le pont est baissé. Bonne chance contre le Roi Crapaud !"],
     "puzzle": {"type": "riddle", "flag": "pont_levis", "xp": 300,
                "intro": ["Un vieux golem de pierre dort… Sur son ventre, une ardoise magique !"],
                "nl": "De brug weegt zwaar! Om ze te laten zakken, moet je de code kraken: Er zijn 4 karren met elk 3 magische stenen. Hoeveel stenen zijn er in totaal?",
                "fr": "Le pont est lourd ! Pour l'abaisser, trouve le code : il y a 4 chariots avec 3 pierres magiques chacun. Combien de pierres au total ?",
                "picture": {"icon": GEM(4), "groups": 4, "per": 3}, "options": [7, 12, 15], "answer": 12,
                "ok_nl": "Goed zo! Twaalf is het juiste getal!", "ok_fr": "Bravo ! Douze est le bon chiffre !",
                "ko_nl": "Probeer opnieuw!", "ko_fr": "Essaie encore !"}},
    {"id": "koning_ami", "name": "Koning Pad", "sprite": CR(0), "anim": [CR(0), CR(1)], "scale": 2, "zone": "cave", "x": 19.5, "y": 7.5,
     "showIf": "pad_pacified",
     "lines": ["Bwaaaah… *rot* Pardon !", "J'avais juste faim… Prenez ce morceau de Cristal, il me chatouillait le dos.",
               "Le portail bleu vous ramène au village !"]},
    # ---------------- Marche de l'Ouest
    {"id": "sherif", "name": "Shérif Gédéon", "sprite": D + 98, "zone": "westfall", "x": 30.5, "y": 18.5,
     "lines": ["Howdy, petits héros ! La Confrérie du Foulard Rouge vole tout notre blé !"]},
    # ---------------- Bois de la Pénombre
    {"id": "veilleur", "name": "Veilleur Gaspard", "sprite": D + 97, "zone": "duskwood", "x": 8.5, "y": 17.5, "guard": True,
     "lines": ["Restez près des lanternes, le Clan des Tisse-Nuit rôde dans le noir…"]},
    # ---------------- Marais des Brumes
    {"id": "paul", "name": "Paul le Pêcheur", "sprite": D + 88, "zone": "swamp", "x": 20.5, "y": 22.0,
     "lines": ["Ça mord pas… La Tribu des Bourbeux a mis de la boue violette partout !"]},
    {"id": "stele", "name": "Stèle Antique", "sprite": D + 65, "zone": "swamp", "x": 46.5, "y": 18.5, "static": True,
     "lines": ["Le pont de pierre est réparé. En route vers la jungle !"],
     "puzzle": {"type": "riddle", "flag": "pont_pierre", "xp": 2500,
                "intro": ["Une vieille pierre au bord de la Rivière Sauvage… Le grand pont s'est effondré !", "Elle parle néerlandais !"],
                "nl": "Om de brug te bouwen, heb je 5 stenen nodig per stapel. Er zijn 3 stapels. Hoeveel stenen in totaal?",
                "fr": "Pour construire le pont, il faut 5 pierres par tas. Il y a 3 tas. Combien de pierres en tout ?",
                "picture": {"icon": I(24), "groups": 3, "per": 5}, "options": [8, 12, 15, 20], "answer": 15,
                "ok_nl": "Goed zo! De brug is klaar!", "ok_fr": "Bravo ! Le pont est prêt !",
                "ko_nl": "Nee, probeer opnieuw!", "ko_fr": "Non, essaie encore !"}},
    # ---------------- Jungle
    {"id": "mako", "name": "Chef Mako", "sprite": D + 112, "zone": "jungle", "x": 8.5, "y": 18.5,
     "lines": ["Les Pirates de la Voile Noire ont mis le morceau de Cristal en haut du temple !"]},
    # ---------------- Pics Enneigés
    {"id": "olaf", "name": "Olaf, guide du Col", "sprite": D + 87, "zone": "snow", "x": 24.5, "y": 34.5,
     "lines": ["Brrr ! Un chocolat chaud ? Ah non, la Horde du Yéti l'a encore gelé !"]},
    # ---------------- Volcan
    {"id": "perdu", "name": "Chevalier Perdu", "sprite": D + 96, "zone": "volcano", "x": 6.5, "y": 32.5, "guard": True,
     "lines": ["Grigri est dans son château, tout en haut.", "Esquivez ses boules de suie !"]},
    {"id": "grigri_ami", "name": "Grigri", "sprite": DR(0), "anim": [DR(0), DR(1), DR(2), DR(3)], "zone": "volcano", "x": 24.5, "y": 7.5,
     "tint": "#7a6aa8", "scale": 2, "showIf": "grigri",
     "lines": ["Hihihi ! Arrêtez, ça chatouille !", "Pardon d'avoir volé le Cristal… Je voulais juste un peu de lumière dans mon volcan.",
               "On peut être amis ?"]},
]


def Q(qid, title, giver, icon, zone, level, goal, offer, progress, done, requires=(), reward=None, main=False):
    return {"id": qid, "title": title, "giver": giver, "icon": icon, "zone": zone, "level": level, "goal": goal,
            "requires": list(requires), "offer": offer, "progress": progress, "done": done, "main": main,
            "reward": reward or {"xp": qxp(level), "gold": 2 + level * 2}}


def kill(what, n):
    return {"type": "kill", "what": what, "n": n}


QUESTS = [
    # ---------------- tutoriel (zone sûre, comme Comté-du-Nord)
    Q("q_entrainement", "L'entraînement du héros", "instructeur", 95, "village", 1, {"type": "hit", "what": "dummy", "n": 5},
      ["Bienvenue, jeune héros ! Avant l'aventure, on s'entraîne.",
       "Tape 5 fois sur un mannequin : touche 1 ou clic de souris.",
       "Essaie aussi tes pouvoirs avec 2, 3 et 4… et saute avec Espace !"],
      ["Tape encore sur les mannequins, à côté de moi !"],
      ["Bravo ! Tu es prêt pour l'aventure !"], reward={"xp": 60, "gold": 5}),
    Q("q_maire", "Le Maire veut te voir", "instructeur", D + 111, "interiors", 1, {"type": "talk", "what": "maire", "n": 1},
      ["Le Maire Augustin t'attend dans la Mairie : la maison rouge en haut à gauche.",
       "Pour entrer, marche sur le seuil de la porte !"],
      ["La Mairie est la maison rouge en haut à gauche du village."],
      ["Ah, te voilà enfin ! J'ai une mission très importante pour toi…"], requires=["q_entrainement"], reward={"xp": 40, "gold": 0}),
    # ---------------- quête principale
    Q("q_cristal", "Les 3 morceaux du Cristal", "maire", GEM(3), "cave", 1, {"type": "collect", "what": "shard", "n": 3},
      ["Grigri le Dragon d'Ombre a volé notre Cristal Magique !",
       "En s'envolant, il l'a cassé en 3 morceaux.",
       "Le premier : le Roi Crapaud Koning Pad l'a pris pour un bonbon, dans la Grotte aux Champignons.",
       "Le deuxième : des pirates l'ont caché dans la jungle, de l'autre côté de la Rivière Sauvage.",
       "Et le dernier… Grigri dort dessus, dans son château du Volcan Fumant !",
       "Partez par la forêt, à droite du village. Bonne chance, la Brigade des Héros !"],
      ["Il nous faut les 3 morceaux du Cristal. Courage, héros !"],
      ["Les 3 morceaux ! Vous avez réussi !", "Regardez… le Cristal brille à nouveau !",
       "Le soleil revient sur Fleur-des-Bois. Vous êtes nos héros !"],
      requires=["q_maire"], reward={"xp": 5000, "gold": 200, "flag": "victory"}, main=True),
    # ---------------- Fleur-des-Bois : Gang des Mulots Chapardeurs
    Q("q_mulots", "Les mulots chapardeurs", "mamie", D + 124, "village", 2, kill("mulot", 5),
      ["Oh là là ! Le Gang des Mulots Chapardeurs mange mon potager !",
       "Ils veulent voler mes carottes avant le goûter du village. Tu peux en chasser 5 ?"],
      ["Les mulots sont dans le potager, juste derrière moi !"], ["Merci ! Mes carottes sont sauvées pour le goûter !"]),
    # ---------------- Forêt : Bande des Gluants Gobe-Lumière
    Q("q_slimes", "Libérez les lucioles", "leon", D + 108, "forest", 7, kill("slime", 8),
      ["La Bande des Gluants Gobe-Lumière enferme les lucioles dans sa gelée !", "Si on ne fait rien, la forêt va devenir toute noire. Battez-en 8 !"],
      ["Encore des gluants dans la clairière ! Courage !"], ["Regardez ! Les lucioles brillent à nouveau !"]),
    Q("q_loups", "Les loups en peluche", "leon", D + 123, "forest", 9, kill("loup", 6),
      ["Les gluants ont réveillé les loups en peluche près des pommiers.", "Ils sont tout doux mais ils mordent ! Battez-en 6."],
      ["Les loups sont en bas, près des pommiers."], ["Incroyable ! Le verger est tranquille maintenant."], requires=["q_slimes"]),
    Q("q_slimesb", "Les slimes fluo", "pim", D + 108, "cave", 11, kill("slimeb", 4),
      ["Les slimes bleus de la Cour du Roi Crapaud ont envahi la Glibberkamer !", "Chassez-en 4 et attention à leurs bulles !"],
      ["Les slimes bleus sont dans la première salle."], ["Super ! Dank je wel, helden !"]),
    # ---------------- Marche de l'Ouest : Confrérie du Foulard Rouge
    Q("q_sangliers", "Les sangliers voraces", "sherif", 23002, "westfall", 17, kill("sanglier", 6),
      ["Les bandits du Foulard Rouge ont lâché des sangliers dans nos champs !", "Calmez-en 6 avant qu'ils mangent tout le blé."],
      ["Les sangliers sont à l'est de la route."], ["Yee-haw ! Beau travail, cow-boy !"]),
    Q("q_golemh", "Les épouvantails mécaniques", "sherif", D + 109, "westfall", 22, kill("golemh", 6),
      ["La Confrérie a construit des épouvantails mécaniques qui volent le blé pour faire des crêpes !", "Arrêtez-en 6 !"],
      ["Les golems des moissons sont dans les champs."], ["Plus de vol de blé ! Les fermiers vont pouvoir faire des crêpes pour tout le monde !"],
      requires=["q_sangliers"]),
    Q("q_coyotes", "Le coyote rusé", "marthe", 23014, "westfall", 19, kill("coyote", 6),
      ["Les coyotes des bandits rôdent autour de ma ferme la nuit.", "Chasse-en 6, s'il te plaît !"],
      ["Les coyotes sont au sud et au nord-est."], ["Merci ! Mes poules vont enfin dormir tranquilles."]),
    # ---------------- Bois de la Pénombre : Clan des Tisse-Nuit
    Q("q_loupo", "Les loups d'ombre", "veilleur", 23014, "duskwood", 26, kill("loupo", 8),
      ["Le Clan des Tisse-Nuit a envoyé des loups d'ombre sur la route.", "Chassez-en 8 pour que les voyageurs puissent passer !"],
      ["Les loups d'ombre rôdent au sud de la route."], ["La route est plus sûre. Merci, héros !"]),
    Q("q_fantomes", "Les farceurs du cimetière", "veilleur", D + 121, "duskwood", 31, kill("fantome", 6),
      ["Les fantômes farceurs du Clan éteignent toutes les lanternes avec leurs toiles !", "Ils sont au cimetière. Chassez-en 6 !"],
      ["Le cimetière est au nord-est."], ["Les lanternes se rallument une à une ! Bravo !"], requires=["q_loupo"]),
    # ---------------- Marais : Tribu des Bourbeux
    Q("q_serpents", "Les serpents des marais", "paul", 23001, "swamp", 35, kill("serpent", 8),
      ["La Tribu des Bourbeux a lâché des serpents dans ma rivière !", "Chassez-en 8 pour que je puisse pêcher."],
      ["Les serpents sont partout dans le marais."], ["Merci ! Les poissons reviennent tout doucement."]),
    Q("q_crapauds", "Les crapauds gloutons", "paul", CR(0), "swamp", 38, kill("crapaud", 6),
      ["Les crapauds gloutons des Bourbeux mangent tous mes poissons !", "Chassez-en 6 !"],
      ["Les crapauds sont au sud et au nord-est."], ["Ma rivière est propre ! Dank je wel !"], requires=["q_serpents"]),
    # ---------------- Jungle : Pirates de la Voile Noire
    Q("q_pantheres", "Les panthères des pirates", "mako", 23008, "jungle", 44, kill("panthere", 8),
      ["Les Pirates de la Voile Noire ont dressé des panthères pour capturer les animaux !", "Libérez la jungle : battez-en 8 !"],
      ["Les panthères rôdent dans toute la jungle."], ["Les animaux sont libres ! Merci, héros !"]),
    Q("q_gardiens", "Les gardiens ensorcelés", "mako", D + 96, "jungle", 48, kill("gardien", 6),
      ["Les pirates ont ensorcelé les gardiens du temple avec le morceau de Cristal.", "Battez-en 6 pour ouvrir le chemin du temple !"],
      ["Les gardiens sont devant le temple, au nord-est."], ["Le temple est ouvert ! Allez chercher le morceau de Cristal !"], requires=["q_pantheres"]),
    # ---------------- Pics Enneigés : Horde du Yéti Givré
    Q("q_ours", "Les ours de la Horde", "olaf", 23000, "snow", 52, kill("ours", 6),
      ["La Horde du Yéti Givré a réveillé les ours polaires pour bloquer le Col !", "Calmez-en 6 !"],
      ["Les ours sont à l'est du lac gelé."], ["Le Col est presque libre ! Brrr, merci !"]),
    Q("q_golemg", "Les golems de glace", "olaf", D + 109, "snow", 55, kill("golemg", 6),
      ["Les golems de glace de la Horde déclenchent des avalanches et gèlent le chocolat chaud !", "Brisez-en 6 !"],
      ["Les golems de glace sont près du lac, à l'ouest."], ["Le chocolat chaud est sauvé ! Tu en veux une tasse ?"], requires=["q_ours"]),
    # ---------------- Volcan : Légion de Suie
    Q("q_suie", "Les diablotins de suie", "perdu", D + 110, "volcano", 58, kill("demon", 10),
      ["La Légion de Suie souffle des nuages noirs pour cacher le soleil !", "Battez 10 diablotins pour m'aider !"],
      ["Les diablotins sont partout sur le volcan."], ["Le ciel s'éclaircit ! Merci, je vais enfin rentrer chez moi."]),
]

COMPOSITE = {"porte_fees": ["fee1", "fee2", "fee3"]}
