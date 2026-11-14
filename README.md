# Les Gardiens du Cristal

Aventure coopérative en navigateur pour jouer en famille (un parent et deux enfants de 5 et 8 ans), inspirée de
*World of Warcraft* : 8 classes, zones par niveau (1 → 60), quêtes façon « Questie », énigmes en néerlandais lues
à voix haute, donjon avec boss, sac à dos, boutiques, Étoiles d'Or (talents) et le dragon Grigri.

**Jouer : <https://lan.nthill.be/mmo/>**. Chacun ouvre la page sur son PC, choisit ou crée son héros, et c'est parti.

## Comment ça marche

| Partie | Rôle |
|---|---|
| `public/index.html`, `public/css/style.css` | page du jeu et interface |
| `public/js/lobby.js` | écran d'accueil : choisir un personnage, une classe, un familier, un nom |
| `public/js/game.js` | rendu isométrique (Phaser 3), contrôles, effets, brouillard de vision, flèche-guide |
| `public/js/hud.js` | cadres de groupe WoW (clic = cibler / soigner), barre d'action, mini-carte, quêtes, dialogues, énigmes, sac, boutique, talents |
| `public/js/sim.js` | **simulation du monde** : monstres, boss, quêtes, XP, butin… Elle tourne chez le joueur « hôte » |
| `public/js/net.js` | connexion directe entre les PC (WebRTC), avec relais par `api.php` si besoin |
| `public/js/world.js` | règles partagées : statistiques, talents, niveaux, collisions |
| `public/js/audio.js` | sons, voix (français + néerlandais) et musique générée par biome / combat / boss |
| `public/api.php` | serveur PHP : héros, **sauvegarde continue**, présence des joueurs, signalisation |
| `public/shared/world.json` | tout le contenu du jeu, **généré** par `tools/build_world.py` (ne pas l'éditer à la main) |

Le premier joueur connecté devient l'hôte. S'il part, un autre prend le relais automatiquement, et la progression
est relue depuis le serveur. La sauvegarde est envoyée au fil de l'eau : toutes les 1,5 s au plus, et tout de suite
pour une quête, un niveau ou un morceau de Cristal. Elle est stockée en SQLite dans `mmo/data/`, un dossier
inaccessible depuis le web.

## Modifier le contenu

Tout le contenu se trouve dans `tools/`. Après chaque modification :

```bash
python tools/build_world.py      # régénère public/shared/world.json et vérifie la cohérence
python tools/preview_maps.py     # images des cartes (vue de dessus) dans _tmp/
```

| Fichier | Contenu |
|---|---|
| `tools/zones.py` | cartes des zones, donjons, intérieurs des bâtiments |
| `tools/story.py` | PNJ, quêtes, énigmes |
| `tools/bestiary.py` | monstres, objets, boutiques |
| `tools/content.py` | les 8 classes et leurs arbres de talents |
| `tools/mapkit.py` | légendes des biomes, bâtiments, rendu isométrique |

### Ajouter une zone

1. Dans `tools/zones.py`, écrire une fonction `build_ma_zone()` sur le modèle de `build_westfall()`. On dessine la
   carte « en petit » avec `Grid`, chaque caractère correspondant à une entrée de la légende du biome. Elle est
   agrandie ×2 automatiquement.
2. Lui donner `levels`, `faction`, `factionWhy` (l'explication pour les enfants), `music`, `grade` (ambiance de
   couleur), `weather` (`snow`, `fog`, `mist`, `fireflies`, `embers`), puis ses `spawners`, `nodes` et `secrets`.
3. L'ajouter dans `ZONES` en bas du fichier.
4. La relier aux autres avec des `exits` : la sortie d'un côté, et la position d'arrivée `tx`/`ty` de l'autre.
   Une sortie peut demander un drapeau (`needs`), par exemple un pont réparé.
5. Ajouter un thème musical dans `THEMES` de `public/js/audio.js` si besoin.

### Ajouter un donjon

Comme une zone, mais avec la légende `dungeon` et en l'ajoutant à `UNSCALED` dans `build_world.py` pour garder la
taille exacte des salles. Modèle : `build_cave()`. Les boss ont un comportement (`ai`) dans `bestiary.py` et dans
`sim.js` (`aiToad`, `aiDragon`…).

### Ajouter un PNJ ou une quête

Dans `tools/story.py` :

- **PNJ** : `{"id", "name", "sprite", "zone", "x", "y", "lines"}`, avec en option `shop`, `wander`, `guard` ou
  `puzzle`. Une énigme est soit de type `give` (donner des objets), soit de type `riddle` (choisir le bon nombre).
- **Quête** : `Q(id, titre, donneur, icône, zone, niveau, objectif, offre, en cours, fin, requires=[...])`. Les
  objectifs possibles sont `kill`, `collect`, `hit` (mannequin) et `talk` (aller parler à un PNJ).

Les PNJ affichent automatiquement `!` et `?`, sur la carte comme sur la mini-carte.

## Graphismes et sons

Les planches sont reconstruites depuis les packs originaux (dans `_dl/`) :

```bash
python tools/harmonize_art.py   # sprites 2D : palette et contours unifiés
python tools/iso_atlas.py       # atlas isométrique (Kenney Retro Fantasy Kit + dalles de biome)
```

Tout est libre (CC0) :

| Pack | Auteur |
|---|---|
| Retro Fantasy Kit, Tiny Town, Tiny Dungeon, Roguelike RPG, sons RPG / Interface / Jingles | [Kenney](https://kenney.nl) |
| 16x16 Items | patvanmackelberg (OpenGameArt) |
| Gemmes | ETTiNGRiNDER (OpenGameArt) |
| Dragon NES | Chasersgaming (OpenGameArt) |
| Animal Icons | Ydo4ki (itch.io) |
| Seasons of Forest – crapaud, renard | inkBubi (OpenGameArt) |

La musique est synthétisée en direct par le navigateur et ne dépend d'aucun fichier. Le moteur est
[Phaser 3](https://phaser.io), sous licence MIT.

## Déploiement

```bash
FTP_USER=... FTP_PASS=... python tools/deploy.py
```

Le script n'envoie que les fichiers modifiés de `public/` vers `mmo/` en FTPS. Il ne supprime rien et ne touche
jamais à `mmo/data/`, où se trouve la sauvegarde.

## Contrôles

| Touche | Action |
|---|---|
| Z Q S D / flèches | se déplacer (le haut du clavier = le haut de l'écran) |
| Espace | sauter, pour éviter les ondes de choc |
| 1 ou clic gauche | attaquer (visée automatique, on peut maintenir) |
| 2, 3, 4 | pouvoirs, débloqués aux niveaux 3, 6 et 10 |
| 5 | potion (bue toute seule en cas de gros danger) |
| E | parler |
| Tab | changer de cible |
| B | sac |
| T | Étoiles d'Or (à partir du niveau 5) |
| H | aide |
| Clic sur un ami à gauche | le cibler pour le soigner, lui donner une bulle ou un bouclier |
