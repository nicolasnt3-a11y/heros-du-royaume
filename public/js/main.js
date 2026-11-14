// Point d'entrée : charge le monde, affiche l'accueil, puis lance le jeu en réseau.
import { loadWorld, normalizeParty, normalizeHero } from './world.js';
import { loadSheets } from './sprites.js';
import { Net, api } from './net.js';
import { Sim } from './sim.js';
import { showLobby } from './lobby.js';
import { createGame } from './game.js';
import { Hud } from './hud.js';

const TO_HOST = new Set(['hello', 'pos', 'jump', 'act', 'talk', 'zone', 'give', 'answer', 'buy', 'sell', 'use', 'talent', 'reset_talents']);

async function boot() {
  const [world] = await Promise.all([loadWorld(), loadSheets()]);
  window.GDC = { world };
  showLobby(world, (hero) => start(world, hero));
}

async function start(world, heroRaw) {
  let hero = normalizeHero(world, heroRaw);
  document.getElementById('lobby').hidden = true;
  const net = new Net(hero.id);
  const hud = new Hud(world, net);
  const game = createGame(world, net, hud, () => hero);
  window.GDC.game = game; window.GDC.net = net;
  let sim = null;

  const helloHost = () => net.toHost({ t: 'hello', hero });

  net.onHostChange = async (isHost) => {
    if (sim) { sim.stop(); sim = null; }
    if (isHost) {
      let party = null;
      try { party = (await api('party')).party; } catch (e) { console.error(e); }
      sim = new Sim(world, normalizeParty(party), {
        send: (pid, msg) => net.send(pid, msg),
        save: (data) => api('save', data).catch((e) => console.warn('sauvegarde', e)),
      });
      window.GDC.sim = sim;
      helloHost();
    }
    hud.setStatus(isHost ? null : 'Connexion à la partie…');
  };
  net.onPeerReady = (pid) => { if (!net.isHost && pid === net.hostId) { helloHost(); hud.setStatus(null); } };
  net.onPeerGone = (pid) => { if (sim) sim.removePlayer(pid); };
  net.onStatus = (s) => hud.setStatus(s);
  net.onMessage = (from, msg) => {
    if (TO_HOST.has(msg.t)) { if (sim) sim.handle(from, msg); return; }
    if (msg.t === 'hero' || msg.t === 'welcome') hero = normalizeHero(world, msg.hero);
    game.onNet(msg);
    hud.onNet(msg, hero);
  };

  // dernière sauvegarde si l'hôte ferme son onglet
  window.addEventListener('pagehide', () => {
    if (!sim) return;
    const heroes = {};
    for (const h of sim.allHeroes()) heroes[h.id] = h;
    navigator.sendBeacon?.('api.php?a=save', new Blob([JSON.stringify({ party: sim.party, heroes })], { type: 'application/json' }));
  });

  await net.start();
}

boot().catch((e) => {
  console.error(e);
  document.body.insertAdjacentHTML('beforeend', `<div class="panel" style="position:fixed;inset:auto 16px 16px 16px;padding:14px;z-index:99">Oups, le jeu n'a pas pu démarrer : ${e.message}</div>`);
});
