# Tableau de Supervision — Les Gardiens du Cristal

> **Objectif du projet** : MMORPG coopératif en navigateur (inspiré de *World of Warcraft* dans le feeling de groupe, l'agro, le levelling 1-10, les arbres de talents et les donjons à mécaniques) conçu sur-mesure pour **un parent et ses deux enfants de 8 et 5 ans**, avec sprites pixel-art open source.

---

## 🚨 DIRECTIVE PRIORITAIRE #1 : Les 8 Classes de Héros (FR / NL)

Implémenter les **8 classes jouables** dans `tools/build_world.py`, `public/api.php`, `public/js/world.js`, `public/js/sim.js` et `public/index.html`.
*(Attention : Papa ne jouera pas forcément Chevalier/Guerrier ! Toutes les mécaniques de groupe et de donjon doivent fonctionner quelle que soit la combinaison des 3 classes choisies parmi les 8).*

1. **Le Guerrier (`warrior`) — *Krijger*** : Le champion en armure de fer.
   - Pouvoirs : **Charge héroïque** (grand bond vers l'ennemi), **Coup de bouclier** (étourdit les monstres), **Cri de guerre rigolo** (provocation/taunt + rend toute l'équipe plus forte).
2. **Le Paladin (`paladin`) — *Heilige Ridder*** : Le chevalier de lumière protecteur (moitié guerrier, moitié soigneur).
   - Pouvoirs : **Éclair de lumière** (soigne un ami ou soi-même), **Coup de marteau magique** (dégâts + choc lumineux), **Bulle dorée invulnérable** (invulnérabilité totale pendant quelques secondes).
3. **Le Chasseur (`hunter`) — *Jager*** : L'ami des bêtes et tireur d'élite. **Accompagné d'un animal familier (loup, lynx ou petit ours)** qui attaque à ses côtés !
   - Pouvoirs : **Tir de flèches rapides**, **Piège givrant** (gèle les monstres au sol), **Carotte / Friandise** (soigne et booste son animal familier).
4. **Le Voleur (`rogue`) — *Sluwe Schobbejak*** : Le petit ninja farceur et ultra rapide (crochetage des coffres).
   - Pouvoirs : **Mode invisible / Furtivité** (transparent comme un fantôme + attaque surprise par-derrière), **Coup de dague rapide** (étourdit), **Fumigène** (nuage de fumée pour s'enfuir et aveugler).
5. **Le Mage (`mage`) — *Tovernaar*** : Le maître des feux d'artifice et de la glace.
   - Pouvoirs : **Boule de feu géante** (explosion AoE), **Vague de givre** (colle les monstres au sol), **Métamorphose en petit mouton** (transforme un ennemi en petit mouton inoffensif qui fait *"Bêêê !"*).
6. **Le Prêtre (`priest`) — *Priester*** : Le docteur bienveillant du groupe.
   - Pouvoirs : **Vague de soin** (étincelles dorées soignant tout le groupe), **Gros bouclier d'étoiles** (absorbe les dégâts), **Plume magique** (fait courir un ami / le groupe 2× plus vite).
7. **Le Démoniste (`warlock`) — *Kleine Tovenaar van de Schaduw*** : L'invocateur de petits diablotins rigolos. **Accompagné d'un compagnon magique farceur (gnome enflammé ou petit golem)** !
   - Pouvoirs : **Pierre de bonbon magique** (redonne de la vie), **Étincelles d'ombre** (fatiguent/ralentissent les monstres), **Portail magique** (téléporte la famille / un copain).
8. **Le Druide (`druid`) — *Natuurbeschermer*** : Le magicien couteau-suisse qui se transforme en animal.
   - Pouvoirs : **Transformation en ours tout poilu** (tank solide + grognement), **Transformation en panthère rapide** (félin rapide qui griffe), **Rayon de lune soignant** (soigne et fait pousser des fleurs sous les pieds des copains).

---

## 🌟 DIRECTIVE PRIORITAIRE #2 : Arbres de Talents "Étoiles d'Or" (Niveaux 2, 4, 6, 8, 10)

### Mécanique & Ergonomie (5 & 8 ans)
- **Gain d'Étoiles** : À chaque niveau pair (**Niveaux 2, 4, 6, 8, 10**), une trompette joyeuse retentit : chaque joueur gagne **1 Étoile d'Or** à placer sur son panneau de personnage.
- **Zéro pavé de texte (Spécial 5 ans)** : Chaque classe dispose de **3 voies** symbolisées par une **icône colorée géante** en pixel art, le **nom de la voie en gros caractères**, et **3 bulles d'étoiles vides à remplir** (`☆ ☆ ☆`).
- **Retour visuel direct** : Dès qu'une étoile est cliquée/validée, le sprite du joueur brille, joue l'animation du pouvoir et change immédiatement l'apparence ou l'effet du sort en pixel art !
- **Droit à l'erreur ("Gomme Magique")** : Un bouton gratuit **"Gomme Magique"** (chez le tavernier / au village ou sur le panneau de talents) permet de récupérer toutes ses étoiles à tout moment pour essayer une autre voie.

### Les 3 Voies par Classe à intégrer dans `build_world.py`, `sim.js` et `index.html` :

1. **Guerrier (*Krijger*)** :
   - 🛡️ **Voie du Rocher** *(Protection)* : Le bouclier devient plus grand et étincelant. Chaque étoile augmente la vie max et permet de bloquer les attaques des boss.
   - ⚔️ **Voie de l'Épée Géante** *(Armes)* : L'arme s'entoure d'étincelles. Chaque étoile fait tournoyer l'épée pour toucher 3 monstres d'un coup.
   - 👟 **Voie du Taureau Furieux** *(Fureur)* : Donne des petites ailes aux bottes. Chaque étoile permet de charger plus loin et de courir plus vite après avoir frappé.
2. **Paladin (*Heilige Ridder*)** :
   - ✨ **Voie de la Bulle Dorée** *(Protection)* : Fait briller une armure dorée. Chaque étoile prolonge la durée de la bulle d'invulnérabilité et repousse les monstres proches.
   - 🔨 **Voie du Marteau Céleste** *(Vindicte)* : Fait tomber un marteau lumineux du ciel. Chaque étoile ajoute des éclairs dorés qui rebondissent sur les ennemis.
   - 💖 **Voie du Cœur Pur** *(Sacré)* : Fait tournoyer des petites lumières autour du groupe. Chaque étoile augmente la quantité de vie redonnée par les soins.
3. **Chasseur (*Jager*)** :
   - 🐾 **Voie du Super-Compagnon** *(Maîtrise des bêtes)* : L'animal de compagnie grandit un peu et gagne un foulard rouge. Chaque étoile le rend plus fort et lui apprend à rugir pour occuper/tanker les monstres.
   - 🎯 **Voie de la Flèche Dorée** *(Précision)* : L'arc tire des flèches brillantes qui traversent plusieurs ennemis alignés en ligne droite.
   - 🪤 **Voie des Pièges Rigolos** *(Survie)* : Remplace les pièges ordinaires par des peaux de banane ou des blocs de glace qui immobilisent les monstres plus longtemps.
4. **Voleur (*Sluwe Schobbejak*)** :
   - 👻 **Voie du Passe-Muraille** *(Discrétion)* : Rend le héros encore plus transparent. Chaque étoile permet de courir vite même en étant invisible et d'esquiver les pièges au sol.
   - ⚡ **Voie de la Toupie Rapide** *(Combat)* : Permet d'enchaîner deux coups de dague ultra-rapides en faisant une cabriole automatique.
   - 💨 **Voie du Nuage de Fumée** *(Finesse)* : Quand le voleur prend un coup, il disparaît dans un pouf de fumée violette et réapparaît deux pas en arrière.
5. **Mage (*Tovernaar*)** :
   - 🔥 **Voie de la Météorite** *(Feu)* : Les boules de feu grossissent et laissent une traînée rouge éclatante qui embrase le sol.
   - ❄️ **Voie du Bonhomme de Neige** *(Givre)* : Les sorts gèlent les monstres sur place et font tomber une pluie de flocons scintillants.
   - 🐑 **Voie des Farces Magiques** *(Arcanes)* : Améliore le sort du mouton : le monstre transformé lâche des petites étoiles et des bonbons soignants en sautillant !
6. **Prêtre (*Priester*)** :
   - 🌟 **Voie du Rayon Chaleureux** *(Discipline)* : Entoure chaque membre de la famille d'une bulle lumineuse qui absorbe les chocs.
   - 🌿 **Voie de la Fontaine de Soin** *(Sacré)* : Fait pousser des fleurs au sol qui soignent en continu toute personne marchant dessus.
   - 🪶 **Voie de la Plume Légère** *(Ombre / Support)* : Fait flotter les copains au-dessus du sol pour aller vite et traverser l'eau sans couler/ralentir.
7. **Démoniste (*Kleine Tovenaar van de Schaduw*)** :
   - 👿 **Voie du Lutin Enflammé** *(Démonologie)* : Le petit diablotin invoqué gagne un petit chapeau de pirate et lance des étincelles deux fois plus vite.
   - 🍬 **Voie de la Marmite à Friandises** *(Affliction)* : Fait apparaître une marmite où chacun peut piocher des bonbons magiques pour soigner sa barre rouge.
   - 🌀 **Voie du Téléporteur Rigolo** *(Destruction)* : Pose une porte magique au sol pour téléporter immédiatement un copain en danger jusqu'à soi.
8. **Druide (*Natuurbeschermer*)** :
   - 🐻 **Voie du Gros Ours Poilu** *(Gardien)* : L'ours gagne un pelage épais. Chaque étoile le rend plus grand et donne un rugissement qui protège le groupe.
   - 🐆 **Voie du Lynx Bondissant** *(Farouche)* : La forme féline gagne des griffes lumineuses et peut sauter directement par-dessus les petits gouffres.
   - 🌳 **Voie du Petit Arbre Dansant** *(Restauration)* : Le druide se transforme en un petit arbre rigolo qui danse et lance des feuilles soignantes en continu.

---

## 🐸 DIRECTIVE PRIORITAIRE #3 : Donjon 1 — La Grotte aux Champignons Lumineux (*De Lichtgevende Paddestoelengrot*)

Refondre la zone `cave` dans `tools/build_world.py` et ses mécaniques dans `public/js/sim.js` pour suivre **exactement** ce déroulé salle par salle (Niveau recommandé : 2–3, Objectif : récupérer le 1er fragment du Cristal Magique).

### Plan linéaire du Donjon (du Sud vers le Nord ou d'Ouest en Est) :
```text
[Entrée : Le Porche Mousseux (Pim le Lutin Lanterne)]
             │
             ▼
[Salle 1 : L'Antre des Slimes Fluo (4 Slimes Bleus + 2 Chauves-souris dorées)]
             │
             ▼
[Énigme 1 : La Porte des Couleurs — Spécial 5 ans (3 Fées de bois)]
             │
             ▼
[Salle 2 : Le Ravin aux Cristaux Sonores (3 Champignons Sauteurs + cours d'eau)]
             │
             ▼
[Énigme 2 : Le Pont des Multiplications — Spécial 8 ans (Golem + 3 leviers)]
             │
             ▼
[Salle du Boss : La Clairière du Grand Crapaud Glouton (Koning Pad)]
```

### Détail Salle par Salle à implémenter :

1. **Entrée : Le Porche Mousseux (*De Ingang*)**
   - **Ambiance** : Grotte sombre illuminée par des lichens bleus et verts en pixel art, cascade d'eau scintillante.
   - **PNJ d'Accueil** : **Pim le Lutin Lanterne**.
   - **Dialogue bilingue (Audio TTS + Bulle)** :
     - NL : *"Hallo helden! Welkom in de grot. Pas op voor de glibberige monsters!"*
     - FR : *"Bonjour les héros ! Bienvenue dans la grotte. Attention aux monstres gluants !"*

2. **Salle 1 : L'Antre des Slimes Fluo (*De Glibberkamer*)**
   - **Ennemis** :
     - `4 × Slimes Bleus` (*Blauwe Slijmpjes*) : **15 PV** chacun, tirent de petites bulles d'eau lentes faciles à esquiver.
     - `2 × Chauves-souris dorées` (*Gouden Vleermuizen*) : **10 PV** chacune, volent en zigzag.
   - **Butin** : Cuivre, noisettes magiques, fioles de rosée (redonnent de l'énergie/mana).
   - **Obstacle de fin de salle** : Une grande racine d'arbre barre la route, bloquée par une porte en pierre ornée de **3 fées de bois sculptées**.

3. **Énigme 1 : La Porte des Couleurs (*Het Kleurenritueel*) — Adaptée M3 / 5 ans**
   - **Mécanique** : Les **3 Fées** ouvrent les yeux avec un **dessin géant de l'objet demandé au-dessus de chaque fée** et une voix claire :
     - **Fée 1** : *"Geef mij twee rode paddenstoelen!"* (Donne-moi **deux champignons rouges** !) -> `2 × champignon rouge`
     - **Fée 2** : *"Geef mij één gele bloem!"* (Donne-moi **une fleur jaune** !) -> `1 × fleur jaune`
     - **Fée 3** : *"Geef mij drie blauwe bessen!"* (Donne-moi **trois baies bleues** !) -> `3 × baies bleues`
   - **Action** : La salle contient plein de buissons et souches interactifs (`nodes`) donnant champignons rouges, fleurs jaunes et baies bleues. L'enfant de 5 ans les ramasse (affichés dans le sac ou au-dessus de sa tête) et clique sur chaque fée pour les déposer.
   - **Succès** : Les yeux des fées s'allument en vert avec une mélodie : *"Dank je wel! De poort is open!"* (Merci ! La porte est ouverte !). La racine s'ouvre et libère le passage !

4. **Salle 2 : Le Ravin aux Cristaux Sonores (*De Kristalravijn*)**
   - **Décor** : Un cours d'eau souterrain coupe la salle en deux avec des plateformes.
   - **Ennemis** : `3 × Champignons Sauteurs` (*Springende Champignons*) — **25 PV** chacun. Toutes les 5 secondes, ils frappent le sol (onde de choc rouge circulaire au sol à éviter/sauter).
   - **Coopération multi-classes (Papa n'est pas forcément Chevalier)** : Que Papa joue Guerrier, Paladin, Druide Ours, Chasseur (avec son familier), Démoniste (avec son golem/lutin), Prêtre, Mage ou Voleur, il peut occuper/regrouper ou contrôler les champignons pendant que les enfants lancent leurs sorts et flèches.
   - **Obstacle** : De l'autre côté du ravin, un pont-levis en dalles de pierre est relevé.

5. **Énigme 2 : Le Pont des Multiplications (*De Rekenbrug*) — Adaptée P3 / 8 ans**
   - **Mécanique** : Un vieux **Golem de pierre endormi** garde le mécanisme avec une ardoise magique gravée sur son ventre.
   - **Texte affiché et lu (NL + FR + Visuel de 4 chariots × 3 pierres)** :
     - NL : *"De brug weegt zwaar! Om ze te laten zakken, moet je de code kraken : Er zijn 4 karren met elk 3 magische stenen. Hoeveel stenen zijn er in totaal ?"*
     - FR : *"Le pont est lourd ! Pour l'abaisser, trouve le code : Il y a 4 chariots avec 3 pierres magiques chacun. Combien de pierres au total ?"*
   - **Action** : 3 leviers gravés de chiffres lumineux : **`[ 7 ]`**, **`[ 12 ]`**, **`[ 15 ]`** (ou options cliquables sur le Golem/leviers).
   - **Succès (`12`)** : Le golem sourit : *"Goed zo! Twaalf is het juiste getal!"* (Bravo ! Douze est le bon chiffre !) et le pont de dalles s'abaisse avec fracas.
   - **Erreur (`7` ou `15`)** : Petit nuage de poussière inoffensif et *"Probeer opnieuw!"* (sans punition ni dégâts).

6. **Salle du Boss : La Clairière du Grand Crapaud Glouton (*Koning Pad*)**
   - **Le Boss** : **Koning Pad (Le Roi Crapaud)** — **200 PV**. Gros crapaud couvert de mousse, coquille d'escargot en couronne, 1er fragment du cristal scintillant sur son dos.
   - **Phase 1 (Langue Collante)** : Koning Pad cible un joueur avec une **ligne rouge au sol** (télégraphe).
     - *Note multi-classes* : N'importe quel héros protecteur (Guerrier avec bouclier, Paladin avec bulle, Druide Ours, Familier du Chasseur/Démoniste, ou tout joueur activant un bouclier/sort sur la trajectoire) peut bloquer le coup pour protéger l'enfant visé, ou l'enfant peut sortir de la ligne rouge.
   - **Phase 2 (Pluie de spores & Nénuphars verts)** : Koning Pad saute sur un nénuphar géant, devient brièvement invincible et crie :
     - NL : *"Zoek een veilige plek op de groene bladeren!"*
     - FR : *"Trouvez une place sûre sur les feuilles vertes !"*
     - Des zones violettes apparaissent au sol : les joueurs doivent courir se placer sur les **dalles de nénuphars verts** pour ne pas glisser/subir les spores !
   - **Phase 3 (Fin du combat — Pas de violence)** :
     - À 0 PV, Koning Pad **ne meurt pas** : il baille bruyamment, s'assoit en rotant des bulles multicolores, devient un PNJ amical et crache un **grand coffre doré** !
   - **Récompenses & Fin du Donjon** :
     - **Objet de Quête** : *Le Fragment d'Émeraude du Cristal* (`shard1`).
     - **Butin pour les sacs** : 1 nouveau **Sac de voyage à 8 cases (*Reistas*)** pour chaque joueur + un équipement magique adapté aux classes du groupe (Baguette étoilée, Arc en frêne, Cape de vaillance, etc.).
     - **Montée de Niveau** : Le groupe passe au moins **Niveau 3 / 4** avec fanfare joyeuse et déblocage de pouvoir / Étoile d'Or !
     - **Sortie** : Un **portail magique bleu** s'ouvre dans la clairière du boss et renvoie directement la famille sur la place du village pour fêter la victoire !

---

## ⚙️ DIRECTIVE PRIORITAIRE #4 : Spécifications Techniques — Monstres du Donjon 1 (FSM, Hitboxes, Saut & Rendu)

Ces spécifications techniques doivent être implémentées dans la simulation (`public/js/sim.js`) et le rendu client (`public/index.html`) pour les 4 archétypes du Donjon 1.
*(Note d'échelle : adapter proportionnellement si la grille interne est en `TILE = 16` avec zoom x2 pour correspondre au référentiel visuel 32×32 px).*

### 0. Prérequis Joueur : Action SAUT (`Espace` / Bouton Saut)
- Ajouter l'action de **Saut** (`Espace` au clavier + bouton Saut à l'écran) pour tous les héros.
- Pendant le saut (~550 ms), le sprite du joueur s'élève visuellement au-dessus de son ombre au sol et possède l'état `airborne = true`, ce qui lui permet d'éviter les ondes de choc au sol (notamment celles du *Champignon Sauteur*).

---

### 1. Slime Bleu (*Blauwe Slijmpje*)
- **Stats** : `15 PV` | Vitesse : `30 px/s` | Dégâts contact : `3 PV` | Portée d'aggro : `120 px`.
- **Hitbox & Hurtbox** :
  - Hurtbox : boîte rectangulaire centrée au sol `20×16 px`.
  - Hitbox : contact ou projectile bulle sphérique `8×8 px`.
- **Machine à États (FSM)** :
  `[IDLE]` ──(Joueur < 120px)──> `[PATROUILLE/CHASE]` ──(Portée 60px)──> `[ATTACK_SPIT]` ──(CD 4s)──> `[PATROUILLE]`
  - **Locomotion par sauts (`hop_move`)** : Ne glisse pas en continu ! Réalise un bond de `24 px` vers le joueur le plus proche toutes les `1,5 s`, puis reste immobile `0,5 s`.
  - **Attaque à distance (`Bulle Gluante`)** : S'arrête, se gonfle pendant `600 ms` (`telegraph_spit`, teinte bleu clair), puis crache une bulle d'eau lente (`45 px/s`) en ligne droite.
- **Animations / Rendu procédural + Sprite (réf. 32×32 px)** :
  - `idle` (4 frames, 150 ms, boucle) : respiration / gélatine qui ondule verticalement.
  - `hop_move` (6 frames, 80 ms) : écrasement au sol (squash), étirement vertical (stretch), atterrissage.
  - `telegraph_spit` (4 frames, 150 ms) : gonflement exagéré + teinte bleu clair.
  - `hurt` (2 frames, 100 ms) : flash blanc + aplatissement au sol.
  - `death` (5 frames, 70 ms) : éclatement en **4 gouttelettes indépendantes** avant despawn.

---

### 2. Chauve-Souris Dorée (*Gouden Vleermuis*)
- **Stats** : `10 PV` | Vitesse : `65 px/s` | Dégâts contact : `2 PV` | Portée d'aggro : `160 px`.
- **Hitbox & Hurtbox** :
  - Hurtbox : cercle `14×14 px` situé à `16 px` au-dessus de l'ombre au sol (ignore les collisions de décor au sol).
  - Hitbox : cercle `10×10 px` aligné sur le corps.
- **Machine à États & Patterns d'IA** :
  - **Vol sinusoïdal** : Trajectoire modulée par $y(t) = y_0 + A \cdot \sin(\omega t)$ avec $A = 12\text{ px}$ et $\omega = 4\text{ rad/s}$.
  - **Plongée (`Dive Bomb`)** : Quand elle arrive à `50 px` d'une cible :
    1. Arrêt en vol stationnaire (`hover_lock`) pendant `400 ms` (battement très rapide sur place, yeux rouges allumés).
    2. Affichage d'une **ligne d'avertissement jaune translucide au sol**.
    3. **Piqué (`dive`)** en ligne droite vers la position ciblée (ailes repliées en flèche), puis retour en cloche vers son altitude de croisière.
- **Animations / Rendu** :
  - `fly_cycle` (4 frames, 80 ms, boucle) : battement d'ailes énergique + paillettes dorées.
  - `hover_lock` (2 frames, 100 ms, boucle) : battement rapide sur place + yeux rouges.
  - `dive` (2 frames, 60 ms) : ailes repliées en flèche.
  - `hurt` (2 frames, 80 ms) : perte d'altitude de `6 px` + flash blanc.
  - `death` (4 frames, 80 ms) : chute en tournoyant vers le sol + pouf d'étincelles dorées.

---

### 3. Champignon Sauteur (*Springende Champignon*)
- **Stats** : `25 PV` | Vitesse : `0 px/s` (statique hors sauts) | Dégâts onde de choc : `4 PV` | Portée : `100 px`.
- **Hitbox & Hurtbox** :
  - Hurtbox : boîte rectangulaire `24×28 px`.
  - Hitbox d'impact : **anneau circulaire** s'étendant de `0` à `48 px` de rayon au sol en `600 ms`.
- **Machine à États — Cycle fixe de Frappe au Sol (boucle de 5,0 s)** :
  - `0.0s à 3.0s` (`idle_spore`) : Immobile au sol, émet de petites spores passives autour du chapeau, tourne le regard vers la cible avec le plus d'armure / le Protecteur.
  - `3.5s` (`squat_charge`) : Télégraphe — se rétracte dans son chapeau (compression extrême), un **cercle rouge transparent de 48 px de rayon clignote au sol**.
  - `4.2s` : Projection verticale en hauteur hors de l'écran, **ombre grandissante au sol**.
  - `5.0s` (`smash_land`) : Écrasement brutal au sol + poussière + déclenchement de l'anneau d'onde de choc (`0 -> 48 px` en `600 ms`), suivi de `stunned_recovery` (petites étoiles tournant au-dessus du chapeau).
  - **Mécanique d'évitement (Saut)** : Tout joueur dans l'anneau qui **n'a pas sauté** (`Espace` / bouton Saut) au moment du contact avec l'anneau prend `4 PV` de dégâts et subit un recul (`knockback`) de `20 px`.
- **Animations / Rendu** : `idle_spore` (6f, 120ms), `squat_charge` (3f, 150ms), `smash_land` (4f, 80ms), `stunned_recovery` (3f, 200ms), `death` (6f, 90ms : fissure et effondrement en morceaux de bois/mousse).

---

### 4. Boss : Le Roi Crapaud (*Koning Pad*)
- **Stats** : `200 PV` | Vitesse : `20 px/s` (déplacement lourd par saccades) | Grille `64×64 px`.
- **Hitbox & Hurtbox** :
  - Hurtbox : forme ovoïde `52×40 px` ancrée au centre du corps.
  - Hitbox Langue : capsule étirable `8×16 px` s'étendant jusqu'à `160 px` de portée.
  - **Sensibilité Tank** : Sensible à l'effet `Taunt` (Guerrier / Ours / Familier Tank), ce qui force l'orientation de sa tête pendant `4 s`.
- **Diagramme de Phases** :
  - **PHASE 1 (100% à 50% PV)** : Attaque *Langue Collante* + Rots de bulles explosives.
  - **PHASE 2 (À 50% PV — Interphase Sûreté de 10 s)** : Saut sur le nénuphar central (`boss_jump`) + Invulnérabilité active + *Pluie de Spores Éducative* au sol.
  - **PHASE 3 (50% à 0% PV)** : Langue plus rapide + zones au sol + sauts.
  - **À 0 PV (Défaite Pacifique — `boss_pacified`)** : Évanouissement comique (bâillement étiré, s'assoit en tailleur, rote des bulles multicolores et crache un grand coffre).
- **Détail des Capacités Scriptées** :
  1. **Langue Collante (*Kleverige Tong*)** :
     - *Télégraphe (`tongue_aim`)* : Clignement des yeux, bouche grande ouverte + tracé d'un **faisceau rouge rectiligne au sol** (largeur `16 px`, longueur jusqu'à `160 px`) pointant vers la cible pendant `1 200 ms`.
     - *Exécution (`tongue_shoot`)* : Projection instantanée de la langue, maintien `300 ms`, rétraction `200 ms`.
     - *Collision & Blocage* : Si la langue touche le bouclier levé du Guerrier/Chevalier (ou une posture/bulle défensive d'un protecteur placé sur la trajectoire), l'attaque est **annulée avec un son métallique (`Clang !` / `metalLatch`)**, et le boss est **étourdi pendant 2 secondes (`boss_stun` : yeux en spirale, langue qui pend mollement sur le côté)** !
  2. **Pluie de Spores Éducative (*Gevaarlijke Sporen*)** :
     - Le boss saute au centre de l'arène (`boss_jump`) et devient intouchable (`invulnerable = true`).
     - Prompt audio/visuel : *"Iedereen op de groene bladeren!"* / *"Zoek een veilige plek op de groene bladeren!"* (Tout le monde sur les feuilles vertes !).
     - Une zone de danger teintée de violet recouvre 80% du sol de la salle. Seules les **3 dalles circulaires de nénuphars verts** restent neutres/sûres.
     - Après **3 secondes de compte à rebours visuel** (cercles qui rétrécissent), la boue violette applique un débuff ralentissant et retire `2 PV/s` aux retardataires.
- **Animations / Rendu Boss (64×64 px)** :
  - `boss_idle` (6f, 140ms, boucle) : gorge qui gonfle et dégonfle (sac vocal).
  - `tongue_aim` (3f, 400ms) : bouche grande ouverte, salive animée, yeux fixés.
  - `tongue_shoot` (4f, 50ms) : langue étirée sur le faisceau.
  - `boss_jump` (5f, 100ms) : anticipation basse, suspension aérienne, retombée lourde.
  - `boss_stun` (4f, 150ms, boucle) : yeux en spirale, langue qui pend sur le côté.
  - `boss_pacified` (8f, 120ms) : bâillement étiré, s'assoit en tailleur, crache le coffre.

---

## Journal de Claude Code (Statut & Questions)

*(Claude Code : inscris ici l'état de ton avancement ou tes questions pour l'équipe de supervision)*
- En attente de prise en compte des Directives Prioritaires #1 (8 classes), #2 (Arbres d'Étoiles d'Or), #3 (Donjon 1 : Grotte aux Champignons) et #4 (FSM, Hitboxes, Saut & Boss Koning Pad)...

- **2026-10-24 — Claude Code : données du monde alignées (étape 1/3).**
  - Hébergement réel = mutualisé o2switch (FTP + PHP 8.5 + SQLite, aucun process Python permanent possible). Architecture : `api.php` (présence, sauvegarde continue, signalisation) + WebRTC P2P ; la simulation autoritaire tourne dans le navigateur du joueur « hôte » (`sim.js`), avec bascule automatique si l'hôte part. Le dossier `server/` est abandonné.
  - **Directive #1 (8 classes)** : faite dans `tools/content.py` (importé par `build_world.py`) — guerrier, paladin, chasseur (+ loup/lynx/petit ours), voleur, mage (mouton), prêtre, démoniste (+ gnome enflammé / petit golem), druide (ours / panthère). Mapping `knight→warrior`, `archer→hunter` (`world.ancient`).
  - **Directive #2 (talents)** : ⚠️ arbitrage — le propriétaire a demandé directement **niveau max 60** et **talents à partir du niveau 5**. J'applique donc : 1 Étoile d'Or par niveau dès le niveau 5 (56 au niveau 60), 3 voies par classe avec les noms/icônes de la directive, 4 talents par voie (5 étoiles chacun, palier ouvert tous les 5 points), « Gomme Magique » gratuite. UI enfant (grosses icônes, ☆) conservée.
  - **Directive #3 (Donjon 1)** : zone `cave` refondue salle par salle (Porche/Pim → Glibberkamer → Porte des 3 Fées → Kristalravijn + Golem 4×3=12 → Koning Pad → portail bleu). Niveaux recalés sur l'échelle 1-60 (grotte 7-11, Koning Pad niv 11) au lieu de 2-3 ; PV de la directive = valeurs de base niveau 1, multipliées par le niveau.
  - **Directive #4** : en cours dans `sim.js` / client. Saut = Espace (attaque = 1 ou clic gauche, pouvoirs = 2-4, potion = 5, parler = E). Animations procédurales (squash/stretch, teintes, ombres) car les sprites libres n'ont qu'une image.
  - Nouveaux assets CC0 : Roguelike RPG (Kenney), 16x16 Items (patvanmackelberg), gemmes (ETTiNGRiNDER), dragon NES (Chasersgaming), Animal Icons (Ydo4ki), Seasons of Forest animals (crapaud/renard). Aperçu des cartes : `python tools/preview_maps.py`.


---

## 🛡️ DIRECTIVE PRIORITAIRE #5 : Inspiration World of Warcraft Classic (Party Frames, Click-to-Heal & Groupe à 3+) + Déploiement `https://lan.nthill.be/mmo/`

Le propriétaire demande explicitement une **gestion de groupe inspirée de World of Warcraft Classic**, jouable à **au moins 3 joueurs** et hébergée sur **`https://lan.nthill.be/mmo/`** :

1. **Groupe automatique par défaut (WoW Classic Party)** :
   - Tous les joueurs connectés (les 3 membres de la famille ou plus) sont automatiquement réunis dans le même groupe.
2. **Party Frames façon World of Warcraft Classic (à gauche de l'écran dans `public/index.html`)** :
   - En haut à gauche : **Player Frame** (portrait pixel-art, nom, classe, niveau, barre de Vie verte/jaune/rouge, bouclier, barre de Mana/Énergie) et **Target Frame** à sa droite (monstre, boss ou allié ciblé).
   - Juste en dessous à gauche : **Party Frames** des équipiers du groupe avec leur portrait, icône de classe, niveau, barre de PV temps réel, barre d'énergie, buffs actifs et état KO.
3. **Click-to-Target & Click-to-Heal rapide sur les profils du groupe (comme dans WoW Classic)** :
   - **Cliquer sur le profil (*Party Frame*) d'un joueur du groupe** permet à celui qui soigne (Prêtre, Paladin, Druide, etc.) de **cibler ou soigner ce joueur instantanément** !
   - Dans `public/js/sim.js` :
     - Accepter `m.targetPid` dans `handle` -> `case 'act': return P && this.act(P, m.a, m.dx, m.dy, m.targetPid);`
     - Pour les sorts de soin / protection (`healTarget`, `bubble`, `absorb`, `feather`, `heal`), si `targetPid` désigne un joueur du groupe dans la zone, **appliquer le soin / la bulle en priorité sur ce joueur ciblé** !
4. **Points QA critiques identifiés par `tech-qa-architect` & `lead-game-designer` (à intégrer dans `sim.js`, `api.php`, `world.js` et `index.html`)** :
   - **`public/api.php`** : Autoriser les 8 classes (`warrior`, `paladin`, `hunter`, `rogue`, `mage`, `priest`, `warlock`, `druid` + mapping `knight->warrior`, `archer->hunter`) et sauvegarder l'objet complet du héros (`level`, `xp`, `gold`, `bag`, `inv`, `armor`, `talents`, `pet`, `sprite`).
   - **Porte composite des 3 Fées (`porte_fees`)** : Dès que `fee1`, `fee2` et `fee3` sont validées dans `party.flags`, activer automatiquement `party.flags.porte_fees = true` et recalculer `zs.grid = solidGrid(zs.zone, this.party.flags)` ! De plus, faire repousser les `nodes` de la grotte (`redcap`, `flower`, `berry`) au bout de ~12 s pour qu'aucun joueur ne bloque l'énigme si les objets sont répartis dans des sacs différents.
   - **Coopération Multi-Classes sur Koning Pad** : Permettre de bloquer la *Langue Collante* (`boss_stun` 2s + son `metalLatch`) avec n'importe quel protecteur placé sur la trajectoire (Guerrier, Paladin sous Bulle, Druide en Ours, joueur sous Bouclier d'étoiles du Prêtre, ou Familier Loup/Ours/Golem).
   - **Défaite pacifique de Koning Pad (`pad_pacified`)** : À 0 PV, activer `party.flags.pad_pacified = true`, faire apparaître le grand coffre doré (offrant notamment le **Sac de voyage `Reistas` / `bag2`** si le joueur a le petit sac + pièces + équipement), le PNJ `koning_ami`, le fragment `shard1` et le portail bleu.
   - **Déploiement final** : Déployer sur **`https://lan.nthill.be/mmo/`** une fois `api.php`, `sim.js` et `index.html` prêts.


---

## 🎨 DIRECTIVE PRIORITAIRE #6 : Direction Artistique "Drakantos" (Harmonisation des Sprites Pixel Art) & Captures d'Écran

Le propriétaire demande que le jeu **ressemble graphiquement à *Drakantos*** et que tous les sprites pixel-art trouvés sur le web soient **parfaitement harmonisés entre eux**, avec des **screenshots d'aperçu** :

1. **Harmonisation des Spritesheets (`town.png`, `dungeon.png`, `rogue.png`, `items.png`, `gems.png`, `animals.png`, `critters.png`, `dragon.png`)** :
   - Les packs proviennent d'auteurs différents (Kenney sans contour, AnimalIcons, Critters 32px, Dragon NES, etc.).
   - **Créer/appliquer une passe d'harmonisation pixel-art style *Drakantos*** (soit via un script `tools/harmonize_assets.py` sur les PNG/atlas ou au chargement Canvas dans le client) :
     - **Contour sombre unifié (*Drakantos Outline* `#161122`)** autour de tous les sprites d'entités (héros, familiers, PNJ, monstres, boss, objets ramassables) pour qu'aucun sprite ne paraisse "plat" ou détouré différemment d'un autre.
     - **Unification de la résolution pixel (16×16 / 32×32 propre en `pixelated` / `NEAREST`)** et **harmonisation de la palette** (ombres légèrement teintées indigo/prune `#1a1428`, hautes lumières dorées et chaleureuses, verts profonds et riches façon *Drakantos*).
     - **Ombres portées elliptiques au sol** sous chaque personnage, monstre, arbre, maison et élément de décor vertical pour donner le volume 2.5D caractéristique de *Drakantos*.
     - **Éclairage atmosphérique *Drakantos*** : halos lumineux chauds (torches, sorts, puits, lanternes de Pim, nénuphars, cristaux), vignettage doux et particules ambiantes (lucioles dans la forêt, spores bleues/vertes dans la grotte, flammèches au volcan).
2. **Génération de Screenshots d'aperçu** :
   - Générer des captures d'écran haute qualité (du rendu en jeu avec HUD WoW Classic + style *Drakantos*) pour que le propriétaire puisse valider visuellement le rendu.


---

## 🏠🧭 DIRECTIVE PRIORITAIRE #7 : Bâtiments Visitables (Intérieurs + PNJ) + Addon "Questie" (WoW Classic) + Interface 100% en Français

Nouvelles exigences prioritaires du propriétaire à intégrer dans `tools/build_world.py`, `public/js/hud.js` et `public/js/game.js` :

1. **Pouvoir entrer et sortir des bâtiments qu'on rencontre (avec PNJ et mobilier à l'intérieur)** :
   - Chaque bâtiment du village (et des zones) doit avoir une **porte fonctionnelle (`exits`)** permettant d'entrer à l'intérieur et d'en ressortir devant la porte :
     - **La Mairie / Maison du Conseil** (intérieur avec tapis, bibliothèque, table et PNJ ex. Maire Augustin / Conseiller).
     - **L'Auberge / Taverne du Village** (intérieur chaleureux avec tables, tonneaux, lits, foyer qui soigne, et **le Tavernier** qui propose la *Gomme Magique* gratuite pour réinitialiser les Étoiles d'Or + une quête/rumeur).
     - **L'Échoppe / Forge de Barnabé** (intérieur avec enclume, coffres, comptoir et **Barnabé** ou son apprenti).
     - **La Chaumière des Villageois** (intérieur avec lits, table, coffre secret et PNJ habitant).
   - Tu peux regrouper ces intérieurs dans une zone dédiée `interiors` (avec plusieurs pièces séparées par du vide `X`, chacune ayant son `exit` de retour vers la porte correspondante du village) ou des zones `inn`, `hall`, `shop`, `cottage` dans `tools/build_world.py` !

2. **Système de Quêtes "Questie" (comme l'addon de World of Warcraft Classic) pour ne jamais perdre de temps** :
   - **Icônes Questie dans le monde ET sur la Minicarte (`#minimap`)** :
     - **`!` doré** sur les PNJ (et sur la minicarte) qui donnent une quête disponible.
     - **`?` doré** sur les PNJ (et sur la minicarte) à qui rendre une quête terminée (`ready`), et **`?` argenté** pour une quête en cours.
     - **Marqueurs d'objectifs Questie (épée / sac / étoile colorée)** sur la minicarte à l'emplacement exact des spawners de monstres à chasser ou des objets à récolter pour toutes les quêtes actives !
     - Si l'objectif d'une quête active se trouve dans une **autre zone** (ou à l'intérieur/extérieur d'un bâtiment), **Questie pointe automatiquement vers la sortie/porte (`exit`) qui mène à la bonne zone** (avec calcul du plus court chemin inter-zones !).
   - **Flèche directionnelle "Questie / TomTom" en temps réel** :
     - Afficher une **flèche dorée directionnelle Questie** (au-dessus/autour du héros ou en haut du HUD avec le nom de l'objectif et la distance en pas, ex. `➔ Chasser Gluant (18 pas)` ou `➔ Parler à Maire Augustin (Entrer dans la Mairie)`) qui guide les enfants et le parent sans aucune perte de temps !
     - Cliquer sur une quête dans le tracker `#quests` à droite la sélectionne comme quête suivie par la flèche Questie.

3. **Interface 100% en Français** :
   - Toute l'interface utilisateur (accueil, création de héros, Party Frames WoW Classic, barre d'action, sac, arbre d'Étoiles d'Or, boutique, tracker Questie, messages système) doit être intégralement **en français** (seules les phrases d'apprentissage des PNJ/énigmes affichent le néerlandais accompagné du français).


---

## 📁 DIRECTIVE PRIORITAIRE #8 : Architecture de Dossiers Modulaire & Extensible (Zones, Donjons, PNJ, Quêtes)

Le propriétaire souhaite une **architecture de dossiers très claire et modulaire** pour pouvoir ajouter facilement par la suite de nouvelles zones, des donjons, des PNJ et des quêtes :

1. **Découpage modulaire des données du monde (`tools/data/` ou `content/`)** :
   - Séparer proprement les données pour qu'il soit enfantin d'ajouter du contenu sans éditer un fichier monolithique de 1000 lignes :
     - `tools/content.py` (ou `content/classes.py`) : Classes, familiers, transformations et arbres d'Étoiles d'Or.
     - `tools/quests_npcs.py` (ou `content/npcs_quests.py`) : PNJ, énigmes bilingues FR/NL, quêtes, objets et boutique.
     - `tools/zones/` (ou fonctions modulaires bien isolées par zone/donjon + `interiors` pour les intérieurs de bâtiments).
     - `tools/build_world.py` : Assemble automatiquement tous les modules et génère `public/shared/world.json` en vérifiant qu'aucun PNJ, coffre ou portail n'est sur une case bloquée.
2. **Nettoyage du dépôt & `README.md` clair** :
   - Supprimer les dossiers morts (`server/` abandonné, fichiers temporaires inutiles) pour garder une arborescence limpide :
     - `public/` (`index.html`, `api.php`, `css/`, `js/`, `assets/`, `shared/world.json`)
     - `tools/` (`build_world.py`, `content.py`, `harmonize_art.py`, `preview_maps.py`, etc.)
   - Rédiger un **`README.md` en français** expliquant pas à pas comment ajouter en 2 minutes :
     1. Une nouvelle **Zone** ou un nouveau **Donjon** (ou un intérieur de bâtiment),
     2. Un nouveau **PNJ** (avec dialogue ou énigme FR/NL),
     3. Une nouvelle **Quête** (automatiquement prise en charge par le système **Questie** !),
     4. Un nouveau **Monstre / Boss**.


---

## 🛡️🎵 DIRECTIVE PRIORITAIRE #9 : Zone de Départ "Safe" d'Initiation (façon WoW Classic) & Musique d'Ambiance Libre de Droits par Zone

Le propriétaire demande deux ajouts essentiels pour l'immersion dès la première seconde de jeu :

1. **Zone de Départ "Safe" pour apprendre à jouer (comme *Comté-du-Nord / Northshire* ou *Sombrevallon* dans WoW Classic)** :
   - Au démarrage, les joueurs apparaissent dans une **zone de départ 100% sécurisée (`safe: True`)** où aucun monstre n'attaque jamais en premier :
     - Placer juste à côté du point de spawn un **Maître Instructeur** (avec `!` doré Questie) et des **Mannequins d'entraînement** (`dummy`, PV qui remontent ou réapparaissent vite, 0 dégât) + les petits mulots pacifiques (`disp: "neutral"`) dans le potager clôturé.
     - Une toute première quête d'entraînement très simple permet aux enfants (5 et 8 ans) d'apprendre en douceur : se déplacer, sauter avec `Espace`, frapper un mannequin d'entraînement, utiliser un pouvoir et parler au Maire.

2. **Fond Musical Libre de Droits par Zone (Ambiance adaptée à chaque carte)** :
   - Chaque zone du monde (`village` / zone de départ paisible, `interiors` / taverne chaleureuse, `forest` / forêt féerique, `cave` / grotte mystérieuse aux cristaux, `rive` / rivière sauvage, `volcano` / volcan épique + combat de Boss) doit avoir **sa propre musique d'ambiance libre de droits (CC0)** !
   - Dans `public/js/audio.js` (et via des pistes `.ogg`/`.wav` CC0 dans `public/assets/music/` ou un synthétiseur musical WebAudio RPG riche multi-pistes par thème `village`, `inn`, `forest`, `cave`, `rive`, `volcano`, `boss`), lancer automatiquement la musique de la zone courante (`playMusic(zone.music)`) avec transition douce à chaque changement de zone, et permettre de la couper/activer avec le bouton Audio du HUD.


---

## ⚔️🌍 DIRECTIVE PRIORITAIRE #10 : Musique de Combat Dynamique/Épique & Biomes Iconiques façon WoW Classic (Duskwood, Marche de l'Ouest / Texas, Marais, Jungle, Neige)

Le propriétaire demande deux enrichissements majeurs d'ambiance et de variété du monde :

1. **Musique de Combat Dynamique & Épique (`public/js/audio.js` + `game.js`)** :
   - Dès que le joueur (ou son groupe proche) est **en combat** (un monstre a l'aggro, le joueur attaque ou subit un coup, ou un Boss est engagé), la musique bascule dynamiquement vers une **musique de combat rythmée, rapide et épique** (et un thème **Boss épique** encore plus intense face à *Koning Pad* ou *Grigri*) !
   - Dès que le combat est terminé (aucun monstre agressif ni coup depuis ~4 secondes), la musique revient en fondu vers le thème d'ambiance de la zone courante.

2. **Chaque zone doit avoir une ambiance visuelle et musicale unique inspirée de WoW Classic** :
   Intégrer dans le monde (`tools/build_world.py` / modules de zones + palettes de tuiles et effets météo dans `game.js` + thèmes musicaux dans `audio.js`) ces ambiances iconiques :
   - **Village de Fleur-des-Bois / Comté-du-Nord (`village`, Safe Zone niv. 1–4)** : Verdoyant, lumineux, avec cour d'entraînement (Mannequins + Instructeur) et **intérieurs de bâtiments visitables** (`interiors` : Mairie, Auberge/Taverne, Forge de Barnabé, Chaumières).
   - **Forêt Sombre — Bois de la Pénombre (`duskwood` / `forest`, façon *Duskwood*)** : Forêt crépusculaire brumeuse aux teintes indigo/violacées sombres (`dark` / brume), lanternes le long du chemin, loups, chauves-souris et araignées. Musique mystérieuse et grave.
   - **Marche de l'Ouest (`westfall`, ambiance *Westfall / Texas*)** : Terre sèche ocre/dorée, champs de blé, clôtures, cactus/rochers désertiques, ferme abandonnée visitable et golems des moissons / bandits. Musique façon guitare acoustique / western *Texas*.
   - **Marais Brumeux (`swamp`, façon *Marais des Chagrins / Tourbière*)** : Eaux verdâtres, pontons de bois, roseaux, bulles de marais, slimes et crapauds. Musique mystique et aquatique.
   - **Jungle d'Émeraude (`jungle`, façon *Vallée de Strangleronce*)** : Végétation tropicale très dense, fleurs géantes, ruines anciennes et félins/panthères. Musique percussions tribales et flûte.
   - **Pics Enneigés (`snow`, façon *Dun Morogh / Berceau-de-l'Hiver*)** : Sol blanc enneigé, sapins givrés, **flocons de neige qui tombent à l'écran (`snow: True`)**, loups des neiges et golems de glace. Musique cristalline et féerique.
   - **Donjon 1 : La Grotte aux Champignons Lumineux (`cave`)** : Caverne bioluminescente de *Koning Pad*.
   - **Volcan Fumant / Mont Rochenoire (`volcano`)** : Rivières de lave, cendres (`smoke: True`) et château de *Grigri*.


---

## 🗺️ DIRECTIVE PRIORITAIRE #11 : Carte du Monde Complète et Cohérente du Niveau 1 au Niveau 60 (Façon WoW Classic)

Le propriétaire exige que le jeu soit **complet au niveau de la carte**, avec un **ensemble de zones cohérentes permettant de level-up du Niveau 1 au Niveau 60** :

### Progression complète des zones (Niveaux 1 à 60) à intégrer dans `tools/` et `public/shared/world.json` :
1. **Niv. 1–6 : Fleur-des-Bois / Comté-du-Nord (`village`, Zone de Départ "Safe")**
   - Cour d'entraînement sécurisée avec **Mannequins d'entraînement (`dummy`, niv. 1, 0 dégât)** + **Maître Instructeur** (quête d'initiation) + Mulots gourmands (niv. 1–4, neutres).
   - **Bâtiments visitables (`interiors`)** : Portes (`exits`) sur la Mairie, l'Auberge/Taverne (Tavernier + Gomme Magique), l'Échoppe/Forge de Barnabé et les Chaumières pour entrer et sortir librement avec PNJ à l'intérieur !
2. **Niv. 6–12 : Forêt des Lucioles (`forest`)**
   - Clairières enchantées, ruisseaux, Gluants (niv. 6–9), Renardeaux & Loups (niv. 9–12), Golem du Pont (NL/FR) et Esprit de la Forêt.
3. **Niv. 10–16 (Donjon 1) : La Grotte aux Champignons Lumineux (`cave`)**
   - Donjon linéaire en 6 étapes : Pim le Lutin -> 4 Slimes Bleus + 2 Chauves-souris dorées -> Énigme des 3 Fées (5 ans) -> 3 Champignons Sauteurs + Énigme du Golem `4×3=12` (8 ans) -> **Boss : Koning Pad** -> **1er Fragment du Cristal** + Sac *Reistas*.
4. **Niv. 15–24 : La Marche de l'Ouest (`westfall` — Ambiance *Westfall / Texas*)**
   - Terres ocres et champs de blé dorés, clôtures, ferme visitable, Sangliers des blés (niv. 15–18), Golems des moissons (niv. 18–21), Coyotes / Bandits (niv. 21–24), quêtes du Shérif.
5. **Niv. 24–33 : Le Bois de la Pénombre (`duskwood` — Ambiance *Duskwood / Forêt Sombre*)**
   - Forêt crépusculaire sombre et brumeuse (`dark: True`), lanternes le long du chemin, Araignées nocturnes (niv. 24–27), Loups d'ombre (niv. 27–30), Fantômes (niv. 30–33) & Reine Araignée (Élite niv. 33), quêtes du Veilleur de Nuit.
6. **Niv. 33–42 : Le Marais des Brumes (`swamp` — Ambiance *Marais des Chagrins*)**
   - Eaux marécageuses, pontons de bois, roseaux, Gluants violets des tourbières (niv. 33–36), Crapauds géants (niv. 36–39), Serpents/Hydres des marais (niv. 39–42), quêtes de Paul le Pêcheur.
7. **Niv. 42–50 : La Jungle de Strangleronce (`jungle` — Ambiance *Stranglethorn Vale*)**
   - Jungle tropicale luxuriante d'émeraude, ruines anciennes, Panthères bondissantes (niv. 42–45), Aigles dorés (niv. 45–48), Gardiens de pierre du Temple (niv. 48–50) -> **2e Fragment du Cristal** !
8. **Niv. 50–56 : Les Pics Enneigés (`snow` — Ambiance *Dun Morogh / Berceau-de-l'Hiver*)**
   - Montagnes blanches enneigées, sapins givrés, flocons de neige qui tombent (`snow: True`), refuge alpin visitable, Loups des glaces (niv. 50–52), Ours polaires (niv. 52–54), Golems de givre (niv. 54–56), énigme du Col des Glaces.
9. **Niv. 56–60 (Zone Finale & Boss Ultime) : Le Volcan Fumant (`volcano`)**
   - Rivières de lave, fumées (`smoke: True`), Diablotins (niv. 56–58), Fantômes de suie (niv. 58–60) et au sommet (**Niveau 60**) : **Grigri le Dragon d'Ombre** -> **3e Fragment du Cristal** !


---

## 🚨🎨📖 DIRECTIVE PRIORITAIRE #12 : Refonte Typographique & Graphique ("Drakantos" propre, fini le vert/orange fluo et la police pixel illisible) + Scénario Général avec 1 Faction Ennemie par Zone (Niv. 1–60)

Retour direct et prioritaire du propriétaire après test visuel :
> **1. "La typo pixel est illisible, revois les graphismes ce n'est pas beau"**
> **2. "Revois le scénario général pour proposer une faction ennemie par zone, contre laquelle le groupe de joueurs doit lutter. Explique bien pourquoi dans le scénario il faut lutter contre eux : les enfants doivent comprendre."**

### A. Correction immédiate de la Typographie (Zéro police pixel illisible !)
1. **Dans `public/index.html` et `public/css/style.css`** :
   - **SUPPRIMER `Press Start 2P`, `Pixelify Sans` et `-webkit-font-smoothing: none` !** Ces polices sont illisibles (surtout avec les accents français et pour des enfants de 5 et 8 ans).
   - Charger depuis Google Fonts : **`Fredoka` (400, 600, 700)**, **`Nunito` (600, 700, 800)** et **`Cinzel` (700, 800)** :
     - `--pixel: 'Fredoka', 'Nunito', 'Segoe UI', system-ui, sans-serif;` (police ronde, chaleureuse, ultra lisible avec lissage `antialiased` normal !)
     - `--title: 'Cinzel', 'Fredoka', serif;` (beaux titres héroïques façon *World of Warcraft Classic* / *Drakantos*, sans crénelage pixel).
2. **Dans `public/js/game.js`** :
   - Remplacer toutes les polices `'Pixelify Sans'` des textes Phaser (`this.add.text`) par `'Fredoka, Nunito, "Segoe UI", sans-serif'` avec `resolution: 2`, un contour propre (`stroke: '#120d1d', strokeThickness: 4`) et une taille lisible.

### B. Refonte Graphique des Décors & Sprites (`tools/harmonize_art.py` + `public/js/game.js`)
Pourquoi les graphismes actuels ne sont pas beaux :
1. **Les tuiles de sol de `town.png` et `dungeon.png` sont des aplats fluos criards** (vert pomme fluo `#8cd616` pour l'herbe, orange fluo `#f5a04b` pour les routes, beige terne pour la grotte) !
2. **Dans `tools/harmonize_art.py`**, transformer la palette des tuiles de base (`town.png`, `dungeon.png`, `rogue.png`) vers une **vraie direction artistique *Drakantos* riche, profonde et nuancée** :
   - **Herbe (`town.png`)** : Remplacer les verts fluos criards (R<160, G>180, B<100) par un **vert forêt émeraude profond et doux façon Drakantos** (`#2e5c38` / `#396d44` avec de subtiles nuances).
   - **Chemins / Routes (`town.png` tuile 25 et chemins)** : Remplacer l'orange fluo criard par une **terre battue / pierre chaude ambrée Drakantos** (`#785a3c` / `#8c6b4a`).
   - **Sols de donjon/grotte (`dungeon.png` tuiles 48, 49)** : Remplacer le beige sable par une **pierre ardoise caverneuse profonde** (`#2b253d` / `#352e4a`).
   - **Contours `#161122` sur les personnages et monstres de `dungeon.png`** : Appliquer `outline()` sur les lignes de personnages/monstres de `dungeon.png` (`y >= 7 * 16`, tuiles 84 à 131) qui n'avaient aucun contour !
3. **Dans `public/js/game.js` (Ambiance visuelle riche par Biome)** :
   - Donner à chaque zone sa **propre teinte de sol / atmosphère harmonieuse** (Fleur-des-Bois vert émeraude doré, Marche de l'Ouest blé doré & terre ocre, Duskwood indigo crépusculaire avec brume et halos de lanternes, Marais vert-de-gris brumeux, Jungle émeraude intense, Pics Enneigés blanc azuré avec flocons qui tombent, Grotte ardoise bioluminescente, Volcan basalte sombre et lueurs de lave).
   - Ajouter des **ombres portées douces** sous les arbres, maisons et entités pour donner du relief 2.5D.

### C. Nouveau Scénario Général & 1 Faction Ennemie claire par Zone (Niv. 1 à 60)
Les enfants doivent comprendre **immédiatement** contre quelle bande de méchants rigolos ils luttent dans chaque zone et **pourquoi** !
Afficher le nom de la **Faction ennemie de la zone** sur la bannière d'entrée de zone, dans le suivi de quêtes et dans les dialogues des PNJ :

- **Scénario Général** : *Grigri le Dragon d'Ombre* trouvait que le **Grand Cristal de Lumière** brillait trop fort et l'empêchait de faire sa sieste ! Il l'a brisé en **3 Fragments** et a laissé **9 Bandes de Farceurs** semer la pagaille dans les régions du Royaume :
  1. **Fleur-des-Bois (Niv. 1–6, Zone Safe + Bâtiments visitables) — Faction : *Le Gang des Mulots Chapardeurs***
     - *Pourquoi les combattre ?* Ils profitent de l'ombre pour voler toutes les carottes et les pommes de Mamie Rose avant le grand goûter du village ! (D'abord entraînement sur les Mannequins avec l'Instructeur, puis sauvetage du potager).
  2. **Forêt des Lucioles (Niv. 6–12) — Faction : *La Bande des Gluants Gobe-Lumières***
     - *Pourquoi les combattre ?* Ces gluants collants enferment les lucioles de la forêt pour éteindre les chemins et ont volé les pommes d'or de l'Esprit de la Forêt !
  3. **Donjon 1 : La Grotte aux Champignons Lumineux (Niv. 10–16) — Faction : *La Cour du Roi Crapaud Glouton (Koning Pad)***
     - *Pourquoi les combattre ?* **Koning Pad** a pris le **1er Fragment du Cristal** pour un gros bonbon brillant ! Ses Slimes Bleus et Champignons Sauteurs bouchent la rivière d'eau pure du village.
  4. **La Marche de l'Ouest / Texas (Niv. 15–24) — Faction : *La Confrérie du Foulard Rouge (Bandits & Épouvantails Mécaniques, façon Defias)***
     - *Pourquoi les combattre ?* Ces bandits cow-boys ont réveillé des Épouvantails Mécaniques qui volent tout le blé doré des fermiers pour se faire une montagne géante de crêpes !
  5. **Le Bois de la Pénombre / Duskwood (Niv. 24–33) — Faction : *Le Clan des Tisse-Nuit (Araignées & Fantômes Farceurs)***
     - *Pourquoi les combattre ?* Ils éteignent toutes les lanternes de la route avec leurs toiles géantes et font des « Bouh ! » aux voyageurs pour les empêcher de passer !
  6. **Le Marais des Brumes (Niv. 33–42) — Faction : *La Tribu des Bourbeux (Crapauds-Sorciers & Vases Violettes)***
     - *Pourquoi les combattre ?* Ils jettent de la boue collante dans l'étang de Paul le Pêcheur, ce qui empêche les poissons de nager et les animaux de boire !
  7. **La Jungle de Strangleronce (Niv. 42–50) — Faction : *Les Pirates de la Voile Noire & Gardiens de l'Idole***
     - *Pourquoi les combattre ?* Les Pirates ont caché le **2e Fragment du Cristal** tout en haut du Temple Antique pour faire marcher leur machine à tempêtes et capturer les animaux de la jungle !
  8. **Les Pics Enneigés / Dun Morogh (Niv. 50–56) — Faction : *La Horde du Yéti Givré & Golems d'Avalanche***
     - *Pourquoi les combattre ?* Ils lancent d'énormes boules de neige pour bloquer le Col des Montagnes et geler le chocolat chaud des explorateurs !
  9. **Le Volcan Fumant / Mont Rochenoire (Niv. 56–60) — Faction : *La Légion de Suie de Grigri le Dragon***
     - *Pourquoi les combattre ?* Les Diablotins de Suie soufflent de gros nuages noirs dans le ciel pour cacher le soleil pendant que **Grigri (Niv. 60)** dort sur le **3e Fragment du Cristal** ! En le chatouillant, il se réveille en riant, rend le Cristal et devient l'ami des enfants !


---

## 🏃‍♂️🌑🗺️ DIRECTIVE PRIORITAIRE #13 : Animation Tête / Bras / Jambes des Personnages + Zone d'Ombre Autour du Joueur (Fog of War Toutes Zones) + Zones Beaucoup Plus Grandes

Trois exigences prioritaires du propriétaire à intégrer immédiatement dans `tools/zones.py` / `build_world.py`, `tools/harmonize_art.py` et `public/js/game.js` :

1. **Les jambes, les bras et la tête des personnages doivent bouger (Fini les sprites statiques !)** :
   - Les héros, les PNJ et les monstres humanoïdes/quadrupèdes ne doivent **plus jamais** être une simple icône figée qui glisse !
   - **Implémentation concrète (au choix ou combinée dans `harmonize_art.py` / `game.js`)** :
     - **Découpage articulé en 4 sous-sprites Phaser (ou pré-génération de frames d'animation pixel-art par découpage de régions)** :
       - Séparer (ou générer à la volée dans des textures de frames `frame_idle_0..1`, `frame_walk_0..3`, `frame_atk_0..1`) chaque sprite de personnage (`16×16`) en **4 parties articulées** :
         1. **Tête (`y = 0..6`)** : oscille verticalement de `±1 px` à la respiration et rebondit pendant la marche / regarde vers la direction de visée.
         2. **Bras gauche (`x = 0..4, y = 6..12`) & Bras droit + Arme (`x = 11..15, y = 6..12`)** : balancent d'avant en arrière (`±1–2 px` vertical/horizontal) en opposition avec les jambes pendant la marche, et s'élancent franchement en avant lors d'une attaque ou d'un sort !
         3. **Jambe gauche (`x = 3..7, y = 12..15`) & Jambe droite (`x = 8..12, y = 12..15`)** : montent et avancent alternativement (`walk cycle` à 4 frames : jambe gauche levée + bras droit levé → neutre → jambe droite levée + bras gauche levé → neutre) dès que le personnage se déplace !
       - Appliquer un contour sombre `#161122` propre sur chaque frame générée pour que le mouvement des jambes, des bras et de la tête soit net, vivant et lisible façon *Drakantos* !

2. **Zone d'ombre permanente autour du personnage joueur (Fog of War / Champ de vision sur TOUTES les zones)** :
   - On ne doit **jamais** voir l'entièreté de la carte clairement jusqu'aux bords de l'écran :
   - Dans `public/js/game.js`, activer le calque d'ombre (`dark` / Fog of War par `RenderTexture`) **dans TOUTES les zones du jeu** (pas seulement dans les grottes) :
     - Un **halo de vision lumineux et progressif** entoure le héros joueur (et ses coéquipiers proches du groupe), éclairant pleinement un rayon d'environ `170–220 px` autour de lui, puis s'assombrissant progressivement vers une **ombre dense (`alpha: 0.88` à `0.95`)** au-delà du champ de vision !
     - Les torches, feux de camp, lanternes, fées et cristaux percent légèrement l'ombre proche, renforçant l'atmosphère *Drakantos*.

3. **Les zones doivent être BEAUCOUP plus grandes** :
   - Fini les petites cartes de `40×28` ou `50×36` tuiles : chaque grande zone extérieure (`village`, `forest`, `westfall`, `duskwood`, `swamp`, `jungle`, `snow`, `volcano`) doit faire au moins **`96×72` à `120×84` tuiles** (soit **4× à 6× plus vaste** en surface !) avec de vrais chemins sinueux, plusieurs sous-zones (avant-postes alliés, hameaux avec bâtiments visitables, camps et repaires de la faction ennemie de la zone, ponts, rivières, clairières secrètes) !


---

## 🏰📐 DIRECTIVE PRIORITAIRE #14 (CRITIQUE) : Vue Isométrique & Graphismes `Kenney Retro Fantasy Kit` (`_dl/kenney_retro-fantasy-kit/`)

Le propriétaire demande explicitement :
> **"Graphiquement, utilise https://kenney.nl/assets/retro-fantasy-kit = je veux cette vue isométrique et ce type de graphisme"**

L'équipe de supervision a **déjà téléchargé et extrait** le pack officiel dans **`C:\Users\Nicolas\heros-du-royaume\_dl\kenney_retro-fantasy-kit\`** :
- **`_dl/kenney_retro-fantasy-kit/Previews/*.png`** : **105 sprites isométriques 64×64 px** (`floor-flat.png`, `floor.png`, `wood-floor.png`, `water.png`, `wall.png`, `wall-door.png`, `wall-window.png`, `wall-pane-wood.png`, `wall-pane-wood-door.png`, `wall-fortified.png`, `wall-fortified-gate.png`, `tower.png`, `tower-top.png`, `battlement.png`, `roof.png`, `roof-high-side.png`, `tree-large.png`, `tree-shrub.png`, `barrels.png`, `detail-crate.png`, `fence-wood.png`, `fence.png`, `stairs-stone.png`, `stairs-wood.png`, `column.png`, `dock-side.png`, etc.).
- **`_dl/kenney_retro-fantasy-kit/Models/OBJ format/` & `GLB format/` + `Textures/*.png`** (`cobblestone.png`, `cobblestoneAlternative.png`, `cobblestonePainted.png`, `planks.png`, `roof.png`, `tree.png`, `water.png`, `fence.png`, `barrel.png`, `details.png`).

### Implémentation obligatoire de la Vue Isométrique *Kenney Retro Fantasy Kit* :
1. **Atlas Isométrique (`public/assets/iso.png` généré par `tools/harmonize_art.py`)** :
   - Assembler les sprites 64×64 de `_dl/kenney_retro-fantasy-kit/Previews/*.png` (et créer des variantes teintées de `floor-flat.png` / `floor.png` / `tree-large.png` / `tree-shrub.png` pour chaque biome : herbe verdoyante, pavés de route, blé/ocre *Westfall*, ardoise sombre *Duskwood*, eau/vase *Marais*, émeraude *Jungle*, neige blanche *Pics Enneigés*, caverne *Grotte*, basalte/lave *Volcan*).
   - Pour les bâtiments (`house_red`, `house_grey`, Mairie, Auberge, Forge, Fortifications), empiler en hauteur les vrais éléments du *Retro Fantasy Kit* (`wall-pane-wood.png` / `wall-fortified.png` + `wall-pane-wood-door.png` + `roof.png` / `roof-high-side.png` + `tower.png` / `battlement.png`), exactement comme sur `_dl/kenney_retro-fantasy-kit/Sample.png` !
2. **Projection Isométrique dans `public/js/game.js`** :
   - Conserver les coordonnées logiques `(x, y)` dans `sim.js` (aucune casse côté serveur/collisions !) et projeter tout l'affichage dans `game.js` en **vraie vue isométrique 2:1** :
     - Dans un sprite 64×64 de `Previews/*.png`, le losange d'une case au sol (`floor-flat.png`) fait environ `48 px` de large par `24 px` de haut (`ISO_W = 48, ISO_H = 24`, demi-axes `HX = 24, HY = 12`).
     - Conversion Monde `(wx, wy)` (en pixels logiques où `TILE = 16`) ↔ Écran Isométrique `(ix, iy)` :
       $$\text{tx} = \frac{wx}{16}, \quad \text{ty} = \frac{wy}{16}$$
       $$ix = (\text{tx} - \text{ty}) \cdot 24, \quad iy = (\text{tx} + \text{ty}) \cdot 12$$
     - Conversion inverse Clic Souris `(ix, iy)` → Monde `(wx, wy)` (pour viser, se déplacer et cliquer sur les PNJ/monstres !) :
       $$\text{tx} = \frac{ix / 24 + iy / 12}{2}, \quad \text{ty} = \frac{iy / 12 - ix / 24}{2}$$
     - **Tri de profondeur isométrique (`setDepth`)** : `depth = (tx + ty) * 10` pour que les personnages passent naturellement devant et derrière les murs, tours, arbres (`tree-large.png`) et maisons isométriques !
     - **Contrôles clavier intuitifs en vue isométrique** : quand le joueur appuie sur Haut/Bas/Gauche/Droite (ZQSD / Flèches), convertir le vecteur écran `(sx, sy)` en direction monde `(dx, dy)` pour qu'appuyer sur "Droite" déplace bien le personnage vers la droite de l'écran isométrique !
3. **Personnages animés (Tête / Bras / Jambes qui bougent) + Halo d'ombre (Fog of War) autour du joueur** :
   - Sur ce décor isométrique *Kenney Retro Fantasy Kit*, afficher les personnages articulés (tête, bras, jambes qui bougent en marchant) et le **halo de vision entouré d'ombre** autour du joueur !

- **2026-10-24 — Claude Code : étapes 2 et 3 déployées sur https://lan.nthill.be/mmo/ (lien ajouté sur lan.nthill.be).**
  - Fait : 8 classes jouables (familiers, formes du druide, mouton) ; talents « Étoiles d'Or » dès le niv 5 (arbitrage propriétaire : max 60) ; Donjon 1 complet (Pim, 3 fées, golem 4×3, Koning Pad 3 phases + langue blocable + nénuphars + défaite pacifique + portail) ; FSM des 4 monstres ; saut (Espace) ; cadres de groupe WoW + clic pour cibler/soigner ; Questie (! / ? sur PNJ et mini-carte, marqueurs, flèche + distance, BFS inter-zones et portes) ; zone de départ sûre (mannequins + Maître d'armes, quêtes d'initiation `hit` puis `talk`) ; intérieurs visitables (Mairie, Chaumière, Auberge, Forge, Ferme) ; carte 1→60 (village, forêt, grotte, Marche de l'Ouest, Bois de la Pénombre, Marais, Jungle, Pics enneigés, Volcan) avec faction expliquée par zone ; zones extérieures ×2 (88×60 à 128×88) ; vue isométrique (Kenney Retro Fantasy Kit + dalles de biome générées) ; membres articulés (repos / marche / attaque) ; brouillard de vision partout ; ambiance de couleur + météo par biome ; musique générée par biome + combat + boss ; polices Fredoka / Nunito / Cinzel ; palette sans vert/orange fluo ; outils modulaires (`mapkit`, `zones`, `story`, `bestiary`, `content`) + `README.md` ; dossier `server/` supprimé.
  - Pistes pour la suite : gardes PNJ qui combattent, quelques quêtes de plus par zone haute, arbres isométriques plus imposants, sons dédiés aux nouveaux monstres.

- **2026-11-14 — Améliorations majeures : Cycle Jour/Nuit, Météo Dynamique, Personnalisation Avancée et Grande Carte du Monde (M)** :
  1. **Cycle Jour/Nuit & Météo Dynamique** :
     - Horloge de monde avec cycle continu de 24h (Aube dorée 05h-08h, Plein Jour 08h-18h, Crépuscule pourpre/ambre 18h-21h, Nuit indigo 21h-05h).
     - Grading de couleur dynamique Phaser (`addColorMatrix`) interpolant teinte, saturation et luminosité en temps réel.
     - Système météo dynamique vivant (pluie battante, orages avec flashs d'éclairs et grondement de tonnerre WebAudio, bourrasques de vent et feuilles volantes, neige/blizzard, lucioles nocturnes).
     - Éclairage nocturne renforcé : lanternes et torches (`lights`) avec vacillement chaleureux (`flicker`), halo étendu et lanterne de voyageur pour les héros.
     - Widget d'horloge et météo (`#weather-clock`) dans le HUD affichant l'icône, l'heure et l'état météo.
  2. **Personnalisation Avancée des Héros** :
     - Nouvel atelier de création dans `lobby.js` :
       - Choix de la carnation de peau (6 teintes).
       - Choix de la coupe de cheveux (court, long, bouclé, crête, nattes, chauve) et de la couleur (7 teintes vives).
       - Teinture de la tenue / armure (7 coloris).
       - Accessoires de départ (chapeau de sorcier, couronne royale, bandeau ninja/pirate, lunettes d'explorateur, ou naturel).
       - Choix du prénom du familier avec dé à prénoms rigolos (`PET_NAMES`).
     - Rendu pixel-art multicouche dans `sprites.js` et prévisualisation instantanée en grand (96px).
     - Intégration dans `animKey` (`game.js`) pour animer les membres articulés (tête, bras, jambes, marche, respiration, combat) avec l'apparence personnalisée.
     - Persistance complète dans `api.php` via le JSON de sauvegarde `data`.
  3. **Plus Grande Carte & Carte du Monde Interactive (Touche M)** :
     - Ajout de la nouvelle zone côtière maritime **Port-aux-Mouettes (`cove`)** (112×80, niv 20-28) reliée au sud de la Marche de l'Ouest, avec plage de sable, pontons en bois, mouettes, crabes pinceurs, matelots farceurs et coffres enfouis.
     - Grande Carte du Monde interactive (`openWorldMap`) accessible avec la touche `M` ou le bouton 🗺️ dans la barre de menu HUD :
       - Affiche les 10 régions du Royaume reliées par les sentiers, avec niveaux conseillés et factions ennemies.
       - Position en direct du joueur et des membres du groupe.
       - Objectifs de quêtes actives signalés par des éclairs d'or.
       - Bascule vers la « Vue Régionale » plein écran pour explorer en détail la zone courante.
