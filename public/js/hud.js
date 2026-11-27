// Interface façon WoW Classic : cadres de groupe (clic = cibler/soigner), cible, boss, barre d'action, XP,
// mini-carte avec marqueurs « Questie », suivi de quêtes, dialogues lus à voix haute, énigmes, boutique, sac, Étoiles d'Or.
import { TILE, cell, xpForLevel, questState, talentPoints, totalSpent, spentIn, canLearn, slotsUsed, npcVisible, levelColor } from './world.js';
import { spriteCanvas, drawSprite, el } from './sprites.js';
import { audio, play, speak, stopSpeech } from './audio.js';

const $ = (id) => document.getElementById(id);
const SLOT_KEYS = { attack: '1', s1: '2', s2: '3', s3: '4', potion: '5', jump: 'Espace' };

export class Hud {
  constructor(world, net, actions = {}) {
    this.world = world;
    this.net = net;
    this.actions = actions;
    this.hero = null;
    this.party = { quests: {}, flags: {}, shards: 0 };
    this.frames = new Map();
    this.dialogQ = null;
    this.modalKind = null;
    this.tick = 0;
    $('hud').hidden = false;
    this.buildMenu();
  }

  destroy() {
    this.closeDialog();
    this.closeModal();
    clearTimeout(this.bannerT);
    stopSpeech();
    this.frames.clear();
    this.scene = null;
    $('frames').innerHTML = '';
    $('target').innerHTML = '';
    $('quests').innerHTML = '';
    $('toasts').innerHTML = '';
    $('actionbar').innerHTML = '';
    $('bossbar').hidden = true;
    $('bossbar').innerHTML = '';
    $('banner').hidden = true;
    $('ko').hidden = true;
    $('net-status').hidden = true;
    $('hud').hidden = true;
  }

  attach(scene) { this.scene = scene; }

  // ------------------------------------------------------------ messages
  onNet(m, hero) {
    this.hero = hero;
    switch (m.t) {
      case 'welcome': this.party = m.party; this.buildActionBar(); this.renderQuests(); break;
      case 'party': this.party = m.party; this.renderQuests(); this.scene?.refreshNpcs(); break;
      case 'hero': this.buildActionBar(); if (this.modalKind === 'bag') this.openBag(); if (this.modalKind === 'talents') this.openTalents(); if (this.modalKind === 'shop') this.openShop(); this.updateMenuDot(); break;
      case 'toast': this.toast(m); break;
      case 'dialog': this.showDialog(m.lines, m.npc, m.langs, m.name); break;
      case 'shop': this.shopKind = m.shop || 'market'; this.showDialog(m.lines, m.npc, m.langs, null, () => this.openShop()); break;
      case 'puzzle': this.openPuzzle(m.npc); break;
      case 'puzzleResult': this.puzzleResult(m); break;
      default:
    }
  }

  setStatus(s) {
    const n = $('net-status');
    n.hidden = !s;
    if (s) { n.textContent = s; n.className = 'panel'; }
  }

  blocking() { return !!this.dialogQ || !!this.modalKind; }

  onKey(code) {
    if (this.dialogQ) {
      if (['Space', 'Enter', 'KeyE', 'NumpadEnter'].includes(code)) { this.nextLine(); return true; }
      if (code === 'Escape') { this.closeDialog(); return true; }
      return true;
    }
    if (this.modalKind) {
      if (code === 'Escape' || (code === 'KeyB' && this.modalKind === 'bag') || (code === 'KeyT' && this.modalKind === 'talents') || (code === 'KeyM' && this.modalKind === 'map')) { this.closeModal(); return true; }
      return true;
    }
    if (code === 'KeyM') { this.openWorldMap(); return true; }
    if (code === 'KeyB' || code === 'KeyI') { this.openBag(); return true; }
    if (code === 'KeyT' || code === 'KeyN') { this.openTalents(); return true; }
    if (code === 'KeyH' || code === 'F1') { this.openHelp(); return true; }
    if (code === 'Escape') { this.scene?.setAllyTarget(null); this.openPause(); return true; }
    return false;
  }

  // ------------------------------------------------------------ menu, barre d'action
  buildMenu() {
    const map = document.querySelector('#menu [data-open="map"]');
    const bag = document.querySelector('#menu [data-open="bag"]');
    const tal = document.querySelector('#menu [data-open="talents"]');
    const pause = document.querySelector('#menu [data-open="pause"]');
    if (map) map.onclick = () => this.openWorldMap();
    if (bag) {
      bag.innerHTML = '';
      bag.append(spriteCanvas(20018, 30));
      bag.onclick = () => this.openBag();
    }
    if (tal) {
      tal.innerHTML = '';
      tal.append(el('span', { style: { color: 'var(--gold)', fontSize: '24px' } }, '★'));
      tal.onclick = () => this.openTalents();
    }
    document.querySelector('#menu [data-open="help"]').onclick = () => this.openHelp();
    if (pause) pause.onclick = () => this.openPause();
    const v = $('btn-voice'), s = $('btn-sound');
    const paint = () => { v.style.opacity = audio.voice ? 1 : 0.4; s.textContent = audio.sound ? '🔊' : '🔈'; };
    v.onclick = () => { audio.voice = !audio.voice; if (!audio.voice) stopSpeech(); audio.save(); paint(); };
    s.onclick = () => { audio.sound = !audio.sound; audio.save(); paint(); };
    paint();
  }

  updateMenuDot() {
    const tal = document.querySelector('#menu [data-open="talents"]');
    const pts = this.hero ? talentPoints(this.world, this.hero.level) - totalSpent(this.hero.talents) : 0;
    tal.querySelector('.dot')?.remove();
    if (pts > 0) tal.append(el('span', { class: 'dot' }));
  }

  buildActionBar() {
    if (!this.hero) return;
    const bar = $('actionbar');
    bar.innerHTML = '';
    const c = this.world.classes[this.hero.cls];
    this.slots = {};
    const add = (key, icon, title, onclick, extra = {}) => {
      const b = el('button', { class: `slot ${extra.cls || ''}`, title, onclick }, icon, el('span', { class: 'k' }, SLOT_KEYS[key]), el('div', { class: 'cd' }), el('div', { class: 'cdt' }));
      if (extra.lvl) b.dataset.lvl = `Niv. ${extra.lvl}`;
      bar.append(b);
      this.slots[key] = b;
      return b;
    };
    add('attack', spriteCanvas(c.attack.icon, 40), `${c.attack.name} (touche 1 ou clic gauche, maintenir pour taper)`, () => this.scene?.tryAct('attack'));
    c.spells.forEach((s, i) => {
      const key = `s${i + 1}`;
      add(key, spriteCanvas(s.icon, 40), `${s.name} — ${s.desc} (énergie ${s.cost}, recharge ${s.cd} s, niveau ${s.lvl})`, () => this.scene?.tryAct(key), { lvl: s.lvl });
    });
    const pot = add('potion', spriteCanvas(1115, 40), 'Potion de vie (touche 5) — se boit toute seule si tu as très mal !', () => this.net.toHost({ t: 'use', kind: 'potion' }));
    pot.append(el('span', { class: 'n' }, this.hero.inv.potion || 0));
    add('jump', el('span', {}, 'SAUT'), 'Sauter (Espace) : évite les ondes de choc !', () => {
      if (!this.scene) return;
      this.scene.pressed.add('Space');
    }, { cls: 'jump' });
    this.updateMenuDot();
  }

  flashSlot(a, msg) {
    const s = this.slots?.[a];
    if (!s) return;
    s.classList.remove('flash'); void s.offsetWidth; s.classList.add('flash');
    if (msg) this.toast({ text: msg, s: 'error_005' });
  }

  hurtFlash() {
    const d = el('div', { style: { position: 'fixed', inset: 0, boxShadow: 'inset 0 0 120px rgba(255,40,40,.55)', pointerEvents: 'none', zIndex: 9, transition: 'opacity .4s' } });
    document.body.append(d);
    requestAnimationFrame(() => { d.style.opacity = 0; });
    setTimeout(() => d.remove(), 450);
  }

  toast(m) {
    const box = $('toasts');
    const t = el('div', { class: `toast${m.big ? ' big' : ''}` }, m.icon != null ? spriteCanvas(m.icon, 28) : null, el('span', {}, m.text));
    box.prepend(t);
    while (box.children.length > 5) box.lastChild.remove();
    if (m.s) play(m.s, 0.5);
    if ((m.big || m.speak) && !this.dialogQ) speak(m.nl ? [{ text: m.nl, lang: 'nl' }, { text: m.text.split(' — ').pop(), lang: 'fr' }] : [{ text: m.text, lang: 'fr' }], { interrupt: false });
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 400); }, m.big ? 5200 : 3400);
  }

  enterZone(z) {
    $('zone-name').innerHTML = '';
    const lv = z.levels;
    const col = this.hero ? levelColor(this.hero.level, Math.round((lv[0] + lv[1]) / 2)) : '#fff';
    $('zone-name').append(z.name, ' ', el('em', { style: { color: col } }, `(${lv[0]}-${lv[1]})`));
    const b = $('banner');
    b.hidden = false;
    b.innerHTML = '';
    b.append(el('div', { class: 't' }, z.name), el('div', { class: 's', style: { color: col } }, z.safe ? `Zone sûre · niveaux ${lv[0]} à ${lv[1]}` : `Niveaux ${lv[0]} à ${lv[1]}`));
    if (z.faction) b.append(el('div', { class: 'f' }, el('b', {}, z.faction), ' — ', z.factionWhy));
    b.style.animation = 'none'; void b.offsetWidth; b.style.animation = '';
    clearTimeout(this.bannerT);
    this.bannerT = setTimeout(() => { b.hidden = true; }, z.faction ? 6500 : 3300);
    b.style.animationDuration = z.faction ? '6.5s' : '3.2s';
    this.buildMinimapBase(z);
    speak(z.faction ? [{ text: `${z.name}. Attention : ${z.faction}. ${z.factionWhy}`, lang: 'fr' }] : [{ text: z.name, lang: 'fr' }]);
  }

  updateWeatherClock(dayInfo, weatherName) {
    const icon = $('wc-icon'), time = $('wc-time'), state = $('wc-state');
    if (!icon || !time || !state || !dayInfo) return;
    icon.textContent = dayInfo.icon || '☀️';
    const h = String(dayInfo.hour).padStart(2, '0');
    const m = String(dayInfo.min).padStart(2, '0');
    time.textContent = `${h}:${m}`;
    state.textContent = weatherName || 'Clair';
  }

  // ------------------------------------------------------------ boucle d'affichage
  update(dt) {
    this.tick += dt;
    this.updateSlots();
    if (this.tick < 0.1) return;
    this.tick = 0;
    this.updateFrames();
    this.updateTarget();
    this.updateBoss();
    this.updateXp();
    this.drawMinimap();
    this.updateKo();
    this.updateObjectiveLine();
  }

  updateSlots() {
    const sc = this.scene;
    if (!sc || !this.slots || !this.hero) return;
    const mine = sc.myState();
    for (const a of ['attack', 's1', 's2', 's3']) {
      const s = this.slots[a];
      const def = sc.actDef(a);
      if (!s || !def) continue;
      const left = sc.cooldownLeft(a);
      s.querySelector('.cd').style.setProperty('--p', def.cd ? Math.min(1, left / def.cd) : 0);
      s.querySelector('.cdt').textContent = left > 1 ? Math.ceil(left) : '';
      s.classList.toggle('locked', !!def.lvl && this.hero.level < def.lvl);
      s.classList.toggle('noen', !!def.cost && !!mine && mine[6] < def.cost);
    }
    const n = this.slots.potion?.querySelector('.n');
    if (n) n.textContent = this.hero.inv.potion || 0;
  }

  frameFor(pid, cls) {
    let f = this.frames.get(pid);
    if (f) return f;
    const portrait = el('div', { class: 'portrait' });
    const canvas = spriteCanvas(null, 40);
    const lvl = el('span', { class: 'lvl' });
    portrait.append(canvas, lvl);
    const name = el('div', { class: 'nm' });
    const hp = el('div', { class: 'bar' }, el('div', { class: 'f' }), el('div', { class: 'ab' }), el('span'));
    const en = el('div', { class: 'bar en' }, el('div', { class: 'f' }), el('span'));
    const buffs = el('div', { class: 'buffs' });
    const root = el('div', { class: `uf ${cls}`, onclick: () => this.scene?.setAllyTarget(this.scene.allyTarget === pid ? null : pid), title: 'Cliquer pour cibler (soins, bulle, bouclier…)' },
      portrait, el('div', {}, name, hp, en, buffs));
    f = { root, canvas, lvl, name, hp, en, buffs, code: null };
    this.frames.set(pid, f);
    return f;
  }

  fillFrame(f, p) {
    const W = this.world;
    const form = p[14] ? W.forms[p[14]] : null;
    const armor = W.shop.armors.find((a) => a.id === p[13])?.tint || null;
    const code = form ? form.sprite : p[12];
    const key = `${code}|${form?.tint || armor}`;
    if (f.code !== key) { drawSprite(f.canvas, code, form?.tint || armor); f.code = key; }
    f.lvl.textContent = p[17];
    const c = W.classes[p[11]];
    f.name.innerHTML = '';
    f.name.append(el('span', {}, p[10]), el('em', { style: { color: c.color } }, c.name));
    const hpPct = Math.max(0, (p[4] / p[5]) * 100);
    const hf = f.hp.querySelector('.f');
    hf.style.width = `${hpPct}%`;
    hf.style.background = hpPct < 30 ? 'var(--hp-low)' : 'var(--hp)';
    f.hp.querySelector('.ab').style.width = (p[9] & 1) ? '18%' : '0';
    f.hp.querySelector('span').textContent = `${p[4]} / ${p[5]}`;
    f.en.querySelector('.f').style.width = `${(p[6] / p[7]) * 100}%`;
    f.en.querySelector('span').textContent = `${p[6]} / ${p[7]}`;
    const b = [];
    if (p[9] & 1) b.push('🛡️');
    if (p[9] & 2) b.push('✨');
    if (p[9] & 4) b.push('👻');
    if (p[9] & 16) b.push('💨');
    if (p[9] & 32) b.push('💪');
    if (p[9] & 64) b.push('🐌');
    if (p[8]) b.push(`💤 ${p[15]}`);
    f.buffs.innerHTML = '';
    for (const x of b) f.buffs.append(el('i', {}, x));
    f.root.classList.toggle('dead', !!p[8]);
    f.root.classList.toggle('sel', this.scene?.allyTarget === p[0]);
  }

  updateFrames() {
    const snap = this.scene?.snap;
    if (!snap) return;
    const box = $('frames');
    const myPid = this.scene.myPid;
    const list = [...snap.p].sort((a, b) => (a[0] === myPid ? -1 : b[0] === myPid ? 1 : 0));
    const seen = new Set();
    list.forEach((p, i) => {
      const f = this.frameFor(p[0], p[0] === myPid ? 'me' : 'party');
      this.fillFrame(f, p);
      if (box.children[i] !== f.root) box.insertBefore(f.root, box.children[i] || null);
      seen.add(p[0]);
    });
    for (const [pid, f] of this.frames) if (!seen.has(pid)) { f.root.remove(); this.frames.delete(pid); }
  }

  refreshTarget() { this.updateTarget(); }

  updateTarget() {
    const box = $('target');
    const sc = this.scene;
    const t = sc?.target;
    if (!t) { box.innerHTML = ''; this.tf = null; return; }
    if (t.type === 'player') {
      const p = sc.snap?.p.find((x) => x[0] === t.id);
      if (!p || t.id === sc.myPid) { box.innerHTML = ''; this.tf = null; return; }
      if (!this.tf || this.tf.kind !== 'player') { box.innerHTML = ''; this.tf = { kind: 'player', f: this.frameFor(`t-${t.id}`, 'target') }; box.append(this.tf.f.root); this.tf.f.root.onclick = null; }
      this.fillFrame(this.tf.f, p);
      return;
    }
    const e = sc.ents.enemies.get(t.id);
    if (!e) { box.innerHTML = ''; this.tf = null; sc.target = null; return; }
    if (!this.tf || this.tf.kind !== 'enemy' || this.tf.id !== t.id) {
      box.innerHTML = '';
      const canvas = spriteCanvas(e.def.anim ? e.def.anim[0] : e.def.sprite, 40, e.def.tint || null);
      const lvl = el('span', { class: 'lvl' });
      const name = el('div', { class: 'nm' });
      const hp = el('div', { class: 'bar' }, el('div', { class: 'f' }), el('span'));
      const root = el('div', { class: 'uf' }, el('div', {}, name, hp, el('div', { class: 'buffs' })), el('div', { class: 'portrait' }, canvas, lvl));
      box.append(root);
      this.tf = { kind: 'enemy', id: t.id, lvl, name, hp };
    }
    const disp = e.def.disp === 'neutral' ? '#ffe14d' : '#ff6a55';
    this.tf.name.innerHTML = '';
    this.tf.name.append(el('span', { style: { color: disp } }, e.def.name), el('em', {}, e.def.elite ? 'Élite' : e.def.disp === 'neutral' ? 'Neutre' : 'Hostile'));
    this.tf.lvl.textContent = e.def.boss ? '☠' : e.lvl;
    this.tf.lvl.style.color = levelColor(this.hero.level, e.lvl);
    this.tf.hp.querySelector('.f').style.width = `${e.hp}%`;
    this.tf.hp.querySelector('.f').style.background = 'var(--hp-low)';
    this.tf.hp.querySelector('span').textContent = `${e.hp} %`;
  }

  updateBoss() {
    const box = $('bossbar');
    const sc = this.scene;
    let boss = null;
    for (const e of sc?.ents.enemies.values() || []) if (e.def.boss && !(e.flags & 256)) boss = e;
    if (!boss || Math.hypot(boss.x - sc.me.x, boss.y - sc.me.y) > 260) { box.hidden = true; return; }
    box.hidden = false;
    if (!box.firstChild) {
      box.className = 'panel';
      box.append(el('div', { class: 'bname' }), el('div', { class: 'bar' }, el('div', { class: 'f' }), el('span')));
    }
    const tick = boss.flags & 128;
    box.querySelector('.bname').textContent = `${boss.def.name} — niveau ${boss.lvl}${tick ? ' — CHATOUILLEZ-LE !' : ''}${boss.flags & 32 ? ' — invincible !' : ''}`;
    box.querySelector('.f').style.width = `${tick ? 100 : boss.hp}%`;
    box.querySelector('.f').style.background = tick ? 'linear-gradient(#ff9ad5,#c050a0)' : '';
    box.querySelector('span').textContent = tick ? 'Hihihi !' : `${boss.hp} %`;
  }

  updateXp() {
    if (!this.hero) return;
    const h = this.hero;
    const max = h.level >= this.world.maxLevel;
    const need = xpForLevel(h.level);
    $('xpbar').querySelector('.fill').style.width = max ? '100%' : `${(h.xp / need) * 100}%`;
    $('xpbar').querySelector('span').textContent = max ? `Niveau ${h.level} (maximum)` : `Niveau ${h.level} — ${h.xp} / ${need} XP — ${h.gold} pièces`;
  }

  updateKo() {
    const mine = this.scene?.myState();
    const ko = $('ko');
    if (!mine || !mine[8]) { ko.hidden = true; return; }
    ko.hidden = false;
    ko.textContent = `Tu es tombé ! Un ami peut te relever en venant à côté de toi… (${mine[15]})`;
  }

  // ------------------------------------------------------------ mini-carte « Questie »
  buildMinimapBase(z) {
    const c = document.createElement('canvas');
    c.width = z.w; c.height = z.h;
    const ctx = c.getContext('2d');
    for (let y = 0; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        const k = cell(z, x, y);
        const g = k.g[0];
        const BIOME = { town: ['#3f7a45', '#1f4d2b'], westfall: ['#c9a35a', '#7a5a2e'], duskwood: ['#2c4636', '#14241a'], swamp: ['#4a5a36', '#24301c'],
          jungle: ['#2f7a3a', '#14401c'], snow: ['#e6edf7', '#7a9a8a'], volcano: ['#5a3a2e', '#2a1a14'], dungeon: ['#3a3450', '#161122'], interior: ['#8a6949', '#3a2a20'] }[z.legend] || ['#3f7a45', '#1f4d2b'];
        let col = BIOME[0];
        if (k.water) col = z.legend === 'swamp' ? '#7a5aa8' : '#3a7bd5';
        else if (k.lava) col = '#ff7a2a';
        else if (k.gate) col = '#8a6a3a';
        else if (k.s || z.stampCells.has(`${x},${y}`)) col = BIOME[1];
        else if (z.rows[y][x] === ':') col = '#a8865a';
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    this.mmBase = c;
  }

  drawMinimap() {
    const sc = this.scene;
    const cv = $('minimap');
    if (!sc?.zone || !this.mmBase) return;
    const ctx = cv.getContext('2d');
    const S = 3;
    const cx = sc.me.x / TILE, cy = sc.me.y / TILE;
    const ox = cv.width / 2 - cx * S, oy = cv.height / 2 - cy * S;
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = '#0c0915'; ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.drawImage(this.mmBase, ox, oy, this.mmBase.width * S, this.mmBase.height * S);
    const P = (x, y) => [ox + (x / TILE) * S, oy + (y / TILE) * S];
    const z = sc.zone;
    // sorties
    ctx.fillStyle = '#ffe9b0';
    for (const ex of z.exits) { const [x, y] = P((ex.x + ex.w / 2) * TILE, (ex.y + ex.h / 2) * TILE); ctx.fillRect(x - 2, y - 2, 4, 4); }
    // objectifs de quête (épées ✕ sur les monstres, ronds sur les objets)
    const party = this.party;
    for (const q of this.world.quests) {
      if (questState(this.world, party, q) !== 'active' || q.zone !== z.id) continue;
      if (q.goal.type === 'kill') {
        for (const sp of z.spawners.filter((s) => s.type === q.goal.what)) {
          const [x, y] = P(sp.x * TILE, sp.y * TILE);
          ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(x - 4, y - 4); ctx.lineTo(x + 4, y + 4); ctx.moveTo(x + 4, y - 4); ctx.lineTo(x - 4, y + 4); ctx.stroke();
        }
      }
    }
    for (const e of sc.ents.items.values()) { const [x, y] = P(e.x, e.y); ctx.fillStyle = '#8fe8ff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); }
    for (const e of sc.ents.secrets.values()) { const [x, y] = P(e.x, e.y); ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 2, y - 2, 4, 4); }
    // monstres proches
    for (const e of sc.ents.enemies.values()) {
      const [x, y] = P(e.x, e.y);
      ctx.fillStyle = e.def.boss ? '#ff3b3b' : e.def.disp === 'neutral' ? '#ffe14d' : '#ff6a55';
      ctx.fillRect(x - 1, y - 1, e.def.boss ? 4 : 2, e.def.boss ? 4 : 2);
    }
    // PNJ avec ! et ?
    ctx.font = 'bold 12px Fredoka, Nunito, sans-serif'; ctx.textAlign = 'center';
    for (const n of this.world.npcs) {
      if (n.zone !== z.id || !npcVisible(n, party.flags)) continue;
      const ent = sc.ents.npcs.get(n.id);
      const [x, y] = P(ent ? ent.x : n.x * TILE, ent ? ent.y : n.y * TILE);
      const mark = ent?.mark?.text || '';
      ctx.fillStyle = '#7ee081'; ctx.fillRect(x - 1, y - 1, 3, 3);
      if (mark === '!' || mark === '?') { ctx.fillStyle = '#161122'; ctx.fillText(mark, x + 1, y - 2); ctx.fillStyle = mark === '?' ? '#7ee081' : '#ffd166'; ctx.fillText(mark, x, y - 3); }
    }
    // amis
    for (const [pid, e] of sc.ents.players) { if (pid === sc.myPid) continue; const [x, y] = P(e.x, e.y); ctx.fillStyle = '#4fd6ff'; ctx.beginPath(); ctx.arc(x, y, 2.5, 0, 7); ctx.fill(); }
    // objectif suivi (étoile)
    const obj = sc.objective;
    if (obj) {
      let [x, y] = P(obj.x, obj.y);
      x = Math.max(6, Math.min(cv.width - 6, x)); y = Math.max(6, Math.min(cv.height - 6, y));
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 14px sans-serif'; ctx.fillText('★', x, y + 5);
    }
    // moi (flèche)
    ctx.save(); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate(Math.atan2(sc.me.fy || 0, sc.me.fx || 1));
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#161122'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(6, 0); ctx.lineTo(-4, -4); ctx.lineTo(-2, 0); ctx.lineTo(-4, 4); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------ suivi de quêtes
  renderQuests() {
    const box = $('quests');
    box.innerHTML = '';
    const W = this.world;
    const list = W.quests.filter((q) => ['active', 'ready'].includes(questState(W, this.party, q)));
    list.sort((a, b) => (b.main ? 1 : 0) - (a.main ? 1 : 0));
    for (const q of list) {
      const st = this.party.quests[q.id];
      const ready = questState(W, this.party, q) === 'ready';
      const giver = W.npcById[q.giver];
      const line = ready ? `Retourne voir ${giver.name}` : `${st.n} / ${q.goal.n}`;
      const row = el('div', { class: `q${q.main ? ' main' : ''}${ready ? ' ready' : ''}` }, spriteCanvas(q.icon, 26),
        el('div', {}, el('b', {}, q.title), el('span', {}, ready ? '✔ ' : '', line), q.main ? el('div', { class: 'obj', style: { color: '#ffd166', fontSize: '13px' } }) : null));
      box.append(row);
    }
    this.objLine = box.querySelector('.obj');
  }

  updateObjectiveLine() {
    if (!this.objLine) { if (this.scene?.objective && !$('quests').querySelector('.obj')) this.renderQuests(); return; }
    const o = this.scene?.objective;
    if (!o) { this.objLine.textContent = ''; return; }
    const pas = Math.round(Math.hypot(o.x - this.scene.me.x, o.y - this.scene.me.y) / TILE);
    this.objLine.textContent = o.via ? `➜ ${o.label} puis ${o.final.label} (${pas} pas)` : `➜ ${o.label} (${pas} pas)`;
  }

  // ------------------------------------------------------------ dialogues
  showDialog(lines, npcId, langs, name, after) {
    const npc = npcId ? this.world.npcById[npcId] : null;
    this.dialogQ = { lines: [...(lines || [])], npc, langs: langs || [], i: 0, name: name || npc?.name || '', after };
    play('bookOpen', 0.4);
    this.renderLine();
  }

  renderLine() {
    const d = $('dialog');
    const q = this.dialogQ;
    if (!q || q.i >= q.lines.length) { this.closeDialog(); return; }
    const text = q.lines[q.i];
    const lang = q.langs[q.i] || 'fr';
    d.hidden = false;
    d.className = 'panel';
    d.innerHTML = '';
    d.append(q.npc ? spriteCanvas(q.npc.anim ? q.npc.anim[0] : q.npc.sprite, 84, q.npc.tint || null) : el('div', { style: { fontSize: '48px', textAlign: 'center' } }, '🚪'),
      el('div', {}, el('div', { class: 'who' }, q.name), el('div', { class: `txt ${lang}` }, text),
        el('div', { class: 'next' }, q.i < q.lines.length - 1 ? 'Espace / clic ▶' : 'Espace / clic : fermer')));
    d.onclick = () => this.nextLine();
    speak([{ text, lang }]);
  }

  nextLine() {
    if (!this.dialogQ) return;
    this.dialogQ.i++;
    play('bookFlip1', 0.3);
    this.renderLine();
  }

  closeDialog() {
    const after = this.dialogQ?.after;
    this.dialogQ = null;
    $('dialog').hidden = true;
    stopSpeech();
    if (after) after();
  }

  // ------------------------------------------------------------ fenêtres
  openModal(kind, content) {
    this.modalKind = kind;
    const m = $('modal');
    m.hidden = false;
    m.innerHTML = '';
    const win = el('div', { class: 'panel win' }, el('button', { class: 'btn ghost small close', onclick: () => this.closeModal() }, '✕'), ...content);
    m.append(win);
    m.onclick = (e) => { if (e.target === m) this.closeModal(); };
    return win;
  }

  closeModal() { this.modalKind = null; $('modal').hidden = true; stopSpeech(); }

  openPause() {
    const h = this.hero;
    const zName = this.scene?.zone?.name || 'Fleur-des-Bois';
    const cls = h ? this.world.classes[h.cls] : null;
    const status = el('div', { class: 'pause-status' }, 'Ta progression est sauvegardée sur le serveur.');

    const btnResume = el('button', { class: 'btn', onclick: () => this.closeModal() }, '▶ Reprendre l\'aventure');

    const btnSave = el('button', {
      class: 'btn ghost',
      onclick: async () => {
        btnSave.disabled = true;
        btnQuit.disabled = true;
        status.textContent = 'Enregistrement en cours…';
        status.className = 'pause-status';
        try {
          await this.actions.onSave?.();
          play('confirmation_001', 0.5);
          status.textContent = '✔ Partie enregistrée !';
          status.className = 'pause-status ok';
          this.toast({ text: 'Partie enregistrée !', s: 'confirmation_001' });
        } catch (e) {
          status.textContent = 'Oups, impossible d\'enregistrer. Réessaie !';
          status.className = 'pause-status err';
        } finally {
          btnSave.disabled = false;
          btnQuit.disabled = false;
        }
      },
    }, '💾 Enregistrer la partie');

    const btnQuit = el('button', {
      class: 'btn danger',
      onclick: async () => {
        btnResume.disabled = true;
        btnSave.disabled = true;
        btnQuit.disabled = true;
        status.textContent = 'Enregistrement et retour au menu principal…';
        status.className = 'pause-status';
        try {
          await this.actions.onQuitToMenu?.();
        } catch (e) {
          status.textContent = 'Oups, erreur lors de la sauvegarde. Réessaie !';
          status.className = 'pause-status err';
          btnResume.disabled = false;
          btnSave.disabled = false;
          btnQuit.disabled = false;
        }
      },
    }, '🏠 Enregistrer et revenir au menu principal');

    const win = this.openModal('pause', [
      el('div', { class: 'pause-menu' },
        el('h3', {}, '⚙️ MENU DE PAUSE'),
        h ? el('div', { class: 'pause-hero' },
          spriteCanvas(h.sprite, 56, this.world.shop.armors.find((a) => a.id === h.armor)?.tint || null, 'spr', h.custom || null),
          el('div', {},
            el('b', {}, h.name),
            el('div', { class: 'pause-meta', style: { color: cls?.color || 'var(--gold)' } }, `${cls?.name || ''} · Niveau ${h.level} · ${zName}`),
          ),
        ) : null,
        status,
        el('div', { class: 'pause-actions' }, btnResume, btnSave, btnQuit),
        el('div', { class: 'pause-hint' }, 'Appuie sur ', el('span', { class: 'key' }, 'Échap'), ' pour fermer'),
      ),
    ]);
    win.classList.add('pause-win');
  }

  openHelp() {
    this.openModal('help', [el('h3', {}, 'AIDE'), el('div', { class: 'controls' },
      el('div', {}, el('span', { class: 'key' }, 'Z Q S D'), ' / ', el('span', { class: 'key' }, '← ↑ → ↓'), ' se déplacer'),
      el('div', {}, el('span', { class: 'key' }, 'Espace'), ' sauter'),
      el('div', {}, el('span', { class: 'key' }, '1'), ' ou clic : attaquer (visée automatique)'),
      el('div', {}, el('span', { class: 'key' }, '2 3 4'), ' pouvoirs'),
      el('div', {}, el('span', { class: 'key' }, '5'), ' potion'),
      el('div', {}, el('span', { class: 'key' }, 'E'), ' parler'),
      el('div', {}, el('span', { class: 'key' }, 'Tab'), ' changer de cible'),
      el('div', {}, el('span', { class: 'key' }, 'M'), ' Carte du Monde'),
      el('div', {}, el('span', { class: 'key' }, 'B'), ' sac'),
      el('div', {}, el('span', { class: 'key' }, 'T'), ' Étoiles d\'Or (talents)'),
      el('div', {}, el('span', { class: 'key' }, 'Échap'), ' menu pause, enregistrer et quitter'),
      el('div', {}, 'Clic sur un ami (à gauche) : le cibler pour le soigner'),
      el('div', {}, 'La flèche dorée montre où aller !'),
      el('div', {}, 'Un ami est tombé ? Va à côté de lui pour le relever.'),
    )]);
  }

  openBag() {
    const h = this.hero;
    if (!h) return;
    const slots = el('div', { class: 'slots' });
    const entries = Object.entries(h.inv).filter(([, n]) => n > 0);
    const cells = [];
    for (const [kind, n] of entries) {
      let left = n;
      while (left > 0) { cells.push([kind, Math.min(9, left)]); left -= 9; }
    }
    for (let i = 0; i < h.bag; i++) {
      const c = cells[i];
      if (!c) { slots.append(el('div', { class: 'islot empty' })); continue; }
      const it = this.world.items[c[0]];
      const usable = c[0] === 'potion' || it.energy;
      slots.append(el('div', { class: `islot${usable ? ' click' : ''}`, title: `${it.name} (${it.nl})${usable ? ' — clic pour utiliser' : ''}`,
        onclick: () => usable && this.net.toHost({ t: 'use', kind: c[0] }) }, spriteCanvas(it.sprite, 44, it.tint || null), el('span', { class: 'n' }, c[1])));
    }
    this.openModal('bag', [el('h3', {}, `SAC À DOS (${slotsUsed(h.inv)} / ${h.bag} cases)`), el('p', {}, 'Pièces : ', el('span', { class: 'gold' }, h.gold)), slots,
      el('p', { style: { color: 'var(--muted)' } }, 'Barnabé le Blaireau, au village, t\'achète les cailloux, les branches et les pierres précieuses !')]);
  }

  openShop() {
    const h = this.hero;
    const W = this.world;
    if (!h) return;
    const sell = el('div', {});
    for (const [kind, n] of Object.entries(h.inv)) {
      if (!(n > 0)) continue;
      const it = W.items[kind];
      sell.append(el('div', { class: 'it' }, spriteCanvas(it.sprite, 40, it.tint || null), el('div', {}, `${it.name} ×${n}`, el('br'), el('small', { class: 'gold' }, `${it.price} pièce(s)`)),
        el('div', { class: 'row' }, el('button', { class: 'btn small', onclick: () => this.net.toHost({ t: 'sell', kind, n: 1 }) }, 'Vendre 1'),
          n > 1 ? el('button', { class: 'btn ghost small', onclick: () => this.net.toHost({ t: 'sell', kind, n }) }, 'Tout') : null)));
    }
    if (!sell.children.length) sell.append(el('p', { style: { color: 'var(--muted)' } }, 'Ton sac est vide. Ramasse des cailloux et des branches !'));
    const kind = this.shopKind || 'market';
    const buy = el('div', {});
    if (kind === 'market') for (const b of W.shop.bags) {
      buy.append(el('div', { class: 'it' }, spriteCanvas(b.sprite, 40), el('div', {}, `${b.name} (${b.slots} cases)`, el('br'), el('small', { class: 'gold' }, `${b.price} pièces`)),
        el('button', { class: 'btn small', disabled: h.bag >= b.slots || h.gold < b.price ? true : null, onclick: () => this.net.toHost({ t: 'buy', id: b.id }) }, h.bag >= b.slots ? 'Déjà' : 'Acheter')));
    }
    if (kind !== 'forge') buy.append(el('div', { class: 'it' }, spriteCanvas(1115, 40), el('div', {}, 'Potion de vie', el('br'), el('small', { class: 'gold' }, `${W.shop.potion.price} pièces`)),
      el('button', { class: 'btn small', disabled: h.gold < W.shop.potion.price ? true : null, onclick: () => this.net.toHost({ t: 'buy', id: 'potion' }) }, 'Acheter')));
    if (kind === 'forge') for (const a of W.shop.armors) {
      buy.append(el('div', { class: 'it' }, spriteCanvas(h.sprite, 40, a.tint), el('div', {}, a.name, el('br'), el('small', { class: 'gold' }, a.price ? `${a.price} pièces` : 'gratuit')),
        el('button', { class: 'btn small', disabled: h.armor === a.id || h.gold < a.price ? true : null, onclick: () => this.net.toHost({ t: 'buy', id: a.id }) }, h.armor === a.id ? 'Porté' : 'Mettre')));
    }
    if (kind === 'tavern') buy.append(el('div', { class: 'it' }, el('span', { style: { fontSize: '30px' } }, '🧽'), el('div', {}, 'Gomme Magique', el('br'), el('small', {}, 'reprendre ses Étoiles d\'Or (gratuit)')),
      el('button', { class: 'btn ghost small', onclick: () => this.net.toHost({ t: 'buy', id: 'eraser' }) }, 'Effacer')));
    const title = { market: 'CHEZ BARNABÉ LE BLAIREAU', tavern: 'AUBERGE DU CRISTAL JOYEUX', forge: "FORGE D'HECTOR" }[kind];
    this.openModal('shop', [el('h3', {}, title), el('p', {}, 'Tes pièces : ', el('span', { class: 'gold' }, h.gold)),
      el('div', { class: 'shop' }, el('div', {}, el('h3', {}, 'JE VENDS'), sell), el('div', {}, el('h3', {}, 'J\'ACHÈTE'), buy))]);
  }

  openTalents() {
    const h = this.hero;
    const W = this.world;
    if (!h) return;
    const pts = talentPoints(W, h.level) - totalSpent(h.talents);
    const voies = W.talents[h.cls] || [];
    const grid = el('div', { class: 'voies' });
    voies.forEach((v, vi) => {
      const spent = spentIn(W, h.talents, h.cls, vi);
      const col = el('div', { class: 'voie', style: { '--c': v.color } }, el('div', { class: 'head' }, spriteCanvas(v.icon, 48), el('div', {}, el('b', {}, v.name), el('i', {}, `${v.sub} — ${spent} ★`))));
      v.tiers.forEach((tier, ti) => tier.forEach((t) => {
        const rank = h.talents[t.id] || 0;
        const can = canLearn(W, h, t.id);
        const locked = spent < ti * 5;
        const val = t.desc.replace('{v}', fmt(Object.values(t.eff)[0], rank || 1));
        col.append(el('div', { class: `tal${locked ? ' lock' : ''}`, title: locked ? `Pose ${ti * 5} étoiles dans cette voie pour l'ouvrir` : val,
          onclick: () => { if (can) { this.net.toHost({ t: 'talent', id: t.id }); play('confirmation_001', 0.5); } else if (!locked && pts <= 0) this.toast({ text: 'Plus d\'étoile : monte de niveau !', s: 'error_005' }); } },
          spriteCanvas(t.icon, 40), el('div', {}, el('b', {}, t.name), el('span', { class: 'stars' }, '★'.repeat(rank) + '☆'.repeat(t.max - rank)), el('small', {}, locked ? `🔒 ${ti * 5} ★ dans la voie` : val))));
      }));
      grid.append(col);
    });
    const head = h.level < W.talentLevel
      ? el('p', { class: 'points' }, `Les Étoiles d'Or arrivent au niveau ${W.talentLevel} !`)
      : el('p', { class: 'points' }, `★ ${pts} étoile(s) à placer`);
    this.openModal('talents', [el('h3', {}, `ÉTOILES D'OR — ${W.classes[h.cls].name.toUpperCase()}`), head, grid,
      el('p', {}, el('button', { class: 'btn ghost small', onclick: () => this.net.toHost({ t: 'reset_talents' }) }, '🧽 Gomme Magique (reprendre toutes mes étoiles)'))]);
  }

  // ------------------------------------------------------------ énigmes (néerlandais lu à voix haute)
  openPuzzle(npcId) {
    const npc = this.world.npcById[npcId];
    const pz = npc.puzzle;
    const h = this.hero;
    const W = this.world;
    const say = () => speak([...(pz.intro || []).map((t) => ({ text: t, lang: 'fr' })), { text: pz.nl, lang: 'nl' }, { text: pz.fr, lang: 'fr' }]);
    const content = [
      el('div', { class: 'speaker' }, spriteCanvas(npc.anim ? npc.anim[0] : npc.sprite, 96, npc.tint || null),
        el('button', { class: 'btn ghost', onclick: () => speak([{ text: pz.nl, lang: 'nl' }, { text: pz.fr, lang: 'fr' }]) }, '🔊 Réécouter')),
      el('div', { class: 'nl' }, pz.nl),
      el('div', { class: 'fr' }, pz.fr),
    ];
    this.puzzle = { npcId, basket: 0 };
    if (pz.type === 'give') {
      const it = W.items[pz.item];
      const want = el('div', { class: 'want' });
      for (let i = 0; i < pz.n; i++) want.append(spriteCanvas(it.sprite, 56, it.tint || null));
      const basket = el('div', { class: 'basket' }, el('span', { style: { color: 'var(--muted)' } }, 'Mets les objets dans le panier 🧺'));
      const bag = el('div', { class: 'want' });
      const have = h.inv[pz.item] || 0;
      const refresh = () => {
        basket.innerHTML = '';
        if (!this.puzzle.basket) basket.append(el('span', { style: { color: 'var(--muted)' } }, 'Clique sur tes objets pour les mettre dans le panier 🧺'));
        for (let i = 0; i < this.puzzle.basket; i++) {
          basket.append(el('button', { class: 'pick', onclick: () => { this.puzzle.basket--; play('drop_001'); refresh(); } }, spriteCanvas(it.sprite, 48, it.tint || null)));
        }
        bag.innerHTML = '';
        for (let i = 0; i < have - this.puzzle.basket; i++) {
          bag.append(el('button', { class: 'pick', onclick: () => { this.puzzle.basket++; play('pluck_001', 0.4); speak([{ text: String(this.puzzle.basket), lang: 'nl' }]); refresh(); } }, spriteCanvas(it.sprite, 48, it.tint || null)));
        }
        if (!have) bag.append(el('span', { style: { color: 'var(--muted)' } }, `Tu n'as pas encore de ${it.name.toLowerCase()} (${it.nl}). Va en chercher !`));
      };
      refresh();
      content.push(el('div', { style: { color: 'var(--muted)' } }, 'Il veut :'), want, basket, el('div', { style: { color: 'var(--muted)' } }, 'Ton sac :'), bag,
        el('button', { class: 'btn', style: { fontSize: '22px', marginTop: '8px' }, onclick: () => this.net.toHost({ t: 'give', npc: npcId, n: this.puzzle.basket }) }, 'Donner 🧺'));
    } else {
      const pic = pz.picture;
      const groups = el('div', { class: 'groups' });
      for (let gi = 0; gi < pic.groups; gi++) {
        const g = el('div', { class: 'group' });
        for (let i = 0; i < pic.per; i++) g.append(spriteCanvas(pic.icon, 32));
        groups.append(g);
      }
      const levers = el('div', { class: 'levers' });
      for (const o of pz.options) levers.append(el('button', { class: 'lever', onclick: () => { play('metalClick', 0.5); this.net.toHost({ t: 'answer', npc: npcId, value: o }); } }, o));
      content.push(groups, levers);
    }
    content.push(el('div', { class: 'result' }));
    const win = this.openModal('puzzle', [el('div', { class: 'puzzle' }, ...content)]);
    this.puzzleWin = win;
    say();
  }

  openWorldMap() {
    const sc = this.scene;
    const curZone = sc?.zoneId || 'village';

    const regions = [
      { id: 'volcano', name: 'Volcan Fumant', lvl: '56-60', x: 420, y: 55, w: 150, h: 70, col: '#3a1a14', stroke: '#ff5522', icon: '🌋' },
      { id: 'snow', name: 'Pics Enneigés', lvl: '50-56', x: 230, y: 70, w: 155, h: 75, col: '#223246', stroke: '#88ccff', icon: '❄️' },
      { id: 'cave', name: 'Grotte aux Champignons', lvl: '10-16', x: 610, y: 120, w: 175, h: 65, col: '#231834', stroke: '#c77dff', icon: '🍄' },
      { id: 'village', name: 'Fleur-des-Bois', lvl: '1-6', x: 280, y: 190, w: 160, h: 85, col: '#1e4020', stroke: '#68d350', icon: '🏡' },
      { id: 'forest', name: 'Forêt des Lucioles', lvl: '6-12', x: 470, y: 195, w: 165, h: 80, col: '#16331a', stroke: '#40b050', icon: '🌲' },
      { id: 'westfall', name: "Marche de l'Ouest", lvl: '15-24', x: 95, y: 220, w: 160, h: 80, col: '#3d2e14', stroke: '#e6b23b', icon: '🌾' },
      { id: 'cove', name: 'Port-aux-Mouettes', lvl: '20-28', x: 75, y: 335, w: 165, h: 80, col: '#153040', stroke: '#38bdf8', icon: '⚓' },
      { id: 'duskwood', name: 'Bois de la Pénombre', lvl: '24-33', x: 275, y: 315, w: 165, h: 80, col: '#16152b', stroke: '#818cf8', icon: '🕷️' },
      { id: 'swamp', name: 'Marais des Brumes', lvl: '33-42', x: 475, y: 310, w: 160, h: 85, col: '#223020', stroke: '#a3e635', icon: '🐸' },
      { id: 'jungle', name: 'Jungle de Strangleronce', lvl: '42-50', x: 370, y: 415, w: 190, h: 80, col: '#0d2d18', stroke: '#10b981', icon: '🌴' },
    ];

    const connections = [
      ['village', 'forest'],
      ['forest', 'cave'],
      ['forest', 'westfall'],
      ['westfall', 'duskwood'],
      ['westfall', 'cove'],
      ['duskwood', 'swamp'],
      ['swamp', 'jungle'],
      ['swamp', 'snow'],
      ['snow', 'volcano'],
    ];

    let viewMode = 'world';

    const container = el('div', { class: 'world-map-modal' });
    const title = el('h2', {}, '🗺️ CARTE DU ROYAUME DES GARDIENS DU CRISTAL');
    const sub = el('div', { class: 'sub' }, 'Les 10 Régions du Monde, Niveaux 1 à 60 · Touche M pour fermer');

    const toggleRow = el('div', { style: { display: 'flex', justifyContent: 'center', gap: '10px', marginBottom: '12px' } });
    const btnWorld = el('button', { class: 'btn small', onclick: () => { viewMode = 'world'; redraw(); } }, '🌍 Carte du Monde');
    const btnZone = el('button', { class: 'btn ghost small', onclick: () => { viewMode = 'zone'; redraw(); } }, `📍 Région Actuelle (${sc?.zone?.name || 'Village'})`);
    toggleRow.append(btnWorld, btnZone);

    const canvasWrap = el('div', { class: 'world-map-canvas-wrap' });
    const canvas = document.createElement('canvas');
    canvas.width = 860; canvas.height = 520;
    canvasWrap.append(canvas);

    const legendRow = el('div', { class: 'world-map-legend' },
      el('span', {}, el('span', { class: 'dot-marker', style: { background: '#ffd166', boxShadow: '0 0 6px #ffd166' } }), ' Votre position'),
      el('span', {}, el('span', { class: 'dot-marker', style: { background: '#60a5fa' } }), ' Membres du groupe'),
      el('span', {}, '⚡ Quêtes actives'),
      el('span', {}, '--- Sentiers du Royaume'),
    );

    const closeBtn = el('button', { class: 'btn ghost small close', onclick: () => this.closeModal() }, '✕');

    container.append(closeBtn, title, sub, toggleRow, canvasWrap, legendRow);

    const redraw = () => {
      btnWorld.className = viewMode === 'world' ? 'btn small' : 'btn ghost small';
      btnZone.className = viewMode === 'zone' ? 'btn small' : 'btn ghost small';
      const ctx = canvas.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      if (viewMode === 'zone') {
        ctx.fillStyle = '#0a0714'; ctx.fillRect(0, 0, canvas.width, canvas.height);
        if (this.mmBase) {
          const s = Math.min((canvas.width - 40) / this.mmBase.width, (canvas.height - 40) / this.mmBase.height);
          const ox = (canvas.width - this.mmBase.width * s) / 2;
          const oy = (canvas.height - this.mmBase.height * s) / 2;
          ctx.drawImage(this.mmBase, ox, oy, this.mmBase.width * s, this.mmBase.height * s);
          if (sc?.me) {
            const px = ox + (sc.me.x / TILE) * s;
            const py = oy + (sc.me.y / TILE) * s;
            ctx.fillStyle = '#ffd166';
            ctx.beginPath(); ctx.arc(px, py, 6, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
            ctx.font = 'bold 13px Fredoka, Nunito, sans-serif'; ctx.fillStyle = '#ffffff'; ctx.textAlign = 'center';
            ctx.fillText(this.hero?.name || 'Moi', px, py - 10);
          }
        }
        return;
      }

      ctx.fillStyle = '#0c0817'; ctx.fillRect(0, 0, canvas.width, canvas.height);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.12)'; ctx.lineWidth = 2;
      for (let r = 80; r < 900; r += 70) {
        ctx.beginPath(); ctx.arc(80, 500, r, -Math.PI / 2, 0); ctx.stroke();
      }

      const regMap = Object.fromEntries(regions.map((r) => [r.id, r]));
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.45)';
      ctx.lineWidth = 3;
      ctx.setLineDash([6, 6]);
      for (const [fromId, toId] of connections) {
        const a = regMap[fromId], b = regMap[toId];
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x + a.w / 2, a.y + a.h / 2);
        ctx.lineTo(b.x + b.w / 2, b.y + b.h / 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);

      for (const r of regions) {
        const isCurrent = curZone === r.id;
        ctx.fillStyle = r.col;
        ctx.strokeStyle = isCurrent ? '#ffd166' : r.stroke;
        ctx.lineWidth = isCurrent ? 3 : 1.5;

        if (isCurrent) {
          ctx.shadowColor = '#ffd166';
          ctx.shadowBlur = 14;
        } else {
          ctx.shadowBlur = 0;
        }

        ctx.beginPath();
        ctx.roundRect(r.x, r.y, r.w, r.h, 10);
        ctx.fill();
        ctx.stroke();
        ctx.shadowBlur = 0;

        ctx.font = 'bold 15px Fredoka, Nunito, sans-serif';
        ctx.fillStyle = isCurrent ? '#ffd166' : '#f6eedc';
        ctx.textAlign = 'left';
        ctx.fillText(`${r.icon} ${r.name}`, r.x + 10, r.y + 26);

        ctx.font = '600 12px Fredoka, Nunito, sans-serif';
        ctx.fillStyle = 'rgba(246, 238, 220, 0.7)';
        ctx.fillText(`Niv. ${r.lvl}`, r.x + 12, r.y + 45);

        const hasQuest = this.world.quests.some((q) => q.zone === r.id && questState(this.world, this.party, q) === 'active');
        if (hasQuest) {
          ctx.font = 'bold 18px Fredoka, sans-serif';
          ctx.fillStyle = '#ffd166';
          ctx.fillText('⚡', r.x + r.w - 24, r.y + 26);
        }

        if (isCurrent) {
          ctx.font = 'bold 11px Fredoka, sans-serif';
          ctx.fillStyle = '#ffd166';
          ctx.fillText('★ VOUS ÊTES ICI', r.x + 12, r.y + 64);
        }
      }

      if (sc?.ents?.players) {
        for (const [pid] of sc.ents.players.entries()) {
          const reg = regMap[curZone];
          if (!reg) continue;
          const isMe = pid === sc.myPid;
          const mx = reg.x + reg.w - 22;
          const my = reg.y + reg.h - 18;
          ctx.fillStyle = isMe ? '#ffd166' : '#60a5fa';
          ctx.beginPath(); ctx.arc(mx, my, isMe ? 6 : 5, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.5; ctx.stroke();
        }
      }
    };

    redraw();
    this.openModal('map', [container]);
  }

  puzzleResult(m) {
    const npc = this.world.npcById[m.npc];
    const pz = npc.puzzle;
    const res = this.puzzleWin?.querySelector('.result');
    if (m.ok) {
      if (res) { res.textContent = `${pz.ok_nl} — ${pz.ok_fr}`; res.style.color = 'var(--ok)'; }
      speak([{ text: pz.ok_nl, lang: 'nl' }, { text: pz.ok_fr, lang: 'fr' }]);
      play('jingles_NES03', 0.5);
      setTimeout(() => { if (this.modalKind === 'puzzle') this.closeModal(); }, 2600);
    } else {
      if (res) { res.textContent = `${pz.ko_nl} — ${pz.ko_fr}`; res.style.color = 'var(--bad)'; }
      this.puzzleWin?.classList.add('shake');
      setTimeout(() => this.puzzleWin?.classList.remove('shake'), 400);
      speak([{ text: pz.ko_nl, lang: 'nl' }, { text: pz.ko_fr, lang: 'fr' }]);
      play('error_005', 0.5);
      if (pz.type === 'give') { this.puzzle.basket = 0; this.openPuzzle(m.npc); }
    }
  }
}

function fmt(per, rank) {
  const v = per * rank;
  if (Math.abs(per) < 1) return Math.round(v * 100);
  return Math.round(v * 10) / 10;
}
