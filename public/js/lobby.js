// Écran d'accueil : choisir son héros ou en créer un (sprite, classe, personnalisation, familier, nom).
import { api } from './net.js';
import { spriteCanvas, el } from './sprites.js';
import { speak } from './audio.js';

const NAMES = ['Léo', 'Lina', 'Hugo', 'Mila', 'Noé', 'Zoé', 'Arthur', 'Jade', 'Max', 'Rose', 'Tom', 'Alice', 'Sacha', 'Lou', 'Gaspard', 'Iris'];
const TITLES = ['Sire', 'Dame', 'Petit', 'Grand', 'Super', 'Brave'];
const PET_NAMES = ['Flocon', 'Barnabé', 'Caramel', 'Croquette', 'Gribouille', 'Bambou', 'Pistache', 'Plume', 'Biscuit', 'Châtaigne', 'Mallow', 'Pikachu'];

const SKIN_TONES = [
  { name: 'Clair', val: '#fcd0a1' },
  { name: 'Pêche', val: '#f7b889' },
  { name: 'Doré', val: '#d49861' },
  { name: 'Mat', val: '#a46838' },
  { name: 'Ébène', val: '#5c3818' },
  { name: 'Elfique', val: '#e2e8f0' },
];

const HAIR_STYLES = [
  { id: 'short', name: 'Court' },
  { id: 'long', name: 'Long' },
  { id: 'curly', name: 'Bouclé' },
  { id: 'mohawk', name: 'Crête' },
  { id: 'braids', name: 'Nattes' },
  { id: 'bald', name: 'Chauve' },
];

const HAIR_COLORS = [
  { name: 'Brun', val: '#4a2c11' },
  { name: 'Blond', val: '#facc15' },
  { name: 'Roux', val: '#ea580c' },
  { name: 'Noir', val: '#1e1b2e' },
  { name: 'Argent', val: '#cbd5e1' },
  { name: 'Bleu', val: '#0284c7' },
  { name: 'Rose', val: '#ec4899' },
];

const CLOTH_COLORS = [
  { name: 'Bleu roi', val: '#2563eb' },
  { name: 'Rouge', val: '#dc2626' },
  { name: 'Vert forêt', val: '#16a34a' },
  { name: 'Pourpre', val: '#9333ea' },
  { name: 'Or', val: '#eab308' },
  { name: 'Nuit', val: '#1e293b' },
  { name: 'Blanc', val: '#f8fafc' },
];

const ACCESSORIES = [
  { id: 'none', name: 'Aucun' },
  { id: 'bandana', name: 'Bandeau' },
  { id: 'crown', name: 'Couronne' },
  { id: 'wizard', name: 'Chapeau Sorcier' },
  { id: 'goggles', name: 'Lunettes' },
];

export async function showLobby(world, onPlay) {
  const root = document.getElementById('lobby');
  root.hidden = false;
  let data = { heroes: [], online: [] };
  let party = null;
  try { [data, party] = await Promise.all([api('heroes'), api('party').then((r) => r.party)]); } catch (e) { console.error(e); }

  const armorTint = (h) => world.shop.armors.find((a) => a.id === h.armor)?.tint || null;
  const state = {
    creating: data.heroes.length === 0,
    sprite: world.heroSprites[0],
    cls: null,
    pet: null,
    name: '',
    custom: {
      skin: '#fcd0a1',
      hair: 'short',
      hairColor: '#4a2c11',
      clothColor: '#2563eb',
      hat: 'none',
      petName: '',
      petTint: null,
    },
  };

  function render() {
    root.innerHTML = '';
    const wrap = el('div', { class: 'lobby' });
    const shards = party?.shards || 0;
    wrap.append(
      el('h1', {}, world.title),
      el('p', { class: 'story' },
        'Grigri, le Dragon d\'Ombre, a volé le Cristal Magique de Fleur-des-Bois et l\'a cassé en 3 morceaux ! ',
        'Formez la Brigade des Héros, explorez la forêt, la grotte et le volcan… et rendez son sourire à Grigri.'),
      el('div', { class: 'crystal-row' },
        ...[0, 1, 2].map((i) => { const c = spriteCanvas(21003, 34); c.style.opacity = i < shards ? 1 : 0.25; return c; }),
        el('span', {}, party?.flags?.victory ? 'Le Cristal brille à nouveau ! Bravo la Brigade !' : `Morceaux du Cristal retrouvés : ${shards} / 3`)),
    );

    wrap.append(el('h2', {}, 'CHOISIS TON HÉROS'));
    const list = el('div', { class: 'heroes' });
    for (const h of data.heroes) {
      const cls = world.classes[world.ancient[h.cls] || h.cls] || world.classes.warrior;
      const busy = data.online.includes(h.id);
      const card = el('div', { class: `hero-card${busy ? ' busy' : ''}`, onclick: () => !busy && onPlay(h) },
        busy ? el('span', { class: 'badge' }, 'en jeu') : null,
        el('button', { class: 'del', title: 'Supprimer', onclick: (ev) => { ev.stopPropagation(); confirmDelete(h); } }, '✕'),
        spriteCanvas(h.sprite, 96, armorTint(h), 'spr', h.custom || null),
        el('div', { class: 'name' }, h.name),
        el('div', { class: 'meta', style: { color: cls.color } }, `${cls.name} · niveau ${h.level || 1}`),
        el('div', { class: 'meta' }, `${h.gold || 0} pièces`),
      );
      list.append(card);
    }
    list.append(el('div', { class: 'hero-card new', onclick: () => { state.creating = true; render(); root.querySelector('.create')?.scrollIntoView({ behavior: 'smooth' }); } }, '＋ Nouveau héros'));
    wrap.append(list);

    if (state.creating) wrap.append(createPanel());

    wrap.append(el('h2', {}, 'COMMENT JOUER'), el('div', { class: 'controls' },
      el('div', {}, el('span', { class: 'key' }, 'Z Q S D'), ' ou ', el('span', { class: 'key' }, '← ↑ → ↓'), ' se déplacer'),
      el('div', {}, el('span', { class: 'key' }, 'Espace'), ' sauter (pour éviter les ondes de choc !)'),
      el('div', {}, el('span', { class: 'key' }, '1'), ' ou clic gauche : attaquer'),
      el('div', {}, el('span', { class: 'key' }, '2'), el('span', { class: 'key' }, '3'), el('span', { class: 'key' }, '4'), ' pouvoirs'),
      el('div', {}, el('span', { class: 'key' }, '5'), ' boire une potion'),
      el('div', {}, el('span', { class: 'key' }, 'M'), ' Carte du Monde'),
      el('div', {}, el('span', { class: 'key' }, 'B'), ' sac   ', el('span', { class: 'key' }, 'T'), ' Étoiles d\'Or'),
      el('div', {}, el('span', { class: 'key' }, 'Échap'), ' enregistrer et menu principal'),
      el('div', {}, 'Clic sur un ami à gauche : le cibler pour le soigner'),
    ));
    wrap.append(el('p', { class: 'credits' },
      'Graphismes libres (CC0) : Kenney (Tiny Town, Tiny Dungeon, Roguelike RPG), patvanmackelberg (16x16 items), ETTiNGRiNDER (gemmes), ',
      'Chasersgaming (dragon NES), Ydo4ki (Animal Icons), Seasons of Forest (crapaud). Sons : Kenney (CC0). Moteur : Phaser.'));
    if (party && Object.keys(party.quests || {}).length) {
      wrap.append(el('p', {}, el('button', { class: 'btn ghost small', onclick: confirmReset }, 'Recommencer toute l\'aventure')));
    }
    root.append(wrap);
  }

  function createPanel() {
    const p = el('div', { class: 'panel create' });

    // Grand aperçu du héros en direct
    const previewCanvas = spriteCanvas(state.sprite, 96, null, 'spr', state.custom);
    const chosenClass = state.cls ? world.classes[state.cls] : null;
    const previewBox = el('div', { class: 'hero-preview-box' },
      previewCanvas,
      el('div', { class: 'hero-preview-text' },
        el('div', { class: 'hero-preview-title' }, state.name.trim() || 'Ton Héros'),
        el('div', { class: 'hero-preview-sub', style: { color: chosenClass?.color || 'var(--gold)' } }, chosenClass ? `${chosenClass.name} · ${chosenClass.role}` : 'Choisis ton apparence et ta classe ci-dessous !'),
      ),
    );
    p.append(previewBox);

    p.append(el('div', { class: 'step-title' }, '1. SILHOUETTE DE BASE'));
    const grid = el('div', { class: 'pick-grid' });
    for (const code of world.heroSprites) {
      grid.append(el('button', { class: `pick${state.sprite === code ? ' on' : ''}`, onclick: () => { state.sprite = code; render(); } }, spriteCanvas(code, 64)));
    }
    p.append(grid);

    p.append(el('div', { class: 'step-title', style: { marginTop: '18px' } }, '2. PERSONNALISE TON STYLE (Visage, Coiffure & Vêtements)'));
    const customRow = el('div', { class: 'custom-row' });

    // Teint de peau
    const skinBox = el('div', { class: 'custom-box' }, el('div', { class: 'custom-box-title' }, '🎨 Carnation de peau'));
    const skinSwatches = el('div', { class: 'color-swatches' });
    for (const s of SKIN_TONES) {
      skinSwatches.append(el('button', {
        class: `color-swatch${state.custom.skin === s.val ? ' on' : ''}`,
        style: { background: s.val },
        title: s.name,
        onclick: () => { state.custom.skin = s.val; render(); },
      }));
    }
    skinBox.append(skinSwatches);
    customRow.append(skinBox);

    // Coiffure
    const hairBox = el('div', { class: 'custom-box' }, el('div', { class: 'custom-box-title' }, '✂️ Coupe de cheveux'));
    const hairChips = el('div', { class: 'style-chips' });
    for (const h of HAIR_STYLES) {
      hairChips.append(el('button', {
        class: `style-chip${state.custom.hair === h.id ? ' on' : ''}`,
        onclick: () => { state.custom.hair = h.id; render(); },
      }, h.name));
    }
    hairBox.append(hairChips);
    customRow.append(hairBox);

    // Couleur de cheveux
    const hairColorBox = el('div', { class: 'custom-box' }, el('div', { class: 'custom-box-title' }, '💇 Couleur des cheveux'));
    const hairColorSwatches = el('div', { class: 'color-swatches' });
    for (const c of HAIR_COLORS) {
      hairColorSwatches.append(el('button', {
        class: `color-swatch${state.custom.hairColor === c.val ? ' on' : ''}`,
        style: { background: c.val },
        title: c.name,
        onclick: () => { state.custom.hairColor = c.val; render(); },
      }));
    }
    hairColorBox.append(hairColorSwatches);
    customRow.append(hairColorBox);

    // Teinture tenue
    const clothBox = el('div', { class: 'custom-box' }, el('div', { class: 'custom-box-title' }, '👕 Couleur de tenue'));
    const clothSwatches = el('div', { class: 'color-swatches' });
    for (const c of CLOTH_COLORS) {
      clothSwatches.append(el('button', {
        class: `color-swatch${state.custom.clothColor === c.val ? ' on' : ''}`,
        style: { background: c.val },
        title: c.name,
        onclick: () => { state.custom.clothColor = c.val; render(); },
      }));
    }
    clothBox.append(clothSwatches);
    customRow.append(clothBox);

    // Accessoires
    const hatBox = el('div', { class: 'custom-box' }, el('div', { class: 'custom-box-title' }, '👑 Chapeau & Accessoire'));
    const hatChips = el('div', { class: 'style-chips' });
    for (const a of ACCESSORIES) {
      hatChips.append(el('button', {
        class: `style-chip${state.custom.hat === a.id ? ' on' : ''}`,
        onclick: () => { state.custom.hat = a.id; render(); },
      }, a.name));
    }
    hatBox.append(hatChips);
    customRow.append(hatBox);

    p.append(customRow);

    p.append(el('div', { class: 'step-title', style: { marginTop: '18px' } }, '3. CHOISIS TA CLASSE'));
    const cg = el('div', { class: 'classes' });
    for (const [id, c] of Object.entries(world.classes)) {
      cg.append(el('button', {
        class: `class-card${state.cls === id ? ' on' : ''}`, style: { '--c': c.color },
        onclick: () => { state.cls = id; state.pet = world.pets[id]?.[0]?.id || null; speak([{ text: `${c.name}. ${c.role}`, lang: 'fr' }]); render(); },
      }, spriteCanvas(c.icon, 52), el('div', {}, el('b', {}, c.name), el('i', {}, c.nl), el('small', {}, c.role), el('span', { class: 'tag' }, c.tag))));
    }
    p.append(cg);

    if (state.cls && world.pets[state.cls]) {
      p.append(el('div', { class: 'step-title', style: { marginTop: '18px' } }, state.cls === 'hunter' ? '4. CHOISIS ET NOMME TON ANIMAL' : '4. CHOISIS ET NOMME TON COMPAGNON'));
      const pg = el('div', { class: 'pick-grid' });
      for (const pet of world.pets[state.cls]) {
        pg.append(el('button', { class: `pick${state.pet === pet.id ? ' on' : ''}`, onclick: () => { state.pet = pet.id; render(); } },
          spriteCanvas(pet.sprite, 56, pet.tint || null), el('div', { style: { fontSize: '14px' } }, pet.name)));
      }
      p.append(pg);

      // Prénom du familier
      const petNameRow = el('div', { class: 'name-row', style: { marginTop: '10px' } });
      const petInput = el('input', { maxlength: 16, placeholder: 'Prénom du compagnon', value: state.custom.petName || '' });
      petInput.addEventListener('input', () => { state.custom.petName = petInput.value; });
      const petDice = el('button', { class: 'btn ghost small', onclick: () => {
        state.custom.petName = PET_NAMES[Math.random() * PET_NAMES.length | 0];
        petInput.value = state.custom.petName;
      } }, '🐾 Prénom au hasard');
      petNameRow.append(petInput, petDice);
      p.append(petNameRow);
    }

    const stepNum = state.cls && world.pets[state.cls] ? 5 : 4;
    p.append(el('div', { class: 'step-title', style: { marginTop: '18px' } }, `${stepNum}. DONNE-LUI UN NOM`));
    const input = el('input', { maxlength: 16, placeholder: 'Nom du héros', value: state.name });
    input.addEventListener('input', () => { state.name = input.value; });
    const dice = el('button', { class: 'btn ghost small', onclick: () => {
      state.name = `${TITLES[Math.random() * TITLES.length | 0]} ${NAMES[Math.random() * NAMES.length | 0]}`;
      input.value = state.name;
    } }, '🎲 Au hasard');
    const go = el('button', { class: 'btn', onclick: async () => {
      if (!state.cls) { speak([{ text: 'Choisis d\'abord une classe !', lang: 'fr' }]); cg.classList.add('shake'); setTimeout(() => cg.classList.remove('shake'), 400); return; }
      go.disabled = true;
      try {
        const r = await api('hero_new', {
          name: state.name.trim() || `${TITLES[0]} ${NAMES[Math.random() * NAMES.length | 0]}`,
          cls: state.cls,
          sprite: state.sprite,
          pet: state.pet,
          custom: state.custom,
        });
        onPlay(r.hero);
      } catch (e) { go.disabled = false; alertBox('Impossible de créer le héros. Réessaie !'); }
    } }, 'C\'est parti !');
    p.append(el('div', { class: 'name-row' }, spriteCanvas(state.sprite, 64, null, 'spr', state.custom), input, dice, go));
    return p;
  }

  function modal(content) {
    const m = el('div', { class: 'panel', style: { position: 'fixed', left: '50%', top: '50%', transform: 'translate(-50%,-50%)', padding: '18px', zIndex: 50, width: 'min(440px, 92vw)', textAlign: 'center' } }, ...content);
    document.body.append(m);
    return m;
  }

  function alertBox(text) {
    const m = modal([el('p', {}, text), el('button', { class: 'btn small', onclick: () => m.remove() }, 'OK')]);
  }

  function confirmDelete(h) {
    const m = modal([el('p', {}, `Supprimer ${h.name} pour toujours ?`),
      el('div', { class: 'row', style: { justifyContent: 'center' } },
        el('button', { class: 'btn ghost small', onclick: () => m.remove() }, 'Non'),
        el('button', { class: 'btn small', onclick: async () => { m.remove(); await api('hero_del', { id: h.id }); data = await api('heroes'); render(); } }, 'Oui, supprimer'))]);
  }

  function confirmReset() {
    const m = modal([el('p', {}, 'Recommencer l\'aventure ? Les quêtes et les morceaux du Cristal seront remis à zéro (les héros gardent leur niveau).'),
      el('div', { class: 'row', style: { justifyContent: 'center' } },
        el('button', { class: 'btn ghost small', onclick: () => m.remove() }, 'Non'),
        el('button', { class: 'btn small', onclick: async () => { m.remove(); await api('reset', { confirm: 'RESET' }); party = null; render(); } }, 'Oui'))]);
  }

  render();
}
