// Curseurs contextuels SVG (style RPG) : flèche dorée, cible ennemi, bulle PNJ, bourse marchand, cœur allié, ramassage.

function svgCursor(svg, hx, hy, fallback = 'default') {
  const encoded = encodeURIComponent(svg.replace(/\s+/g, ' ').trim());
  return `url("data:image/svg+xml,${encoded}") ${hx} ${hy}, ${fallback}`;
}

export const CURSORS = {
  // Flèche / gantelet doré RPG (pointe en haut à gauche)
  default: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M3 2 L24 14 L15 17 L20 26 L16 28 L11 19 L5 24 Z"
            fill="#ffd166" stroke="#1b122c" stroke-width="2.2" stroke-linejoin="round"/>
      <path d="M6 6 L19 13.5 L13.5 15.5 L7.5 19.5 Z" fill="#fff3c4" opacity="0.7"/>
    </svg>
  `, 3, 2, 'default'),

  // Cible rouge/or sur un ennemi
  enemy: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="10" fill="rgba(255,59,48,0.18)" stroke="#1b122c" stroke-width="4"/>
      <circle cx="16" cy="16" r="10" fill="none" stroke="#ff4d4f" stroke-width="2.2"/>
      <circle cx="16" cy="16" r="4.5" fill="none" stroke="#ffd166" stroke-width="1.8"/>
      <circle cx="16" cy="16" r="1.8" fill="#ff4d4f"/>
      <path d="M16 2 V8 M16 24 V30 M2 16 H8 M24 16 H30"
            stroke="#1b122c" stroke-width="4" stroke-linecap="round"/>
      <path d="M16 2 V8 M16 24 V30 M2 16 H8 M24 16 H30"
            stroke="#ff4d4f" stroke-width="2.2" stroke-linecap="round"/>
    </svg>
  `, 16, 16, 'crosshair'),

  // Bulle de discussion dorée sur un PNJ
  npc: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M5 6 C5 4 7 3 16 3 C25 3 27 4 27 6 L27 18 C27 20 25 22 18 22 L11 28 L11 22 C7 22 5 20 5 18 Z"
            fill="#fff4d2" stroke="#1b122c" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="11" cy="12.5" r="2" fill="#b45309"/>
      <circle cx="16" cy="12.5" r="2" fill="#b45309"/>
      <circle cx="21" cy="12.5" r="2" fill="#b45309"/>
    </svg>
  `, 11, 27, 'pointer'),

  // Pièce / bourse dorée sur un marchand
  shop: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <circle cx="16" cy="16" r="12" fill="#f59e0b" stroke="#1b122c" stroke-width="2.4"/>
      <circle cx="16" cy="16" r="8.5" fill="#fde047" stroke="#b45309" stroke-width="1.5"/>
      <text x="16" y="21" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="14" fill="#78350f">$</text>
    </svg>
  `, 16, 16, 'pointer'),

  // Cœur vert/bleu sur un ami (soin / soutien)
  ally: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M16 28 C16 28 4 20 4 11.5 C4 7.5 7 4.5 10.8 4.5 C13.2 4.5 15 5.8 16 7.5 C17 5.8 18.8 4.5 21.2 4.5 C25 4.5 28 7.5 28 11.5 C28 20 16 28 16 28 Z"
            fill="#4ade80" stroke="#1b122c" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M16 11 V19 M12 15 H20" stroke="#ffffff" stroke-width="2.6" stroke-linecap="round"/>
    </svg>
  `, 16, 16, 'pointer'),

  // Étoile / sac brillant sur un objet / coffre / ressource
  loot: svgCursor(`
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
      <path d="M16 3 L19.5 12.5 L29 16 L19.5 19.5 L16 29 L12.5 19.5 L3 16 L12.5 12.5 Z"
            fill="#ffd166" stroke="#1b122c" stroke-width="2.2" stroke-linejoin="round"/>
      <circle cx="16" cy="16" r="3" fill="#ffffff"/>
    </svg>
  `, 16, 16, 'pointer'),
};
