// Rendu isométrique du monde (Kenney Retro Fantasy Kit + sprites pixel-art), contrôles, effets, lumières.
// La simulation reste en coordonnées « vue de dessus » (TILE = 16 px) ; l'affichage est projeté en 2:1.
import { TILE, SHEETS, decode, cell, flagOpen, solidGrid, boxFree, hash2, heroStats, questState, npcVisible, levelColor } from './world.js';
import { SFX, audio, play, music } from './audio.js';
import { hexToInt, renderCustomLayers } from './sprites.js';
import { CURSORS } from './cursors.js';

const ALLY_KINDS = new Set(['healTarget', 'bubble', 'absorb', 'feather', 'heal']);
const PLAYER_NAME = '#8ff09a';
const HOSTILE = '#ff7a66';
const NEUTRAL = '#ffe36b';
const FONT = 'Fredoka, Nunito, "Segoe UI", sans-serif';
const HX = 25, HY = 12.5;            // demi-largeur / demi-hauteur d'une case isométrique (px)
const SC = 2;                        // échelle des sprites 16 px dans le monde isométrique
const ERX = Math.SQRT2 * HX / TILE;  // un cercle de rayon r (monde) -> ellipse r*ERX × r*ERY
const ERY = Math.SQRT2 * HY / TILE;
const CHUNK = 16;
const now = () => performance.now() / 1000;

export function iso(wx, wy) { return { x: ((wx - wy) / TILE) * HX, y: ((wx + wy) / TILE) * HY }; }
export function fromIso(sx, sy) { return { x: ((sx / HX + sy / HY) / 2) * TILE, y: ((sy / HY - sx / HX) / 2) * TILE }; }
const depthOf = (wx, wy) => ((wx + wy) / TILE) * 10;

// ambiance visuelle par biome (directives #10 et #12)
const GRADES = {
  warm: { sat: 0.15, bright: 1.05, tint: [1.08, 1.0, 0.86] },
  night: { sat: -0.25, bright: 0.85, tint: [0.78, 0.82, 1.12] },
  swamp: { sat: -0.2, bright: 0.92, tint: [0.92, 1.04, 0.9] },
  lush: { sat: 0.25, bright: 1.0, tint: [0.92, 1.06, 0.92] },
  cold: { sat: -0.1, bright: 1.08, tint: [0.94, 1.0, 1.1] },
  ember: { sat: 0.1, bright: 0.95, tint: [1.12, 0.92, 0.85] },
};

const WEATHER_NAMES = {
  clear: 'Ensoleillé',
  rain: 'Pluie douce',
  storm: 'Orage',
  snow: 'Flocons',
  blizzard: 'Blizzard',
  wind: 'Brise de vent',
  fireflies: 'Lucioles',
  fog: 'Brouillard',
  mist: 'Brume',
  embers: 'Braises',
};

export function createGame(world, net, hud, getHero) {
  const scene = new WorldScene(world, net, hud, getHero);
  const phaser = new Phaser.Game({
    type: Phaser.AUTO, parent: 'game', pixelArt: true, roundPixels: true, backgroundColor: '#0d0918',
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    scene: [scene],
  });
  return {
    onNet: (m) => scene.onNet(m),
    scene,
    destroy: () => {
      scene.cleanup?.();
      audio.scene = null;
      phaser.destroy(true);
    },
  };
}

class WorldScene extends Phaser.Scene {
  constructor(world, net, hud, getHero) {
    super('world');
    this.world = world; this.net = net; this.hud = hud; this.getHero = getHero;
    this.queue = [];
    this.ready = false;
    this.keys = new Set();
    this.pressed = new Set();
    this.cds = {};
    this.me = { x: 0, y: 0, fx: 1, fy: 0, kx: 0, ky: 0, airUntil: 0, lastSend: 0, sent: '', attackT: 0 };
    this.party = { quests: {}, flags: {}, shards: 0 };
    this.target = null;
    this.allyTarget = null;
    this.mouseAimT = -9;
    this.snap = null;
    this.combatT = -99;
    this.weatherTimer = 0;
    this.currentWeather = 'clear';
    this.lightningTimer = 12;
    this.dayInfo = { hour: 12, min: 0, phase: 'day', icon: '☀️', isNight: false };
    this.weatherUpdateT = 0;
  }

  preload() {
    for (const s of SHEETS) this.load.spritesheet(s.key, `assets/${s.key}.png`, { frameWidth: s.size, frameHeight: s.size, spacing: s.spacing });
    this.load.spritesheet('iso', 'assets/iso.png', { frameWidth: 96, frameHeight: 96 });
    this.load.json('isoIndex', 'shared/iso.json');
    for (const n of SFX) this.load.audio(n, `assets/sfx/${n}.ogg`);
  }

  create() {
    audio.scene = this;
    this.isoIndex = this.cache.json.get('isoIndex');
    this.makeTextures();
    this.tele = this.add.graphics().setDepth(-5e5 + 1);
    this.arrow = this.add.graphics().setDepth(9e6);
    this.particles = this.add.particles(0, 0, 'dot', {
      speed: { min: 25, max: 90 }, lifespan: 550, scale: { start: 1.1, end: 0 }, alpha: { start: 1, end: 0 }, emitting: false,
    }).setDepth(8e6);
    this.ents = { players: new Map(), enemies: new Map(), drops: new Map(), items: new Map(), nodes: new Map(), secrets: new Map(),
      projs: new Map(), eprojs: new Map(), areas: new Map(), pets: new Map(), npcs: new Map() };
    this.floaters = [];
    this.setupInput();
    this.scale.on('resize', () => this.applyZoom());
    try {
      this.vignette = this.cameras.main.postFX.addVignette(0.5, 0.5, 0.95, 0.25);
      this.grade = this.cameras.main.postFX.addColorMatrix();
    } catch (e) { /* rendu Canvas : pas d'effets */ }
    this.ready = true;
    this.hud.attach(this);
    for (const m of this.queue.splice(0)) this.onNet(m);
  }

  makeTextures() {
    const g = this.make.graphics({ x: 0, y: 0 }, false);
    g.fillStyle(0xffffff).fillCircle(4, 4, 4).generateTexture('dot', 8, 8).clear();
    g.destroy();
    const light = this.textures.createCanvas('light', 128, 128);
    const ctx = light.getContext();
    const grd = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.55, 'rgba(255,255,255,.65)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grd; ctx.fillRect(0, 0, 128, 128); light.refresh();
  }

  isoFrame(name, v = 0) {
    const f = this.isoIndex.frames;
    if (f[`t-${name}-0`] != null) return f[`t-${name}-${v % 3}`];
    if (f[`${name}-0`] != null) return f[`${name}-${v % 2}`] ?? f[`${name}-0`];
    return f[name];
  }

  // ------------------------------------------------------------ animation articulée (directive #13)
  // À partir d'un sprite 16×16 : tête, bras et jambes découpés et déplacés pour créer respiration, marche et attaque.
  animKey(code, custom = null) {
    const { key, frame, sheet } = decode(code);
    if (sheet.size !== 16) return null;
    const cHash = custom ? `${custom.skin || ''}_${custom.hair || ''}_${custom.hairColor || ''}_${custom.clothColor || ''}_${custom.hat || ''}`.replace(/#/g, '') : '';
    const k = cHash ? `anim-${code}-${cHash}` : `anim-${code}`;
    if (this.textures.exists(k)) return k;
    const src = this.textures.getFrame(key, frame);
    const tmp = document.createElement('canvas');
    tmp.width = 16; tmp.height = 16;
    const tc = tmp.getContext('2d');
    tc.drawImage(src.source.image, src.cutX, src.cutY, 16, 16, 0, 0, 16, 16);
    if (custom) renderCustomLayers(tc, custom);
    const px = tc.getImageData(0, 0, 16, 16).data;
    const canvas = document.createElement('canvas');
    canvas.width = 16 * 7; canvas.height = 16;
    const ctx = canvas.getContext('2d');
    const region = (x, y) => {
      if (y <= 6) return 'head';
      if (y >= 12) return x < 8 ? 'legL' : 'legR';
      if (x <= 4) return 'armL';
      if (x >= 11) return 'armR';
      return 'body';
    };
    const FR = [
      {},                                                            // repos 1
      { head: [0, 1], armL: [0, 1], armR: [0, 1] },                  // repos 2 (respiration)
      { head: [0, 1], legL: [0, -2], armL: [1, 1], armR: [-1, -1] }, // marche 1
      { head: [0, 0], legL: [0, -1], legR: [0, 0] },                 // marche 2
      { head: [0, 1], legR: [0, -2], armL: [-1, -1], armR: [1, 1] }, // marche 3
      { head: [0, 0], legR: [0, -1] },                               // marche 4
      { head: [1, 0], armR: [3, -1], armL: [0, 1] },                 // attaque
    ];
    FR.forEach((moves, fi) => {
      const out = ctx.createImageData(16, 16);
      const put = (x, y, i) => {
        if (x < 0 || y < 0 || x > 15 || y > 15) return;
        const o = (y * 16 + x) * 4;
        out.data[o] = px[i]; out.data[o + 1] = px[i + 1]; out.data[o + 2] = px[i + 2]; out.data[o + 3] = px[i + 3];
      };
      for (const layer of ['still', 'moving']) {
        for (let y = 0; y < 16; y++) {
          for (let x = 0; x < 16; x++) {
            const i = (y * 16 + x) * 4;
            if (!px[i + 3]) continue;
            const m = moves[region(x, y)];
            if ((layer === 'still') === !!m) continue;
            put(x + (m ? m[0] : 0), y + (m ? m[1] : 0), i);
          }
        }
      }
      ctx.putImageData(out, fi * 16, 0);
    });
    const tex = this.textures.addCanvas(k, canvas);
    for (let i = 0; i < 7; i++) tex.add(i, 0, i * 16, 0, 16, 16);
    return k;
  }

  // ------------------------------------------------------------ entrées
  setupInput() {
    const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
    this._onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (block.includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (this.hud.onKey(e.code)) this.pressed.delete(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => this.keys.clear();
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    this.input.on('pointerdown', (p, over) => {
      music.unlock();
      if (this.hud.blocking()) return;
      const hit = over.find((o) => o.getData('enemy') != null || o.getData('npc') || o.getData('ally'));
      if (hit?.getData('npc')) { this.talkTo(hit.getData('npc')); return; }
      if (hit?.getData('ally')) { this.setAllyTarget(this.allyTarget === hit.getData('ally') ? null : hit.getData('ally')); return; }
      if (hit?.getData('enemy') != null) this.setTarget({ type: 'enemy', id: hit.getData('enemy') });
      if (p.leftButtonDown()) { this.mouseDown = true; this.mouseAimT = now(); }
    });
    this.input.on('pointerup', () => { this.mouseDown = false; });
    this.input.on('pointermove', (p, over) => {
      this.mouseAimT = now();
      this.updateCursor(over);
    });
    this.input.mouse?.disableContextMenu();
    this.setCursor('default');
  }

  setCursor(kind) {
    if (this._cursorKind === kind) return;
    this._cursorKind = kind;
    const cv = this.game?.canvas;
    if (cv) cv.style.cursor = CURSORS[kind] || CURSORS.default;
  }

  updateCursor(over = []) {
    if (this.hud.blocking()) { this.setCursor('default'); return; }
    let kind = 'default';
    for (const o of over) {
      const eid = o.getData?.('enemy');
      if (eid != null) {
        const e = this.ents?.enemies.get(eid);
        if (e && !(e.flags & 256)) { kind = 'enemy'; break; }
      }
      const nid = o.getData?.('npc');
      if (nid) {
        const npc = this.world.npcById[nid];
        kind = npc?.shop ? 'shop' : 'npc';
        break;
      }
      if (o.getData?.('ally')) { kind = 'ally'; break; }
      if (o.getData?.('loot')) { kind = 'loot'; }
    }
    this.setCursor(kind);
  }

  cleanup() {
    if (this._onKeyDown) window.removeEventListener('keydown', this._onKeyDown);
    if (this._onKeyUp) window.removeEventListener('keyup', this._onKeyUp);
    if (this._onBlur) window.removeEventListener('blur', this._onBlur);
    this._onKeyDown = this._onKeyUp = this._onBlur = null;
    if (this.game?.canvas) this.game.canvas.style.cursor = '';
    this.keys.clear();
    this.pressed.clear();
  }

  setTarget(t) { this.target = t; this.hud.refreshTarget?.(); }
  setAllyTarget(pid) { this.allyTarget = pid; this.target = pid ? { type: 'player', id: pid } : null; this.hud.refreshTarget?.(); }

  applyZoom() {
    const w = this.scale.width, h = this.scale.height;
    const z = Math.max(1, Math.min(2.5, Math.round(Math.min(w / 820, h / 520) * 2) / 2));
    this.cameras.main.setZoom(z);
    this.makeFog();
  }

  // ------------------------------------------------------------ réseau
  onNet(m) {
    if (!this.ready) { this.queue.push(m); return; }
    switch (m.t) {
      case 'welcome':
        this.myPid = m.pid; this.party = m.party; this.hero = m.hero;
        this.buildZone(m.zone); this.placeMe(m.x, m.y);
        break;
      case 'tp':
        if (m.zone !== this.zoneId) this.buildZone(m.zone);
        if (m.dash && this.meEnt) this.tweens.add({ targets: this.me, x: m.x, y: m.y, duration: 120 });
        else this.placeMe(m.x, m.y);
        this.pendingZone = false;
        break;
      case 'state': if (m.z === this.zoneId) { this.snap = m; this.applySnapshot(m); } break;
      case 'party': {
        const before = JSON.stringify(this.party.flags);
        this.party = m.party;
        if (before !== JSON.stringify(m.party.flags)) this.buildZone(this.zoneId, true);
        this.refreshNpcs();
        break;
      }
      case 'hero': this.hero = m.hero; break;
      case 'fx': this.handleFx(m); break;
      case 'hurt':
        this.me.kx = m.kx * 140 * (m.k ?? 1); this.me.ky = m.ky * 140 * (m.k ?? 1);
        this.cameras.main.shake(120, 0.004); this.combatT = now();
        break;
      case 'dialog': case 'puzzle': case 'shop': this.pendingZone = false; break;
      default:
    }
  }

  stats() { return heroStats(this.world, this.getHero(), this.myState()?.[14] || null); }
  myState() { return this.snap?.p.find((p) => p[0] === this.myPid); }

  // ------------------------------------------------------------ construction d'une zone en isométrique
  buildZone(zid, keepEntities = false) {
    const changed = zid !== this.zoneId;
    this.zoneId = zid;
    this.zone = this.world.zones[zid];
    this.grid = solidGrid(this.zone, this.party.flags);
    if (!keepEntities || changed) {
      for (const group of Object.values(this.ents)) {
        for (const e of group.values()) if (e !== this.meEnt) this.destroyEnt(e);
        group.clear();
      }
      if (this.meEnt) this.ents.players.set(this.myPid, this.meEnt);
      this.snap = null;
    }
    for (const c of this.chunks || []) c.objs.forEach((o) => o.destroy());
    this.static?.forEach((o) => o.destroy());
    this.weather?.forEach((o) => o.destroy());
    this.chunks = []; this.static = []; this.weather = []; this.lights = [];
    const z = this.zone;
    const W = this.world;
    const isoCfg = W.iso[z.legend];
    const flags = this.party.flags;
    const chunkOf = new Map();
    const addObj = (tx, ty, o) => {
      const k = `${Math.floor(tx / CHUNK)},${Math.floor(ty / CHUNK)}`;
      let c = chunkOf.get(k);
      if (!c) {
        const cx = Math.floor(tx / CHUNK) * CHUNK, cy = Math.floor(ty / CHUNK) * CHUNK;
        const a = iso(cx * TILE, cy * TILE), b = iso((cx + CHUNK) * TILE, (cy + CHUNK) * TILE);
        const l = iso(cx * TILE, (cy + CHUNK) * TILE), r = iso((cx + CHUNK) * TILE, cy * TILE);
        c = { objs: [], x0: l.x - 64, x1: r.x + 64, y0: a.y - 160, y1: b.y + 64, vis: true };
        chunkOf.set(k, c); this.chunks.push(c);
      }
      c.objs.push(o);
      return o;
    };
    const ground = (tx, ty, frame) => {
      const p = iso((tx + 0.5) * TILE, (ty + 0.5) * TILE);
      return addObj(tx, ty, this.add.image(p.x, p.y, 'iso', frame).setOrigin(0.5, 0.75).setDepth(-1e6 + tx + ty));
    };
    const object = (tx, ty, frame, lift = 0, dd = 0) => {
      const p = iso((tx + 0.5) * TILE, (ty + 0.5) * TILE);
      return addObj(tx, ty, this.add.image(p.x, p.y - lift, 'iso', frame).setOrigin(0.5, 0.75).setDepth(depthOf((tx + 0.5) * TILE, (ty + 0.5) * TILE) + 4 + dd));
    };
    const billboard = (tx, ty, code, scale = SC, tint = null) => {
      const { key, frame, sheet } = decode(code);
      const p = iso((tx + 0.5) * TILE, (ty + 0.5) * TILE);
      const img = this.add.image(p.x, p.y + 2, key, frame).setOrigin(0.5, sheet.size === 32 ? 0.95 : 0.9).setScale(scale).setDepth(depthOf((tx + 0.5) * TILE, (ty + 0.5) * TILE) + 3);
      if (tint) img.setTint(hexToInt(tint));
      return addObj(tx, ty, img);
    };
    const stampAt = new Map();
    for (const st of z.stamps) {
      W.stamps[st.s].forEach((row, yy) => row.forEach((code, xx) => stampAt.set(`${st.x + xx},${st.y + yy}`, { st, xx, yy, code })));
    }
    for (let y = 0; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        const ch = z.rows[y][x];
        const c = cell(z, x, y);
        const v = hash2(x, y);
        if (isoCfg.void && ch === isoCfg.void) continue;
        const open = flagOpen(flags, c);
        let t;
        if (W.bridges[ch] && (!c.gate || open)) t = W.bridges[ch];
        else if (c.water || c.lava || (c.gate && !open && W.bridges[ch])) t = isoCfg.water;
        else if (isoCfg.floors?.[ch]) t = isoCfg.floors[ch];
        else if (isoCfg.fields?.[ch]) t = isoCfg.fields[ch];
        else if (ch === ':' || (c.g?.[0] === 25 && !c.d)) t = isoCfg.path;
        else t = isoCfg.ground === 'grass' ? (v % 5 === 0 ? 'grass2' : 'grass') : isoCfg.ground;
        ground(x, y, this.isoFrame(t, v));
        const sa = stampAt.get(`${x},${y}`);
        if (sa) {
          const b = W.buildings[sa.st.s];
          if (b) {
            const rows = W.stamps[sa.st.s].length;
            const doorCell = sa.yy === rows - 1 && sa.xx === 1;
            object(x, y, this.isoFrame(doorCell ? b[1] : b[0]));
            const h = this.isoIndex.heights[b[0]] || 56;
            object(x, y, this.isoFrame(b[2]), h - 24, 2);
          } else {
            billboard(x, y, sa.code, SC);
          }
          continue;
        }
        const objName = isoCfg.objects[ch];
        if (objName) {
          const f = c.gate && open ? null : this.isoFrame(objName);
          if (f != null) {
            const o = object(x, y, f);
            if (objName.startsWith('tree') || objName.startsWith('shrub')) o.setScale(0.9 + (v % 5) * 0.06).setFlipX(v % 2 === 0);
          }
          if (c.gate && open && c.dOpen != null) billboard(x, y, c.dOpen);
        } else {
          const d = open && c.dOpen != null ? c.dOpen : (c.gate && open ? null : c.d);
          if (d != null) billboard(x, y, d, c.s ? SC : 1.6);
        }
        if (c.glow) {
          const p = iso((x + 0.5) * TILE, (y + 0.5) * TILE);
          const col = c.light ? hexToInt(c.light) : 0x8fe8ff;
          const g = this.add.image(p.x, p.y - 8, 'light').setScale(0.5).setTint(col).setAlpha(0.45).setBlendMode('ADD').setDepth(depthOf((x + 0.5) * TILE, (y + 0.5) * TILE) + 6);
          this.tweens.add({ targets: g, alpha: 0.18, duration: 1100 + (v % 900), yoyo: true, repeat: -1 });
          addObj(x, y, g);
          this.lights.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, r: c.light ? 1.1 : 0.6 });
        }
        if (c.lava && v % 4 === 0) this.lights.push({ x: (x + 0.5) * TILE, y: (y + 0.5) * TILE, r: 0.7 });
      }
    }
    for (const [lx, ly] of z.lilypads || []) {
      const p = iso(lx * TILE, ly * TILE);
      const pad = this.add.graphics().setDepth(-5e5);
      pad.fillStyle(0x0d3d24, 0.9).fillEllipse(p.x, p.y + 3, 26 * ERX * 2.1, 26 * ERY * 2.1);
      pad.fillStyle(0x3fae55, 1).fillEllipse(p.x, p.y, 26 * ERX * 2, 26 * ERY * 2);
      pad.fillStyle(0x7fe07a, 1).fillEllipse(p.x - 10, p.y - 4, 22, 9);
      this.static.push(pad);
    }
    for (const ex of z.exits) {
      const p = iso((ex.x + ex.w / 2) * TILE, (ex.y + ex.h / 2) * TILE);
      this.static.push(this.label(p.x, p.y - 26, `➜ ${ex.label}`, ex.door ? '#ffe9b0' : '#fff2c8', 9e6 - 1, 20));
      if (ex.portal || ex.door) {
        const g = this.add.image(p.x, p.y - 6, 'light').setScale(ex.portal ? 1.1 : 0.45).setTint(ex.portal ? 0x4fb8ff : 0xffd166).setBlendMode('ADD').setAlpha(0.6).setDepth(depthOf((ex.x + 0.5) * TILE, (ex.y + 0.5) * TILE) + 1);
        this.tweens.add({ targets: g, alpha: 0.25, duration: 900, yoyo: true, repeat: -1 });
        g.setVisible(!ex.needs || !!flags[ex.needs]);
        this.static.push(g);
      }
    }
    if (changed || !keepEntities) this.refreshNpcs(true);
    this.setupWeather(z);
    this.applyGrade(z);
    const a = iso(0, z.h * TILE), b = iso(z.w * TILE, 0), c2 = iso(z.w * TILE, z.h * TILE);
    this.cameras.main.setBounds(a.x - 200, -240, b.x - a.x + 400, c2.y + 480);
    this.applyZoom();
    this.cullT = 0;
    if (changed) { this.hud.enterZone(z, this.party); music.setZone(z.music || 'village'); }
  }

  getDayInfo() {
    // 1 journée complète virtuelle = 720 s réelles (12 minutes)
    const sec = (Date.now() / 1000) % 720;
    const ratio = sec / 720;
    const hour = Math.floor(ratio * 24);
    const min = Math.floor((ratio * 24 % 1) * 60);
    let phase = 'day', icon = '☀️';
    if (hour >= 5 && hour < 8) { phase = 'dawn'; icon = '🌅'; }
    else if (hour >= 8 && hour < 18) { phase = 'day'; icon = '☀️'; }
    else if (hour >= 18 && hour < 21) { phase = 'dusk'; icon = '🌇'; }
    else { phase = 'night'; icon = '🌙'; }
    return { hour, min, ratio, phase, icon, isNight: phase === 'night' };
  }

  applyGrade(z) {
    if (!this.grade || !z) return;
    this.grade.reset();
    const g = GRADES[z.grade] || { sat: 0, bright: 1, tint: [1, 1, 1] };
    if (z.indoor) {
      this.grade.saturate(0.12, true);
      this.grade.brightness(1.04, true);
      this.grade.multiply([1.08, 0, 0, 0, 0, 0, 1.0, 0, 0, 0, 0, 0, 0.86, 0, 0, 0, 0, 0, 1, 0], true);
      return;
    }
    const day = this.dayInfo || this.getDayInfo();
    const h = day.hour + day.min / 60;
    let satAdj = 0, brightAdj = 1, tAdj = [1, 1, 1];
    if (h >= 5 && h < 8) {
      // Aube : doré rosé doux
      const p = (h - 5) / 3;
      satAdj = 0.05;
      brightAdj = 0.88 + 0.15 * p;
      tAdj = [1.12, 0.98, 0.88];
    } else if (h >= 8 && h < 18) {
      // Plein jour
      satAdj = 0.12;
      brightAdj = 1.05;
      tAdj = [1.02, 1.0, 0.98];
    } else if (h >= 18 && h < 21) {
      // Crépuscule : pourpre / orangé cuivré
      const p = (h - 18) / 3;
      satAdj = 0.15;
      brightAdj = 1.0 - 0.28 * p;
      tAdj = [1.16, 0.88, 0.96];
    } else {
      // Nuit : indigo étoilé
      satAdj = -0.28;
      brightAdj = 0.72;
      tAdj = [0.72, 0.78, 1.15];
    }
    if (this.currentWeather === 'storm' || this.currentWeather === 'rain') {
      brightAdj *= 0.88;
      satAdj -= 0.1;
    }
    const finalSat = (g.sat || 0) + satAdj;
    const finalBright = (g.bright || 1) * brightAdj;
    const r = (g.tint?.[0] || 1) * tAdj[0];
    const gg = (g.tint?.[1] || 1) * tAdj[1];
    const b = (g.tint?.[2] || 1) * tAdj[2];
    if (finalSat) this.grade.saturate(finalSat, true);
    if (finalBright !== 1) this.grade.brightness(finalBright, true);
    this.grade.multiply([r, 0, 0, 0, 0, 0, gg, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0], true);
  }

  triggerLightning() {
    music.thunder();
    if (!this.flashRect) {
      this.flashRect = this.add.rectangle(0, 0, 4000, 4000, 0xffffff, 0)
        .setScrollFactor(0).setDepth(8.9e6);
    }
    this.flashRect.setAlpha(0.65);
    this.tweens.add({ targets: this.flashRect, alpha: 0, duration: 340, ease: 'Quad.easeOut' });
    this.cameras.main.shake(220, 0.0035);
  }

  setDynamicWeather(kind) {
    this.currentWeather = kind;
    this.weather?.forEach((o) => o.destroy());
    this.weather = [];
    const z = this.zone;
    if (!z || z.indoor) return;
    const w = this.scale.width, h = this.scale.height;
    const add = (cfg) => { const e = this.add.particles(0, 0, 'dot', cfg).setScrollFactor(0).setDepth(8.5e6); this.weather.push(e); return e; };

    if (kind === 'rain' || kind === 'storm') {
      add({
        x: { min: -100, max: w + 200 }, y: -20, lifespan: 1200,
        speedY: { min: 420, max: 620 }, speedX: { min: -160, max: -90 },
        scale: { min: 0.15, max: 0.4 }, alpha: { min: 0.4, max: 0.8 },
        tint: 0xa8c8ff, frequency: kind === 'storm' ? 12 : 28, quantity: kind === 'storm' ? 3 : 2,
      });
    } else if (kind === 'snow' || kind === 'blizzard') {
      add({
        x: { min: -100, max: w + 100 }, y: -20, lifespan: 6000,
        speedY: { min: kind === 'blizzard' ? 70 : 35, max: kind === 'blizzard' ? 140 : 75 },
        speedX: { min: kind === 'blizzard' ? -120 : -25, max: kind === 'blizzard' ? -40 : 25 },
        scale: { min: 0.25, max: 0.65 }, alpha: 0.85,
        frequency: kind === 'blizzard' ? 20 : 40, quantity: kind === 'blizzard' ? 3 : 2,
      });
    } else if (kind === 'wind') {
      add({
        x: { min: -50, max: w + 50 }, y: { min: -50, max: h }, lifespan: 4500,
        speedX: { min: -140, max: -80 }, speedY: { min: 25, max: 65 },
        scale: { start: 0.4, end: 0.1 }, alpha: { start: 0.9, end: 0 },
        tint: [0xa8d05a, 0xffd166, 0x82b842], frequency: 80,
      });
    } else if (kind === 'fireflies') {
      add({
        x: { min: 0, max: w }, y: { min: 0, max: h }, lifespan: 4000,
        frequency: 140, scale: { start: 0.45, end: 0 }, alpha: { start: 1, end: 0 },
        tint: 0xfff27a, blendMode: 'ADD', speedX: { min: -14, max: 14 }, speedY: { min: -14, max: 6 },
      });
    } else if (kind === 'embers') {
      add({
        x: { min: 0, max: w }, y: h + 10, lifespan: 5000, frequency: 60,
        scale: { start: 0.5, end: 0 }, alpha: { start: 0.9, end: 0 },
        tint: [0xff8a2a, 0xffd166], blendMode: 'ADD', speedY: { min: -75, max: -35 }, speedX: { min: -18, max: 18 },
      });
    } else if (kind === 'fog' || kind === 'mist') {
      for (let i = 0; i < 6; i++) {
        const f = this.add.image(Math.random() * w, Math.random() * h, 'light').setScrollFactor(0)
          .setScale(5 + Math.random() * 3, 2.5).setAlpha(kind === 'fog' ? 0.16 : 0.1)
          .setTint(kind === 'fog' ? 0xc8d8b0 : 0x9aa0d0).setDepth(8.4e6);
        this.tweens.add({ targets: f, x: f.x + 200 - Math.random() * 400, duration: 14000 + Math.random() * 8000, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
        this.weather.push(f);
      }
    }
    this.applyGrade(this.zone);
  }

  setupWeather(z) {
    if (z.indoor) {
      this.setDynamicWeather('clear');
      return;
    }
    this.setDynamicWeather(z.weather || 'clear');
  }

  updateWeather(dt) {
    this.weatherUpdateT -= dt;
    if (this.weatherUpdateT <= 0) {
      this.weatherUpdateT = 0.5;
      this.dayInfo = this.getDayInfo();
      this.applyGrade(this.zone);
      const name = WEATHER_NAMES[this.currentWeather] || 'Clair';
      this.hud.updateWeatherClock?.(this.dayInfo, name);
    }
    // Évolution périodique de la météo en extérieur (toutes les ~110s)
    if (!this.zone?.indoor) {
      this.weatherTimer -= dt;
      if (this.weatherTimer <= 0) {
        this.weatherTimer = 90 + Math.random() * 60;
        const optionsByLegend = {
          town: ['clear', 'clear', 'rain', 'wind', 'storm'],
          forest: ['clear', 'fireflies', 'rain', 'wind'],
          westfall: ['clear', 'wind', 'rain', 'storm'],
          duskwood: ['fog', 'mist', 'rain', 'storm'],
          swamp: ['fog', 'rain', 'mist', 'storm'],
          jungle: ['clear', 'rain', 'storm', 'mist'],
          snow: ['snow', 'blizzard', 'clear'],
          volcano: ['embers', 'storm', 'clear'],
        };
        const pool = optionsByLegend[this.zone?.legend] || ['clear', 'rain', 'wind'];
        const next = pool[Math.floor(Math.random() * pool.length)];
        if (next !== this.currentWeather) this.setDynamicWeather(next);
      }
      if (this.currentWeather === 'storm') {
        this.lightningTimer -= dt;
        if (this.lightningTimer <= 0) {
          this.triggerLightning();
          this.lightningTimer = 12 + Math.random() * 20;
        }
      }
    }
  }

  // brouillard de vision autour des héros, dans toutes les zones (directive #13)
  makeFog() {
    this.fog?.destroy();
    const cam = this.cameras.main;
    const w = Math.ceil(this.scale.width / cam.zoom) + 64, h = Math.ceil(this.scale.height / cam.zoom) + 64;
    this.fog = this.add.renderTexture(0, 0, w, h).setOrigin(0, 0).setDepth(8.2e6);
    this.fogStamp = this.make.image({ key: 'light', add: false });
  }

  drawFog() {
    if (!this.fog || !this.zone) return;
    const view = this.cameras.main.worldView;
    const ox = Math.floor(view.x) - 32, oy = Math.floor(view.y) - 32;
    const isNight = this.dayInfo?.isNight && !this.zone.indoor;
    const alpha = this.zone.indoor ? 0.3 : this.zone.dark ? 0.92 : isNight ? 0.88 : 0.78;
    this.fog.setPosition(ox, oy).clear().fill(0x0d0918, alpha);
    const stamp = (wx, wy, s, a = 1) => {
      const p = iso(wx, wy);
      if (p.x < view.x - 260 || p.x > view.right + 260 || p.y < view.y - 260 || p.y > view.bottom + 260) return;
      this.fogStamp.setScale(s, s * 0.62).setAlpha(a);
      this.fog.erase(this.fogStamp, p.x - ox, p.y - oy - 8);
    };
    const vision = this.zone.dark ? 3.8 : isNight ? 5.2 : 6.0;
    for (const e of this.ents.players.values()) {
      stamp(e.x, e.y, vision);
      stamp(e.x, e.y, vision * 0.6);
      if (isNight) stamp(e.x, e.y, 2.6, 0.4); // petite lueur de lanterne du voyageur
    }
    for (const e of this.ents.pets.values()) stamp(e.x, e.y, 1.0, 0.6);
    for (const l of this.lights) {
      const flicker = Math.sin(this.t * 6 + l.x) * 0.12;
      stamp(l.x, l.y, (l.r + (isNight ? 1.0 : 0)) * (2.2 + flicker), isNight ? 1.0 : 0.8);
    }
    for (const e of this.ents.projs.values()) stamp(e.x, e.y, 0.8, 0.8);
    for (const e of this.ents.items.values()) stamp(e.x, e.y, 1.0, 0.7);
  }

  cull() {
    const v = this.cameras.main.worldView;
    for (const c of this.chunks) {
      const vis = c.x1 > v.x && c.x0 < v.right && c.y1 > v.y && c.y0 < v.bottom;
      if (vis !== c.vis) { c.vis = vis; for (const o of c.objs) o.setVisible(vis); }
    }
  }

  refreshNpcs(force = false) {
    if (!this.zone) return;
    for (const n of this.world.npcs) {
      if (n.zone !== this.zoneId) continue;
      const vis = npcVisible(n, this.party.flags);
      let ent = this.ents.npcs.get(n.id);
      if (!vis) { if (ent) { this.destroyEnt(ent); this.ents.npcs.delete(n.id); } continue; }
      if (!ent || force) {
        if (ent) this.destroyEnt(ent);
        ent = this.makeEnt(n.anim ? n.anim[0] : n.sprite, n.x * TILE, n.y * TILE, { scale: n.scale || 1, tint: n.tint, name: n.name, color: PLAYER_NAME });
        ent.spr.setInteractive().setData('npc', n.id);
        ent.anim = n.anim;
        ent.mark = this.label(0, 0, '', '#ffd166', 9e6, 34);
        this.ents.npcs.set(n.id, ent);
      }
      let mark = '';
      const qs = this.world.quests.filter((q) => q.giver === n.id).map((q) => questState(this.world, this.party, q));
      const talkTarget = this.world.quests.some((q) => q.goal.type === 'talk' && q.goal.what === n.id && questState(this.world, this.party, q) === 'active');
      if (qs.includes('ready') || talkTarget) mark = '?';
      else if (qs.includes('available')) mark = '!';
      else if (n.puzzle && !this.party.flags[n.puzzle.flag]) mark = '…';
      else if (n.shop) mark = '$';
      ent.mark.setText(mark).setColor(mark === '?' || mark === '!' ? '#ffd166' : '#d8d0ff');
    }
  }

  placeMe(x, y) {
    this.me.x = x; this.me.y = y; this.me.kx = 0; this.me.ky = 0;
    if (!this.meEnt) {
      const h = this.getHero();
      this.meEnt = this.makeEnt(h.sprite, x, y, { name: h.name, color: '#ffffff', custom: h.custom });
    }
    this.ents.players.set(this.myPid, this.meEnt);
    this.cameras.main.startFollow(this.meEnt.spr, true, 0.15, 0.15, 0, 20);
  }

  // ------------------------------------------------------------ entités
  label(x, y, text, color, depth = 9e6, size = 22) {
    return this.add.text(x, y, text, { fontFamily: FONT, fontSize: `${size}px`, fontStyle: '600', color, stroke: '#0d0918', strokeThickness: 6 })
      .setOrigin(0.5, 1).setScale(0.5).setResolution(2).setDepth(depth);
  }

  makeEnt(code, x, y, o = {}) {
    const scale = (o.scale || 1) * SC;
    const p = iso(x, y);
    const shadow = this.add.ellipse(p.x, p.y, 20 * (o.scale || 1), 8 * (o.scale || 1), 0x0b0716, 0.45).setDepth(-5e5 + 2);
    const ak = this.animKey(code, o.custom);
    const { key, frame, sheet } = decode(code);
    const spr = ak ? this.add.image(p.x, p.y, ak, 0) : this.add.image(p.x, p.y, key, frame);
    spr.setOrigin(0.5, sheet.size === 32 ? 0.95 : 0.92).setScale(sheet.size === 32 ? (o.scale || 1) : scale);
    if (o.tint) spr.setTint(hexToInt(o.tint));
    const ent = { spr, shadow, x, y, tx: x, ty: y, scale: o.scale || 1, code, ak, tintHex: o.tint || null, custom: o.custom || null, extra: [], big: sheet.size === 32 };
    if (o.name) ent.name = this.label(p.x, p.y - 34, o.name, o.color || '#fff');
    ent.bar = this.add.graphics().setDepth(9e6 - 2);
    return ent;
  }

  destroyEnt(e) {
    if (!e) return;
    e.spr?.destroy(); e.shadow?.destroy(); e.name?.destroy(); e.bar?.destroy(); e.mark?.destroy(); e.lvlText?.destroy();
    e.extra?.forEach((x) => x.destroy());
    if (e === this.meEnt) this.meEnt = null;
  }

  setCode(ent, code, tint, custom = null) {
    if (ent.code === code && ent.tintHex === tint && ent.custom === custom) return;
    const ak = this.animKey(code, custom);
    const { key, frame, sheet } = decode(code);
    if (ak) ent.spr.setTexture(ak, 0); else ent.spr.setTexture(key, frame);
    ent.big = sheet.size === 32;
    ent.ak = ak; ent.code = code; ent.tintHex = tint; ent.custom = custom;
    if (tint) ent.spr.setTint(hexToInt(tint)); else ent.spr.clearTint();
  }

  syncMap(map, list, keyFn, create, update) {
    const seen = new Set();
    for (const it of list) {
      const k = keyFn(it);
      seen.add(k);
      let e = map.get(k);
      if (!e) { e = create(it); map.set(k, e); }
      update(e, it);
    }
    for (const [k, e] of map) if (!seen.has(k) && e !== this.meEnt) { this.destroyEnt(e); map.delete(k); }
  }

  applySnapshot(s) {
    const W = this.world;
    this.syncMap(this.ents.players, s.p, (p) => p[0], (p) => {
      if (p[0] === this.myPid && this.meEnt) return this.meEnt;
      const e = this.makeEnt(p[12], p[1], p[2], { name: p[10], color: PLAYER_NAME });
      e.spr.setInteractive().setData('ally', p[0]);
      return e;
    }, (e, p) => {
      e.data = p;
      if (p[0] !== this.myPid) { e.tx = p[1]; e.ty = p[2]; e.fx = p[3]; }
      const armor = W.shop.armors.find((a) => a.id === p[13])?.tint;
      const form = p[14] ? W.forms[p[14]] : null;
      if (form) { this.setCode(e, form.sprite, form.tint || null); e.scale = form.scale; } else { this.setCode(e, p[12], armor || null); e.scale = 1; }
      e.name?.setText(`${p[10]} · ${p[17]}`);
    });
    if (this.meEnt) this.ents.players.set(this.myPid, this.meEnt);
    this.syncMap(this.ents.pets, s.pt, (p) => p[0], (p) => this.makeEnt(p[1], p[2], p[3], { scale: p[4], tint: p[7] || null }), (e, p) => {
      e.tx = p[2]; e.ty = p[3]; e.fx = p[5]; e.scale = p[4]; e.buffed = p[6];
    });
    this.syncMap(this.ents.enemies, s.e, (x) => x[0], (x) => {
      const def = W.enemies[x[1]];
      const e = this.makeEnt(def.anim ? def.anim[0] : def.sprite, x[2], x[3], { scale: def.scale || 1, tint: def.tint });
      e.def = def; e.type = x[1]; e.id = x[0];
      e.spr.setInteractive().setData('enemy', x[0]);
      e.name = this.label(0, 0, def.name, def.disp === 'neutral' ? NEUTRAL : HOSTILE);
      e.lvlText = this.label(0, 0, '', '#fff', 9e6, 20);
      return e;
    }, (e, x) => {
      e.tx = x[2]; e.ty = x[3]; e.hp = x[4]; e.flags = x[5]; e.lvl = x[6];
      if (e.st !== x[7]) { e.st = x[7]; e.stT = now() - x[8]; }
      e.air = x[9]; e.ax = x[10]; e.ay = x[11]; e.provoked = x[12];
    });
    const pk = W.pickups;
    const simple = (code, x, y, scale = SC * 0.8, tint = null) => {
      const e = this.makeEnt(code, x, y, { scale: scale / SC, tint });
      e.spr.setInteractive().setData('loot', true);
      return e;
    };
    this.syncMap(this.ents.drops, s.d, (d) => d[0], (d) => simple(d[1] === 'coin' ? pk.coin : pk.heart, d[2], d[3], 1.4), (e, d) => { e.tx = d[2]; e.ty = d[3]; e.bob = true; });
    this.syncMap(this.ents.items, s.i, (i) => `${i[0]}`, (i) => {
      const e = simple(i[1] === 'shard' ? pk.shard : (W.items[i[1]]?.sprite ?? pk.chest), i[2], i[3], 2);
      const p = iso(i[2], i[3]);
      const g = this.add.image(p.x, p.y - 10, 'light').setScale(0.8).setTint(0x8fe8ff).setBlendMode('ADD').setDepth(depthOf(i[2], i[3]) + 1);
      this.tweens.add({ targets: g, alpha: 0.3, duration: 700, yoyo: true, repeat: -1 });
      e.extra.push(g);
      return e;
    }, (e, i) => { e.tx = i[2]; e.ty = i[3]; e.bob = true; });
    this.syncMap(this.ents.nodes, s.n, (n) => `${n[2]},${n[3]}`, (n) => { const it = W.items[n[1]]; return simple(it.sprite, n[2], n[3], 1.5, it.tint); }, (e, n) => { e.tx = n[2]; e.ty = n[3]; });
    this.syncMap(this.ents.secrets, s.s, (c) => `${c[0]},${c[1]}`, (c) => {
      const e = simple(pk.chest, c[0], c[1], 2);
      const p = iso(c[0], c[1]);
      const g = this.add.image(p.x, p.y - 8, 'light').setScale(0.7).setTint(0xffd166).setBlendMode('ADD').setDepth(depthOf(c[0], c[1]) + 1);
      this.tweens.add({ targets: g, alpha: 0.2, duration: 500, yoyo: true, repeat: -1 });
      e.extra.push(g);
      return e;
    }, (e, c) => { e.tx = c[0]; e.ty = c[1]; });
    const projCreate = (p) => {
      const look = PROJ[p[1]] || PROJ.bolt;
      const e = { x: p[2], y: p[3], vx: p[4], vy: p[5], kind: p[1], look, extra: [] };
      if (look.code != null) {
        const { key, frame } = decode(look.code);
        e.spr = this.add.image(0, 0, key, frame).setScale((look.scale || 0.8) * SC).setDepth(depthOf(p[2], p[3]) + 8);
        if (look.tint) e.spr.setTint(look.tint);
      } else {
        e.spr = this.add.image(0, 0, 'dot').setScale((look.scale || 0.6) * SC).setTint(look.tint).setDepth(depthOf(p[2], p[3]) + 8);
      }
      e.glow = this.add.image(0, 0, 'light').setScale((look.glow || 0.18) * SC).setTint(look.tint || 0xffffff).setBlendMode('ADD');
      e.extra.push(e.glow);
      return e;
    };
    const projUpdate = (e, p) => { e.x = p[2]; e.y = p[3]; e.vx = p[4]; e.vy = p[5]; };
    this.syncMap(this.ents.projs, s.pr, (p) => p[0], projCreate, projUpdate);
    this.syncMap(this.ents.eprojs, s.ep, (p) => p[0], projCreate, projUpdate);
    this.syncMap(this.ents.areas, s.a, (a) => a[0], (a) => ({ g: this.add.graphics().setDepth(-5e5 + (a[1] === 'spores' ? 3 : 4)), kind: a[1], extra: [] }),
      (e, a) => { e.x = a[2]; e.y = a[3]; e.r = a[4]; e.left = a[5]; e.c = a[6]; e.warn = a[8]; e.since = a[7]; e.recv = now(); });
    for (const [id, x, y] of s.w) { const n = this.ents.npcs.get(id); if (n) { n.tx = x; n.ty = y; } }
    for (const e of this.ents.enemies.values()) {
      if ((e.flags & 64) && Math.hypot(e.x - this.me.x, e.y - this.me.y) < 160) this.combatT = now();
      if (e.def.boss && (e.flags & 64) && !(e.flags & 256)) this.bossT = now();
    }
  }

  // ------------------------------------------------------------ boucle
  update(time, delta) {
    const dt = Math.min(0.05, delta / 1000);
    this.t = time / 1000;
    if (!this.zone || !this.meEnt) { this.pressed.clear(); return; }
    const mine = this.myState();
    const ko = mine?.[8] === 1;
    const blocking = this.hud.blocking();
    const st = this.stats();
    // clavier (axes de l'écran) -> déplacement dans le monde : HAUT = vers le haut de l'écran
    let ix = 0, iy = 0;
    if (!blocking && !ko) {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) ix -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) ix += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) iy -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) iy += 1;
    }
    let dx = ix + iy, dy = iy - ix;
    const l = Math.hypot(dx, dy);
    let speed = st.speed * (1 + (mine?.[18] || 0));
    if (mine && (mine[9] & 64)) speed *= 0.5;
    const moving = l > 0;
    if (moving) { dx /= l; dy /= l; this.me.fx = ix !== 0 ? ix : this.me.fx; this.me.fy = dy; this.lastDir = { x: dx, y: dy }; }
    const mx = dx * speed * dt + this.me.kx * dt, my = dy * speed * dt + this.me.ky * dt;
    this.me.kx *= 0.8; this.me.ky *= 0.8;
    if (!ko) {
      if (boxFree(this.zone, this.grid, this.me.x + mx, this.me.y, 5)) this.me.x += mx;
      if (boxFree(this.zone, this.grid, this.me.x, this.me.y + my, 5)) this.me.y += my;
    }
    const n = now();
    if (moving && n - (this.stepT || 0) > 0.34) { this.stepT = n; play(Math.random() < 0.5 ? 'footstep00' : 'footstep01', 0.08); }
    if (!blocking && !ko) {
      if (this.pressed.has('Space') && n > this.me.airUntil) { this.me.airUntil = n + 0.55; this.net.toHost({ t: 'jump' }); play('cloth3', 0.25); }
      if (this.keys.has('Digit1') || this.keys.has('Numpad1') || this.mouseDown) this.tryAct('attack');
      if (this.pressed.has('Digit2') || this.pressed.has('Numpad2')) this.tryAct('s1');
      if (this.pressed.has('Digit3') || this.pressed.has('Numpad3')) this.tryAct('s2');
      if (this.pressed.has('Digit4') || this.pressed.has('Numpad4')) this.tryAct('s3');
      if (this.pressed.has('Digit5') || this.pressed.has('Numpad5')) this.net.toHost({ t: 'use', kind: 'potion' });
      if (this.pressed.has('KeyE') || this.pressed.has('Enter')) this.interact();
      if (this.pressed.has('Tab')) this.cycleTarget();
    }
    if (this.pressed.size) music.unlock();
    this.pressed.clear();
    if (n - this.me.lastSend > 0.066) {
      const s = `${Math.round(this.me.x * 2)},${Math.round(this.me.y * 2)},${this.me.fx}`;
      if (s !== this.me.sent || n - this.me.lastSend > 0.5) {
        this.net.toHost({ t: 'pos', x: Math.round(this.me.x * 10) / 10, y: Math.round(this.me.y * 10) / 10, fx: Math.sign(this.me.fx) || 1, fy: this.me.fy });
        this.me.sent = s; this.me.lastSend = n;
      }
    }
    this.checkExits();
    const air = n < this.me.airUntil ? Math.sin(((this.me.airUntil - n) / 0.55) * Math.PI) * 14 : 0;
    this.drawEnt(this.meEnt, this.me.x, this.me.y, this.me.fx, moving, air, mine, n - this.me.attackT < 0.18);
    for (const [pid, e] of this.ents.players) {
      if (pid === this.myPid) continue;
      e.x += (e.tx - e.x) * Math.min(1, dt * 14); e.y += (e.ty - e.y) * Math.min(1, dt * 14);
      this.drawEnt(e, e.x, e.y, e.fx, Math.hypot(e.tx - e.x, e.ty - e.y) > 0.6, e.data && (e.data[9] & 8) ? 12 : 0, e.data, now() - (e.attackT || 0) < 0.18);
    }
    for (const e of this.ents.pets.values()) {
      e.x += (e.tx - e.x) * Math.min(1, dt * 12); e.y += (e.ty - e.y) * Math.min(1, dt * 12);
      this.drawEnt(e, e.x, e.y, e.fx, Math.hypot(e.tx - e.x, e.ty - e.y) > 0.5, 0, null, false);
      if (e.buffed) e.spr.setTint(0xffd27a); else if (!e.tintHex) e.spr.clearTint();
    }
    for (const e of this.ents.npcs.values()) {
      e.x += (e.tx - e.x) * Math.min(1, dt * 6); e.y += (e.ty - e.y) * Math.min(1, dt * 6);
      this.drawEnt(e, e.x, e.y, e.tx < e.x - 0.3 ? -1 : 1, Math.hypot(e.tx - e.x, e.ty - e.y) > 0.4, 0, null, false);
      if (e.anim) e.spr.setFrame(decode(e.anim[Math.floor(this.t * 2) % e.anim.length]).frame);
      e.mark.setPosition(e.spr.x, e.spr.y - (e.big ? 64 : 16 * SC) * e.scale - 10 + Math.sin(this.t * 4) * 2);
    }
    for (const e of this.ents.enemies.values()) this.drawEnemy(e, dt);
    for (const e of [...this.ents.drops.values(), ...this.ents.items.values(), ...this.ents.nodes.values(), ...this.ents.secrets.values()]) {
      const bob = e.bob ? Math.sin(this.t * 4 + e.tx) * 2 : 0;
      e.x = e.tx; e.y = e.ty;
      const p = iso(e.x, e.y);
      e.spr.setPosition(p.x, p.y - bob).setDepth(depthOf(e.x, e.y) + 2);
      e.shadow.setPosition(p.x, p.y);
      e.extra.forEach((x) => x.setPosition(p.x, p.y - 10));
    }
    for (const group of [this.ents.projs, this.ents.eprojs]) {
      for (const e of group.values()) {
        e.x += e.vx * dt; e.y += e.vy * dt;
        const p = iso(e.x, e.y);
        e.spr.setPosition(p.x, p.y - 12).setDepth(depthOf(e.x, e.y) + 8);
        if (e.look.rot) { const q = iso(e.x + e.vx, e.y + e.vy); e.spr.setRotation(Math.atan2(q.y - p.y, q.x - p.x) + e.look.rot); }
        if (e.look.spin) e.spr.rotation += dt * 10;
        e.glow.setPosition(p.x, p.y - 12).setDepth(depthOf(e.x, e.y) + 7);
      }
    }
    this.drawTelegraphs();
    this.drawGuide();
    this.cullT -= dt;
    if (this.cullT <= 0) { this.cull(); this.cullT = 0.2; }
    this.updateWeather(dt);
    this.drawFog();
    this.updateFloaters(dt);
    music.setCombat(n - (this.bossT || -99) < 4 ? 'boss' : n - this.combatT < 4 ? 'combat' : null);
    this.hud.update(dt);
  }

  drawEnt(e, x, y, fx, moving, air, data, attacking) {
    if (!e) return;
    e.x = x; e.y = y;
    const p = iso(x, y);
    const ko = data && data[8] === 1;
    if (e.ak) e.spr.setFrame(attacking ? 6 : moving ? 2 + (Math.floor(this.t * 9) % 4) : Math.floor(this.t * 1.7) % 2);
    const bob = !e.ak && moving ? Math.abs(Math.sin(this.t * 12)) * 2 : 0;
    const sc = e.big ? e.scale : e.scale * SC;
    e.spr.setPosition(p.x, p.y - bob - air).setFlipX(fx < 0).setDepth(depthOf(x, y) + 5).setScale(sc);
    e.spr.setAngle(ko ? 90 : 0);
    e.spr.setAlpha(data && (data[9] & 4) ? 0.35 : 1);
    if (ko) e.spr.setTint(0x8888aa);
    else if (!e.flashing) { if (e.tintHex) e.spr.setTint(hexToInt(e.tintHex)); else e.spr.clearTint(); }
    e.shadow.setPosition(p.x, p.y).setScale(air ? 0.7 : 1);
    if (e.name) e.name.setPosition(p.x, p.y - (e.big ? 64 : 16 * SC) * e.scale - air - 2).setDepth(9e6 - 3);
    e.bar.clear();
    if (data) {
      const flags = data[9];
      const cy = p.y - 14 - air;
      if (flags & 2) { e.bar.lineStyle(2, 0xffd166, 0.9).strokeEllipse(p.x, cy, 40, 44); e.bar.fillStyle(0xffd166, 0.15).fillEllipse(p.x, cy, 40, 44); }
      if (flags & 1) e.bar.lineStyle(2, 0x8fd8ff, 0.9).strokeEllipse(p.x, cy, 36, 40);
      if (flags & 32) e.bar.fillStyle(0xff8a3c, 0.9).fillTriangle(p.x - 18, cy - 20, p.x - 14, cy - 28, p.x - 10, cy - 20);
      if (ko) {
        // cercle de réanimation bien visible (enfant de 5 ans)
        const prog = data[16] || 0;
        e.bar.lineStyle(5, 0x0d0918, 0.8).strokeEllipse(p.x, p.y, 13 * ERX * 2, 13 * ERY * 2);
        e.bar.lineStyle(4, 0x7ee081, 1).beginPath();
        for (let i = 0; i <= 32 * prog; i++) {
          const a = -Math.PI / 2 + (i / 32) * Math.PI * 2;
          const qx = p.x + Math.cos(a) * 13 * ERX, qy = p.y + Math.sin(a) * 13 * ERY;
          if (i === 0) e.bar.moveTo(qx, qy); else e.bar.lineTo(qx, qy);
        }
        e.bar.strokePath();
      }
      if (this.target?.type === 'player' && this.target.id === data[0]) e.bar.lineStyle(2, 0xffd166, 1).strokeEllipse(p.x, p.y, 34, 16);
    }
  }

  drawEnemy(e, dt) {
    const def = e.def;
    e.x += (e.tx - e.x) * Math.min(1, dt * 12);
    e.y += (e.ty - e.y) * Math.min(1, dt * 12);
    const t = now() - (e.stT || 0);
    const f = e.flags || 0;
    let sx = 1, sy = 1, rot = 0, oy = 0, tint = null, frame = null;
    const air = (e.air || 0) * 1.6;
    const ai = def.ai;
    const moving = Math.hypot(e.tx - e.x, e.ty - e.y) > 0.4;
    if (ai === 'hopper') {
      if (e.st === 'hop') { const k = Math.min(1, t / 0.35); oy = Math.sin(k * Math.PI) * 12; sy = 1.25 - 0.1 * k; sx = 0.85; }
      else if (e.st === 'spit') { const k = Math.min(1, t / 0.6); sx = sy = 1 + 0.35 * k; tint = 0xbfe6ff; }
      else if (e.st === 'rest') { sy = 0.8 + Math.min(0.2, t * 0.5); sx = 1.15 - Math.min(0.15, t * 0.4); }
      else { sy = 1 + Math.sin(this.t * 6) * 0.06; sx = 1 - Math.sin(this.t * 6) * 0.05; }
      frame = 0;
    } else if (ai === 'bat') {
      oy = air || 26;
      if (e.st === 'hover') { sx = 1 + Math.sin(this.t * 60) * 0.25; tint = Math.floor(this.t * 10) % 2 ? 0xff7070 : null; }
      else if (e.st === 'dive') { sx = 0.7; sy = 1.2; oy = 6; }
      else sx = 1 + Math.sin(this.t * 25) * 0.15;
      frame = 0;
    } else if (ai === 'mushroom') {
      if (e.st === 'squat') { sy = 0.55; sx = 1.3; }
      else if (e.st === 'jump') { oy = air; sy = 1.2; sx = 0.85; }
      else sy = 1 + Math.sin(this.t * 3) * 0.04;
    } else if (ai === 'toad') {
      if (e.st === 'aim') { sy = 1.08; sx = 1.05; }
      else if (e.st === 'spores' || e.st === 'bjump') { oy = air; tint = 0xd0ffd0; }
      else if (e.st === 'burp') sx = 1.15;
      else sy = 1 + Math.sin(this.t * 4) * 0.05;
      if (def.anim) e.spr.setFrame(decode(def.anim[Math.floor(this.t * 3) % def.anim.length]).frame);
    } else if (def.anim) {
      e.spr.setFrame(decode(def.anim[Math.floor(this.t * 6) % def.anim.length]).frame);
      if (def.fly || def.boss) oy = 8 + Math.sin(this.t * 3) * 3;
    } else if (def.fly) {
      oy = 18 + Math.sin(this.t * 5 + e.tx) * 4;
    }
    if (f & 128) rot = Math.sin(this.t * 30) * 0.2;
    if (f & 256) { sy = 0.85; sx = 1.1; tint = 0xffffff; }
    if (f & 4) {
      if (!e.sheep) { e.sheep = true; this.setCode(e, 23013, null); }
      if (Math.random() < dt * 0.4) this.floatAt(e.x, e.y, 'Bêêê !', '#ffffff', 20);
    } else if (e.sheep) { e.sheep = false; this.setCode(e, def.anim ? def.anim[0] : def.sprite, def.tint || null); }
    if (f & 8) tint = tint || 0x9fd8ff;
    e.spr.setAlpha(f & 32 ? 0.6 + Math.sin(this.t * 12) * 0.3 : 1);
    if (e.ak && frame == null) frame = moving ? 2 + (Math.floor(this.t * 9) % 4) : Math.floor(this.t * 1.7) % 2;
    if (e.ak && frame != null) e.spr.setFrame(frame);
    const base = e.sheep ? SC : (e.big ? (def.scale || 1) : (def.scale || 1) * SC);
    const p = iso(e.x, e.y);
    e.spr.setPosition(p.x, p.y - oy).setScale(base * sx, base * sy).setRotation(rot).setDepth(depthOf(e.x, e.y) + 5);
    const mp = iso(this.me.x, this.me.y);
    e.spr.setFlipX(def.ai !== 'mushroom' && mp.x < p.x);
    if (e.flashT && now() < e.flashT) e.spr.setTintFill(0xffffff);
    else if (tint) e.spr.setTint(tint);
    else if (def.tint && !e.sheep) e.spr.setTint(hexToInt(def.tint));
    else e.spr.clearTint();
    e.shadow.setPosition(p.x, p.y).setScale((def.scale || 1) * (oy ? Math.max(0.5, 1 - oy / 80) : 1));
    const hero = this.getHero();
    const near = Math.hypot(e.x - this.me.x, e.y - this.me.y) < 90;
    const sel = this.target?.type === 'enemy' && this.target.id === e.id;
    const showName = (near || sel) && !def.boss && !def.dummy;
    const top = p.y - oy - (e.big ? 64 : 16 * SC) * (e.sheep ? 1 : (def.scale || 1));
    e.name.setPosition(p.x + 8, top - 6).setVisible(showName || (def.dummy && near));
    e.lvlText.setText(`${e.lvl}`).setColor(levelColor(hero.level, e.lvl)).setPosition(p.x - e.name.displayWidth / 2 - 4, top - 6).setVisible(showName);
    e.bar.clear();
    if ((e.hp < 100 || sel) && !def.boss && !def.dummy) {
      e.bar.fillStyle(0x0d0918, 1).fillRect(p.x - 16, top - 4, 32, 5);
      e.bar.fillStyle(def.disp === 'neutral' && !e.provoked ? 0xffe14d : 0xe8534a, 1).fillRect(p.x - 15, top - 3, 30 * (e.hp / 100), 3);
    }
    const r = (def.radius || 6);
    if (sel) e.bar.lineStyle(2, 0xff6a55, 1).strokeEllipse(p.x, p.y, r * ERX * 2.6, r * ERY * 2.6);
    if (f & 1) e.bar.lineStyle(2, 0x5ccf4a, 1).strokeEllipse(p.x, p.y, r * ERX * 2.4, r * ERY * 2.4);
    if (f & 2 || e.st === 'stun') {
      for (let i = 0; i < 3; i++) {
        const a = this.t * 5 + (i * Math.PI * 2) / 3;
        e.bar.fillStyle(0xffe14d, 1).fillCircle(p.x + Math.cos(a) * 12, top - 10 + Math.sin(a) * 4, 2.2);
      }
    }
  }

  groundCircle(g, wx, wy, r, fill, fa, line, la, lw = 2) {
    const p = iso(wx, wy);
    if (fill != null) g.fillStyle(fill, fa).fillEllipse(p.x, p.y, r * ERX * 2, r * ERY * 2);
    if (line != null) g.lineStyle(lw, line, la).strokeEllipse(p.x, p.y, r * ERX * 2, r * ERY * 2);
  }

  drawTelegraphs() {
    const g = this.tele;
    g.clear();
    const blink = Math.floor(this.t * 8) % 2 === 0;
    for (const e of this.ents.enemies.values()) {
      if (e.def.ai === 'mushroom' && (e.st === 'squat' || e.st === 'jump')) this.groundCircle(g, e.x, e.y, 48, 0xff3b3b, blink ? 0.32 : 0.16, 0xff3b3b, 0.9);
      if (e.def.ai === 'bat' && e.st === 'hover') {
        const a = iso(e.x, e.y), b = iso(e.ax, e.ay);
        g.lineStyle(8, 0xffe14d, 0.35).lineBetween(a.x, a.y, b.x, b.y);
        this.groundCircle(g, e.ax, e.ay, 6, 0xffe14d, 0.45);
      }
      if (e.def.ai === 'toad' && e.st === 'aim') {
        const ang = Math.atan2(e.ay - e.y, e.ax - e.x), len = Math.hypot(e.ax - e.x, e.ay - e.y);
        const nx = -Math.sin(ang) * 8, ny = Math.cos(ang) * 8;
        const pts = [[e.x + nx, e.y + ny], [e.x + Math.cos(ang) * len + nx, e.y + Math.sin(ang) * len + ny],
          [e.x + Math.cos(ang) * len - nx, e.y + Math.sin(ang) * len - ny], [e.x - nx, e.y - ny]].map(([x, y]) => iso(x, y));
        g.fillStyle(0xff2a2a, blink ? 0.5 : 0.28).fillPoints(pts, true);
      }
    }
    for (const a of this.ents.areas.values()) {
      const ag = a.g;
      ag.clear();
      const since = (a.since || 0) + (now() - (a.recv || now()));
      const col = a.c ? hexToInt(a.c) : 0xffffff;
      const p = iso(a.x, a.y);
      switch (a.kind) {
        case 'dome':
          this.groundCircle(ag, a.x, a.y, a.r, col, 0.2, col, 0.85);
          for (let i = 0; i < 6; i++) { const an = this.t * 1.5 + i; ag.fillStyle(0x9cff8a, 0.9).fillCircle(p.x + Math.cos(an) * a.r * ERX * 0.7, p.y + Math.sin(an) * a.r * ERY * 0.7 - 6, 2.5); }
          break;
        case 'trap': this.groundCircle(ag, a.x, a.y, a.r, col, 0.15, col, blink ? 0.9 : 0.5); break;
        case 'smoke':
          for (let i = 0; i < 9; i++) { const an = i * 0.7 + this.t * 0.6; ag.fillStyle(0x8a7aa8, 0.28).fillEllipse(p.x + Math.cos(an) * a.r * ERX * 0.5, p.y + Math.sin(an * 1.3) * a.r * ERY * 0.5 - 10, a.r * ERX, a.r * ERY * 1.4); }
          break;
        case 'portal':
          ag.fillStyle(0x4fb8ff, 0.4).fillEllipse(p.x, p.y - 22, 34, 50);
          ag.lineStyle(3, 0xbfe8ff, 0.9).strokeEllipse(p.x, p.y - 22, 34 + Math.sin(this.t * 6) * 4, 50);
          break;
        case 'wave': {
          const r = Math.min(48, (since / 0.6) * 48);
          this.groundCircle(ag, a.x, a.y, r, null, 0, 0xff5a3a, 0.9, 6);
          this.groundCircle(ag, a.x, a.y, r, null, 0, 0xffd0a0, 0.9, 2);
          break;
        }
        case 'spores': {
          const pts = [[6, 2], [34, 2], [34, 16], [6, 16]].map(([x, y]) => iso(x * TILE, y * TILE));
          ag.fillStyle(0x8a2be2, since < a.warn ? (blink ? 0.24 : 0.12) : 0.34).fillPoints(pts, true);
          for (const [lx, ly] of this.zone.lilypads || []) {
            this.groundCircle(ag, lx * TILE, ly * TILE, 28, null, 0, 0x7fe07a, 1, 3);
            if (since < a.warn) this.groundCircle(ag, lx * TILE, ly * TILE, 20 + 40 * (1 - since / a.warn), null, 0, 0xffffff, 0.9, 2);
          }
          break;
        }
        case 'sporezone': this.groundCircle(ag, a.x, a.y, a.r, 0xa040ff, since < a.warn ? (blink ? 0.35 : 0.15) : 0.45, 0xd08aff, 0.9); break;
        default:
      }
    }
  }

  drawGuide() {
    const g = this.arrow;
    g.clear();
    const obj = this.objective = this.computeObjective();
    if (!obj) return;
    if (Math.hypot(obj.x - this.me.x, obj.y - this.me.y) < 40) return;
    const a0 = iso(this.me.x, this.me.y), b0 = iso(obj.x, obj.y);
    const a = Math.atan2(b0.y - a0.y, b0.x - a0.x);
    const r = 46 + Math.sin(this.t * 5) * 3;
    const cx = a0.x + Math.cos(a) * r, cy = a0.y - 14 + Math.sin(a) * r * 0.7;
    const pt = (ang, rr) => ({ x: cx + Math.cos(ang) * rr, y: cy + Math.sin(ang) * rr });
    g.fillStyle(0x0d0918, 0.9).fillTriangle(pt(a, 13).x, pt(a, 13).y, pt(a + 2.4, 11).x, pt(a + 2.4, 11).y, pt(a - 2.4, 11).x, pt(a - 2.4, 11).y);
    g.fillStyle(0xffd166, 1).fillTriangle(pt(a, 10).x, pt(a, 10).y, pt(a + 2.4, 8).x, pt(a + 2.4, 8).y, pt(a - 2.4, 8).x, pt(a - 2.4, 8).y);
  }

  computeObjective() {
    const W = this.world, P = this.party, f = P.flags || {};
    const hero = this.getHero();
    const got = P.got || [];
    const npcAt = (id) => { const nn = W.npcById[id]; return { zone: nn.zone, x: nn.x * TILE, y: nn.y * TILE, label: nn.name }; };
    const nodeOf = (zid, kind) => {
      const z = W.zones[zid];
      let best = null, bd = 1e9;
      for (const nd of z.nodes) {
        if (nd.kind !== kind) continue;
        const x = (nd.x + 0.5) * TILE, y = (nd.y + 0.5) * TILE;
        const d = zid === this.zoneId ? Math.hypot(x - this.me.x, y - this.me.y) : 0;
        if (d < bd) { bd = d; best = { zone: zid, x, y, label: W.items[kind].name }; }
      }
      return best;
    };
    const spawnerOf = (zid, type) => { const sp = W.zones[zid].spawners.find((s) => s.type === type); return sp && { zone: zid, x: sp.x * TILE, y: sp.y * TILE, label: W.enemies[type].name }; };
    const have = (k) => hero.inv?.[k] || 0;
    const state = (id) => questState(W, P, W.questById[id]);
    let goal = null;
    if (state('q_entrainement') === 'available' || state('q_entrainement') === 'ready') goal = npcAt('instructeur');
    else if (state('q_entrainement') === 'active') goal = spawnerOf('village', 'dummy');
    else if (state('q_maire') === 'available') goal = npcAt('instructeur');
    else if (state('q_maire') === 'active') goal = npcAt('maire');
    else {
      const st = state('q_cristal');
      if (st === 'available' || st === 'ready') goal = npcAt('maire');
      else if (st === 'active') {
        if (!f.pont_bois) goal = have('flower') >= 4 ? npcAt('golem') : nodeOf('forest', 'flower');
        else if (!f.grotte) goal = have('apple') >= 2 ? npcAt('esprit') : nodeOf('forest', 'apple');
        else if (!got.includes('shard1')) {
          if (!f.porte_fees) {
            const fees = [['fee1', 'redcap', 2], ['fee2', 'flower', 1], ['fee3', 'berry', 3]].filter(([id]) => !f[id]);
            const ready = fees.find(([, k, nn]) => have(k) >= nn);
            goal = ready ? npcAt(ready[0]) : nodeOf('cave', fees[0][1]);
          } else if (!f.pont_levis) goal = npcAt('golem_pont');
          else if (f.pad_pacified) goal = { zone: 'cave', x: 19.5 * TILE, y: 11.5 * TILE, label: 'Morceau du Cristal' };
          else goal = { zone: 'cave', x: 19.5 * TILE, y: 8.5 * TILE, label: 'Koning Pad' };
        } else if (!f.pont_pierre) goal = npcAt('stele');
        else if (!got.includes('shard2')) { const it = W.zones.jungle.items[0]; goal = { zone: 'jungle', x: it.x * TILE, y: it.y * TILE, label: 'Morceau du Cristal' }; }
        else if (!f.grigri) { const sp = spawnerOf('volcano', 'grigri'); goal = { ...sp, label: 'Grigri' }; }
      }
    }
    if (!goal) {
      const ready = W.quests.find((q) => questState(W, P, q) === 'ready');
      if (ready) goal = npcAt(ready.giver);
    }
    if (!goal) return null;
    if (goal.zone === this.zoneId) return goal;
    const prev = { [this.zoneId]: null };
    const queue = [this.zoneId];
    while (queue.length) {
      const zz = queue.shift();
      if (zz === goal.zone) break;
      W.zones[zz].exits.forEach((ex, i) => { if (!(ex.to in prev) && !ex.portal) { prev[ex.to] = { from: zz, i }; queue.push(ex.to); } });
    }
    let step = goal.zone;
    if (!(step in prev)) return null;
    while (prev[step] && prev[step].from !== this.zoneId) step = prev[step].from;
    let ex = this.zone.exits[prev[step].i];
    if (this.zone.indoor) {
      ex = this.zone.exits.filter((e) => e.to === step).sort((a, b) => Math.abs(a.x - this.me.x / TILE) - Math.abs(b.x - this.me.x / TILE))[0] || ex;
    }
    if (goal.zone === 'interiors' && step === 'interiors') {
      // entrer dans le bon bâtiment : la porte dont la pièce contient le PNJ visé
      const doors = this.zone.exits.filter((e) => e.to === 'interiors');
      ex = doors.sort((a, b) => Math.abs(a.tx - goal.x / TILE) - Math.abs(b.tx - goal.x / TILE))[0] || ex;
    }
    return { zone: this.zoneId, x: (ex.x + ex.w / 2) * TILE, y: (ex.y + ex.h / 2) * TILE, label: ex.label, via: true, final: goal };
  }

  // ------------------------------------------------------------ actions du joueur
  actDef(a) {
    const c = this.world.classes[this.getHero().cls];
    const form = this.myState()?.[14];
    if (a === 'attack') return (form && c.formAttack?.[form]) || c.attack;
    return c.spells[{ s1: 0, s2: 1, s3: 2 }[a]];
  }

  cooldownLeft(a) { return Math.max(0, (this.cds[a] || 0) - now()); }

  tryAct(a) {
    const def = this.actDef(a);
    if (!def) return;
    const hero = this.getHero();
    if (def.lvl && hero.level < def.lvl) { if (a !== 'attack') this.hud.flashSlot(a, `Niveau ${def.lvl}`); return; }
    if (this.cooldownLeft(a) > 0) return;
    const mine = this.myState();
    if (def.cost && mine && mine[6] < def.cost) { this.hud.flashSlot(a, 'Pas assez d\'énergie !'); return; }
    const cdr = a === 'attack' ? 0 : (this.stats().mods.cdr || 0);
    this.cds[a] = now() + def.cd * (1 - Math.min(0.5, cdr));
    const dir = this.aim(def);
    const msg = { t: 'act', a, dx: dir.x, dy: dir.y };
    if (ALLY_KINDS.has(def.kind) && this.allyTarget) msg.target = this.allyTarget;
    this.net.toHost(msg);
    this.hud.flashSlot(a);
    this.me.attackT = now();
    this.combatT = now();
    const sx = iso(dir.x, dir.y).x;
    if (sx) this.me.fx = Math.sign(sx);
  }

  aim(def) {
    const ranged = ['proj', 'polymorph', 'rain', 'curse'].includes(def.kind);
    const range = ranged ? 170 : 48;
    if (now() - this.mouseAimT < 2.5) {
      const p = this.input.activePointer.positionToCamera(this.cameras.main);
      const w = fromIso(p.x, p.y + 12);
      const dx = w.x - this.me.x, dy = w.y - this.me.y;
      if (Math.hypot(dx, dy) > 4) { const l = Math.hypot(dx, dy); return { x: dx / l, y: dy / l }; }
    }
    let best = null, bd = range;
    if (this.target?.type === 'enemy') {
      const e = this.ents.enemies.get(this.target.id);
      if (e && Math.hypot(e.x - this.me.x, e.y - this.me.y) < range * 1.5) best = e;
    }
    if (!best) {
      for (const e of this.ents.enemies.values()) {
        if (e.def.disp === 'neutral' && !e.provoked && !e.def.dummy) continue;
        if (e.flags & 256) continue;
        const d = Math.hypot(e.x - this.me.x, e.y - this.me.y);
        if (d < bd) { bd = d; best = e; }
      }
    }
    if (best) {
      const dx = best.x - this.me.x, dy = best.y - this.me.y;
      const l = Math.hypot(dx, dy) || 1;
      if (!this.target || this.target.type !== 'enemy') this.setTarget({ type: 'enemy', id: best.id });
      return { x: dx / l, y: dy / l };
    }
    const d = this.lastDir || { x: 1, y: -1 };
    return { x: d.x, y: d.y };
  }

  cycleTarget() {
    const list = [...this.ents.enemies.entries()].filter(([, e]) => Math.hypot(e.x - this.me.x, e.y - this.me.y) < 160)
      .sort((a, b) => Math.hypot(a[1].x - this.me.x, a[1].y - this.me.y) - Math.hypot(b[1].x - this.me.x, b[1].y - this.me.y));
    if (!list.length) return;
    const i = list.findIndex(([id]) => this.target?.type === 'enemy' && id === this.target.id);
    this.setTarget({ type: 'enemy', id: list[(i + 1) % list.length][0] });
  }

  nearestNpc(max = 36) {
    let best = null, bd = max;
    for (const [id, e] of this.ents.npcs) {
      const d = Math.hypot(e.x - this.me.x, e.y - this.me.y);
      if (d < bd) { bd = d; best = id; }
    }
    return best;
  }

  interact() { const id = this.nearestNpc(); if (id) this.talkTo(id); }

  talkTo(id) {
    const e = this.ents.npcs.get(id);
    if (!e) return;
    if (Math.hypot(e.x - this.me.x, e.y - this.me.y) > 50) { this.hud.toast({ text: 'Approche-toi pour parler !' }); return; }
    this.net.toHost({ t: 'talk', npc: id });
  }

  checkExits() {
    if (this.pendingZone && now() - this.pendingT < 1.5) return;
    this.pendingZone = false;
    const tx = Math.floor(this.me.x / TILE), ty = Math.floor(this.me.y / TILE);
    this.zone.exits.forEach((ex, i) => {
      if (this.pendingZone) return;
      if (tx >= ex.x && tx < ex.x + ex.w && ty >= ex.y && ty < ex.y + ex.h) {
        this.pendingZone = true; this.pendingT = now();
        this.net.toHost({ t: 'zone', exit: i });
        if (!ex.needs || this.party.flags[ex.needs]) play('doorOpen_1', 0.4);
        else if (this.lastDir) { this.me.x -= this.lastDir.x * 8; this.me.y -= this.lastDir.y * 8; }
      }
    });
  }

  // ------------------------------------------------------------ effets visuels
  floatText(x, y, text, color, size = 22, big = false) {
    const t = this.label(x, y, text, color, 9e6 + 5, big ? 34 : size);
    this.floaters.push({ t, vy: -36, life: big ? 1.4 : 0.9, max: big ? 1.4 : 0.9 });
  }

  floatAt(wx, wy, text, color, size, big) { const p = iso(wx, wy); this.floatText(p.x, p.y - 36, text, color, size, big); }

  updateFloaters(dt) {
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt; f.t.y += f.vy * dt;
      f.t.setAlpha(Math.min(1, f.life / (f.max * 0.4)));
      if (f.life <= 0) { f.t.destroy(); return false; }
      return true;
    });
  }

  burst(wx, wy, tint, n = 10, lift = 14) {
    const p = iso(wx, wy);
    this.particles.setParticleTint?.(tint);
    this.particles.explode(n, p.x, p.y - lift);
  }

  ring(wx, wy, r, color, dur = 350, width = 3) {
    const g = this.add.graphics().setDepth(-5e5 + 6);
    const o = { k: 0 };
    this.tweens.add({ targets: o, k: 1, duration: dur, onUpdate: () => {
      g.clear(); this.groundCircle(g, wx, wy, Math.max(1, r * (0.3 + 0.7 * o.k)), null, 0, color, 1 - o.k, width);
    }, onComplete: () => g.destroy() });
  }

  line(x0, y0, x1, y1, color, width, dur, lift = 14) {
    const a = iso(x0, y0), b = iso(x1, y1);
    const g = this.add.graphics().setDepth(8e6);
    g.lineStyle(width, color, 0.9).lineBetween(a.x, a.y - lift, b.x, b.y - lift);
    this.tweens.add({ targets: g, alpha: 0, duration: dur, onComplete: () => g.destroy() });
  }

  entOf(pid) { return this.ents.players.get(pid); }

  handleFx(m) {
    if (m.s) play(m.s, 0.45);
    const col = m.c ? hexToInt(m.c) : 0xffffff;
    if (m.pid && m.pid !== this.myPid && ['slash', 'bash', 'cast'].includes(m.k)) { const e = this.entOf(m.pid); if (e) e.attackT = now(); }
    switch (m.k) {
      case 'slash': case 'bash': {
        const g = this.add.graphics().setDepth(8e6);
        const p = iso(m.x, m.y), q = iso(m.x + m.dx, m.y + m.dy);
        const a = Math.atan2(q.y - p.y, q.x - p.x);
        const r = Math.min(46, (m.r || 24) * 1.6);
        const o = { k: 0 };
        this.tweens.add({ targets: o, k: 1, duration: 170, onUpdate: () => {
          g.clear().lineStyle(m.k === 'bash' ? 6 : 4, m.k === 'bash' ? 0x9fd8ff : 0xffffff, 1 - o.k)
            .beginPath().arc(p.x, p.y - 14, r * 0.8, a - 1.1 + o.k * 0.4, a + 1.1 * o.k).strokePath();
        }, onComplete: () => g.destroy() });
        break;
      }
      case 'nova': this.ring(m.x, m.y, m.r, col, 380, 4); this.burst(m.x, m.y, col, 16); break;
      case 'dash': this.line(m.x0, m.y0, m.x1, m.y1, col, 8, 300); break;
      case 'cast': this.burst(m.x, m.y, col, 6, 18); break;
      case 'healwave': case 'shieldcast': case 'feather': case 'taunt': case 'curse': case 'frost':
        this.ring(m.x, m.y, m.r, col, 450, 3); this.burst(m.x, m.y, col, 14);
        if (m.k === 'taunt') this.floatAt(m.x, m.y, '!!', '#ffd166', 30, true);
        break;
      case 'root': this.ring(m.x, m.y, m.r, 0x5ccf4a, 600, 3); break;
      case 'heal': if (m.d) this.floatAt(m.x, m.y, `+${m.d}`, '#7ee081', 22); this.burst(m.x, m.y, 0x7ee081, 6); break;
      case 'healtick': this.burst(m.x, m.y, 0x7ee081, 3); break;
      case 'beam': this.line(m.x0, m.y0, m.x1, m.y1, col, 4, 400); break;
      case 'bubble': this.ring(m.x, m.y, 16, 0xffd166, 400, 3); break;
      case 'sheep': this.burst(m.x, m.y, 0xffffff, 14); this.floatAt(m.x, m.y, m.boss ? 'Trop gros !' : 'Bêêê !', '#ffffff', 26, true); break;
      case 'form': case 'poof': case 'smoke': case 'summon': this.burst(m.x, m.y, col === 0xffffff ? 0xb8a8d8 : col, 18); break;
      case 'petbuff': this.burst(m.x, m.y, 0xffd27a, 12); break;
      case 'petbite': this.burst(m.x, m.y, 0xffffff, 4); break;
      case 'hit': {
        const e = this.ents.enemies.get(m.id);
        if (e) e.flashT = now() + 0.08;
        this.floatAt(m.x + (Math.random() * 8 - 4), m.y, m.crit ? `${m.d} x2 !` : `${m.d}`, m.crit ? '#ffd166' : '#ffffff', m.crit ? 28 : 22, m.crit);
        play('chop', 0.12);
        this.combatT = now();
        break;
      }
      case 'phit': {
        const e = this.entOf(m.pid);
        if (e) { e.flashing = true; e.spr.setTintFill(0xff4040); this.time.delayedCall(90, () => { e.flashing = false; }); }
        this.floatAt(m.x, m.y, `-${m.d}`, '#ff6b6b', 22);
        if (m.pid === this.myPid) { this.cameras.main.shake(100, 0.005); this.hud.hurtFlash(); this.combatT = now(); }
        break;
      }
      case 'block': this.floatAt(m.x, m.y, 'Bloqué !', '#8fd8ff', 22); break;
      case 'dodge': this.floatAt(m.x, m.y, 'Esquive !', '#ffffff', 22); break;
      case 'immune': this.floatAt(m.x, m.y, 'Invincible !', '#ffd166', 22); break;
      case 'ko': this.floatAt(m.x, m.y, 'Aïe !', '#ff6b6b', 26, true); break;
      case 'revive': this.burst(m.x, m.y, 0x7ee081, 20); this.floatAt(m.x, m.y, 'Debout !', '#7ee081', 26, true); break;
      case 'die': {
        const look = { slimeb: 0x6cb8ff, batgold: 0xffd84a, champi: 0xa0703a, slime: 0x5ccf4a, slimev: 0xc77dff }[m.type] || 0xd8c8f0;
        const p = iso(m.x, m.y);
        if (['slimeb', 'slime', 'slimev'].includes(m.type)) {
          for (let i = 0; i < 4; i++) {
            const d = this.add.image(p.x, p.y - 8, 'dot').setTint(look).setScale(1.2).setDepth(8e6);
            const a = (i / 4) * Math.PI * 2 + 0.4;
            this.tweens.add({ targets: d, x: p.x + Math.cos(a) * 24, y: p.y + Math.sin(a) * 12, scale: 0.3, alpha: 0, duration: 350, onComplete: () => d.destroy() });
          }
        } else if (m.type === 'batgold' || m.type === 'bat') {
          const d = this.add.image(p.x, p.y - 26, 'dungeon', 120).setTint(look).setScale(SC).setDepth(8e6);
          this.tweens.add({ targets: d, y: p.y, angle: 540, alpha: 0, duration: 320, onComplete: () => d.destroy() });
          this.burst(m.x, m.y, 0xffd84a, 14);
        } else this.burst(m.x, m.y, look, 16);
        break;
      }
      case 'pickup': this.burst(m.x, m.y, m.kind === 'coin' ? 0xffd166 : 0xffffff, 8); break;
      case 'levelup': {
        const p = iso(m.x, m.y);
        const pl = this.add.image(p.x, p.y - 50, 'light').setScale(1, 3.5).setTint(0xffd166).setBlendMode('ADD').setDepth(8e6);
        this.tweens.add({ targets: pl, alpha: 0, scaleX: 0.3, duration: 1200, onComplete: () => pl.destroy() });
        this.burst(m.x, m.y, 0xffd166, 30);
        this.floatAt(m.x, m.y, 'NIVEAU !', '#ffd166', 30, true);
        break;
      }
      case 'star': this.burst(m.x, m.y, 0xffd166, 20); this.floatAt(m.x, m.y, '★', '#ffd166', 34, true); break;
      case 'explode': this.ring(m.x, m.y, m.r, 0xff8a2a, 300, 4); this.burst(m.x, m.y, 0xff8a2a, 20); this.cameras.main.shake(80, 0.003); break;
      case 'fizzle': case 'pop': this.burst(m.x, m.y, m.kind === 'bubble' ? 0x8fd8ff : m.kind === 'soot' ? 0x333344 : 0xffffff, 6); break;
      case 'impact': {
        const look = PROJ[m.proj] || PROJ.star;
        const { key, frame } = decode(look.code ?? 21007);
        const p = iso(m.x, m.y);
        const d = this.add.image(p.x, p.y - 110, key, frame).setDepth(8e6).setScale(SC * 0.8);
        if (look.tint) d.setTint(look.tint);
        this.tweens.add({ targets: d, y: p.y - 8, duration: 180, onComplete: () => { d.destroy(); this.ring(m.x, m.y, m.r, look.tint || 0xfff27a, 250, 2); } });
        break;
      }
      case 'smash': this.ring(m.x, m.y, 30, 0xc8a070, 400, 3); this.burst(m.x, m.y, 0xc8a070, 16); this.cameras.main.shake(120, 0.004); break;
      case 'clang': this.floatAt(m.x, m.y, 'CLANG !', '#cfe6ff', 34, true); this.burst(m.x, m.y, 0xffffff, 20); this.cameras.main.shake(150, 0.006); break;
      case 'tongue': {
        const g = this.add.graphics().setDepth(8e6);
        const a = iso(m.x0, m.y0), b = iso(m.x1, m.y1);
        const o = { k: 0 };
        this.tweens.add({ targets: o, k: 1, duration: 500, onUpdate: () => {
          const ext = o.k < 0.2 ? o.k / 0.2 : o.k < 0.8 ? 1 : 1 - (o.k - 0.8) / 0.2;
          const x = a.x + (b.x - a.x) * ext, y = a.y - 22 + (b.y - a.y) * ext;
          g.clear().lineStyle(8, 0xff6fa8, 1).lineBetween(a.x, a.y - 22, x, y);
          g.fillStyle(0xff3f86, 1).fillCircle(x, y, 7);
        }, onComplete: () => g.destroy() });
        break;
      }
      case 'pacified': {
        const p = iso(m.x, m.y);
        for (let i = 0; i < 12; i++) {
          const b = this.add.image(p.x + (Math.random() * 50 - 25), p.y - 40, 'dot').setTint([0xff8ad8, 0x8fe8ff, 0xfff27a, 0x9cff8a][i % 4]).setScale(1.4).setDepth(8e6);
          this.tweens.add({ targets: b, y: b.y - 60 - Math.random() * 40, alpha: 0, duration: 1500 + Math.random() * 800, delay: i * 120, onComplete: () => b.destroy() });
        }
        this.floatAt(m.x, m.y - 20, 'Bwaaah… *rot*', '#ffffff', 28, true);
        break;
      }
      case 'tickle': this.floatAt(m.x + (Math.random() * 20 - 10), m.y - 30, ['Hihi !', 'Hahaha !', 'Arrête !', 'Hihihi !'][Math.random() * 4 | 0], '#ffd9f0', 24); break;
      case 'chest': this.burst(m.x, m.y, 0xffd166, 24); this.floatAt(m.x, m.y, 'Trésor !', '#ffd166', 26, true); break;
      case 'unlock': this.burst(m.x, m.y, 0x9cff8a, 30); this.ring(m.x, m.y, 40, 0x9cff8a, 600, 3); break;
      case 'energy': this.burst(m.x, m.y, 0x4aa8ff, 12); break;
      default:
    }
  }
}

const PROJ = {
  arrow: { code: 119, rot: Math.PI / 4, scale: 0.8, tint: 0xffffff, glow: 0.1 },
  arrowrain: { code: 119, rot: Math.PI / 4, scale: 0.8 },
  bolt: { tint: 0xd8a8ff, scale: 0.7, glow: 0.22 },
  fireball: { tint: 0xff8a2a, scale: 1.1, glow: 0.35 },
  spark: { tint: 0xfff6a0, scale: 0.6, glow: 0.22 },
  shadow: { tint: 0xa06aff, scale: 0.7, glow: 0.25 },
  leaf: { code: 17, scale: 0.7, spin: true, glow: 0.12, tint: 0xb8ff9a },
  petfire: { tint: 0xffb36a, scale: 0.5, glow: 0.2 },
  star: { code: 21007, tint: 0xfff27a, scale: 0.7, spin: true },
  bubble: { tint: 0x8fd8ff, scale: 0.9, glow: 0.2 },
  burp: { tint: 0x9cff8a, scale: 1.1, glow: 0.25 },
  soot: { tint: 0x3a3048, scale: 1.0, glow: 0.12 },
};
