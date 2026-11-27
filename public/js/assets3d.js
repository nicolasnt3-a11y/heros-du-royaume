// Chargeur 3D PBR (glTF/GLB + Draco WASM + KTX2/Basis Universal) + textures PBR procédurales + héros 3D articulés.
import * as THREE from 'three';
import { GLTFLoader } from '../lib/three/loaders/GLTFLoader.js';
import { DRACOLoader } from '../lib/three/loaders/DRACOLoader.js';
import { KTX2Loader } from '../lib/three/loaders/KTX2Loader.js';

const MODEL_NAMES = [
  'tree_oak', 'tree_pine', 'tree_palm', 'rock', 'bush',
  'house_red', 'house_grey', 'crystal', 'chest', 'lantern',
  'slime', 'mushroom', 'bat', 'quadruped', 'toad', 'dragon',
];

export class Assets3D {
  constructor(renderer) {
    this.renderer = renderer;
    this.models = new Map();
    this.textures = new Map();

    // Pipeline glTF/GLB + Draco WASM + KTX2 (Basis Universal)
    this.draco = new DRACOLoader();
    this.draco.setDecoderPath('./lib/three/draco/');
    this.draco.preload();

    this.ktx2 = new KTX2Loader();
    this.ktx2.setTranscoderPath('./lib/three/basis/');
    this.ktx2.detectSupport(renderer);

    this.gltf = new GLTFLoader();
    this.gltf.setDRACOLoader(this.draco);
    this.gltf.setKTX2Loader(this.ktx2);

    this.buildPBRTextures();
  }

  async loadAll() {
    await Promise.all(MODEL_NAMES.map(async (name) => {
      try {
        const res = await this.gltf.loadAsync(`assets/models/${name}.glb`);
        res.scene.traverse((o) => {
          if (o.isMesh) {
            o.castShadow = true;
            o.receiveShadow = true;
          }
        });
        this.models.set(name, res.scene);
      } catch (e) {
        console.warn('GLB load failed:', name, e);
      }
    }));
  }

  cloneModel(name, tintHex = null) {
    const src = this.models.get(name);
    if (!src) return new THREE.Group();
    const clone = src.clone(true);
    if (tintHex) {
      const col = new THREE.Color(tintHex);
      clone.traverse((o) => {
        if (o.isMesh && o.material) {
          o.material = o.material.clone();
          o.material.color.lerp(col, 0.58);
        }
      });
    }
    return clone;
  }

  // Textures PBR procédurales haute netteté (albedo + relief bump)
  makeTileTexture(baseHex, accentHex, mode = 'grass', seed = 1) {
    const key = `${baseHex}_${accentHex}_${mode}_${seed}`;
    if (this.textures.has(key)) return this.textures.get(key);
    const sz = 128;
    const cv = document.createElement('canvas');
    cv.width = sz; cv.height = sz;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = baseHex;
    ctx.fillRect(0, 0, sz, sz);

    let s = seed * 9301 + 49297;
    const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };

    if (mode === 'grass') {
      for (let i = 0; i < 420; i++) {
        ctx.fillStyle = rnd() < 0.5 ? accentHex : 'rgba(255,255,255,0.06)';
        const x = rnd() * sz, y = rnd() * sz;
        ctx.fillRect(x, y, 2 + rnd() * 3, 4 + rnd() * 6);
      }
    } else if (mode === 'path' || mode === 'stone') {
      for (let i = 0; i < 60; i++) {
        ctx.fillStyle = rnd() < 0.5 ? accentHex : 'rgba(0,0,0,0.12)';
        const x = rnd() * sz, y = rnd() * sz, w = 10 + rnd() * 18, h = 8 + rnd() * 14;
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 3);
        ctx.fill();
      }
    } else if (mode === 'water' || mode === 'lava') {
      for (let i = 0; i < 36; i++) {
        ctx.strokeStyle = accentHex;
        ctx.lineWidth = 2 + rnd() * 3;
        const y = rnd() * sz;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(sz * 0.33, y + (rnd() - 0.5) * 14, sz * 0.66, y + (rnd() - 0.5) * 14, sz, y);
        ctx.stroke();
      }
    } else if (mode === 'wood') {
      for (let y = 0; y < sz; y += 16) {
        ctx.fillStyle = y % 32 === 0 ? accentHex : 'rgba(0,0,0,0.08)';
        ctx.fillRect(0, y, sz, 14);
        ctx.fillStyle = 'rgba(0,0,0,0.22)';
        ctx.fillRect(0, y + 14, sz, 2);
      }
    } else {
      for (let i = 0; i < 300; i++) {
        ctx.fillStyle = rnd() < 0.5 ? accentHex : 'rgba(255,255,255,0.08)';
        ctx.fillRect(rnd() * sz, rnd() * sz, 3 + rnd() * 5, 3 + rnd() * 5);
      }
    }

    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    this.textures.set(key, tex);
    return tex;
  }

  buildPBRTextures() {
    this.groundMats = {
      town: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#468248', '#356a38', 'grass', 1), roughness: 0.9, metalness: 0.02 }),
      westfall: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#bfa058', '#9e7e3c', 'grass', 2), roughness: 0.92, metalness: 0.02 }),
      duskwood: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#2a4134', '#1d3025', 'grass', 3), roughness: 0.92, metalness: 0.02 }),
      swamp: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#455534', '#334024', 'grass', 4), roughness: 0.85, metalness: 0.05 }),
      jungle: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#286d36', '#1b5427', 'grass', 5), roughness: 0.86, metalness: 0.02 }),
      snow: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#e4edf7', '#cddbe9', 'snow', 6), roughness: 0.72, metalness: 0.05 }),
      volcano: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#3f2c26', '#2b1d18', 'stone', 7), roughness: 0.92, metalness: 0.06 }),
      dungeon: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#3c3552', '#2b2440', 'stone', 8), roughness: 0.88, metalness: 0.08 }),
      interior: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#7e5c3e', '#694a30', 'wood', 9), roughness: 0.82, metalness: 0.04 }),
      path: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#b39264', '#94744b', 'path', 10), roughness: 0.94, metalness: 0.02 }),
      bridge: new THREE.MeshStandardMaterial({ map: this.makeTileTexture('#8a5a32', '#6e4522', 'wood', 11), roughness: 0.85, metalness: 0.03 }),
      water: new THREE.MeshStandardMaterial({
        map: this.makeTileTexture('#1f6fb8', 'rgba(140,215,255,0.35)', 'water', 12),
        roughness: 0.16, metalness: 0.25, transparent: true, opacity: 0.9,
      }),
      swampWater: new THREE.MeshStandardMaterial({
        map: this.makeTileTexture('#4e4675', 'rgba(155,130,220,0.32)', 'water', 13),
        roughness: 0.24, metalness: 0.18, transparent: true, opacity: 0.9,
      }),
      lava: new THREE.MeshStandardMaterial({
        map: this.makeTileTexture('#d9380f', 'rgba(255,210,70,0.55)', 'lava', 14),
        emissive: new THREE.Color('#ff5511'), emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.1,
      }),
    };
  }

  // Construit un personnage 3D articulé (héros ou PNJ) avec personnalisation complète
  buildHumanoid({ skin = '#f7b889', hair = 'short', hairColor = '#4a2c11', clothColor = '#2563eb', hat = 'none', cls = 'warrior', armorTint = null } = {}) {
    const root = new THREE.Group();
    const skinMat = new THREE.MeshStandardMaterial({ color: skin, roughness: 0.72 });
    const tunicCol = armorTint ? new THREE.Color(clothColor).lerp(new THREE.Color(armorTint), 0.55) : new THREE.Color(clothColor);
    const clothMat = new THREE.MeshStandardMaterial({ color: tunicCol, roughness: 0.65, metalness: armorTint ? 0.35 : 0.08 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: '#2b2538', roughness: 0.85 });
    const bootMat = new THREE.MeshStandardMaterial({ color: '#3b2416', roughness: 0.8 });
    const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.82 });
    const goldMat = new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.28, metalness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.3, metalness: 0.85 });

    // Jambes articulées
    const legL = new THREE.Group(); legL.position.set(-0.12, 0.42, 0);
    const legR = new THREE.Group(); legR.position.set(0.12, 0.42, 0);
    const legGeo = new THREE.BoxGeometry(0.16, 0.36, 0.16);
    const bootGeo = new THREE.BoxGeometry(0.17, 0.12, 0.22);
    for (const lg of [legL, legR]) {
      const m = new THREE.Mesh(legGeo, pantsMat); m.position.y = -0.18; m.castShadow = true; lg.add(m);
      const b = new THREE.Mesh(bootGeo, bootMat); b.position.set(0, -0.36, 0.03); b.castShadow = true; lg.add(b);
      root.add(lg);
    }

    // Torse + ceinture + cape
    const body = new THREE.Group(); body.position.y = 0.42;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.50, 0.26), clothMat);
    torso.position.y = 0.25; torso.castShadow = true; torso.receiveShadow = true;
    body.add(torso);
    const belt = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.08, 0.28), bootMat);
    belt.position.y = 0.06; body.add(belt);
    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.04), goldMat);
    buckle.position.set(0, 0.06, 0.14); body.add(buckle);
    const cape = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.56, 0.05), new THREE.MeshStandardMaterial({ color: tunicCol.clone().multiplyScalar(0.75), roughness: 0.8 }));
    cape.position.set(0, 0.24, -0.16); cape.rotation.x = 0.14; cape.castShadow = true;
    body.add(cape);

    // Tête + yeux + coiffure + chapeau
    const head = new THREE.Group(); head.position.y = 0.58;
    const skull = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), skinMat);
    skull.position.y = 0.19; skull.castShadow = true;
    head.add(skull);
    const eyeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.2 });
    const eyeGeo = new THREE.BoxGeometry(0.06, 0.07, 0.03);
    const eL = new THREE.Mesh(eyeGeo, eyeMat); eL.position.set(-0.09, 0.21, 0.19); head.add(eL);
    const eR = new THREE.Mesh(eyeGeo, eyeMat); eR.position.set(0.09, 0.21, 0.19); head.add(eR);

    if (hair !== 'bald') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.14, 0.41), hairMat);
      cap.position.y = 0.35; cap.castShadow = true; head.add(cap);
      if (hair === 'long' || hair === 'braids') {
        const back = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.12), hairMat);
        back.position.set(0, 0.14, -0.18); head.add(back);
      } else if (hair === 'mohawk') {
        const crest = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.18, 0.42), hairMat);
        crest.position.set(0, 0.46, 0); head.add(crest);
      } else if (hair === 'curly') {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), hairMat);
        puff.position.set(0, 0.36, -0.02); head.add(puff);
      }
    }

    if (hat === 'crown') {
      const cr = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.20, 0.14, 6), goldMat);
      cr.position.y = 0.44; head.add(cr);
    } else if (hat === 'wizard') {
      const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 10), clothMat);
      brim.position.y = 0.39; head.add(brim);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.22, 0.46, 8), clothMat);
      cone.position.y = 0.62; cone.rotation.z = -0.12; head.add(cone);
    } else if (hat === 'bandana') {
      const band = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.42), new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.7 }));
      band.position.y = 0.31; head.add(band);
    } else if (hat === 'goggles') {
      const gog = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.09, 0.08), new THREE.MeshStandardMaterial({ color: '#38bdf8', metalness: 0.6, roughness: 0.2 }));
      gog.position.set(0, 0.23, 0.20); head.add(gog);
    }
    body.add(head);

    // Bras + arme selon la classe
    const armL = new THREE.Group(); armL.position.set(-0.30, 0.44, 0);
    const armR = new THREE.Group(); armR.position.set(0.30, 0.44, 0);
    const armGeo = new THREE.BoxGeometry(0.14, 0.38, 0.14);
    for (const ar of [armL, armR]) {
      const m = new THREE.Mesh(armGeo, clothMat); m.position.y = -0.16; m.castShadow = true; ar.add(m);
      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.12), skinMat); hand.position.y = -0.36; ar.add(hand);
      body.add(ar);
    }

    // Arme main droite
    if (['mage', 'priest', 'warlock', 'druid'].includes(cls)) {
      const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.95, 6), bootMat);
      staff.position.set(0, -0.22, 0.18); staff.rotation.x = 0.45; staff.castShadow = true;
      const orbCol = { mage: '#38bdf8', priest: '#fde047', warlock: '#a855f7', druid: '#4ade80' }[cls];
      const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.10, 0), new THREE.MeshStandardMaterial({ color: orbCol, emissive: orbCol, emissiveIntensity: 0.9, roughness: 0.2 }));
      orb.position.set(0, 0.22, 0.40);
      armR.add(staff, orb);
    } else if (cls === 'hunter') {
      const bow = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.03, 6, 12, Math.PI), bootMat);
      bow.position.set(0, -0.28, 0.18); bow.rotation.y = Math.PI / 2;
      armL.add(bow);
    } else {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.68, 0.04), steelMat);
      blade.position.set(0, -0.30, 0.26); blade.rotation.x = Math.PI / 2.6; blade.castShadow = true;
      const hilt = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.06), goldMat);
      hilt.position.set(0, -0.34, 0.10);
      armR.add(blade, hilt);
      if (cls === 'paladin' || cls === 'warrior') {
        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.40, 0.06), cls === 'paladin' ? goldMat : steelMat);
        shield.position.set(-0.08, -0.22, 0.14); shield.castShadow = true;
        armL.add(shield);
      }
    }

    root.add(body);
    root.userData.rig = { body, head, legL, legR, armL, armR, cape };
    return root;
  }

  dispose() {
    this.draco?.dispose();
    this.ktx2?.dispose();
    for (const t of this.textures.values()) t.dispose();
  }
}
