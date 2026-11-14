// Données et règles du monde, partagées par la simulation (hôte) et l'affichage (tout le monde).
// Source : public/shared/world.json, généré par tools/build_world.py (ne pas éditer world.json à la main).

export const TILE = 16;

// Décodage des codes de sprites (voir l'en-tête de tools/build_world.py)
export const SHEETS = [
  { key: 'critters', base: 24000, cols: 22, size: 32, spacing: 0 },
  { key: 'animals', base: 23000, cols: 15, size: 16, spacing: 0 },
  { key: 'dragon', base: 22000, cols: 8, size: 16, spacing: 0 },
  { key: 'gems', base: 21000, cols: 9, size: 16, spacing: 0 },
  { key: 'items', base: 20000, cols: 39, size: 16, spacing: 0 },
  { key: 'rogue', base: 10000, cols: 57, size: 16, spacing: 1 },
  { key: 'dungeon', base: 1000, cols: 12, size: 16, spacing: 0 },
  { key: 'town', base: 0, cols: 12, size: 16, spacing: 0 },
];

export function decode(code) {
  const s = SHEETS.find((sh) => code >= sh.base);
  return { key: s.key, frame: code - s.base, sheet: s };
}

export async function loadWorld() {
  const r = await fetch('shared/world.json', { cache: 'no-cache' });
  const world = await r.json();
  for (const [id, z] of Object.entries(world.zones)) {
    z.id = id;
    z.w = z.rows[0].length;
    z.h = z.rows.length;
    z.legendData = world.legends[z.legend];
    z.stampCells = new Map();
    for (const st of z.stamps) {
      world.stamps[st.s].forEach((row, yy) => row.forEach((code, xx) => z.stampCells.set(`${st.x + xx},${st.y + yy}`, code)));
    }
  }
  world.npcById = Object.fromEntries(world.npcs.map((n) => [n.id, n]));
  world.questById = Object.fromEntries(world.quests.map((q) => [q.id, q]));
  world.talentById = {};
  for (const [cls, voies] of Object.entries(world.talents)) {
    voies.forEach((v, vi) => v.tiers.forEach((tier, ti) => tier.forEach((t) => {
      world.talentById[t.id] = { ...t, cls, voie: vi, tier: ti };
    })));
  }
  return world;
}

export function cell(zone, x, y) {
  if (x < 0 || y < 0 || x >= zone.w || y >= zone.h) return zone.legendData[zone.pad];
  return zone.legendData[zone.rows[y][x]];
}

export function flagOpen(flags, c) { return !!(c.gate && flags[c.gate]); }

// grille de collision (1 = bloqué) selon les drapeaux du groupe (ponts, portes…)
export function solidGrid(zone, flags = {}) {
  const g = new Uint8Array(zone.w * zone.h);
  for (let y = 0; y < zone.h; y++) {
    for (let x = 0; x < zone.w; x++) {
      const c = cell(zone, x, y);
      let s = c.s ? 1 : 0;
      if (flagOpen(flags, c)) s = 0;
      if (zone.stampCells.has(`${x},${y}`)) s = 1;
      g[y * zone.w + x] = s;
    }
  }
  return g;
}

export function isSolidAt(zone, grid, px, py) {
  const x = Math.floor(px / TILE), y = Math.floor(py / TILE);
  if (x < 0 || y < 0 || x >= zone.w || y >= zone.h) return true;
  return grid[y * zone.w + x] === 1;
}

export function boxFree(zone, grid, px, py, r) {
  return !isSolidAt(zone, grid, px - r, py - r) && !isSolidAt(zone, grid, px + r, py - r)
    && !isSolidAt(zone, grid, px - r, py + r) && !isSolidAt(zone, grid, px + r, py + r);
}

export function hash2(x, y) {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return (h ^ (h >>> 16)) >>> 0;
}

// ------------------------------------------------------------------ progression
export function xpForLevel(level) { return Math.round(60 + 28 * Math.pow(level, 1.4)); }

export function talentPoints(world, level) { return Math.max(0, level - world.talentLevel + 1); }

export function spentIn(world, talents, cls, voie) {
  let n = 0;
  for (const [id, rank] of Object.entries(talents || {})) {
    const t = world.talentById[id];
    if (t && t.cls === cls && t.voie === voie) n += rank;
  }
  return n;
}

export function totalSpent(talents) { return Object.values(talents || {}).reduce((a, b) => a + b, 0); }

export function canLearn(world, hero, id) {
  const t = world.talentById[id];
  if (!t || t.cls !== hero.cls) return false;
  if (totalSpent(hero.talents) >= talentPoints(world, hero.level)) return false;
  if ((hero.talents?.[id] || 0) >= t.max) return false;
  return spentIn(world, hero.talents, hero.cls, t.voie) >= t.tier * 5;
}

export function talentMods(world, hero) {
  const m = {};
  for (const [id, rank] of Object.entries(hero.talents || {})) {
    const t = world.talentById[id];
    if (!t) continue;
    for (const [k, v] of Object.entries(t.eff)) m[k] = (m[k] || 0) + v * rank;
  }
  return m;
}

export function heroStats(world, hero, form = null) {
  const c = world.classes[hero.cls];
  const L = hero.level || 1;
  const m = talentMods(world, hero);
  const f = form ? c.spells.find((s) => s.kind === 'form' && s.form === form) : null;
  return {
    mods: m,
    maxHp: Math.round(c.hp * (1 + 0.22 * (L - 1)) * (1 + (m.hpPct || 0)) * (1 + (f?.hp || 0))),
    maxEn: Math.round(c.en + 0.25 * (L - 1) + (m.enMax || 0)),
    enRegen: 1 + 0.02 * L + (m.enRegen || 0),
    armor: Math.min(0.75, (c.armor || 0) + (m.armor || 0) + (f?.armor || 0)),
    speed: c.speed * (1 + (m.speedPct || 0)) * (1 + (f?.speed || 0)),
    dmgMul: 1 + 0.25 * (L - 1),
  };
}

export function enemyStats(def, level) {
  return {
    hp: Math.round(def.hp * (1 + 0.4 * (level - 1))),
    dmg: def.dmg * (1 + 0.25 * (level - 1)),
    xp: Math.round(def.xp * (1 + 0.5 * (level - 1))),
  };
}

// expérience selon l'écart de niveau (comme WoW : les petits monstres rapportent peu)
export function xpMult(heroL, mobL) {
  const d = mobL - heroL;
  if (d <= -6) return 0.15;
  return Math.max(0.25, Math.min(1.5, 1 + 0.1 * d));
}

// couleur du niveau d'un monstre par rapport au héros (gris, vert, jaune, orange, rouge)
export function levelColor(heroL, mobL) {
  const d = mobL - heroL;
  if (d <= -6) return '#9d9d9d';
  if (d <= -3) return '#4fd65a';
  if (d <= 2) return '#ffe14d';
  if (d <= 4) return '#ff9a3c';
  return '#ff4a4a';
}

export function newParty() {
  return { quests: {}, flags: {}, shards: 0, kills: 0 };
}

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

// remet d'aplomb une sauvegarde (une ancienne version du serveur transformait les {} vides en [])
export function normalizeParty(p) {
  if (!p) return newParty();
  return { ...newParty(), ...p, quests: obj(p.quests), flags: obj(p.flags), got: Array.isArray(p.got) ? p.got : [] };
}

export function newHero(world, { id, name, cls, sprite, pet }) {
  return {
    id, name, cls: world.ancient[cls] || cls, sprite, pet: pet || null,
    level: 1, xp: 0, gold: 0, bag: 6, inv: { potion: 1 }, armor: 'none', talents: {},
  };
}

export function normalizeHero(world, h) {
  const base = newHero(world, h);
  const hero = { ...base, ...h, cls: world.ancient[h.cls] || h.cls };
  hero.inv = obj(hero.inv);
  hero.talents = obj(hero.talents);
  if (!world.classes[hero.cls]) hero.cls = 'warrior';
  const pets = world.pets[hero.cls];
  if (pets && !pets.some((p) => p.id === hero.pet)) hero.pet = pets[0].id;
  if (!pets) hero.pet = null;
  return hero;
}

export function slotsUsed(inv) {
  return Object.values(inv || {}).reduce((a, n) => a + (n > 0 ? Math.ceil(n / 9) : 0), 0);
}

export function canCarry(hero, kind) {
  const n = hero.inv[kind] || 0;
  if (n > 0 && n % 9 !== 0) return true;
  return slotsUsed(hero.inv) < hero.bag;
}

// état d'une quête : locked | available | active | ready | done
export function questState(world, party, q) {
  const st = party.quests[q.id];
  if (st?.done) return 'done';
  if (st) return st.n >= q.goal.n ? 'ready' : 'active';
  return q.requires.every((r) => party.quests[r]?.done) ? 'available' : 'locked';
}

export function npcVisible(npc, flags) {
  if (npc.showIf && !flags[npc.showIf]) return false;
  if (npc.hideIf && flags[npc.hideIf]) return false;
  return true;
}
