// Dessin des sprites dans l'interface (HTML) : petites toiles pixel-art, avec teinte éventuelle.
import { SHEETS, decode } from './world.js';

const images = {};

export async function loadSheets() {
  await Promise.all(SHEETS.map((s) => new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => { images[s.key] = img; res(); };
    img.onerror = rej;
    img.src = `assets/${s.key}.png`;
  })));
}

export function hexToRgb(hex) {
  if (!hex) return [255, 255, 255];
  const h = hex.replace('#', '');
  const n = parseInt(h, 16);
  if (h.length === 3) {
    return [((n >> 8) & 0xf) * 17, ((n >> 4) & 0xf) * 17, (n & 0xf) * 17];
  }
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

export function renderCustomLayers(ctx, custom) {
  if (!custom) return;
  const imgData = ctx.getImageData(0, 0, 16, 16);
  const d = imgData.data;

  // 1. Carnation de peau
  if (custom.skin) {
    const [sr, sg, sb] = hexToRgb(custom.skin);
    for (let y = 3; y <= 7; y++) {
      for (let x = 4; x <= 11; x++) {
        const i = (y * 16 + x) * 4;
        if (!d[i + 3]) continue;
        const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
        if (lum > 70) {
          d[i] = Math.round(d[i] * 0.25 + sr * 0.75);
          d[i + 1] = Math.round(d[i + 1] * 0.25 + sg * 0.75);
          d[i + 2] = Math.round(d[i + 2] * 0.25 + sb * 0.75);
        }
      }
    }
  }

  // 2. Couleur de tenue
  if (custom.clothColor) {
    const [cr, cg, cb] = hexToRgb(custom.clothColor);
    for (let y = 7; y <= 12; y++) {
      for (let x = 4; x <= 11; x++) {
        const i = (y * 16 + x) * 4;
        if (!d[i + 3]) continue;
        const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
        if (lum > 40) {
          const factor = Math.min(1.2, lum / 160);
          d[i] = Math.min(255, Math.round(cr * factor));
          d[i + 1] = Math.min(255, Math.round(cg * factor));
          d[i + 2] = Math.min(255, Math.round(cb * factor));
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  // 3. Coiffure & Cheveux
  if (custom.hair && custom.hair !== 'bald' && custom.hairColor) {
    ctx.fillStyle = custom.hairColor;
    if (custom.hair === 'short') {
      ctx.fillRect(5, 1, 6, 2);
      ctx.fillRect(4, 2, 8, 2);
    } else if (custom.hair === 'long') {
      ctx.fillRect(5, 1, 6, 2);
      ctx.fillRect(4, 2, 8, 3);
      ctx.fillRect(3, 4, 2, 4);
      ctx.fillRect(11, 4, 2, 4);
    } else if (custom.hair === 'mohawk') {
      ctx.fillRect(7, 0, 2, 4);
      ctx.fillRect(6, 2, 4, 1);
    } else if (custom.hair === 'curly') {
      ctx.fillRect(4, 0, 8, 3);
      ctx.fillRect(3, 2, 10, 3);
    } else if (custom.hair === 'braids') {
      ctx.fillRect(5, 1, 6, 2);
      ctx.fillRect(4, 2, 8, 2);
      ctx.fillRect(3, 4, 1, 5);
      ctx.fillRect(12, 4, 1, 5);
    }
  }

  // 4. Accessoire (chapeau, couronne, etc.)
  if (custom.hat && custom.hat !== 'none') {
    if (custom.hat === 'bandana') {
      ctx.fillStyle = custom.hatColor || '#e63946';
      ctx.fillRect(4, 2, 8, 2);
      ctx.fillRect(12, 2, 2, 1);
      ctx.fillRect(13, 3, 1, 2);
    } else if (custom.hat === 'crown') {
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(5, 2, 6, 1);
      ctx.fillRect(5, 0, 1, 2);
      ctx.fillRect(7, 1, 2, 1);
      ctx.fillRect(10, 0, 1, 2);
      ctx.fillStyle = '#e63946';
      ctx.fillRect(7, 2, 2, 1);
    } else if (custom.hat === 'wizard') {
      ctx.fillStyle = custom.hatColor || '#4338ca';
      ctx.fillRect(4, 2, 8, 1);
      ctx.fillRect(5, 1, 6, 1);
      ctx.fillRect(6, 0, 4, 1);
      ctx.fillRect(7, 0, 2, 1);
      ctx.fillStyle = '#ffd166';
      ctx.fillRect(7, 1, 2, 1);
    } else if (custom.hat === 'goggles') {
      ctx.fillStyle = '#8a6a3a';
      ctx.fillRect(4, 2, 8, 1);
      ctx.fillStyle = '#8fe8ff';
      ctx.fillRect(5, 1, 2, 2);
      ctx.fillRect(9, 1, 2, 2);
    }
  }
}

export function spriteCanvas(code, size = 48, tint = null, cls = 'spr', custom = null) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  c.className = cls;
  drawSprite(c, code, tint, custom);
  return c;
}

export function drawSprite(canvas, code, tint = null, custom = null) {
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (code == null) return;
  const { key, frame, sheet } = decode(code);
  const img = images[key];
  if (!img) return;
  const step = sheet.size + sheet.spacing;
  const sx = (frame % sheet.cols) * step, sy = Math.floor(frame / sheet.cols) * step;

  if (sheet.size === 16 && custom) {
    const tmp = document.createElement('canvas');
    tmp.width = 16; tmp.height = 16;
    const tc = tmp.getContext('2d');
    tc.drawImage(img, sx, sy, 16, 16, 0, 0, 16, 16);
    renderCustomLayers(tc, custom);
    ctx.drawImage(tmp, 0, 0, 16, 16, 0, 0, canvas.width, canvas.height);
  } else {
    ctx.drawImage(img, sx, sy, sheet.size, sheet.size, 0, 0, canvas.width, canvas.height);
  }

  if (tint) {
    ctx.globalCompositeOperation = 'multiply';
    ctx.fillStyle = tint;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.globalCompositeOperation = 'destination-in';
    if (sheet.size === 16 && custom) {
      // conserver la découpe personnalisée
    } else {
      ctx.drawImage(img, sx, sy, sheet.size, sheet.size, 0, 0, canvas.width, canvas.height);
    }
    ctx.globalCompositeOperation = 'source-over';
  }
}

export function el(tag, attrs = {}, ...children) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const c of children.flat()) if (c != null && c !== false) e.append(c instanceof Node ? c : document.createTextNode(String(c)));
  return e;
}

export function hexToInt(hex) { return hex ? parseInt(hex.replace('#', ''), 16) : 0xffffff; }
