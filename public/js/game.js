// Moteur 3D PBR temps réel (Three.js + glTF/GLB Draco & KTX2, ombres dynamiques, cycle jour/nuit, météo 3D).
// 100 % compatible avec sim.js (coordonnées monde 2D en pixels, TILE = 16 px -> 1 unité 3D = 1 tuile).
import * as THREE from 'three';
import { TILE, cell, flagOpen, solidGrid, boxFree, hash2, heroStats, questState, npcVisible, levelColor } from './world.js';
import { play, music } from './audio.js';
import { CURSORS } from './cursors.js';
import { Assets3D } from './assets3d.js';

const ALLY_KINDS = new Set(['healTarget', 'bubble', 'absorb', 'feather', 'heal']);
const PLAYER_NAME = '#8ff09a';
const HOSTILE = '#ff7a66';
const NEUTRAL = '#ffe36b';
const now = () => performance.now() / 1000;

const WEATHER_NAMES = {
  clear: 'Ensoleillé', rain: 'Pluie douce', storm: 'Orage', snow: 'Flocons',
  blizzard: 'Blizzard', wind: 'Brise', fireflies: 'Lucioles', fog: 'Brouillard',
  mist: 'Brume', embers: 'Braises',
};

const BIOME_FOG = {
  town: 0x87b8d8, westfall: 0xc9b184, duskwood: 0x1d2536, swamp: 0x3b4938,
  jungle: 0x2c6848, snow: 0xcfe2f5, volcano: 0x3d1c16, dungeon: 0x1a1528, interior: 0x241a14,
};

const PROJ_COLOR = {
  arrow: 0xf5deb3, arrowrain: 0xf5deb3, bolt: 0xd8a8ff, fireball: 0xff7b29,
  spark: 0xfff6a0, shadow: 0xa06aff, leaf: 0x7ee081, petfire: 0xffb36a,
  star: 0xfff27a, bubble: 0x8fd8ff, burp: 0x9cff8a, soot: 0x453b58,
};

const ENEMY_STYLE = {
  slime: { model: 'slime', tint: '#4ade80', scale: 0.9 },
  slimeb: { model: 'slime', tint: '#38bdf8', scale: 0.95 },
  slimev: { model: 'slime', tint: '#c084fc', scale: 1.0 },
  champi: { model: 'mushroom', tint: null, scale: 1.1 },
  bat: { model: 'bat', tint: '#4c1d95', scale: 0.95, fly: 1.4 },
  batgold: { model: 'bat', tint: '#facc15', scale: 1.05, fly: 1.45 },
  mouette: { model: 'bat', tint: '#f8fafc', scale: 0.95, fly: 1.5 },
  aigle: { model: 'bat', tint: '#92400e', scale: 1.25, fly: 1.65 },
  koning: { model: 'toad', tint: null, scale: 1.75 },
  grigri: { model: 'dragon', tint: null, scale: 1.85, fly: 0.45 },
  lapin: { model: 'quadruped', tint: '#f1f5f9', scale: 0.65 },
  mulot: { model: 'quadruped', tint: '#a8a29e', scale: 0.55 },
  renardeau: { model: 'quadruped', tint: '#ea580c', scale: 0.78 },
  loup: { model: 'quadruped', tint: '#64748b', scale: 1.0 },
  loupo: { model: 'quadruped', tint: '#312e81', scale: 1.05 },
  loupb: { model: 'quadruped', tint: '#e2e8f0', scale: 1.08 },
  cerf: { model: 'quadruped', tint: '#b45309', scale: 1.15 },
  sanglier: { model: 'quadruped', tint: '#57534e', scale: 0.95 },
  coyote: { model: 'quadruped', tint: '#d97706', scale: 0.95 },
  panthere: { model: 'quadruped', tint: '#1e1b2e', scale: 1.1 },
  ours: { model: 'quadruped', tint: '#78350f', scale: 1.35 },
  araignee: { model: 'slime', tint: '#1e1b2e', scale: 0.95 },
  crabe: { model: 'slime', tint: '#ef4444', scale: 0.85 },
  crapaud: { model: 'toad', tint: '#4d7c0f', scale: 0.8 },
  serpent: { model: 'slime', tint: '#16a34a', scale: 0.85 },
  fantome: { model: 'slime', tint: '#bae6fd', scale: 1.05, fly: 0.7 },
  sootghost: { model: 'slime', tint: '#334155', scale: 1.1, fly: 0.7 },
  golemh: { model: 'rock', tint: '#d97706', scale: 1.5 },
  golemg: { model: 'rock', tint: '#93c5fd', scale: 1.6 },
  gardien: { model: 'rock', tint: '#10b981', scale: 1.55 },
  ancestral: { model: 'rock', tint: '#a855f7', scale: 1.65 },
  demon: { model: 'dragon', tint: '#dc2626', scale: 1.05 },
  pirate: { model: 'humanoid', cloth: '#991b1b', hat: 'bandana', cls: 'rogue' },
  dummy: { model: 'dummy', scale: 1.0 },
};

export function createGame(world, net, hud, getHero) {
  const scene = new World3D(world, net, hud, getHero);
  scene.init();
  return {
    onNet: (m) => scene.onNet(m),
    scene,
    destroy: () => scene.destroy(),
  };
}

class World3D {
  constructor(world, net, hud, getHero) {
    this.world = world; this.net = net; this.hud = hud; this.getHero = getHero;
    this.queue = [];
    this.ready = false;
    this.destroyed = false;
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
    this.bossT = -99;
    this.camDist = 12.5;
    this.shakeT = 0;
    this.shakeAmt = 0;
    this.t = 0;
    this.dayInfo = { hour: 12, min: 0, phase: 'day', icon: '☀️', isNight: false };
    this.currentWeather = 'clear';
    this.ents = {
      players: new Map(), enemies: new Map(), drops: new Map(), items: new Map(),
      nodes: new Map(), secrets: new Map(), projs: new Map(), eprojs: new Map(),
      areas: new Map(), pets: new Map(), npcs: new Map(),
    };
    this.fxObjs = [];
    this.floaters = [];
    this.pointerNdc = new THREE.Vector2(99, 99);
    this.raycaster = new THREE.Raycaster();
    this.groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    this._v3 = new THREE.Vector3();
    this._hitPt = new THREE.Vector3();
  }

  async init() {
    const parent = document.getElementById('game');
    this.labelsRoot = document.getElementById('labels-3d');
    if (!this.labelsRoot) {
      this.labelsRoot = document.createElement('div');
      this.labelsRoot.id = 'labels-3d';
      parent.appendChild(this.labelsRoot);
    }
    this.labelsRoot.innerHTML = '';

    // Renderer PBR haute qualité
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    parent.prepend(this.renderer.domElement);

    // Scène & Caméra 3D
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x87b8d8);
    this.scene.fog = new THREE.FogExp2(0x87b8d8, 0.014);

    this.camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.5, 160);
    this.camera.position.set(12, 14, 12);

    // Lumières PBR (soleil/lune + ciel/sol)
    this.hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f4f3c, 0.85);
    this.scene.add(this.hemi);

    this.sun = new THREE.DirectionalLight(0xfff4d6, 1.85);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.camera.near = 1;
    this.sun.shadow.camera.far = 70;
    const sc = 22;
    this.sun.shadow.camera.left = -sc; this.sun.shadow.camera.right = sc;
    this.sun.shadow.camera.top = sc; this.sun.shadow.camera.bottom = -sc;
    this.sun.shadow.bias = -0.0005;
    this.scene.add(this.sun);
    this.scene.add(this.sun.target);

    // Groupes organisés
    this.zoneGroup = new THREE.Group();
    this.entGroup = new THREE.Group();
    this.fxGroup = new THREE.Group();
    this.weatherGroup = new THREE.Group();
    this.scene.add(this.zoneGroup, this.entGroup, this.fxGroup, this.weatherGroup);

    // Flèche guide 3D dorée autour du héros
    const arrowGeo = new THREE.ConeGeometry(0.24, 0.65, 6);
    arrowGeo.rotateX(Math.PI / 2);
    this.guideArrow = new THREE.Mesh(arrowGeo, new THREE.MeshStandardMaterial({
      color: 0xffd166, emissive: 0xffb703, emissiveIntensity: 0.7, roughness: 0.25, metalness: 0.5,
    }));
    this.guideArrow.visible = false;
    this.scene.add(this.guideArrow);

    // Anneau de sélection cible
    this.selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.72, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xff5a5f, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    this.selRing.position.y = 0.04;
    this.selRing.visible = false;
    this.scene.add(this.selRing);

    // Chargement des modèles .glb (Draco + KTX2 ready)
    this.assets = new Assets3D(this.renderer);
    await this.assets.loadAll();
    if (this.destroyed) return;

    this.setupInput();
    this.ready = true;
    this.hud.attach(this);
    for (const m of this.queue.splice(0)) this.onNet(m);

    this._lastT = performance.now();
    this._raf = requestAnimationFrame((ts) => this.loop(ts));
  }

  // ------------------------------------------------------------ entrées & curseurs
  setupInput() {
    const cv = this.renderer.domElement;
    const block = ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
    this._onKeyDown = (e) => {
      if (e.target.tagName === 'INPUT') return;
      if (block.includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (this.hud.onKey(e.code)) this.pressed.delete(e.code);
    };
    this._onKeyUp = (e) => this.keys.delete(e.code);
    this._onBlur = () => { this.keys.clear(); this.mouseDown = false; };
    this._onResize = () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    };
    this._onWheel = (e) => {
      if (this.hud.blocking()) return;
      this.camDist = Math.max(7, Math.min(20, this.camDist + Math.sign(e.deltaY) * 1.1));
    };
    this._onMove = (e) => {
      const r = cv.getBoundingClientRect();
      this.pointerNdc.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      this.pointerNdc.y = -((e.clientY - r.top) / r.height) * 2 + 1;
      this.mouseAimT = now();
      this.updateHoverCursor();
    };
    this._onDown = (e) => {
      if (e.target !== cv) return;
      music.unlock();
      if (this.hud.blocking()) return;
      this._onMove(e);
      const hit = this.pickEntity();
      if (hit?.kind === 'npc') { this.talkTo(hit.id); return; }
      if (hit?.kind === 'ally') { this.setAllyTarget(this.allyTarget === hit.id ? null : hit.id); return; }
      if (hit?.kind === 'enemy') this.setTarget({ type: 'enemy', id: hit.id });
      if (e.button === 0) { this.mouseDown = true; this.mouseAimT = now(); }
    };
    this._onUp = () => { this.mouseDown = false; };
    this._onCtx = (e) => e.preventDefault();

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('resize', this._onResize);
    cv.addEventListener('wheel', this._onWheel, { passive: true });
    cv.addEventListener('pointermove', this._onMove);
    cv.addEventListener('pointerdown', this._onDown);
    window.addEventListener('pointerup', this._onUp);
    cv.addEventListener('contextmenu', this._onCtx);
    this.setCursor('default');
  }

  setCursor(kind) {
    if (this._cursorKind === kind) return;
    this._cursorKind = kind;
    const cv = this.renderer?.domElement;
    if (cv) cv.style.cursor = CURSORS[kind] || CURSORS.default;
  }

  pickEntity() {
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets = [];
    for (const e of this.ents.enemies.values()) if (e.mesh && !(e.flags & 256)) targets.push(e.mesh);
    for (const e of this.ents.npcs.values()) if (e.mesh) targets.push(e.mesh);
    for (const [pid, e] of this.ents.players) if (pid !== this.myPid && e.mesh) targets.push(e.mesh);
    for (const g of [this.ents.items, this.ents.secrets, this.ents.drops, this.ents.nodes]) {
      for (const e of g.values()) if (e.mesh) targets.push(e.mesh);
    }
    const hits = this.raycaster.intersectObjects(targets, true);
    for (const h of hits) {
      let cur = h.object;
      while (cur && !cur.userData.pickKind) cur = cur.parent;
      if (cur?.userData.pickKind) return { kind: cur.userData.pickKind, id: cur.userData.pickId };
    }
    return null;
  }

  updateHoverCursor() {
    if (this.hud.blocking()) { this.setCursor('default'); return; }
    const hit = this.pickEntity();
    if (!hit) { this.setCursor('default'); return; }
    if (hit.kind === 'enemy') this.setCursor('enemy');
    else if (hit.kind === 'npc') this.setCursor(this.world.npcById[hit.id]?.shop ? 'shop' : 'npc');
    else if (hit.kind === 'ally') this.setCursor('ally');
    else if (hit.kind === 'loot') this.setCursor('loot');
    else this.setCursor('default');
  }

  setTarget(t) { this.target = t; this.hud.refreshTarget?.(); }
  setAllyTarget(pid) { this.allyTarget = pid; this.target = pid ? { type: 'player', id: pid } : null; this.hud.refreshTarget?.(); }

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
        this.placeMe(m.x, m.y);
        this.pendingZone = false;
        break;
      case 'state': if (m.z === this.zoneId) { this.snap = m; this.applySnapshot(m); } break;
      case 'party': {
        const before = JSON.stringify(this.party.flags);
        this.party = m.party;
        if (before !== JSON.stringify(this.party.flags)) this.buildZone(this.zoneId, true);
        this.refreshNpcs();
        break;
      }
      case 'hero': this.hero = m.hero; break;
      case 'fx': this.handleFx(m); break;
      case 'hurt':
        this.me.kx = m.kx * 140 * (m.k ?? 1); this.me.ky = m.ky * 140 * (m.k ?? 1);
        this.shake(0.16, 0.35); this.combatT = now();
        break;
      case 'dialog': case 'puzzle': case 'shop': this.pendingZone = false; break;
      default:
    }
  }

  stats() { return heroStats(this.world, this.getHero(), this.myState()?.[14] || null); }
  myState() { return this.snap?.p.find((p) => p[0] === this.myPid); }
  shake(dur, amt) { this.shakeT = Math.max(this.shakeT, dur); this.shakeAmt = Math.max(this.shakeAmt, amt); }

  // ------------------------------------------------------------ construction 3D d'une zone
  clearGroup(g) {
    while (g.children.length) {
      const o = g.children[0];
      g.remove(o);
      o.traverse?.((c) => {
        if (c.isMesh) {
          c.geometry?.dispose?.();
        }
      });
    }
  }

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

    this.clearGroup(this.zoneGroup);
    this.clearGroup(this.weatherGroup);
    this.zoneLights = [];

    const z = this.zone;
    const W = this.world;
    const isoCfg = W.iso[z.legend] || W.iso.town;
    const flags = this.party.flags;

    // Collecter les tuiles par matériau pour utiliser InstancedMesh (ultra rapide : 60 FPS)
    const buckets = { ground: [], path: [], bridge: [], water: [], lava: [], wall: [] };
    const stampDone = new Set();

    // Maisons / bâtiments 3D complets
    const stampCells = new Set();
    for (const st of z.stamps) {
      const rows = W.stamps[st.s];
      rows.forEach((row, yy) => row.forEach((_, xx) => stampCells.add(`${st.x + xx},${st.y + yy}`)));
      const bName = W.buildings[st.s] ? (st.s === 'house_grey' ? 'house_grey' : 'house_red') : null;
      if (bName) {
        const m = this.assets.cloneModel(bName);
        const cx = st.x + rows[0].length / 2;
        const cz = st.y + rows.length / 2;
        m.position.set(cx, 0, cz);
        const sx = Math.max(0.9, rows[0].length / 2.5);
        const sz = Math.max(0.9, rows.length / 2.1);
        m.scale.set(sx, 1.15, sz);
        this.zoneGroup.add(m);
        stampDone.add(st);
      }
    }

    const treeModel = z.legend === 'snow' || z.legend === 'duskwood' ? 'tree_pine'
      : z.legend === 'jungle' || z.id === 'cove' ? 'tree_palm' : 'tree_oak';

    for (let y = 0; y < z.h; y++) {
      for (let x = 0; x < z.w; x++) {
        const ch = z.rows[y][x];
        const c = cell(z, x, y);
        const v = hash2(x, y);
        if (isoCfg.void && ch === isoCfg.void) continue;
        const open = flagOpen(flags, c);
        const cx = x + 0.5, cz = y + 0.5;

        if (W.bridges[ch] && (!c.gate || open)) {
          buckets.bridge.push([cx, 0.04, cz]);
        } else if (c.lava) {
          buckets.lava.push([cx, -0.18, cz]);
        } else if (c.water || (c.gate && !open && W.bridges[ch])) {
          buckets.water.push([cx, -0.14, cz]);
        } else if (ch === ':' || (c.g?.[0] === 25 && !c.d)) {
          buckets.path.push([cx, 0.01, cz]);
        } else {
          buckets.ground.push([cx, 0, cz]);
        }

        if (stampCells.has(`${x},${y}`)) continue;

        const objName = isoCfg.objects?.[ch];
        if (c.gate && open) continue;

        if (objName?.startsWith('tree') || ch === 'T' || ch === 'F' || ch === 'P') {
          const t = this.assets.cloneModel(treeModel);
          const sc = 0.85 + (v % 5) * 0.08;
          t.position.set(cx, 0, cz);
          t.rotation.y = ((v % 12) / 12) * Math.PI * 2;
          t.scale.setScalar(sc);
          this.zoneGroup.add(t);
        } else if (objName?.startsWith('shrub') || ch === 'b') {
          const b = this.assets.cloneModel('bush');
          b.position.set(cx, 0, cz);
          b.rotation.y = (v % 7) * 0.9;
          b.scale.setScalar(0.85 + (v % 3) * 0.15);
          this.zoneGroup.add(b);
        } else if (objName?.includes('rock') || objName?.includes('stone') || ch === 'R' || ch === '#') {
          if (z.legend === 'dungeon' || z.legend === 'interior') {
            buckets.wall.push([cx, 0.85, cz]);
          } else {
            const rk = this.assets.cloneModel('rock');
            rk.position.set(cx, 0, cz);
            rk.rotation.y = (v % 9) * 0.7;
            rk.scale.setScalar(0.85 + (v % 4) * 0.14);
            this.zoneGroup.add(rk);
          }
        } else if (c.glow) {
          const lamp = this.assets.cloneModel(z.legend === 'cave' || z.legend === 'dungeon' ? 'crystal' : 'lantern');
          lamp.position.set(cx, 0, cz);
          lamp.scale.setScalar(0.85);
          this.zoneGroup.add(lamp);
          if (this.zoneLights.length < 10) {
            const pl = new THREE.PointLight(c.light ? new THREE.Color(c.light) : 0xffd166, 2.2, 8.5, 1.8);
            pl.position.set(cx, 1.6, cz);
            this.zoneGroup.add(pl);
            this.zoneLights.push(pl);
          }
        } else if (c.s && !c.water && !c.lava) {
          // Autre obstacle solide (clôture, mur, haie)
          buckets.wall.push([cx, 0.55, cz]);
        }
      }
    }

    // Créer les InstancedMesh du terrain
    const tileGeo = new THREE.BoxGeometry(1, 0.24, 1);
    const wallGeo = new THREE.BoxGeometry(0.98, 1.7, 0.98);
    const dummy = new THREE.Object3D();
    const spawnInst = (list, geo, mat, cast = false) => {
      if (!list.length) return;
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      im.receiveShadow = true;
      im.castShadow = cast;
      list.forEach(([x, y, z0], i) => {
        dummy.position.set(x, y - (geo === tileGeo ? 0.12 : 0), z0);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        im.setMatrixAt(i, dummy.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
      this.zoneGroup.add(im);
    };

    const gMat = this.assets.groundMats[z.legend] || this.assets.groundMats.town;
    spawnInst(buckets.ground, tileGeo, gMat, false);
    spawnInst(buckets.path, tileGeo, this.assets.groundMats.path, false);
    spawnInst(buckets.bridge, tileGeo, this.assets.groundMats.bridge, true);
    spawnInst(buckets.water, tileGeo, z.legend === 'swamp' ? this.assets.groundMats.swampWater : this.assets.groundMats.water, false);
    spawnInst(buckets.lava, tileGeo, this.assets.groundMats.lava, false);
    const wallMat = new THREE.MeshStandardMaterial({
      color: z.legend === 'interior' ? 0x6b4c32 : z.legend === 'dungeon' ? 0x3b3355 : 0x5c4a38,
      roughness: 0.9,
    });
    spawnInst(buckets.wall, wallGeo, wallMat, true);

    // Nénuphars (boss Koning Pad)
    for (const [lx, ly] of z.lilypads || []) {
      const pad = new THREE.Mesh(
        new THREE.CylinderGeometry(1.4, 1.4, 0.08, 14),
        new THREE.MeshStandardMaterial({ color: 0x3fa34d, roughness: 0.65 }),
      );
      pad.position.set(lx, 0.02, ly);
      pad.receiveShadow = true;
      this.zoneGroup.add(pad);
    }

    // Marqueurs de sortie lumineux
    for (const ex of z.exits || []) {
      const cx = ex.x + ex.w / 2, cz = ex.y + ex.h / 2;
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(0.45, 0.62, 18).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: 0xffe9b0, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }),
      );
      ring.position.set(cx, 0.05, cz);
      this.zoneGroup.add(ring);
    }

    // Météo 3D
    this.currentWeather = z.weather || 'clear';
    this.buildWeather3D(this.currentWeather);

    // Brouillard & ambiance du biome
    const fogCol = BIOME_FOG[z.legend] ?? 0x87b8d8;
    this.baseFogColor = new THREE.Color(fogCol);
    this.scene.background.setHex(fogCol);
    this.scene.fog.color.setHex(fogCol);
    this.scene.fog.density = z.indoor || z.legend === 'dungeon' ? 0.024 : 0.013;

    this.refreshNpcs(true);
    if (changed) {
      music.setZone(z.music || z.id);
      this.hud.enterZone(z);
    }
  }

  buildWeather3D(kind) {
    this.clearGroup(this.weatherGroup);
    this.weatherPts = null;
    if (!kind || kind === 'clear' || kind === 'fog' || kind === 'mist') return;
    const count = kind === 'fireflies' || kind === 'embers' ? 80 : 220;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 28;
      pos[i * 3 + 1] = Math.random() * 11 + 0.3;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 28;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const col = kind === 'snow' || kind === 'blizzard' ? 0xffffff
      : kind === 'fireflies' ? 0xffe97d
      : kind === 'embers' ? 0xff7a2a : 0x93c5fd;
    const mat = new THREE.PointsMaterial({ color: col, size: kind === 'rain' || kind === 'storm' ? 0.16 : 0.24, transparent: true, opacity: 0.82 });
    this.weatherPts = new THREE.Points(geo, mat);
    this.weatherGroup.add(this.weatherPts);
  }

  // ------------------------------------------------------------ entités 3D
  makeLabel(text, color = '#ffffff') {
    const d = document.createElement('div');
    d.className = 'lbl3d';
    d.style.color = color;
    d.innerHTML = `<span class="mark"></span><span class="nm"></span><div class="hpwrap" hidden><div class="hpfill"></div></div>`;
    d.querySelector('.nm').textContent = text || '';
    this.labelsRoot.appendChild(d);
    return d;
  }

  destroyEnt(e) {
    if (!e) return;
    if (e.mesh) this.entGroup.remove(e.mesh);
    if (e.labelEl) e.labelEl.remove();
    if (e === this.meEnt) this.meEnt = null;
  }

  placeMe(x, y) {
    this.me.x = x; this.me.y = y; this.me.kx = 0; this.me.ky = 0;
    if (!this.meEnt) {
      const h = this.getHero();
      const armor = this.world.shop.armors.find((a) => a.id === h.armor)?.tint || null;
      const mesh = this.assets.buildHumanoid({ ...(h.custom || {}), cls: h.cls, armorTint: armor });
      this.entGroup.add(mesh);
      this.meEnt = { mesh, x, y, tx: x, ty: y, labelEl: this.makeLabel(h.name, '#ffffff') };
    }
    this.ents.players.set(this.myPid, this.meEnt);
    const px = x / TILE, pz = y / TILE;
    this.camera.position.set(px + this.camDist, this.camDist * 1.08, pz + this.camDist);
    this.camera.lookAt(px, 0.5, pz);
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
        const cloth = n.shop ? '#d97706' : n.puzzle ? '#7c3aed' : '#16a34a';
        const mesh = this.assets.buildHumanoid({
          clothColor: cloth,
          hat: n.shop ? 'crown' : n.puzzle ? 'wizard' : 'none',
          cls: n.puzzle ? 'mage' : 'warrior',
        });
        mesh.userData.pickKind = 'npc';
        mesh.userData.pickId = n.id;
        mesh.position.set(n.x, 0, n.y);
        this.entGroup.add(mesh);
        ent = { mesh, x: n.x * TILE, y: n.y * TILE, tx: n.x * TILE, ty: n.y * TILE, mark: { text: '' }, labelEl: this.makeLabel(n.name, PLAYER_NAME) };
        this.ents.npcs.set(n.id, ent);
      }
      let mark = '';
      const qs = this.world.quests.filter((q) => q.giver === n.id).map((q) => questState(this.world, this.party, q));
      const talkTarget = this.world.quests.some((q) => q.goal.type === 'talk' && q.goal.what === n.id && questState(this.world, this.party, q) === 'active');
      if (qs.includes('ready') || talkTarget) mark = '?';
      else if (qs.includes('available')) mark = '!';
      else if (n.puzzle && !this.party.flags[n.puzzle.flag]) mark = '…';
      else if (n.shop) mark = '$';
      ent.mark.text = mark;
      const mk = ent.labelEl.querySelector('.mark');
      mk.textContent = mark;
      mk.style.color = mark === '?' || mark === '!' ? '#ffd166' : '#d8d0ff';
    }
  }

  buildEnemyMesh(type, def) {
    const st = ENEMY_STYLE[type] || { model: 'quadruped', tint: def.tint || '#dc2626', scale: 1 };
    let mesh;
    if (st.model === 'humanoid') {
      mesh = this.assets.buildHumanoid({ clothColor: st.cloth, hat: st.hat, cls: st.cls });
    } else if (st.model === 'dummy') {
      mesh = new THREE.Group();
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
      post.position.y = 0.65; post.castShadow = true;
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.26, 0.72, 8), new THREE.MeshStandardMaterial({ color: 0xd9b382, roughness: 0.9 }));
      body.position.y = 0.9; body.castShadow = true;
      const arms = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
      arms.position.y = 1.05; arms.castShadow = true;
      mesh.add(post, body, arms);
    } else {
      mesh = this.assets.cloneModel(st.model, st.tint || def.tint || null);
      mesh.scale.setScalar((st.scale || 1) * (def.scale ? Math.min(1.5, Math.max(0.8, def.scale * 0.75)) : 1));
    }
    return { mesh, fly: st.fly || (def.fly ? 1.2 : 0) };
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
      const armor = W.shop.armors.find((a) => a.id === p[13])?.tint || null;
      const mesh = this.assets.buildHumanoid({ cls: p[11], clothColor: W.classes[p[11]]?.color || '#2563eb', armorTint: armor });
      mesh.userData.pickKind = 'ally';
      mesh.userData.pickId = p[0];
      this.entGroup.add(mesh);
      return { mesh, x: p[1], y: p[2], tx: p[1], ty: p[2], fx: p[3], labelEl: this.makeLabel(p[10], PLAYER_NAME) };
    }, (e, p) => {
      e.data = p;
      if (p[0] !== this.myPid) { e.tx = p[1]; e.ty = p[2]; e.fx = p[3]; }
      e.labelEl.querySelector('.nm').textContent = `${p[10]} · ${p[17]}`;
    });
    if (this.meEnt) this.ents.players.set(this.myPid, this.meEnt);

    this.syncMap(this.ents.pets, s.pt, (p) => p[0], (p) => {
      const mesh = this.assets.cloneModel('quadruped', p[7] || '#f59e0b');
      mesh.scale.setScalar(0.55);
      this.entGroup.add(mesh);
      return { mesh, x: p[2], y: p[3], tx: p[2], ty: p[3], fx: p[5] };
    }, (e, p) => { e.tx = p[2]; e.ty = p[3]; e.fx = p[5]; e.buffed = p[6]; });

    this.syncMap(this.ents.enemies, s.e, (x) => x[0], (x) => {
      const def = W.enemies[x[1]];
      const { mesh, fly } = this.buildEnemyMesh(x[1], def);
      mesh.userData.pickKind = 'enemy';
      mesh.userData.pickId = x[0];
      mesh.position.set(x[2] / TILE, fly, x[3] / TILE);
      this.entGroup.add(mesh);
      const labelEl = this.makeLabel(def.name, def.disp === 'neutral' ? NEUTRAL : HOSTILE);
      return { mesh, fly, def, type: x[1], id: x[0], x: x[2], y: x[3], tx: x[2], ty: x[3], hp: x[4], flags: x[5], lvl: x[6], st: x[7], labelEl };
    }, (e, x) => {
      e.tx = x[2]; e.ty = x[3]; e.hp = x[4]; e.flags = x[5]; e.lvl = x[6];
      if (e.st !== x[7]) { e.st = x[7]; e.stT = now() - x[8]; }
      e.air = x[9]; e.ax = x[10]; e.ay = x[11]; e.provoked = x[12];
    });

    const makePickup = (model, x, y, col = 0xffd166, sc = 0.55) => {
      const mesh = model ? this.assets.cloneModel(model) : new THREE.Mesh(
        new THREE.OctahedronGeometry(0.28, 0),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65, roughness: 0.2, metalness: 0.6 }),
      );
      if (model) mesh.scale.setScalar(sc);
      mesh.userData.pickKind = 'loot';
      mesh.position.set(x / TILE, 0.25, y / TILE);
      this.entGroup.add(mesh);
      return { mesh, x, y, tx: x, ty: y, bob: true };
    };

    this.syncMap(this.ents.drops, s.d, (d) => d[0], (d) => makePickup(null, d[2], d[3], d[1] === 'coin' ? 0xfacc15 : 0xf43f5e), (e, d) => { e.tx = d[2]; e.ty = d[3]; });
    this.syncMap(this.ents.items, s.i, (i) => `${i[0]}`, (i) => makePickup(i[1] === 'shard' ? 'crystal' : 'chest', i[2], i[3], 0x38bdf8, 0.85), (e, i) => { e.tx = i[2]; e.ty = i[3]; });
    this.syncMap(this.ents.nodes, s.n, (n) => `${n[2]},${n[3]}`, (n) => makePickup(null, n[2], n[3], 0x4ade80, 0.5), (e, n) => { e.tx = n[2]; e.ty = n[3]; });
    this.syncMap(this.ents.secrets, s.s, (c) => `${c[0]},${c[1]}`, (c) => makePickup('chest', c[0], c[1], 0xffd166, 0.8), (e, c) => { e.tx = c[0]; e.ty = c[1]; });

    const projCreate = (p) => {
      const col = PROJ_COLOR[p[1]] || 0xffffff;
      const mesh = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 8, 8),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.2, roughness: 0.15 }),
      );
      mesh.position.set(p[2] / TILE, 0.8, p[3] / TILE);
      this.entGroup.add(mesh);
      return { mesh, x: p[2], y: p[3], vx: p[4], vy: p[5] };
    };
    const projUpdate = (e, p) => { e.x = p[2]; e.y = p[3]; e.vx = p[4]; e.vy = p[5]; };
    this.syncMap(this.ents.projs, s.pr, (p) => p[0], projCreate, projUpdate);
    this.syncMap(this.ents.eprojs, s.ep, (p) => p[0], projCreate, projUpdate);

    this.syncMap(this.ents.areas, s.a, (a) => a[0], (a) => {
      const col = a[6] ? new THREE.Color(a[6]) : new THREE.Color(0x9cff8a);
      const r = Math.max(0.5, a[4] / TILE);
      const mesh = new THREE.Mesh(
        new THREE.RingGeometry(r * 0.72, r, 28).rotateX(-Math.PI / 2),
        new THREE.MeshBasicMaterial({ color: col, side: THREE.DoubleSide, transparent: true, opacity: 0.55 }),
      );
      mesh.position.set(a[2] / TILE, 0.06, a[3] / TILE);
      this.entGroup.add(mesh);
      return { mesh, kind: a[1], x: a[2], y: a[3], r: a[4], since: a[7], warn: a[8], recv: now() };
    }, (e, a) => {
      e.x = a[2]; e.y = a[3]; e.r = a[4]; e.since = a[7]; e.warn = a[8]; e.recv = now();
      e.mesh.position.set(a[2] / TILE, 0.06, a[3] / TILE);
    });

    for (const [id, x, y] of s.w || []) { const n = this.ents.npcs.get(id); if (n) { n.tx = x; n.ty = y; } }
    for (const e of this.ents.enemies.values()) {
      if ((e.flags & 64) && Math.hypot(e.x - this.me.x, e.y - this.me.y) < 160) this.combatT = now();
      if (e.def.boss && (e.flags & 64) && !(e.flags & 256)) this.bossT = now();
    }
  }

  // ------------------------------------------------------------ boucle principale 60 FPS
  loop(ts) {
    if (this.destroyed) return;
    this._raf = requestAnimationFrame((t2) => this.loop(t2));
    const dt = Math.min(0.05, (ts - this._lastT) / 1000);
    this._lastT = ts;
    this.t += dt;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  }

  animateHumanoid(mesh, moving, attacking, ko) {
    const rig = mesh.userData.rig;
    if (!rig) return;
    mesh.rotation.z = ko ? Math.PI / 2 : 0;
    const w = moving ? Math.sin(this.t * 11) * 0.65 : 0;
    rig.legL.rotation.x = w;
    rig.legR.rotation.x = -w;
    rig.armL.rotation.x = -w * 0.7;
    rig.armR.rotation.x = attacking ? -1.4 + Math.sin(this.t * 32) * 0.4 : w * 0.7;
    rig.body.position.y = 0.42 + (moving ? Math.abs(Math.sin(this.t * 11)) * 0.06 : Math.sin(this.t * 2.5) * 0.02);
  }

  projectLabel(el, wx, wy, h) {
    if (!el) return;
    this._v3.set(wx / TILE, h, wy / TILE);
    this._v3.project(this.camera);
    if (this._v3.z > 1) { el.style.display = 'none'; return; }
    const x = (this._v3.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-this._v3.y * 0.5 + 0.5) * window.innerHeight;
    el.style.display = '';
    el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  }

  update(dt) {
    if (!this.zone || !this.meEnt) { this.pressed.clear(); return; }
    const mine = this.myState();
    const ko = mine?.[8] === 1;
    const blocking = this.hud.blocking();
    const st = this.stats();

    // Déplacement aligné sur l'axe de la caméra isométrique 3D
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
    if (moving) {
      dx /= l; dy /= l;
      this.me.fx = ix !== 0 ? ix : this.me.fx;
      this.me.fy = dy;
      this.lastDir = { x: dx, y: dy };
    }
    const mx = dx * speed * dt + this.me.kx * dt;
    const my = dy * speed * dt + this.me.ky * dt;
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

    // Mon héros 3D
    const air = n < this.me.airUntil ? Math.sin(((this.me.airUntil - n) / 0.55) * Math.PI) * 1.1 : 0;
    this.meEnt.x = this.me.x; this.meEnt.y = this.me.y;
    this.meEnt.mesh.position.set(this.me.x / TILE, air, this.me.y / TILE);
    if (moving) this.meEnt.mesh.rotation.y = Math.atan2(dx, dy);
    this.animateHumanoid(this.meEnt.mesh, moving, n - this.me.attackT < 0.22, ko);
    this.projectLabel(this.meEnt.labelEl, this.me.x, this.me.y, 1.85 + air);

    // Autres joueurs
    for (const [pid, e] of this.ents.players) {
      if (pid === this.myPid) continue;
      const ox = e.x, oy = e.y;
      e.x += (e.tx - e.x) * Math.min(1, dt * 14);
      e.y += (e.ty - e.y) * Math.min(1, dt * 14);
      const mv = Math.hypot(e.tx - ox, e.ty - oy) > 0.6;
      const airP = e.data && (e.data[9] & 8) ? 0.9 : 0;
      e.mesh.position.set(e.x / TILE, airP, e.y / TILE);
      if (mv) e.mesh.rotation.y = Math.atan2(e.tx - ox, e.ty - oy);
      this.animateHumanoid(e.mesh, mv, n - (e.attackT || 0) < 0.22, e.data?.[8] === 1);
      this.projectLabel(e.labelEl, e.x, e.y, 1.85 + airP);
    }

    // Familiers
    for (const e of this.ents.pets.values()) {
      const ox = e.x, oy = e.y;
      e.x += (e.tx - e.x) * Math.min(1, dt * 12);
      e.y += (e.ty - e.y) * Math.min(1, dt * 12);
      e.mesh.position.set(e.x / TILE, Math.abs(Math.sin(this.t * 9)) * 0.12, e.y / TILE);
      if (Math.hypot(e.tx - ox, e.ty - oy) > 0.4) e.mesh.rotation.y = Math.atan2(e.tx - ox, e.ty - oy);
    }

    // PNJ
    for (const e of this.ents.npcs.values()) {
      const ox = e.x, oy = e.y;
      e.x += (e.tx - e.x) * Math.min(1, dt * 6);
      e.y += (e.ty - e.y) * Math.min(1, dt * 6);
      const mv = Math.hypot(e.tx - ox, e.ty - oy) > 0.3;
      e.mesh.position.set(e.x / TILE, 0, e.y / TILE);
      e.mesh.rotation.y = mv ? Math.atan2(e.tx - ox, e.ty - oy) : Math.atan2(this.me.x - e.x, this.me.y - e.y);
      this.animateHumanoid(e.mesh, mv, false, false);
      this.projectLabel(e.labelEl, e.x, e.y, 2.0 + Math.sin(this.t * 3.5) * 0.05);
    }

    // Ennemis & anneau de sélection
    this.selRing.visible = false;
    const hero = this.getHero();
    for (const e of this.ents.enemies.values()) {
      e.x += (e.tx - e.x) * Math.min(1, dt * 12);
      e.y += (e.ty - e.y) * Math.min(1, dt * 12);
      const bob = e.fly ? e.fly + Math.sin(this.t * 4.5 + e.id) * 0.2 : Math.abs(Math.sin(this.t * 6 + e.id)) * 0.06;
      e.mesh.position.set(e.x / TILE, bob + (e.air || 0) * 0.08, e.y / TILE);
      e.mesh.rotation.y = Math.atan2(this.me.x - e.x, this.me.y - e.y);
      const near = Math.hypot(e.x - this.me.x, e.y - this.me.y) < 110;
      const sel = this.target?.type === 'enemy' && this.target.id === e.id;
      if (sel) {
        this.selRing.visible = true;
        this.selRing.position.set(e.x / TILE, 0.05, e.y / TILE);
      }
      const showLbl = (near || sel) && !e.def.boss;
      if (showLbl) {
        const hpWrap = e.labelEl.querySelector('.hpwrap');
        hpWrap.hidden = !(e.hp < 100 || sel) || !!e.def.dummy;
        hpWrap.querySelector('.hpfill').style.width = `${e.hp}%`;
        e.labelEl.querySelector('.nm').innerHTML = `<span class="lvl" style="color:${levelColor(hero.level, e.lvl)}">${e.lvl}</span>${e.def.name}`;
        this.projectLabel(e.labelEl, e.x, e.y, (e.def.boss ? 2.8 : 1.55) + bob);
      } else {
        e.labelEl.style.display = 'none';
      }
    }

    // Objets / coffres / ressources
    for (const g of [this.ents.drops, this.ents.items, this.ents.nodes, this.ents.secrets]) {
      for (const e of g.values()) {
        e.x = e.tx; e.y = e.ty;
        e.mesh.position.set(e.x / TILE, 0.28 + Math.sin(this.t * 4 + e.x) * 0.1, e.y / TILE);
        e.mesh.rotation.y += dt * 1.4;
      }
    }

    // Projectiles
    for (const g of [this.ents.projs, this.ents.eprojs]) {
      for (const e of g.values()) {
        e.x += e.vx * dt; e.y += e.vy * dt;
        e.mesh.position.set(e.x / TILE, 0.85, e.y / TILE);
      }
    }

    // Flèche guide 3D
    const obj = this.objective = this.computeObjective();
    if (obj && Math.hypot(obj.x - this.me.x, obj.y - this.me.y) >= 40) {
      const ang = Math.atan2(obj.x - this.me.x, obj.y - this.me.y);
      const rad = 1.65 + Math.sin(this.t * 5) * 0.15;
      this.guideArrow.visible = true;
      this.guideArrow.position.set(this.me.x / TILE + Math.sin(ang) * rad, 0.55, this.me.y / TILE + Math.cos(ang) * rad);
      this.guideArrow.rotation.y = ang;
    } else {
      this.guideArrow.visible = false;
    }

    // Animation eau & lave
    this.assets.groundMats.water.map.offset.x = (this.t * 0.08) % 1;
    this.assets.groundMats.water.map.offset.y = (this.t * 0.05) % 1;
    this.assets.groundMats.lava.map.offset.x = (this.t * 0.04) % 1;

    // Cycle jour/nuit + météo 3D
    this.updateDayNight(dt);
    this.updateWeather3D(dt);
    this.updateFx(dt);
    this.updateFloaters(dt);

    // Caméra douce + suivi du soleil pour les ombres haute définition
    const px = this.me.x / TILE, pz = this.me.y / TILE;
    let sx = 0, sz = 0;
    if (this.shakeT > 0) {
      this.shakeT = Math.max(0, this.shakeT - dt);
      sx = (Math.random() - 0.5) * this.shakeAmt;
      sz = (Math.random() - 0.5) * this.shakeAmt;
    }
    const tx = px + this.camDist + sx, ty = this.camDist * 1.05, tz = pz + this.camDist + sz;
    this.camera.position.lerp(this._v3.set(tx, ty, tz), Math.min(1, dt * 8));
    this.camera.lookAt(px, 0.45, pz);
    this.sun.position.set(px + 14, 22, pz + 10);
    this.sun.target.position.set(px, 0, pz);

    music.setCombat(n - this.bossT < 4 ? 'boss' : n - this.combatT < 4 ? 'combat' : null);
    this.hud.update(dt);
  }

  updateDayNight(dt) {
    this._dayTick = (this._dayTick || 0) + dt;
    if (this._dayTick < 0.25) return;
    this._dayTick = 0;
    const sec = (Date.now() / 1000) % 720; // cycle complet de 12 min
    const hrs = (sec / 720) * 24;
    const hour = Math.floor(hrs);
    const min = Math.floor((hrs - hour) * 60);
    const isNight = hour < 6 || hour >= 21;
    const isDusk = (hour >= 18 && hour < 21) || (hour >= 6 && hour < 8);
    const icon = isNight ? '🌙' : isDusk ? '🌅' : '☀️';
    this.dayInfo = { hour, min, icon, isNight };
    this.hud.updateWeatherClock(this.dayInfo, WEATHER_NAMES[this.currentWeather] || 'Clair');

    if (this.zone?.indoor || this.zone?.legend === 'dungeon') {
      this.sun.intensity = 0.7;
      this.hemi.intensity = 0.65;
      return;
    }
    const targetSun = isNight ? 0.55 : isDusk ? 1.25 : 1.85;
    this.sun.intensity += (targetSun - this.sun.intensity) * 0.15;
    this.sun.color.setHex(isNight ? 0x93c5fd : isDusk ? 0xffb36b : 0xfff5dd);
    this.hemi.intensity = isNight ? 0.48 : 0.85;
    if (this.baseFogColor) {
      const mul = isNight ? 0.28 : isDusk ? 0.72 : 1.0;
      const c = this.baseFogColor.clone().multiplyScalar(mul);
      this.scene.background.copy(c);
      this.scene.fog.color.copy(c);
    }
  }

  updateWeather3D(dt) {
    if (!this.weatherPts) return;
    const px = this.me.x / TILE, pz = this.me.y / TILE;
    this.weatherGroup.position.set(px, 0, pz);
    const arr = this.weatherPts.geometry.attributes.position.array;
    const k = this.currentWeather;
    const vy = k === 'rain' || k === 'storm' ? -15 : k === 'snow' || k === 'blizzard' ? -2.2 : k === 'embers' ? 1.8 : 0.25;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i + 1] += vy * dt;
      if (k === 'fireflies') arr[i] += Math.sin(this.t * 2 + i) * 0.5 * dt;
      if (arr[i + 1] < 0.1) arr[i + 1] = 11;
      if (arr[i + 1] > 11.5) arr[i + 1] = 0.2;
    }
    this.weatherPts.geometry.attributes.position.needsUpdate = true;
  }

  // ------------------------------------------------------------ objectifs, actions & combats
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
      const doors = this.zone.exits.filter((e) => e.to === 'interiors');
      ex = doors.sort((a, b) => Math.abs(a.tx - goal.x / TILE) - Math.abs(b.tx - goal.x / TILE))[0] || ex;
    }
    return { zone: this.zoneId, x: (ex.x + ex.w / 2) * TILE, y: (ex.y + ex.h / 2) * TILE, label: ex.label, via: true, final: goal };
  }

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
    this.meEnt.mesh.rotation.y = Math.atan2(dir.x, dir.y);
  }

  aim(def) {
    const ranged = ['proj', 'polymorph', 'rain', 'curse'].includes(def.kind);
    const range = ranged ? 170 : 48;
    if (now() - this.mouseAimT < 2.5) {
      this.raycaster.setFromCamera(this.pointerNdc, this.camera);
      if (this.raycaster.ray.intersectPlane(this.groundPlane, this._hitPt)) {
        const dx = this._hitPt.x * TILE - this.me.x;
        const dy = this._hitPt.z * TILE - this.me.y;
        const l = Math.hypot(dx, dy);
        if (l > 4) return { x: dx / l, y: dy / l };
      }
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
    return this.lastDir || { x: 1, y: -1 };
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

  // ------------------------------------------------------------ effets 3D & textes flottants
  floatAt(wx, wy, text, color = '#ffffff', size = 18, big = false) {
    const el = document.createElement('div');
    el.className = 'floater3d';
    el.style.color = color;
    el.style.fontSize = `${big ? 24 : size}px`;
    el.textContent = text;
    this.labelsRoot.appendChild(el);
    this.floaters.push({ el, wx, wy, h: 1.8, life: big ? 1.3 : 0.85, max: big ? 1.3 : 0.85 });
  }

  updateFloaters(dt) {
    this.floaters = this.floaters.filter((f) => {
      f.life -= dt; f.h += 1.6 * dt;
      this.projectLabel(f.el, f.wx, f.wy, f.h);
      f.el.style.opacity = String(Math.min(1, f.life / (f.max * 0.4)));
      if (f.life <= 0) { f.el.remove(); return false; }
      return true;
    });
  }

  spawnRing(wx, wy, r, color = 0xffffff, dur = 0.4) {
    const rad = Math.max(0.4, (r || 24) / TILE);
    const mesh = new THREE.Mesh(
      new THREE.RingGeometry(rad * 0.72, rad, 24).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
    );
    mesh.position.set(wx / TILE, 0.08, wy / TILE);
    mesh.scale.setScalar(0.25);
    this.fxGroup.add(mesh);
    this.fxObjs.push({ mesh, life: dur, max: dur, kind: 'ring' });
  }

  spawnBurst(wx, wy, color = 0xffd166, n = 10) {
    const g = new THREE.Group();
    g.position.set(wx / TILE, 0.8, wy / TILE);
    const geo = new THREE.SphereGeometry(0.10, 5, 5);
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
    const vels = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 2.8;
      vels.push([Math.cos(a) * sp, 1.5 + Math.random() * 2.5, Math.sin(a) * sp]);
      g.add(m);
    }
    this.fxGroup.add(g);
    this.fxObjs.push({ mesh: g, vels, life: 0.45, max: 0.45, kind: 'burst', mat });
  }

  updateFx(dt) {
    this.fxObjs = this.fxObjs.filter((f) => {
      f.life -= dt;
      const k = 1 - Math.max(0, f.life / f.max);
      if (f.kind === 'ring') {
        f.mesh.scale.setScalar(0.25 + k * 0.85);
        f.mesh.material.opacity = Math.max(0, 1 - k);
      } else if (f.kind === 'burst') {
        f.mesh.children.forEach((m, i) => {
          const v = f.vels[i];
          m.position.x += v[0] * dt;
          m.position.y += v[1] * dt;
          m.position.z += v[2] * dt;
          v[1] -= 7 * dt;
        });
        f.mat.opacity = Math.max(0, 1 - k);
      }
      if (f.life <= 0) {
        this.fxGroup.remove(f.mesh);
        return false;
      }
      return true;
    });
  }

  handleFx(m) {
    if (m.s) play(m.s, 0.45);
    const col = m.c ? new THREE.Color(m.c).getHex() : 0xffffff;
    if (m.pid && m.pid !== this.myPid && ['slash', 'bash', 'cast'].includes(m.k)) {
      const e = this.ents.players.get(m.pid);
      if (e) e.attackT = now();
    }
    switch (m.k) {
      case 'slash': case 'bash': this.spawnRing(m.x + (m.dx || 0) * 14, m.y + (m.dy || 0) * 14, m.r || 22, m.k === 'bash' ? 0x9fd8ff : 0xffffff, 0.22); break;
      case 'nova': case 'explode': case 'smash': this.spawnRing(m.x, m.y, m.r || 32, col, 0.4); this.spawnBurst(m.x, m.y, col, 14); this.shake(0.15, 0.28); break;
      case 'healwave': case 'shieldcast': case 'feather': case 'taunt': case 'curse': case 'frost': case 'root': case 'bubble': case 'unlock':
        this.spawnRing(m.x, m.y, m.r || 24, col, 0.45); this.spawnBurst(m.x, m.y, col, 10); break;
      case 'heal': if (m.d) this.floatAt(m.x, m.y, `+${m.d}`, '#7ee081', 18); this.spawnBurst(m.x, m.y, 0x7ee081, 6); break;
      case 'hit':
        this.floatAt(m.x, m.y, m.crit ? `${m.d} x2 !` : `${m.d}`, m.crit ? '#ffd166' : '#ffffff', 18, m.crit);
        play('chop', 0.12); this.combatT = now(); this.spawnBurst(m.x, m.y, 0xffd166, 5);
        break;
      case 'phit':
        this.floatAt(m.x, m.y, `-${m.d}`, '#ff6b6b', 18);
        if (m.pid === this.myPid) { this.shake(0.12, 0.25); this.hud.hurtFlash(); this.combatT = now(); }
        break;
      case 'levelup': this.spawnRing(m.x, m.y, 38, 0xffd166, 0.7); this.spawnBurst(m.x, m.y, 0xffd166, 20); this.floatAt(m.x, m.y, 'NIVEAU !', '#ffd166', 22, true); break;
      case 'die': this.spawnBurst(m.x, m.y, 0xff9f43, 14); break;
      case 'pickup': this.spawnBurst(m.x, m.y, 0xffd166, 6); break;
      case 'block': this.floatAt(m.x, m.y, 'Bloqué !', '#8fd8ff', 17); break;
      case 'dodge': this.floatAt(m.x, m.y, 'Esquive !', '#ffffff', 17); break;
      case 'ko': this.floatAt(m.x, m.y, 'Aïe !', '#ff6b6b', 22, true); break;
      case 'revive': this.spawnBurst(m.x, m.y, 0x7ee081, 16); this.floatAt(m.x, m.y, 'Debout !', '#7ee081', 22, true); break;
      case 'chest': this.spawnBurst(m.x, m.y, 0xffd166, 18); this.floatAt(m.x, m.y, 'Trésor !', '#ffd166', 22, true); break;
      case 'star': this.spawnBurst(m.x, m.y, 0xffd166, 14); this.floatAt(m.x, m.y, '★', '#ffd166', 26, true); break;
      case 'tickle': this.floatAt(m.x, m.y, 'Hihihi !', '#ffd9f0', 20); break;
      default: if (m.x != null && m.y != null) this.spawnBurst(m.x, m.y, col, 6);
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this._raf);
    if (this._onKeyDown) window.removeEventListener('keydown', this._onKeyDown);
    if (this._onKeyUp) window.removeEventListener('keyup', this._onKeyUp);
    if (this._onBlur) window.removeEventListener('blur', this._onBlur);
    if (this._onResize) window.removeEventListener('resize', this._onResize);
    if (this._onUp) window.removeEventListener('pointerup', this._onUp);
    const cv = this.renderer?.domElement;
    if (cv) {
      cv.style.cursor = '';
      cv.remove();
    }
    if (this.labelsRoot) this.labelsRoot.innerHTML = '';
    this.assets?.dispose();
    this.renderer?.dispose();
  }
}
