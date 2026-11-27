// Simulation autoritaire du monde : tourne uniquement chez l'hôte (20 ticks/s).
// Monstres (machines à états), projectiles, zones au sol, familiers, quêtes, énigmes, boutique, talents.
import {
  TILE, solidGrid, boxFree, isSolidAt, xpForLevel, heroStats, enemyStats, xpMult, questState,
  canLearn, canCarry, normalizeHero, npcVisible,
} from './world.js';

const TICK = 1 / 20;
const LEASH = 240;
const rand = (a, b) => a + Math.random() * (b - a);
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// distance d'un point à un segment [a,b]
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const l2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}

export class Sim {
  constructor(world, party, io) {
    this.world = world;
    this.party = party;
    this.io = io;                 // { send(pid, msg), save({party, heroes}) }
    this.t = 0;
    this.nid = 1;
    this.players = new Map();
    this.leftHeroes = [];
    this.zs = {};
    for (const [id, zone] of Object.entries(world.zones)) {
      const zs = {
        id, zone, grid: solidGrid(zone, party.flags), enemies: [], projs: [], eprojs: [], drops: [], areas: [],
        nodes: zone.nodes.map((n) => ({ ...n, x: (n.x + 0.5) * TILE, y: (n.y + 0.5) * TILE, until: 0 })),
        secrets: zone.secrets.map((s) => ({ x: s.x * TILE, y: s.y * TILE, until: 0 })),
      };
      zs.spawners = zone.spawners.map((def) => ({ def, timers: Array(def.n).fill(0), alive: new Map() }));
      this.zs[id] = zs;
    }
    this.partyDirty = false;
    this.saveTimer = null;
    this.timer = setInterval(() => this.tick(), TICK * 1000);
  }

  stop() { clearInterval(this.timer); this.flushSave(); }

  // ------------------------------------------------------------ messages des joueurs
  handle(pid, m) {
    if (m.t === 'hello') return this.join(pid, m.hero);
    const P = this.players.get(pid);
    if (!P) return;
    switch (m.t) {
      case 'pos':
        if (P.ko || this.t < P.lockUntil) return;
        P.x = m.x; P.y = m.y; P.fx = m.fx; P.fy = m.fy;
        return;
      case 'jump': P.airUntil = this.t + 0.55; return;
      case 'act': return this.act(P, m.a, m.dx, m.dy, m.target);
      case 'talk': return this.talk(P, m.npc);
      case 'zone': return this.useExit(P, m.exit);
      case 'give': return this.give(P, m.npc, m.n | 0);
      case 'answer': return this.answer(P, m.npc, m.value);
      case 'buy': return this.buy(P, m.id);
      case 'sell': return this.sell(P, m.kind, m.n | 0);
      case 'use': return this.useItem(P, m.kind);
      case 'talent': return this.learn(P, m.id);
      case 'reset_talents':
        P.hero.talents = {};
        this.refresh(P);
        this.io.send(P.pid, { t: 'toast', text: 'Gomme Magique ! Tes étoiles sont revenues.', s: 'confirmation_001' });
        return;
      case 'save':
        this.flushSave();
        this.io.send(P.pid, { t: 'saved' });
        return;
      default:
    }
  }

  join(pid, raw) {
    if (!raw) return;
    let P = this.players.get(pid);
    if (!P) {
      const hero = normalizeHero(this.world, raw);
      const zone = this.world.zones[this.world.start];
      const n = this.players.size;
      P = {
        pid, hero, zone: zone.id, x: (zone.spawn[0] + (n % 3) - 1) * TILE, y: zone.spawn[1] * TILE, fx: 1, fy: 0,
        hp: 1, en: 0, ko: false, koT: 0, revive: 0, invuln: 0, airUntil: 0, lockUntil: 0, healT: 0,
        cds: {}, buffs: {}, form: null, pet: null, heroDirty: false,
      };
      this.players.set(pid, P);
      this.refresh(P, true);
      P.hp = P.st.maxHp; P.en = P.st.maxEn;
      this.makePet(P);
      const c = this.world.classes[hero.cls];
      this.toastAll(`${hero.name} le ${c.name} rejoint l'aventure !`, { icon: hero.sprite, s: 'confirmation_001' }, pid);
    }
    this.io.send(pid, { t: 'welcome', pid, zone: P.zone, x: P.x, y: P.y, party: this.party, hero: P.hero });
  }

  removePlayer(pid) {
    const P = this.players.get(pid);
    if (!P) return;
    this.players.delete(pid);
    this.leftHeroes.push(P.hero);
    this.flushSave();
    this.toastAll(`${P.hero.name} est parti se reposer.`, { s: 'click_002' });
  }

  refresh(P, silent) {
    const old = P.st;
    P.st = heroStats(this.world, P.hero, P.form);
    if (old) {
      P.hp = Math.min(P.st.maxHp, Math.round(P.hp * (P.st.maxHp / old.maxHp)));
      P.en = Math.min(P.st.maxEn, P.en);
    }
    if (P.pet) P.pet.scale = (P.pet.def.scale || 1) * (1 + (P.st.mods.petSize || 0));
    if (!silent) this.heroChanged(P);
  }

  heroChanged(P) { P.heroDirty = true; }

  makePet(P) {
    const defs = this.world.pets[P.hero.cls];
    if (!defs) { P.pet = null; return; }
    const def = defs.find((d) => d.id === P.hero.pet) || defs[0];
    P.pet = { def, x: P.x - 12, y: P.y + 6, atkT: 0, buffUntil: 0, scale: (def.scale || 1) * (1 + (P.st.mods.petSize || 0)) };
  }

  // ------------------------------------------------------------ utilitaires
  playersIn(zid) { return [...this.players.values()].filter((p) => p.zone === zid); }

  fx(zid, data) { for (const p of this.playersIn(zid)) this.io.send(p.pid, { t: 'fx', ...data }); }

  toastAll(text, extra = {}, except = null) {
    for (const p of this.players.values()) if (p.pid !== except) this.io.send(p.pid, { t: 'toast', text, ...extra });
  }

  toastZone(zid, text, extra = {}) {
    for (const p of this.playersIn(zid)) this.io.send(p.pid, { t: 'toast', text, ...extra });
  }

  markParty() { this.partyDirty = true; }

  allHeroes() { return [...[...this.players.values()].map((p) => p.hero), ...this.leftHeroes]; }

  flushSave() {
    if (this.saveTimer) { clearTimeout(this.saveTimer); this.saveTimer = null; }
    const heroes = {};
    for (const h of this.allHeroes()) heroes[h.id] = h;
    this.leftHeroes = [];
    return this.io.save({ party: this.party, heroes });
  }

  scheduleSave() {
    if (!this.saveTimer) this.saveTimer = setTimeout(() => this.flushSave(), 1500);
  }

  setFlag(flag) {
    if (!flag || this.party.flags[flag]) return;
    this.party.flags[flag] = true;
    for (const [f, parts] of Object.entries(this.world.composite || {})) {
      if (!this.party.flags[f] && parts.every((p) => this.party.flags[p])) this.party.flags[f] = true;
    }
    for (const zs of Object.values(this.zs)) zs.grid = solidGrid(zs.zone, this.party.flags);
    this.markParty();
  }

  dmgOut(P, base, isSpell) {
    const m = P.st.mods;
    let d = base * P.st.dmgMul * (1 + (isSpell ? (m.spellPct || 0) : (m.atkPct || 0)));
    if (P.buffs.dmgUp && this.t < P.buffs.dmgUp.until) d *= 1 + P.buffs.dmgUp.v;
    let crit = Math.random() < (m.crit || 0);
    if (P.buffs.stealth && this.t < P.buffs.stealth.until) {
      d *= P.buffs.stealth.bonus; crit = true; P.buffs.stealth = null;
    }
    if (crit) d *= 2;
    return { d, crit };
  }

  durOf(P, v) { return v * (1 + (P.st.mods.durPct || 0)); }
  radOf(P, v) { return v * (1 + (P.st.mods.radiusPct || 0)); }
  healOf(P, v) { return v * (1 + (P.st.mods.healPct || 0)); }

  healPlayer(p, amount, src) {
    if (p.ko) return;
    const before = p.hp;
    p.hp = Math.min(p.st.maxHp, p.hp + amount);
    if (p.hp > before) this.fx(p.zone, { k: 'heal', pid: p.pid, x: p.x, y: p.y, d: Math.round(p.hp - before), src });
  }

  // ------------------------------------------------------------ actions des héros
  attackDef(P) {
    const c = this.world.classes[P.hero.cls];
    if (P.form && c.formAttack?.[P.form]) return c.formAttack[P.form];
    return c.attack;
  }

  act(P, a, dx, dy, targetPid) {
    if (P.ko) return;
    const chosen = targetPid ? this.players.get(targetPid) : null;
    const ally = chosen && chosen.zone === P.zone ? chosen : null;
    const c = this.world.classes[P.hero.cls];
    const def = a === 'attack' ? this.attackDef(P) : c.spells[{ s1: 0, s2: 1, s3: 2 }[a]];
    if (!def) return;
    if (def.lvl && P.hero.level < def.lvl) return;
    const cdr = a === 'attack' ? 0 : (P.st.mods.cdr || 0);
    if (this.t < (P.cds[a] || 0) - 0.12) return;
    if (def.cost && P.en < def.cost) return;
    P.cds[a] = this.t + def.cd * (1 - Math.min(0.5, cdr));
    if (def.cost) P.en -= def.cost;
    if (P.buffs.stealth && a !== 'attack' && def.kind !== 'stealth' && !['bash', 'melee'].includes(def.kind)) P.buffs.stealth = null;
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    const zs = this.zs[P.zone];
    const isSpell = a !== 'attack';
    const base = { pid: P.pid, s: def.sfx, c: def.color };

    switch (def.kind) {
      case 'melee':
      case 'bash': {
        const reach = def.range * (1 + (P.st.mods.reachPct || 0));
        const half = (def.arc / 2) * Math.PI / 180;
        const ang = Math.atan2(dy, dx);
        for (const e of [...zs.enemies]) {
          const d = dist(P.x, P.y, e.x, e.y);
          if (d > reach + e.r) continue;
          let da = Math.abs(Math.atan2(e.y - P.y, e.x - P.x) - ang);
          if (da > Math.PI) da = 2 * Math.PI - da;
          if (d < e.r + 6 || da <= half) {
            const { d: dmg, crit } = this.dmgOut(P, def.dmg, isSpell);
            this.hurtEnemy(zs, e, dmg, P, (e.x - P.x) / (d || 1), (e.y - P.y) / (d || 1), 1, crit);
            if (def.stun) this.stun(e, this.durOf(P, def.stun) + (P.st.mods.stunDur || 0));
          }
        }
        this.fx(P.zone, { k: def.kind === 'bash' ? 'bash' : 'slash', x: P.x, y: P.y, dx, dy, r: reach, ...base });
        break;
      }
      case 'nova': {
        const r = this.radOf(P, def.radius);
        for (const e of [...zs.enemies]) {
          const d = dist(P.x, P.y, e.x, e.y);
          if (d <= r + e.r) {
            const { d: dmg, crit } = this.dmgOut(P, def.dmg, true);
            this.hurtEnemy(zs, e, dmg, P, (e.x - P.x) / (d || 1), (e.y - P.y) / (d || 1), 2, crit);
            if (def.stun) this.stun(e, this.durOf(P, def.stun));
          }
        }
        this.fx(P.zone, { k: 'nova', x: P.x, y: P.y, r, ...base });
        break;
      }
      case 'dash': {
        const x0 = P.x, y0 = P.y;
        let x = x0, y = y0;
        const max = def.dist * (1 + (P.st.mods.dashPct || 0));
        for (let s = 0; s < max; s += 2) {
          if (!boxFree(zs.zone, zs.grid, x + dx * 2, y + dy * 2, 5)) break;
          x += dx * 2; y += dy * 2;
        }
        for (const e of [...zs.enemies]) {
          if (segDist(e.x, e.y, x0, y0, x, y) <= def.width / 2 + e.r) {
            const { d: dmg, crit } = this.dmgOut(P, def.dmg, true);
            this.hurtEnemy(zs, e, dmg, P, dx, dy, 3, crit);
            if (def.stun) this.stun(e, def.stun);
          }
        }
        P.x = x; P.y = y; P.lockUntil = this.t + 0.25; P.invuln = Math.max(P.invuln, this.t + 0.4);
        this.io.send(P.pid, { t: 'tp', zone: P.zone, x, y, dash: true });
        this.fx(P.zone, { k: 'dash', x0, y0, x1: x, y1: y, ...base });
        break;
      }
      case 'proj': {
        const n = (def.count || 1) + (def.count ? (P.st.mods.rapidCount || 0) : 0);
        const spread = (def.spread || 0) * Math.PI / 180;
        const ang = Math.atan2(dy, dx);
        const range = def.range * (1 + (P.st.mods.rangePct || 0));
        for (let i = 0; i < n; i++) {
          const a2 = n === 1 ? ang : ang - spread / 2 + (spread * i) / (n - 1);
          const { d: dmg, crit } = this.dmgOut(P, def.dmg, isSpell);
          zs.projs.push({
            id: this.nid++, kind: def.proj, x: P.x + Math.cos(a2) * 6, y: P.y + Math.sin(a2) * 6,
            vx: Math.cos(a2) * def.speed, vy: Math.sin(a2) * def.speed, life: range / def.speed,
            dmg, crit, aoe: def.aoe ? this.radOf(P, def.aoe) : 0, owner: P.pid, pierce: P.st.mods.pierce || 0, hit: new Set(),
          });
        }
        this.fx(P.zone, { k: 'cast', x: P.x, y: P.y, ...base });
        break;
      }
      case 'heal': {
        const r = this.radOf(P, def.radius);
        for (const p of this.playersIn(P.zone)) {
          if (dist(P.x, P.y, p.x, p.y) > (p === ally ? r * 2 : r)) continue;
          const amount = this.healOf(P, def.heal * p.st.maxHp);
          if (p.ko) this.revive(p, amount);
          else this.healPlayer(p, amount, P.pid);
        }
        this.fx(P.zone, { k: 'healwave', x: P.x, y: P.y, r, ...base });
        break;
      }
      case 'healTarget': {
        let best = P, worst = P.hp / P.st.maxHp;
        for (const p of this.playersIn(P.zone)) {
          if (p.ko || dist(P.x, P.y, p.x, p.y) > def.range) continue;
          const f = p.hp / p.st.maxHp;
          if (f < worst) { worst = f; best = p; }
        }
        if (ally && !ally.ko && dist(P.x, P.y, ally.x, ally.y) <= def.range * 1.5) best = ally;
        this.healPlayer(best, this.healOf(P, def.heal * best.st.maxHp), P.pid);
        this.fx(P.zone, { k: 'beam', x0: P.x, y0: P.y, x1: best.x, y1: best.y, ...base });
        break;
      }
      case 'bubble': {
        let best = P, worst = P.hp / P.st.maxHp;
        for (const p of this.playersIn(P.zone)) {
          if (p.ko || dist(P.x, P.y, p.x, p.y) > def.range) continue;
          const f = p.hp / p.st.maxHp;
          if (f < worst - 0.15) { worst = f; best = p; }
        }
        if (ally && !ally.ko && dist(P.x, P.y, ally.x, ally.y) <= def.range * 1.5) best = ally;
        best.buffs.bubble = this.t + this.durOf(P, def.dur);
        this.fx(P.zone, { k: 'bubble', pid: best.pid, x: best.x, y: best.y, ...base });
        break;
      }
      case 'absorb': {
        const r = this.radOf(P, def.radius);
        for (const p of this.playersIn(P.zone)) {
          if (p.ko || dist(P.x, P.y, p.x, p.y) > (p === ally ? r * 2 : r)) continue;
          p.buffs.absorb = { v: def.amount * p.st.maxHp * (1 + (P.st.mods.absorbPct || 0)), until: this.t + this.durOf(P, def.dur) };
        }
        this.fx(P.zone, { k: 'shieldcast', x: P.x, y: P.y, r, ...base });
        break;
      }
      case 'feather': {
        const r = this.radOf(P, def.radius);
        for (const p of this.playersIn(P.zone)) {
          if (!p.ko && dist(P.x, P.y, p.x, p.y) <= (p === ally ? r * 2 : r)) p.buffs.speedUp = { v: def.speed, until: this.t + this.durOf(P, def.dur) };
        }
        this.fx(P.zone, { k: 'feather', x: P.x, y: P.y, r, ...base });
        break;
      }
      case 'taunt': {
        const r = this.radOf(P, def.radius);
        for (const e of zs.enemies) {
          if (dist(P.x, P.y, e.x, e.y) <= r + e.r) { e.tauntBy = P.pid; e.tauntUntil = this.t + this.durOf(P, def.dur); e.provoked = true; }
        }
        if (def.buff) {
          for (const p of this.playersIn(P.zone)) {
            if (!p.ko && dist(P.x, P.y, p.x, p.y) <= r * 1.3) p.buffs.dmgUp = { v: def.buff, until: this.t + this.durOf(P, def.buffDur) };
          }
        }
        this.fx(P.zone, { k: 'taunt', x: P.x, y: P.y, r, ...base });
        break;
      }
      case 'frost':
      case 'root':
      case 'curse': {
        const cx = P.x + dx * (def.ahead || 0), cy = P.y + dy * (def.ahead || 0);
        const r = this.radOf(P, def.radius);
        for (const e of [...zs.enemies]) {
          if (dist(cx, cy, e.x, e.y) > r + e.r) continue;
          if (def.root) e.rootUntil = this.t + this.durOf(P, def.root) * (e.def.boss ? 0.3 : 1);
          if (def.slow) { e.slowUntil = this.t + this.durOf(P, def.dur); e.slowV = def.slow; }
          if (def.weaken) { e.weakUntil = this.t + this.durOf(P, def.dur); e.weakV = def.weaken; }
          if (def.dmg) {
            const { d: dmg, crit } = this.dmgOut(P, def.dmg, true);
            this.hurtEnemy(zs, e, dmg, P, 0, 0, 0, crit);
          }
        }
        this.fx(P.zone, { k: def.kind, x: cx, y: cy, r, ...base });
        break;
      }
      case 'polymorph': {
        let best = null, bd = def.range;
        for (const e of zs.enemies) {
          const d = dist(P.x, P.y, e.x, e.y);
          const ang = Math.acos(clamp(((e.x - P.x) * dx + (e.y - P.y) * dy) / (d || 1), -1, 1));
          if (d < bd && ang < 1.0) { bd = d; best = e; }
        }
        if (!best) { for (const e of zs.enemies) { const d = dist(P.x, P.y, e.x, e.y); if (d < bd) { bd = d; best = e; } } }
        if (best) {
          if (best.def.boss) { best.slowUntil = this.t + 3; best.slowV = 0.5; } else {
            best.sheepUntil = this.t + this.durOf(P, def.dur);
            best.sheepBy = P.pid;
          }
          this.fx(P.zone, { k: 'sheep', id: best.id, x: best.x, y: best.y, boss: !!best.def.boss, ...base });
        }
        break;
      }
      case 'trap': {
        zs.areas.push({ id: this.nid++, kind: 'trap', x: P.x + dx * def.ahead, y: P.y + dy * def.ahead, r: this.radOf(P, def.radius),
          until: this.t + def.life, root: this.durOf(P, def.root), dmg: this.dmgOut(P, def.dmg, true).d, pid: P.pid, c: def.color });
        this.fx(P.zone, { k: 'cast', x: P.x, y: P.y, ...base });
        break;
      }
      case 'smoke': {
        zs.areas.push({ id: this.nid++, kind: 'smoke', x: P.x, y: P.y, r: this.radOf(P, def.radius), until: this.t + this.durOf(P, def.dur), slow: def.slow, c: def.color });
        for (const e of zs.enemies) if (e.target === P.pid) e.target = null;
        this.fx(P.zone, { k: 'smoke', x: P.x, y: P.y, ...base });
        break;
      }
      case 'stealth': {
        P.buffs.stealth = { until: this.t + this.durOf(P, def.dur), bonus: def.bonus };
        P.buffs.speedUp = { v: def.speed, until: this.t + this.durOf(P, def.dur) };
        for (const e of zs.enemies) if (e.target === P.pid) { e.target = null; e.provoked = false; }
        this.fx(P.zone, { k: 'poof', x: P.x, y: P.y, ...base });
        break;
      }
      case 'pettreat': {
        this.healPlayer(P, this.healOf(P, def.heal * P.st.maxHp), P.pid);
        if (P.pet) { P.pet.buffUntil = this.t + this.durOf(P, def.dur); this.fx(P.zone, { k: 'petbuff', pid: P.pid, x: P.pet.x, y: P.pet.y, ...base }); }
        break;
      }
      case 'portal': {
        if (P.zone === this.world.start) { this.io.send(P.pid, { t: 'toast', text: 'Tu es déjà au village !', s: 'error_005' }); P.cds[a] = 0; P.en += def.cost; return; }
        zs.areas.push({ id: this.nid++, kind: 'portal', x: P.x + dx * 20, y: P.y + dy * 20, r: 10, until: this.t + def.life, c: def.color });
        this.toastZone(P.zone, `${P.hero.name} ouvre un portail vers le village !`, { icon: def.icon, s: 'maximize_008' });
        break;
      }
      case 'form': {
        P.form = P.form === def.form ? null : def.form;
        this.refresh(P);
        if (P.form === 'bear' && def.taunt) {
          for (const e of zs.enemies) {
            if (dist(P.x, P.y, e.x, e.y) <= this.radOf(P, def.taunt) + e.r) { e.tauntBy = P.pid; e.tauntUntil = this.t + 3; e.provoked = true; }
          }
        }
        this.fx(P.zone, { k: 'form', pid: P.pid, x: P.x, y: P.y, form: P.form, ...base });
        break;
      }
      case 'dome': {
        zs.areas.push({ id: this.nid++, kind: 'dome', x: P.x, y: P.y, r: this.radOf(P, def.radius), until: this.t + this.durOf(P, def.dur),
          heal: this.healOf(P, def.heal), pid: P.pid, next: this.t, c: def.color });
        this.fx(P.zone, { k: 'cast', x: P.x, y: P.y, ...base });
        break;
      }
      case 'rain': {
        const cx = P.x + dx * def.ahead, cy = P.y + dy * def.ahead;
        zs.areas.push({ id: this.nid++, kind: 'rain', proj: def.proj, x: cx, y: cy, r: this.radOf(P, def.radius), ticks: def.ticks,
          period: def.period, next: this.t, aoe: def.aoe, dmg: def.dmg, pid: P.pid, until: this.t + def.ticks * def.period + 1, c: def.color });
        break;
      }
      default:
    }
  }

  stun(e, d) { if (!e.def.boss || e.def.big) e.stunUntil = Math.max(e.stunUntil || 0, this.t + (e.def.boss ? d * 0.5 : d)); }

  // ------------------------------------------------------------ dégâts
  hurtEnemy(zs, e, dmg, P, kx, ky, kb = 1, crit = false) {
    if (e.hp <= 0 || e.pacified) return;
    if (e.tickling) { e.tickle = (e.tickle || 0) + 1; this.fx(zs.id, { k: 'tickle', id: e.id, x: e.x, y: e.y }); return; }
    if (e.def.dummy) {
      this.fx(zs.id, { k: 'hit', id: e.id, x: e.x, y: e.y, d: Math.max(1, Math.round(dmg)), crit });
      if (P) this.progress('hit', e.type);
      return;
    }
    if (this.t < e.invulnUntil) { this.fx(zs.id, { k: 'immune', id: e.id, x: e.x, y: e.y }); return; }
    if (e.sheepUntil > this.t) e.sheepUntil = 0;        // un coup réveille le mouton
    e.hp -= dmg;
    e.hitT = this.t;
    if (!e.def.boss && !e.def.noKnock && kb) { e.kx += kx * 110 * kb; e.ky += ky * 110 * kb; }
    if (P) {
      e.provoked = true;
      if (!e.target) e.target = P.pid;
      const ls = P.st?.mods.lifesteal || 0;
      if (ls && !P.ko) P.hp = Math.min(P.st.maxHp, P.hp + dmg * ls);
    }
    this.fx(zs.id, { k: 'hit', id: e.id, x: e.x, y: e.y, d: Math.max(1, Math.round(dmg)), crit });
    if (e.hp <= 0) this.killEnemy(zs, e, P);
  }

  killEnemy(zs, e, killer) {
    if (e.def.ai === 'toad') return this.pacifyToad(zs, e);
    if (e.def.ai === 'dragon') { e.hp = 1; e.tickle = e.tickle || 0; e.tickling = true; return; }
    zs.enemies = zs.enemies.filter((o) => o !== e);
    if (e.spawner) {
      e.spawner.alive.delete(e.id);
      e.spawner.timers[e.slot] = this.t + e.spawner.def.respawn;
    }
    this.fx(zs.id, { k: 'die', id: e.id, x: e.x, y: e.y, type: e.type });
    if (e.summoned) return;
    const coins = e.def.boss ? 12 : Math.random() < 0.6 ? 1 : 0;
    for (let i = 0; i < coins; i++) this.drop(zs, 'coin', e.x + rand(-8, 8), e.y + rand(-8, 8), 1 + Math.floor(e.lvl / 3));
    if (Math.random() < (e.def.boss ? 1 : 0.12)) this.drop(zs, 'heart', e.x + rand(-8, 8), e.y + rand(-8, 8), 0.3);
    if (killer?.st?.mods.sheepCandy && e.sheepBy && Math.random() < killer.st.mods.sheepCandy) this.drop(zs, 'heart', e.x, e.y, 0.3);
    this.party.kills = (this.party.kills || 0) + 1;
    this.progress('kill', e.type);
    this.giveXpZone(zs.id, e.xp, e.lvl);
  }

  drop(zs, kind, x, y, v) {
    if (!boxFree(zs.zone, zs.grid, x, y, 2)) { x = Math.floor(x / TILE) * TILE + 8; y = Math.floor(y / TILE) * TILE + 8; }
    zs.drops.push({ id: this.nid++, kind, x, y, v, until: this.t + 45 });
  }

  hurtPlayer(P, dmg, sx, sy, src = null, opts = {}) {
    if (P.ko || this.t < P.invuln) return false;
    if (opts.ground && this.t < P.airUntil) return false;
    const d = dist(P.x, P.y, sx, sy) || 1;
    if (P.buffs.bubble && this.t < P.buffs.bubble) { this.fx(P.zone, { k: 'block', pid: P.pid, x: P.x, y: P.y }); return false; }
    if (Math.random() < (P.st.mods.dodge || 0)) { this.fx(P.zone, { k: 'dodge', pid: P.pid, x: P.x, y: P.y }); return false; }
    if (Math.random() < (P.st.mods.blink || 0)) {
      const bx = P.x + ((P.x - sx) / d) * 28, by = P.y + ((P.y - sy) / d) * 28;
      const zs = this.zs[P.zone];
      if (boxFree(zs.zone, zs.grid, bx, by, 5)) {
        P.x = bx; P.y = by; P.invuln = this.t + 0.5; P.lockUntil = this.t + 0.2;
        this.io.send(P.pid, { t: 'tp', zone: P.zone, x: bx, y: by, dash: true });
        this.fx(P.zone, { k: 'poof', x: P.x, y: P.y, c: '#a890c8' });
        return false;
      }
    }
    let dmgIn = dmg * (1 - P.st.armor);
    if (P.buffs.absorb && this.t < P.buffs.absorb.until) {
      const a = Math.min(P.buffs.absorb.v, dmgIn);
      P.buffs.absorb.v -= a; dmgIn -= a;
      if (P.buffs.absorb.v <= 0) P.buffs.absorb = null;
      if (dmgIn <= 0) { this.fx(P.zone, { k: 'block', pid: P.pid, x: P.x, y: P.y }); P.invuln = this.t + 0.4; return false; }
    }
    if (src && P.st.mods.thorns) this.hurtEnemy(this.zs[P.zone], src, dmg * P.st.mods.thorns, P, 0, 0, 0);
    P.hp -= dmgIn;
    P.invuln = this.t + (opts.iframes ?? 0.8);
    this.io.send(P.pid, { t: 'hurt', kx: (P.x - sx) / d, ky: (P.y - sy) / d, k: opts.knock ?? 1 });
    this.fx(P.zone, { k: 'phit', pid: P.pid, x: P.x, y: P.y, d: Math.max(1, Math.round(dmgIn)) });
    if (P.hp > 0 && P.hp < P.st.maxHp * 0.3 && (P.hero.inv.potion || 0) > 0) this.drinkPotion(P);
    if (P.hp <= 0) {
      P.hp = 0; P.ko = true; P.koT = this.t; P.revive = 0; P.buffs = {};
      if (P.form) { P.form = null; this.refresh(P); }
      this.fx(P.zone, { k: 'ko', pid: P.pid, x: P.x, y: P.y });
      for (const p of this.playersIn(P.zone)) {
        if (p !== P) this.io.send(p.pid, { t: 'toast', text: `${P.hero.name} est tombé ! Va à côté pour le relever !`, s: 'error_005', icon: P.hero.sprite });
      }
    }
    return true;
  }

  drinkPotion(P) {
    if (!(P.hero.inv.potion > 0) || P.ko) return;
    P.hero.inv.potion--;
    if (!P.hero.inv.potion) delete P.hero.inv.potion;
    this.healPlayer(P, P.st.maxHp * 0.5, P.pid);
    this.io.send(P.pid, { t: 'toast', text: 'Glou glou ! Potion de vie.', s: 'glass_002', icon: 1115 });
    this.heroChanged(P);
  }

  revive(P, hp) {
    P.ko = false; P.revive = 0;
    P.hp = Math.min(P.st.maxHp, Math.max(1, hp));
    P.invuln = this.t + 2;
    this.fx(P.zone, { k: 'revive', pid: P.pid, x: P.x, y: P.y, s: 'confirmation_003' });
  }

  // ------------------------------------------------------------ progression
  giveXpZone(zid, xp, mobL) {
    for (const P of this.playersIn(zid)) this.addXp(P, Math.round(xp * xpMult(P.hero.level, mobL) * (1 + (P.st.mods.xpPct || 0))));
  }

  addXp(P, n) {
    const h = P.hero;
    if (h.level >= this.world.maxLevel || n <= 0) return;
    h.xp += n;
    let up = 0;
    while (h.level < this.world.maxLevel && h.xp >= xpForLevel(h.level)) {
      h.xp -= xpForLevel(h.level);
      h.level++; up++;
    }
    if (h.level >= this.world.maxLevel) h.xp = 0;
    this.heroChanged(P);
    if (!up) return;
    this.refresh(P);
    if (P.ko) this.revive(P, P.st.maxHp);
    P.hp = P.st.maxHp; P.en = P.st.maxEn;
    this.fx(P.zone, { k: 'levelup', pid: P.pid, x: P.x, y: P.y });
    const spell = this.world.classes[h.cls].spells.find((s) => s.lvl === h.level);
    let text = `Niveau ${h.level} !`;
    if (spell) text += ` Nouveau pouvoir : ${spell.name} !`;
    else if (h.level >= this.world.talentLevel) text += ' Tu gagnes une Étoile d\'Or ! (touche T)';
    this.io.send(P.pid, { t: 'toast', text, big: true, icon: spell?.icon, s: 'jingles_NES06' });
    this.toastAll(`${h.name} passe au niveau ${h.level} !`, { icon: h.sprite }, P.pid);
    this.flushSave();
  }

  progress(type, what, count = 1) {
    for (const q of this.world.quests) {
      const st = this.party.quests[q.id];
      if (!st || st.done || q.goal.type !== type || q.goal.what !== what || st.n >= q.goal.n) continue;
      st.n = Math.min(q.goal.n, st.n + count);
      this.markParty();
      if (st.n >= q.goal.n) {
        const giver = this.world.npcById[q.giver];
        this.toastAll(`Objectif réussi ! Retourne voir ${giver.name}.`, { icon: giver.sprite, s: 'jingles_PIZZI01' });
      }
    }
  }

  talk(P, npcId) {
    const npc = this.world.npcById[npcId];
    if (!npc || npc.zone !== P.zone || !npcVisible(npc, this.party.flags)) return;
    const pos = this.npcPos(npc);
    if (dist(P.x, P.y, pos.x, pos.y) > 52) return;
    if (npc.puzzle && !this.party.flags[npc.puzzle.flag]) {
      this.io.send(P.pid, { t: 'puzzle', npc: npcId });
      return;
    }
    let lines = [];
    let completed = null;
    for (const q of this.world.quests) {
      if (q.goal.type !== 'talk' || q.goal.what !== npcId || questState(this.world, this.party, q) !== 'active') continue;
      this.party.quests[q.id].n = q.goal.n;
      this.party.quests[q.id].done = true;
      lines = lines.concat(q.done);
      this.toastAll(`Quête réussie : ${q.title} !`, { icon: q.icon, big: true, s: 'jingles_NES03' });
      for (const p of this.players.values()) this.addXp(p, q.reward?.xp || 0);
      this.markParty();
    }
    const quests = this.world.quests.filter((q) => q.giver === npcId);
    const ready = quests.find((q) => questState(this.world, this.party, q) === 'ready');
    if (ready) {
      completed = ready;
      this.party.quests[ready.id].done = true;
      lines = lines.concat(ready.done);
      const rw = ready.reward || {};
      if (rw.flag) this.setFlag(rw.flag);
      this.toastAll(`Quête réussie : ${ready.title} !`, { icon: ready.icon, big: true, s: 'jingles_NES03' });
      this.markParty();
    }
    const avail = quests.find((q) => questState(this.world, this.party, q) === 'available');
    if (avail) {
      this.party.quests[avail.id] = { n: 0, got: [] };
      if (avail.goal.what === 'shard') this.party.quests[avail.id].n = this.party.shards || 0;
      lines = lines.concat(avail.offer);
      this.toastAll(`Nouvelle quête : ${avail.title}`, { icon: avail.icon, s: 'question_001' });
      this.markParty();
    } else if (!completed) {
      const active = quests.find((q) => questState(this.world, this.party, q) === 'active');
      if (!lines.length) lines = active ? active.progress : npc.lines;
    }
    this.io.send(P.pid, { t: npc.shop && !completed && !avail ? 'shop' : 'dialog', npc: npcId, shop: npc.shop, lines, langs: npc.linesLang });
    if (completed) {
      const rw = completed.reward || {};
      for (const p of this.players.values()) {
        this.addXp(p, rw.xp || 0);
        if (rw.gold) { p.hero.gold += rw.gold; this.heroChanged(p); }
      }
    }
    if (this.partyDirty) this.flushSave();
  }

  npcPos(npc) {
    const w = this.wanderers?.get(npc.id);
    return w ? { x: w.x, y: w.y } : { x: npc.x * TILE, y: npc.y * TILE };
  }

  puzzleDone(P, npc) {
    const pz = npc.puzzle;
    this.setFlag(pz.flag);
    for (const p of this.players.values()) this.addXp(p, pz.xp || 0);
    this.io.send(P.pid, { t: 'puzzleResult', npc: npc.id, ok: true });
    this.toastAll(`${P.hero.name} a résolu l'énigme : ${pz.ok_fr}`, { icon: npc.sprite, big: true, s: 'jingles_NES03' });
    this.fx(P.zone, { k: 'unlock', x: npc.x * TILE, y: npc.y * TILE });
    this.flushSave();
  }

  give(P, npcId, n) {
    const npc = this.world.npcById[npcId];
    const pz = npc?.puzzle;
    if (!pz || pz.type !== 'give' || this.party.flags[pz.flag]) return;
    if (n !== pz.n || (P.hero.inv[pz.item] || 0) < n) {
      this.io.send(P.pid, { t: 'puzzleResult', npc: npcId, ok: false });
      return;
    }
    P.hero.inv[pz.item] -= n;
    if (!P.hero.inv[pz.item]) delete P.hero.inv[pz.item];
    this.heroChanged(P);
    this.puzzleDone(P, npc);
  }

  answer(P, npcId, value) {
    const npc = this.world.npcById[npcId];
    const pz = npc?.puzzle;
    if (!pz || pz.type !== 'riddle' || this.party.flags[pz.flag]) return;
    if (Number(value) !== pz.answer) {
      this.io.send(P.pid, { t: 'puzzleResult', npc: npcId, ok: false });
      this.fx(P.zone, { k: 'poof', x: npc.x * TILE, y: npc.y * TILE, c: '#c8b090' });
      return;
    }
    this.puzzleDone(P, npc);
  }

  buy(P, id) {
    const shop = this.world.shop;
    const h = P.hero;
    const bag = shop.bags.find((b) => b.id === id);
    const armor = shop.armors.find((a) => a.id === id);
    let ok = false;
    if (bag && h.bag < bag.slots && h.gold >= bag.price) { h.gold -= bag.price; h.bag = bag.slots; ok = true; }
    if (id === 'potion' && h.gold >= shop.potion.price && canCarry(h, 'potion')) { h.gold -= shop.potion.price; h.inv.potion = (h.inv.potion || 0) + 1; ok = true; }
    if (armor && h.gold >= armor.price) { h.gold -= armor.price; h.armor = armor.id; ok = true; }
    if (id === 'eraser') { h.talents = {}; this.refresh(P); ok = true; }
    this.io.send(P.pid, { t: 'toast', text: ok ? 'Merci ! Barnabé est content !' : 'Pas assez de pièces… ou pas de place !', s: ok ? 'handleCoins' : 'error_005' });
    if (ok) this.heroChanged(P);
  }

  sell(P, kind, n) {
    const item = this.world.items[kind];
    const have = P.hero.inv[kind] || 0;
    n = Math.min(n || 1, have);
    if (!item || n <= 0) return;
    P.hero.inv[kind] -= n;
    if (!P.hero.inv[kind]) delete P.hero.inv[kind];
    P.hero.gold += item.price * n;
    this.io.send(P.pid, { t: 'toast', text: `+${item.price * n} pièces !`, s: 'handleCoins', icon: 93 });
    this.heroChanged(P);
  }

  useItem(P, kind) {
    if (kind === 'potion') return this.drinkPotion(P);
    const item = this.world.items[kind];
    if (!item?.energy || !(P.hero.inv[kind] > 0) || P.ko) return;
    P.hero.inv[kind]--;
    if (!P.hero.inv[kind]) delete P.hero.inv[kind];
    P.en = Math.min(P.st.maxEn, P.en + item.energy);
    this.fx(P.zone, { k: 'energy', pid: P.pid, x: P.x, y: P.y, s: 'glass_002' });
    this.heroChanged(P);
  }

  learn(P, id) {
    if (!canLearn(this.world, P.hero, id)) return;
    P.hero.talents[id] = (P.hero.talents[id] || 0) + 1;
    this.refresh(P);
    this.fx(P.zone, { k: 'star', pid: P.pid, x: P.x, y: P.y, s: 'confirmation_001' });
  }

  useExit(P, i) {
    const zone = this.world.zones[P.zone];
    const ex = zone.exits[i];
    if (!ex || P.ko) return;
    if (ex.needs && !this.party.flags[ex.needs]) {
      this.io.send(P.pid, { t: 'dialog', npc: null, name: ex.label, lines: ex.closed || ['Fermé.'] });
      return;
    }
    this.teleport(P, ex.to, ex.tx * TILE, ex.ty * TILE);
  }

  teleport(P, zid, x, y) {
    P.zone = zid; P.x = x; P.y = y;
    P.lockUntil = this.t + 0.4;
    P.invuln = this.t + 1.5;
    if (P.pet) { P.pet.x = x - 10; P.pet.y = y + 6; }
    this.io.send(P.pid, { t: 'tp', zone: zid, x, y });
  }

  // ------------------------------------------------------------ boucle
  tick() {
    this.t += TICK;
    const dt = TICK;
    this.updateWanderers(dt);
    for (const zs of Object.values(this.zs)) {
      const here = this.playersIn(zs.id);
      this.spawners(zs, here.length);
      if (!here.length) continue;
      this.updateEnemies(zs, here, dt);
      this.updatePets(zs, here, dt);
      this.updateProjs(zs, dt);
      this.updateEProjs(zs, here, dt);
      this.updateAreas(zs, here, dt);
      this.updatePickups(zs, here);
      this.updatePlayers(zs, here, dt);
      this.snapshot(zs, here);
    }
    if (this.party.shards >= 2 && !this.party.flags.shards2) this.setFlag('shards2');
    if (this.partyDirty) {
      this.partyDirty = false;
      for (const p of this.players.values()) this.io.send(p.pid, { t: 'party', party: this.party });
      this.scheduleSave();
    }
    for (const P of this.players.values()) {
      if (!P.heroDirty) continue;
      P.heroDirty = false;
      this.io.send(P.pid, { t: 'hero', hero: P.hero });
      this.scheduleSave();
    }
  }

  // PNJ amicaux qui se promènent (tout le monde les voit au même endroit)
  updateWanderers(dt) {
    if (!this.wanderers) {
      this.wanderers = new Map();
      for (const n of this.world.npcs) {
        if (n.wander) this.wanderers.set(n.id, { npc: n, x: n.x * TILE, y: n.y * TILE, tx: n.x * TILE, ty: n.y * TILE, next: 0, zone: n.zone });
      }
    }
    for (const w of this.wanderers.values()) {
      const zs = this.zs[w.zone];
      const busy = this.playersIn(w.zone).some((p) => dist(p.x, p.y, w.x, w.y) < 26);
      if (busy) continue;
      if (this.t > w.next) {
        const r = w.npc.wander * TILE;
        w.tx = w.npc.x * TILE + rand(-r, r); w.ty = w.npc.y * TILE + rand(-r, r);
        w.next = this.t + rand(3, 7);
      }
      const d = dist(w.tx, w.ty, w.x, w.y);
      if (d > 2) {
        const nx = w.x + ((w.tx - w.x) / d) * 22 * dt, ny = w.y + ((w.ty - w.y) / d) * 22 * dt;
        if (boxFree(zs.zone, zs.grid, nx, ny, 5)) { w.x = nx; w.y = ny; } else w.next = 0;
      }
    }
  }

  spawners(zs, nPlayers) {
    for (const sp of zs.spawners) {
      const def = sp.def;
      if (def.quest && questState(this.world, this.party, this.world.questById[def.quest]) !== 'active') continue;
      if (def.noflag && this.party.flags[def.noflag]) continue;
      for (let slot = 0; slot < def.n; slot++) {
        if ([...sp.alive.values()].includes(slot)) continue;
        if (this.t < sp.timers[slot]) continue;
        if (nPlayers && this.t > 3 && !def.quest
          && this.playersIn(zs.id).some((p) => dist(p.x, p.y, def.x * TILE, def.y * TILE) < 80)) continue;
        const lvl = Math.round(rand(def.lvl[0], def.lvl[1]));
        const e = this.spawnEnemy(zs, def.type, def.x, def.y, def.r, lvl, nPlayers);
        if (!e) continue;
        e.spawner = sp; e.slot = slot;
        sp.alive.set(e.id, slot);
      }
    }
  }

  spawnEnemy(zs, type, tx, ty, r, lvl, nPlayers) {
    const def = this.world.enemies[type];
    for (let k = 0; k < 25; k++) {
      const x = (tx + rand(-r, r)) * TILE, y = (ty + rand(-r, r)) * TILE;
      if (!def.ghost && !boxFree(zs.zone, zs.grid, x, y, 5)) continue;
      const st = enemyStats(def, lvl);
      let hp = st.hp;
      if (def.boss) hp = Math.round(hp * (0.6 + 0.4 * Math.max(1, nPlayers)));
      const e = {
        id: this.nid++, type, def, lvl, x, y, sx: x, sy: y, r: def.radius || 6, hp, max: hp, dmg: st.dmg, xp: st.xp,
        kx: 0, ky: 0, wx: x, wy: y, nextWander: this.t + rand(0, 2), rootUntil: 0, stunUntil: 0, sheepUntil: 0,
        slowUntil: 0, weakUntil: 0, invulnUntil: 0, hitT: -9, target: null, provoked: false,
        st: 'idle', stT: this.t, cdT: this.t + rand(1, 3), phase: Math.random() * 6, air: 0,
      };
      if (def.ai === 'mushroom') e.cycle0 = this.t + rand(0, 2);
      if (def.ai === 'toad') { e.bossPhase = 1; e.cdT = this.t + 3; }
      zs.enemies.push(e);
      return e;
    }
    return null;
  }

  moveEnemy(zs, e, mx, my, ignoreWalls = false) {
    if (e.def.ghost || ignoreWalls) {
      const nx = clamp(e.x + mx, 8, zs.zone.w * TILE - 8), ny = clamp(e.y + my, 8, zs.zone.h * TILE - 8);
      if (ignoreWalls && !e.def.ghost && isSolidAt(zs.zone, zs.grid, nx, ny)) return;
      e.x = nx; e.y = ny;
      return;
    }
    const r = Math.min(e.r, 7);
    if (boxFree(zs.zone, zs.grid, e.x + mx, e.y, r)) e.x += mx; else e.kx = 0;
    if (boxFree(zs.zone, zs.grid, e.x, e.y + my, r)) e.y += my; else e.ky = 0;
  }

  setState(e, st) { e.st = st; e.stT = this.t; }

  pickTarget(zs, e, alive) {
    const def = e.def;
    if (e.tauntUntil > this.t) {
      const tp = this.players.get(e.tauntBy);
      if (tp && !tp.ko && tp.zone === zs.id) return { p: tp, d: dist(tp.x, tp.y, e.x, e.y) };
      if (typeof e.tauntBy === 'string' && e.tauntBy.startsWith('pet:')) {
        const owner = this.players.get(e.tauntBy.slice(4));
        if (owner?.pet && owner.zone === zs.id) return { p: { x: owner.pet.x, y: owner.pet.y, pid: e.tauntBy, isPet: true }, d: dist(owner.pet.x, owner.pet.y, e.x, e.y) };
      }
    }
    if (def.disp === 'neutral' && !e.provoked) return null;
    const blind = zs.areas.some((a) => a.kind === 'smoke' && dist(a.x, a.y, e.x, e.y) < a.r);
    if (blind) return null;
    let best = null, bd = 1e9;
    for (const p of alive) {
      if (p.buffs.stealth && this.t < p.buffs.stealth.until) continue;
      const d = dist(p.x, p.y, e.x, e.y);
      const range = e.target === p.pid ? def.aggro * 1.6 : def.aggro;
      if (d < range && d < bd) { bd = d; best = p; }
    }
    if (!def.boss && dist(e.x, e.y, e.sx, e.sy) > LEASH) return null;
    return best ? { p: best, d: bd } : null;
  }

  updateEnemies(zs, here, dt) {
    const alive = here.filter((p) => !p.ko);
    for (const e of [...zs.enemies]) {
      const def = e.def;
      if (e.pacified) continue;
      const stunned = this.t < e.stunUntil;
      const sheep = this.t < e.sheepUntil;
      const rooted = this.t < e.rootUntil;
      const feared = this.t < (e.fearUntil || 0);
      let speed = def.speed * (this.t < e.slowUntil ? 1 - e.slowV : 1);
      for (const a of zs.areas) if (a.kind === 'smoke' && dist(a.x, a.y, e.x, e.y) < a.r) speed *= 1 - a.slow;
      const tg = (stunned || sheep) ? null : this.pickTarget(zs, e, alive);
      e.target = tg?.p.pid || null;
      let mx = 0, my = 0;

      if (stunned) {
        // rien : étoiles au-dessus de la tête
      } else if (sheep) {
        if (this.t > e.nextWander) { e.wx = e.x + rand(-20, 20); e.wy = e.y + rand(-20, 20); e.nextWander = this.t + rand(1, 2); }
        const d = dist(e.wx, e.wy, e.x, e.y);
        if (d > 2) { mx = ((e.wx - e.x) / d) * 12; my = ((e.wy - e.y) / d) * 12; }
      } else if (feared && tg) {
        mx = ((e.x - tg.p.x) / (tg.d || 1)) * speed; my = ((e.y - tg.p.y) / (tg.d || 1)) * speed;
      } else if (def.ai === 'hopper') {
        [mx, my] = this.aiHopper(zs, e, tg, speed);
      } else if (def.ai === 'bat') {
        [mx, my] = this.aiBat(zs, e, tg, speed, dt, alive);
      } else if (def.ai === 'mushroom') {
        this.aiMushroom(zs, e, tg, alive);
      } else if (def.ai === 'toad') {
        [mx, my] = this.aiToad(zs, e, tg, speed, alive);
      } else if (def.ai === 'dragon') {
        [mx, my] = this.aiDragon(zs, e, tg, speed, alive);
      } else if (def.dummy) {
        // immobile
      } else if (!rooted) {
        if (tg) {
          mx = ((tg.p.x - e.x) / (tg.d || 1)) * speed;
          my = ((tg.p.y - e.y) / (tg.d || 1)) * speed;
          if (def.fly) { e.phase += dt * 6; mx += Math.cos(e.phase) * 40; my += Math.sin(e.phase * 1.3) * 40; }
          if (tg.d < e.r + 4) { mx *= 0.2; my *= 0.2; }
        } else {
          [mx, my] = this.wander(e, speed);
        }
      }
      if (rooted && def.ai !== 'mushroom') { mx = 0; my = 0; }
      // séparation entre monstres
      if (!def.boss) {
        for (const o of zs.enemies) {
          if (o === e) continue;
          const d = dist(o.x, o.y, e.x, e.y);
          const min = e.r + o.r;
          if (d > 0 && d < min) { mx += ((e.x - o.x) / d) * 30; my += ((e.y - o.y) / d) * 30; }
        }
      }
      this.moveEnemy(zs, e, (mx + e.kx) * dt, (my + e.ky) * dt, def.ai === 'bat' && e.st === 'dive');
      e.kx *= 0.78; e.ky *= 0.78;
      // dégâts de contact
      if (!stunned && !sheep && !e.tickling && def.ai !== 'mushroom' && !(def.ai === 'bat' && e.st !== 'dive' && e.st !== 'cruise')) {
        const weak = this.t < e.weakUntil ? 1 - e.weakV : 1;
        for (const p of alive) {
          if (dist(p.x, p.y, e.x, e.y) < e.r + 5) this.hurtPlayer(p, e.dmg * weak, e.x, e.y, e);
        }
      }
    }
  }

  wander(e, speed) {
    if (this.t > e.nextWander) {
      const rr = ((e.spawner?.def.r || 2) + 1) * TILE;
      e.wx = e.sx + rand(-rr, rr); e.wy = e.sy + rand(-rr, rr);
      e.nextWander = this.t + rand(2, 4.5);
    }
    const d = dist(e.wx, e.wy, e.x, e.y);
    if (d < 3) return [0, 0];
    return [((e.wx - e.x) / d) * speed * 0.45, ((e.wy - e.y) / d) * speed * 0.45];
  }

  // Slime bleu : bonds de 24 px toutes les 1,5 s (pause 0,5 s), crachat de bulle télégraphié (600 ms, CD 4 s)
  aiHopper(zs, e, tg, speed) {
    const since = this.t - e.stT;
    if (e.st === 'spit') {
      if (since >= 0.6) {
        if (tg) {
          const d = tg.d || 1;
          zs.eprojs.push({ id: this.nid++, kind: 'bubble', x: e.x, y: e.y, vx: ((tg.p.x - e.x) / d) * 45, vy: ((tg.p.y - e.y) / d) * 45,
            life: 4, dmg: e.dmg, r: 4, src: e });
        }
        e.cdT = this.t + 4;
        this.setState(e, 'rest');
      }
      return [0, 0];
    }
    if (tg && tg.d < 60 && this.t > e.cdT && e.st !== 'hop') { this.setState(e, 'spit'); return [0, 0]; }
    if (e.st === 'hop') {
      if (since >= 0.35) { this.setState(e, 'rest'); return [0, 0]; }
      return [e.hx, e.hy];
    }
    if (since >= (e.st === 'rest' ? 0.5 : 1.0) || e.st === 'idle') {
      let tx, ty;
      if (tg) { tx = tg.p.x; ty = tg.p.y; } else {
        if (this.t > e.nextWander) { const rr = 40; e.wx = e.sx + rand(-rr, rr); e.wy = e.sy + rand(-rr, rr); e.nextWander = this.t + 3; }
        tx = e.wx; ty = e.wy;
      }
      const d = dist(tx, ty, e.x, e.y);
      if (d > 4 && (tg || since > 1.5)) {
        const step = Math.min(24, d);
        e.hx = ((tx - e.x) / d) * (step / 0.35); e.hy = ((ty - e.y) / d) * (step / 0.35);
        this.setState(e, 'hop');
      }
    }
    return [0, 0];
  }

  // Chauve-souris dorée : vol sinusoïdal (A=12 px, w=4 rad/s), stationnaire 400 ms + ligne jaune, puis piqué
  aiBat(zs, e, tg, speed, dt) {
    const since = this.t - e.stT;
    if (e.st === 'hover') {
      if (since >= 0.4) { this.setState(e, 'dive'); e.air = 0; }
      return [0, 0];
    }
    if (e.st === 'dive') {
      const d = dist(e.ax, e.ay, e.x, e.y);
      if (d < 4 || since > 0.45) { this.setState(e, 'recover'); e.cdT = this.t + 2.2; return [0, 0]; }
      return [((e.ax - e.x) / d) * 230, ((e.ay - e.y) / d) * 230];
    }
    if (e.st === 'recover') {
      e.air = Math.min(16, e.air + dt * 40);
      if (since > 0.7) this.setState(e, 'cruise');
      return [-Math.cos(e.phase) * 20, -30];
    }
    e.air = 16;
    if (!tg) { e.st = 'cruise'; return this.wander(e, speed); }
    if (tg.d < 50 && this.t > e.cdT && !tg.p.isPet) {
      e.ax = tg.p.x; e.ay = tg.p.y;
      this.setState(e, 'hover');
      return [0, 0];
    }
    e.st = 'cruise';
    const d = tg.d || 1;
    const ux = (tg.p.x - e.x) / d, uy = (tg.p.y - e.y) / d;
    e.phase += dt * 4;
    const wob = Math.cos(e.phase) * 12 * 4;        // dérivée de A·sin(wt)
    return [ux * speed - uy * wob, uy * speed + ux * wob];
  }

  // Champignon sauteur : cycle fixe de 5 s, onde de choc 0 -> 48 px en 600 ms, évitable en sautant
  aiMushroom(zs, e, tg, alive) {
    const active = tg || alive.some((p) => dist(p.x, p.y, e.x, e.y) < 140);
    if (!active && e.st === 'idle') { e.cycle0 = this.t; this.setState(e, 'idle'); e.air = 0; return; }
    const c = (this.t - e.cycle0) % 5;
    let st = 'idle';
    if (c >= 3.5 && c < 4.2) st = 'squat';
    else if (c >= 4.2) st = 'jump';
    if (st === 'jump') e.air = Math.min(1, (c - 4.2) / 0.4) * 40 * (c > 4.6 ? 1 - (c - 4.6) / 0.4 : 1);
    else e.air = 0;
    if (e.st === 'jump' && st === 'idle') {
      zs.areas.push({ id: this.nid++, kind: 'wave', x: e.x, y: e.y, r: 0, rmax: 48, born: this.t, until: this.t + 0.6, dmg: e.dmg, hit: new Set(), src: e });
      this.fx(zs.id, { k: 'smash', x: e.x, y: e.y, s: 'chop' });
      e.recoverUntil = this.t + 1.2;
    }
    if (e.st !== st) this.setState(e, st);
  }

  // Koning Pad : 3 phases, langue collante blocable, pluie de spores et nénuphars, défaite pacifique
  aiToad(zs, e, tg, speed, alive) {
    const since = this.t - e.stT;
    const zone = zs.zone;
    const center = { x: zone.arenaCenter[0] * TILE, y: zone.arenaCenter[1] * TILE };
    if (e.bossPhase === 1 && e.hp <= e.max * 0.5) {
      e.bossPhase = 2;
      this.setState(e, 'bjump');
      e.jx0 = e.x; e.jy0 = e.y;
      e.invulnUntil = this.t + 10.8;
      this.fx(zs.id, { k: 'bossjump', id: e.id, x0: e.x, y0: e.y, x1: center.x, y1: center.y });
      return [0, 0];
    }
    if (e.st === 'bjump') {
      const k = Math.min(1, since / 0.8);
      e.x = e.jx0 + (center.x - e.jx0) * k; e.y = e.jy0 + (center.y - e.jy0) * k;
      e.air = Math.sin(k * Math.PI) * 50;
      if (k >= 1) {
        e.air = 0;
        this.setState(e, 'spores');
        zs.areas.push({ id: this.nid++, kind: 'spores', x: center.x, y: center.y, r: 400, born: this.t, until: this.t + 10, warn: 3, dmg: 2 * (1 + 0.25 * (e.lvl - 1)), next: this.t + 3 });
        this.toastZone(zs.id, 'Iedereen op de groene bladeren! — Tout le monde sur les feuilles vertes !', { big: true, s: 'question_001', nl: 'Iedereen op de groene bladeren!', speak: true });
      }
      return [0, 0];
    }
    if (e.st === 'spores') {
      if (since >= 10) { e.bossPhase = 3; this.setState(e, 'idle'); e.cdT = this.t + 1.5; }
      return [0, 0];
    }
    if (this.t < e.stunUntil) return [0, 0];
    const fast = e.bossPhase === 3;
    if (e.st === 'aim') {
      // la ligne rouge reste fixe pour qu'on puisse l'esquiver ; seule une provocation la redirige vers le tank
      if (e.tauntUntil > this.t && tg && tg.p.pid === e.tauntBy) {
        const d = tg.d || 1, len = Math.min(160, d + 30);
        e.ax = e.x + ((tg.p.x - e.x) / d) * len; e.ay = e.y + ((tg.p.y - e.y) / d) * len;
        e.aimTarget = tg.p.pid;
      }
      if (since >= (fast ? 0.8 : 1.2)) {
        this.setState(e, 'shoot');
        this.tongue(zs, e, alive);
      }
      return [0, 0];
    }
    if (e.st === 'shoot') {
      if (since >= 0.5) { this.setState(e, 'idle'); e.cdT = this.t + (fast ? 2 : 3); }
      return [0, 0];
    }
    if (e.st === 'burp') {
      if (since >= 0.5) { this.setState(e, 'idle'); }
      return [0, 0];
    }
    if (!tg) return [0, 0];
    if (this.t > e.cdT) {
      if (Math.random() < 0.7) {
        const d = tg.d || 1;
        const len = Math.min(160, d + 30);
        e.ax = e.x + ((tg.p.x - e.x) / d) * len; e.ay = e.y + ((tg.p.y - e.y) / d) * len;
        e.aimTarget = tg.p.pid;
        this.setState(e, 'aim');
        return [0, 0];
      }
      this.setState(e, 'burp');
      e.cdT = this.t + 2.5;
      for (let i = -1; i <= 1; i++) {
        const a = Math.atan2(tg.p.y - e.y, tg.p.x - e.x) + i * 0.4;
        zs.eprojs.push({ id: this.nid++, kind: 'burp', x: e.x, y: e.y, vx: Math.cos(a) * 50, vy: Math.sin(a) * 50, life: 3.5, dmg: e.dmg * 0.8, r: 6, src: e, boom: 20 });
      }
      if (fast) {
        for (let i = 0; i < 2; i++) {
          const p = alive[Math.floor(Math.random() * alive.length)];
          zs.areas.push({ id: this.nid++, kind: 'sporezone', x: p.x, y: p.y, r: 22, born: this.t, until: this.t + 2.6, warn: 1.6, dmg: e.dmg, next: this.t + 1.6, hit: new Set() });
        }
      }
      return [0, 0];
    }
    // déplacement lourd par saccades
    const hop = Math.sin((this.t - e.stT) * 4) > 0.3;
    if (!hop || tg.d < e.r + 10) return [0, 0];
    return [((tg.p.x - e.x) / tg.d) * speed * 2.2, ((tg.p.y - e.y) / tg.d) * speed * 2.2];
  }

  tongue(zs, e, alive) {
    const ax = e.x, ay = e.y, bx = e.ax, by = e.ay;
    // un protecteur sur la trajectoire bloque la langue : Clang ! et le boss est étourdi 2 s
    let blocker = null;
    for (const p of alive) {
      const guarding = (p.buffs.bubble && this.t < p.buffs.bubble) || (p.buffs.absorb && this.t < p.buffs.absorb.until)
        || p.form === 'bear' || (e.tauntBy === p.pid && e.tauntUntil > this.t);
      const protector = guarding || ['warrior', 'paladin'].includes(p.hero.cls);
      // la cible elle-même ne bloque que si elle est en posture défensive (tank qui a provoqué, bulle, bouclier, ours)
      if (p.pid === e.aimTarget && !guarding) continue;
      if (protector && segDist(p.x, p.y, ax, ay, bx, by) < 12) { blocker = p; break; }
    }
    if (!blocker) {
      for (const p of alive) {
        if (!p.pet) continue;
        if (segDist(p.pet.x, p.pet.y, ax, ay, bx, by) < 10 && dist(p.pet.x, p.pet.y, ax, ay) < dist(bx, by, ax, ay)) { blocker = { pet: true, x: p.pet.x, y: p.pet.y, hero: p.hero }; break; }
      }
    }
    if (blocker) {
      e.stunUntil = this.t + 2;
      this.setState(e, 'stun');
      this.fx(zs.id, { k: 'clang', x: blocker.x, y: blocker.y, id: e.id, s: 'metalLatch' });
      this.toastZone(zs.id, `Clang ! ${blocker.hero.name} bloque la langue ! Koning Pad est tout étourdi !`, { s: 'metalLatch' });
      this.fx(zs.id, { k: 'tongue', id: e.id, x0: ax, y0: ay, x1: (blocker.x + ax) / 2 + (blocker.x - ax) / 2, y1: blocker.y, blocked: true });
      return;
    }
    this.fx(zs.id, { k: 'tongue', id: e.id, x0: ax, y0: ay, x1: bx, y1: by, s: 'pluck_001' });
    for (const p of alive) {
      if (segDist(p.x, p.y, ax, ay, bx, by) < 10) this.hurtPlayer(p, e.dmg * 1.5, bx, by, e, { knock: -1.2 });
    }
  }

  pacifyToad(zs, e) {
    e.hp = 1; e.pacified = true;
    this.fx(zs.id, { k: 'pacified', id: e.id, x: e.x, y: e.y, s: 'jingles_NES12' });
    zs.areas = zs.areas.filter((a) => a.kind !== 'spores' && a.kind !== 'sporezone');
    zs.eprojs = [];
    setTimeout(() => {
      zs.enemies = zs.enemies.filter((o) => o !== e);
      if (e.spawner) e.spawner.alive.delete(e.id);
      this.setFlag('pad_pacified');
      for (const p of this.players.values()) {
        if (p.hero.bag < 8) { p.hero.bag = 8; this.heroChanged(p); }
      }
      this.toastAll('Koning Pad bâille, s\'assoit… et crache un grand coffre doré ! Chaque héros reçoit un sac de voyage (Reistas) !', { big: true, icon: 1089, s: 'jingles_NES03' });
      this.giveXpZone(zs.id, e.xp, e.lvl);
      this.flushSave();
    }, 2200);
  }

  // Grigri : boules de suie, petits gluants, et à 0 PV… on le chatouille !
  aiDragon(zs, e, tg, speed, alive) {
    if (e.tickling) {
      if (e.tickle >= 12 + 8 * alive.length) {
        zs.enemies = zs.enemies.filter((o) => o !== e);
        this.setFlag('grigri');
        this.party.shards = Math.max(this.party.shards || 0, 2) + 1;
        this.progress('collect', 'shard');
        this.fx(zs.id, { k: 'pacified', id: e.id, x: e.x, y: e.y, s: 'jingles_NES12' });
        this.toastAll('Hihihi ! Grigri rit aux éclats et rend le dernier morceau du Cristal !', { big: true, icon: 21003, s: 'jingles_NES03' });
        this.giveXpZone(zs.id, e.xp, e.lvl);
        this.flushSave();
      }
      return [0, 0];
    }
    if (!tg) return [0, 0];
    if (this.t > e.cdT) {
      e.cdT = this.t + (e.hp < e.max * 0.4 ? 1.8 : 2.6);
      const base = Math.atan2(tg.p.y - e.y, tg.p.x - e.x);
      for (let i = -2; i <= 2; i++) {
        zs.eprojs.push({ id: this.nid++, kind: 'soot', x: e.x, y: e.y, vx: Math.cos(base + i * 0.3) * 70, vy: Math.sin(base + i * 0.3) * 70, life: 4, dmg: e.dmg, r: 5, src: e });
      }
      this.fx(zs.id, { k: 'cast', x: e.x, y: e.y, s: 'maximize_008' });
    }
    if (!e.summonT || this.t > e.summonT) {
      e.summonT = this.t + 12;
      for (let i = 0; i < 2; i++) {
        const s = this.spawnEnemy(zs, 'slime', e.x / TILE, e.y / TILE, 2.5, Math.max(1, e.lvl - 4), 1);
        if (s) s.summoned = true;
      }
    }
    if (tg.d < e.r + 12) return [0, 0];
    return [((tg.p.x - e.x) / tg.d) * speed, ((tg.p.y - e.y) / tg.d) * speed];
  }

  updatePets(zs, here, dt) {
    for (const P of here) {
      const pet = P.pet;
      if (!pet) continue;
      const buffed = this.t < pet.buffUntil;
      let target = null, bd = 90;
      if (!P.ko) {
        for (const e of zs.enemies) {
          if (e.pacified || this.t < e.sheepUntil) continue;
          const d = dist(P.x, P.y, e.x, e.y);
          if (d < bd && (e.target || e.provoked || e.def.disp !== 'neutral')) { bd = d; target = e; }
        }
      }
      let tx = P.x - 12 * (P.fx || 1), ty = P.y + 6;
      const ranged = pet.def.ranged;
      if (target) {
        const d = dist(pet.x, pet.y, target.x, target.y);
        if (!ranged || d > 70) { tx = target.x; ty = target.y; }
        else { tx = pet.x; ty = pet.y; }
        const period = (ranged ? 1.2 : 1.0) / (1 + (P.st.mods.petSpeed || 0)) / (buffed ? 1.5 : 1);
        if (this.t > pet.atkT && ((ranged && d < 75) || (!ranged && d < target.r + 10))) {
          pet.atkT = this.t + period;
          const dmg = this.world.classes[P.hero.cls].attack.dmg * 0.7 * P.st.dmgMul * (1 + (P.st.mods.petPct || 0)) * (buffed ? 1.6 : 1);
          if (ranged) {
            zs.projs.push({ id: this.nid++, kind: 'petfire', x: pet.x, y: pet.y, vx: ((target.x - pet.x) / d) * 150, vy: ((target.y - pet.y) / d) * 150,
              life: 0.8, dmg, aoe: 0, owner: P.pid, pierce: 0, hit: new Set() });
          } else {
            this.hurtEnemy(zs, target, dmg, P, (target.x - pet.x) / (d || 1), (target.y - pet.y) / (d || 1), 0.5);
            this.fx(zs.id, { k: 'petbite', x: target.x, y: target.y });
          }
          if (Math.random() < (P.st.mods.petTaunt || 0)) { target.tauntBy = `pet:${P.pid}`; target.tauntUntil = this.t + 2.5; }
        }
      }
      const d = dist(tx, ty, pet.x, pet.y);
      if (d > 120) { pet.x = P.x - 10; pet.y = P.y + 6; continue; }
      if (d > 3) {
        const sp = Math.min(d * 4, (target ? 85 : 75) * (buffed ? 1.4 : 1));
        const nx = pet.x + ((tx - pet.x) / d) * sp * dt, ny = pet.y + ((ty - pet.y) / d) * sp * dt;
        if (boxFree(zs.zone, zs.grid, nx, pet.y, 4)) pet.x = nx;
        if (boxFree(zs.zone, zs.grid, pet.x, ny, 4)) pet.y = ny;
        pet.fx = tx < pet.x ? -1 : 1;
      }
    }
  }

  updateProjs(zs, dt) {
    const keep = [];
    for (const pr of zs.projs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      let hit = null;
      for (const e of zs.enemies) {
        if (pr.hit.has(e.id) || e.pacified) continue;
        if (dist(pr.x, pr.y, e.x, e.y - (e.air || 0) * 0.5) < e.r + 4) { hit = e; break; }
      }
      const wall = isSolidAt(zs.zone, zs.grid, pr.x, pr.y);
      const P = this.players.get(pr.owner);
      if (hit && !pr.aoe) {
        const l = Math.hypot(pr.vx, pr.vy) || 1;
        pr.hit.add(hit.id);
        if (hit.tickling) hit.tickle++;
        this.hurtEnemy(zs, hit, pr.dmg, P, pr.vx / l, pr.vy / l, 0.6, pr.crit);
        if (pr.pierce-- > 0) { keep.push(pr); continue; }
        continue;
      }
      if (hit || wall || pr.life <= 0) {
        if (pr.aoe) {
          for (const e of [...zs.enemies]) {
            const d = dist(pr.x, pr.y, e.x, e.y);
            if (d <= pr.aoe + e.r) {
              if (e.tickling) e.tickle++;
              this.hurtEnemy(zs, e, pr.dmg, P, (e.x - pr.x) / (d || 1), (e.y - pr.y) / (d || 1), 1.5, pr.crit);
            }
          }
          this.fx(zs.id, { k: 'explode', x: pr.x, y: pr.y, r: pr.aoe, s: 'chop' });
        } else if (wall || pr.life <= 0) {
          this.fx(zs.id, { k: 'fizzle', x: pr.x, y: pr.y, kind: pr.kind });
        }
        continue;
      }
      keep.push(pr);
    }
    zs.projs = keep;
  }

  updateEProjs(zs, here, dt) {
    const keep = [];
    for (const pr of zs.eprojs) {
      pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
      let done = pr.life <= 0 || isSolidAt(zs.zone, zs.grid, pr.x, pr.y);
      for (const p of here) {
        if (done || p.ko) continue;
        if (dist(p.x, p.y, pr.x, pr.y) < pr.r + 5) { this.hurtPlayer(p, pr.dmg, pr.x, pr.y, null); done = true; }
      }
      if (done) {
        if (pr.boom) for (const p of here) if (!p.ko && dist(p.x, p.y, pr.x, pr.y) < pr.boom) this.hurtPlayer(p, pr.dmg * 0.5, pr.x, pr.y);
        this.fx(zs.id, { k: 'pop', x: pr.x, y: pr.y, kind: pr.kind });
        continue;
      }
      keep.push(pr);
    }
    zs.eprojs = keep;
  }

  updateAreas(zs, here, dt) {
    const keep = [];
    const pads = (zs.zone.lilypads || []).map(([x, y]) => ({ x: x * TILE, y: y * TILE }));
    for (const a of zs.areas) {
      if (this.t > a.until && a.kind !== 'rain') continue;
      switch (a.kind) {
        case 'rain':
          while (a.ticks > 0 && this.t >= a.next) {
            const ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * a.r;
            const x = a.x + Math.cos(ang) * rr, y = a.y + Math.sin(ang) * rr;
            const P = this.players.get(a.pid);
            for (const e of [...zs.enemies]) {
              if (dist(x, y, e.x, e.y) <= a.aoe + e.r) this.hurtEnemy(zs, e, P ? this.dmgOut(P, a.dmg, true).d : a.dmg, P, 0, 0, 0);
            }
            this.fx(zs.id, { k: 'impact', proj: a.proj, x, y, r: a.aoe });
            a.ticks--; a.next += a.period;
          }
          if (a.ticks <= 0) continue;
          break;
        case 'dome':
          if (this.t >= a.next) {
            a.next = this.t + 1;
            for (const p of here) if (!p.ko && dist(p.x, p.y, a.x, a.y) <= a.r) this.healPlayer(p, a.heal * p.st.maxHp + 1, a.pid);
          }
          break;
        case 'trap': {
          const e = zs.enemies.find((o) => !o.def.fly && dist(o.x, o.y, a.x, a.y) <= a.r + o.r);
          if (e) {
            for (const o of zs.enemies) if (dist(o.x, o.y, a.x, a.y) <= a.r * 1.4 + o.r) { o.rootUntil = this.t + a.root * (o.def.boss ? 0.3 : 1); this.hurtEnemy(zs, o, a.dmg, this.players.get(a.pid), 0, 0, 0); }
            this.fx(zs.id, { k: 'frost', x: a.x, y: a.y, r: a.r * 1.4, c: a.c, s: 'glass_002' });
            continue;
          }
          break;
        }
        case 'portal':
          for (const p of here) {
            if (!p.ko && dist(p.x, p.y, a.x, a.y) < 14) {
              const z = this.world.zones[this.world.start];
              this.teleport(p, z.id, z.spawn[0] * TILE, z.spawn[1] * TILE);
            }
          }
          break;
        case 'wave': {
          a.r = a.rmax * Math.min(1, (this.t - a.born) / 0.6);
          for (const p of here) {
            if (p.ko || a.hit.has(p.pid)) continue;
            const d = dist(p.x, p.y, a.x, a.y);
            if (Math.abs(d - a.r) < 7 && d <= a.rmax + 4) {
              a.hit.add(p.pid);
              this.hurtPlayer(p, a.dmg, a.x, a.y, a.src, { ground: true, knock: 1.4 });
            }
          }
          break;
        }
        case 'spores':
          if (this.t >= a.next) {
            a.next = this.t + 1;
            for (const p of here) {
              if (p.ko) continue;
              const safe = pads.some((pd) => dist(p.x, p.y, pd.x, pd.y) < 28);
              if (!safe) {
                p.slowUntil = this.t + 1.2;
                this.hurtPlayer(p, a.dmg, p.x, p.y, null, { iframes: 0.2, knock: 0 });
              }
            }
          }
          break;
        case 'sporezone':
          if (this.t >= a.next && this.t - a.born >= a.warn) {
            a.next = this.t + 0.5;
            for (const p of here) if (!p.ko && dist(p.x, p.y, a.x, a.y) < a.r) this.hurtPlayer(p, a.dmg, a.x, a.y, null, { ground: true, knock: 0.5 });
          }
          break;
        default:
      }
      keep.push(a);
    }
    zs.areas = keep;
  }

  visibleItems(zs) {
    const res = [];
    zs.zone.items.forEach((it, idx) => {
      const q = this.world.questById[it.quest];
      const st = this.party.quests[it.quest];
      if (!q || !st || st.done) return;
      if (it.flag && !this.party.flags[it.flag]) return;
      if (it.id && (this.party.got || []).includes(it.id)) return;
      if (st.got?.includes(idx)) return;
      res.push({ idx, ...it, x: it.x * TILE, y: it.y * TILE });
    });
    return res;
  }

  secretVisible(zs, s, here) {
    return here.some((p) => {
      const d = dist(p.x, p.y, s.x, s.y);
      return d < 22 || (this.world.classes[p.hero.cls].finder && d < 80);
    });
  }

  updatePickups(zs, here) {
    zs.drops = zs.drops.filter((d) => d.until > this.t);
    for (const p of here) {
      if (p.ko) continue;
      for (const d of [...zs.drops]) {
        if (dist(p.x, p.y, d.x, d.y) > 12) continue;
        if (d.kind === 'heart' && p.hp >= p.st.maxHp) continue;
        zs.drops = zs.drops.filter((o) => o !== d);
        if (d.kind === 'coin') {
          for (const q of here) { q.hero.gold += Math.max(1, Math.round(d.v * (1 + (q.st.mods.goldPct || 0)))); this.heroChanged(q); }
        }
        if (d.kind === 'heart') this.healPlayer(p, p.st.maxHp * d.v, null);
        this.fx(zs.id, { k: 'pickup', kind: d.kind, x: d.x, y: d.y, pid: p.pid, s: d.kind === 'coin' ? 'handleCoins' : 'glass_002' });
      }
      for (const n of zs.nodes) {
        if (n.until > this.t || dist(p.x, p.y, n.x, n.y) > 11) continue;
        if (!canCarry(p.hero, n.kind)) {
          if (!p.fullWarn || this.t > p.fullWarn) { p.fullWarn = this.t + 4; this.io.send(p.pid, { t: 'toast', text: 'Ton sac est plein ! Va vendre des choses à Barnabé.', s: 'error_005' }); }
          continue;
        }
        n.until = this.t + (['redcap', 'flower', 'berry', 'apple'].includes(n.kind) ? 12 : 40);
        p.hero.inv[n.kind] = (p.hero.inv[n.kind] || 0) + 1;
        this.heroChanged(p);
        this.fx(zs.id, { k: 'pickup', kind: n.kind, x: n.x, y: n.y, pid: p.pid, s: 'pluck_001' });
      }
      for (const s of zs.secrets) {
        if (s.until > this.t || dist(p.x, p.y, s.x, s.y) > 12) continue;
        s.until = this.t + 600;
        const lvl = zs.zone.levels[0];
        for (const q of here) { q.hero.gold += Math.round((5 + 3 * lvl) * (1 + (q.st.mods.goldPct || 0))); this.heroChanged(q); }
        if (canCarry(p.hero, 'gem')) { p.hero.inv.gem = (p.hero.inv.gem || 0) + 1; }
        this.fx(zs.id, { k: 'chest', x: s.x, y: s.y, pid: p.pid, s: 'doorOpen_1' });
        this.toastZone(zs.id, `${p.hero.name} a trouvé un coffre caché ! Des pièces pour tout le monde !`, { icon: 1091, s: 'handleCoins' });
      }
      for (const it of this.visibleItems(zs)) {
        if (dist(p.x, p.y, it.x, it.y) > 13) continue;
        if (it.id) this.party.got = [...(this.party.got || []), it.id];
        else this.party.quests[it.quest].got.push(it.idx);
        if (it.kind === 'shard') {
          this.party.shards = (this.party.shards || 0) + 1;
          this.toastAll(`${p.hero.name} a trouvé un morceau du Cristal ! (${this.party.shards}/3)`, { icon: 21003, big: true, s: 'jingles_NES03' });
        }
        this.fx(zs.id, { k: 'pickup', kind: it.kind, x: it.x, y: it.y, pid: p.pid, s: 'jingles_PIZZI01' });
        this.progress('collect', it.kind);
        this.markParty();
        this.flushSave();
      }
    }
  }

  updatePlayers(zs, here, dt) {
    const alive = here.filter((p) => !p.ko);
    for (const p of here) {
      if (!p.ko) p.en = Math.min(p.st.maxEn, p.en + p.st.enRegen * dt);
      if (p.ko) {
        const helpers = alive.filter((o) => dist(o.x, o.y, p.x, p.y) < 26);
        if (helpers.length) {
          const boost = Math.max(...helpers.map((o) => o.st.mods.reviveSpeed || 0));
          p.revive += dt * (1 + boost) * helpers.length;
          if (p.revive >= 1.5) this.revive(p, Math.ceil(p.st.maxHp / 2));
        } else {
          p.revive = Math.max(0, p.revive - dt);
          if (this.t - p.koT > 10) this.revive(p, Math.ceil(p.st.maxHp / 2));
        }
      }
      for (const h of zs.zone.healers || []) {
        if (!p.ko && p.hp < p.st.maxHp && dist(p.x, p.y, h.x * TILE, h.y * TILE) < h.r * TILE && this.t > p.healT) {
          p.healT = this.t + 0.8;
          this.healPlayer(p, p.st.maxHp * 0.1, null);
          p.en = Math.min(p.st.maxEn, p.en + 1);
        }
      }
    }
    if (here.length && here.every((p) => p.ko && this.t - p.koT > 2)) {
      here.forEach((p, i) => {
        this.revive(p, p.st.maxHp);
        this.teleport(p, zs.id, (zs.zone.spawn[0] + (i % 3) - 1) * TILE, zs.zone.spawn[1] * TILE);
        this.io.send(p.pid, { t: 'toast', text: 'Ouf ! Tout le monde se relève. On réessaie !', s: 'confirmation_001' });
      });
      for (const e of zs.enemies) if (e.def.boss && !e.pacified) { e.hp = e.max; e.bossPhase = 1; e.st = 'idle'; e.invulnUntil = 0; }
      zs.areas = zs.areas.filter((a) => a.kind !== 'spores' && a.kind !== 'sporezone');
    }
  }

  snapshot(zs, here) {
    const r1 = (v) => Math.round(v * 10) / 10;
    const t = this.t;
    const sinceSt = (e) => r1(t - e.stT);
    const msg = {
      t: 'state', z: zs.id, tm: r1(t),
      p: here.map((p) => {
        const b = p.buffs;
        const flags = (b.absorb && t < b.absorb.until ? 1 : 0) | (b.bubble && t < b.bubble ? 2 : 0) | (b.stealth && t < b.stealth.until ? 4 : 0)
          | (t < p.airUntil ? 8 : 0) | (b.speedUp && t < b.speedUp.until ? 16 : 0) | (b.dmgUp && t < b.dmgUp.until ? 32 : 0) | (t < (p.slowUntil || 0) ? 64 : 0);
        return [p.pid, r1(p.x), r1(p.y), p.fx, Math.ceil(p.hp), p.st.maxHp, Math.floor(p.en), p.st.maxEn, p.ko ? 1 : 0, flags,
          p.hero.name, p.hero.cls, p.hero.sprite, p.hero.armor, p.form || '', p.ko ? Math.max(0, Math.ceil(10 - (t - p.koT))) : 0,
          p.ko ? r1(p.revive / 1.5) : 0, p.hero.level,
          b.speedUp && t < b.speedUp.until ? b.speedUp.v : 0];
      }),
      pt: here.filter((p) => p.pet).map((p) => [p.pid, p.pet.def.sprite, r1(p.pet.x), r1(p.pet.y), r1(p.pet.scale), p.pet.fx || 1, t < p.pet.buffUntil ? 1 : 0, p.pet.def.tint || '']),
      e: zs.enemies.map((e) => [e.id, e.type, r1(e.x), r1(e.y), Math.max(0, Math.round((e.hp / e.max) * 100)),
        (t < e.rootUntil ? 1 : 0) | (t < e.stunUntil ? 2 : 0) | (t < e.sheepUntil ? 4 : 0) | (t < e.slowUntil ? 8 : 0)
        | (t < (e.fearUntil || 0) ? 16 : 0) | (t < e.invulnUntil ? 32 : 0) | (e.target ? 64 : 0) | (e.tickling ? 128 : 0) | (e.pacified ? 256 : 0),
        e.lvl, e.st, sinceSt(e), r1(e.air || 0), e.ax != null ? r1(e.ax) : 0, e.ay != null ? r1(e.ay) : 0, e.provoked ? 1 : 0]),
      d: zs.drops.map((d) => [d.id, d.kind, r1(d.x), r1(d.y)]),
      i: this.visibleItems(zs).map((it) => [it.idx, it.kind, it.x, it.y]),
      n: zs.nodes.filter((n) => n.until <= t).map((n, i) => [i, n.kind, n.x, n.y]),
      s: zs.secrets.filter((s) => s.until <= t && this.secretVisible(zs, s, here)).map((s) => [s.x, s.y]),
      pr: zs.projs.map((p) => [p.id, p.kind, r1(p.x), r1(p.y), Math.round(p.vx), Math.round(p.vy)]),
      ep: zs.eprojs.map((p) => [p.id, p.kind, r1(p.x), r1(p.y), Math.round(p.vx), Math.round(p.vy)]),
      a: zs.areas.filter((a) => a.kind !== 'rain').map((a) => [a.id, a.kind, r1(a.x), r1(a.y), r1(a.r), r1(a.until - t), a.c || '',
        a.born != null ? r1(t - a.born) : 0, a.warn || 0]),
      w: this.wanderers ? [...this.wanderers.values()].filter((w) => w.zone === zs.id).map((w) => [w.npc.id, r1(w.x), r1(w.y)]) : [],
    };
    for (const p of here) this.io.send(p.pid, msg);
  }
}
