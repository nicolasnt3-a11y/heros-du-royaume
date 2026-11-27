// Réseau : présence + signalisation via api.php, puis WebRTC direct entre PC.
// Le joueur connecté depuis le plus longtemps est « l'hôte » : il fait tourner le monde.
// Si la connexion directe n'aboutit pas, les messages passent par api.php (plus lent mais ça marche).

const API = 'api.php';
const RTC_CONFIG = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };
const DIRECT_TIMEOUT = 7000;

export async function api(action, body) {
  const opt = body === undefined ? {} : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  };
  const r = await fetch(`${API}?a=${action}`, opt);
  if (!r.ok) throw new Error(`api ${action}: ${r.status}`);
  return r.json();
}

function rid() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
}

export class Net {
  constructor(heroId) {
    this.id = rid();
    this.heroId = heroId;
    this.hostId = null;
    this.peers = [];               // [{id, hero}]
    this.links = new Map();        // peerId -> {pc, ch, open, relay, since}
    this.outbox = [];              // messages pour api.php
    this.relayState = new Map();   // dernier 'state' en attente par destinataire (relais)
    this.onMessage = () => {};
    this.onHostChange = () => {};
    this.onPeersChange = () => {};
    this.onStatus = () => {};
    this.stopped = false;
    this.pollDelay = 250;
  }

  get isHost() { return this.hostId === this.id; }

  async start() {
    await this.poll();
    this.loop();
    this._onPageHide = () => {
      navigator.sendBeacon?.(`${API}?a=leave`, new Blob([JSON.stringify({ peer: this.id })], { type: 'application/json' }));
    };
    window.addEventListener('pagehide', this._onPageHide);
  }

  async stop() {
    this.stopped = true;
    if (this._onPageHide) {
      window.removeEventListener('pagehide', this._onPageHide);
      this._onPageHide = null;
    }
    for (const pid of [...this.links.keys()]) this.dropLink(pid);
    try { await api('leave', { peer: this.id }); } catch (e) { /* ignore */ }
  }

  async loop() {
    while (!this.stopped) {
      const relayActive = [...this.links.values()].some((l) => l.relay);
      const busy = relayActive || [...this.links.values()].some((l) => !l.open);
      const delay = relayActive ? 90 : busy ? 300 : 1000;
      await new Promise((r) => setTimeout(r, delay));
      try { await this.poll(); } catch (e) { this.onStatus('Connexion au serveur perdue…'); }
    }
  }

  async poll() {
    const out = this.outbox.splice(0);
    for (const [to, data] of this.relayState) out.push({ to, data });
    this.relayState.clear();
    const res = await api('poll', { peer: this.id, hero: this.heroId, out });
    this.onStatus(null);
    for (const m of res.in) this.handleSignal(m.from, m.data);
    const ids = new Set(res.peers.map((p) => p.id));
    const before = this.peers.map((p) => p.id).join();
    this.peers = res.peers.filter((p) => p.id !== this.id);
    if (before !== this.peers.map((p) => p.id).join()) this.onPeersChange(this.peers);
    for (const [pid, link] of this.links) {
      if (!ids.has(pid)) this.dropLink(pid);
    }
    if (res.host !== this.hostId) {
      const old = this.hostId;
      this.hostId = res.host;
      for (const pid of [...this.links.keys()]) this.dropLink(pid);
      this.onHostChange(this.isHost, old);
      if (!this.isHost && this.hostId) this.connectToHost();
    }
    // client : si la connexion directe tarde trop, on passe en relais
    if (!this.isHost && this.hostId) {
      const l = this.links.get(this.hostId);
      if (!l) this.connectToHost();
      else if (!l.open && !l.relay && performance.now() - l.since > DIRECT_TIMEOUT) this.useRelay(this.hostId);
    }
  }

  // ---- WebRTC
  newLink(pid) {
    const pc = new RTCPeerConnection(RTC_CONFIG);
    const link = { pc, ch: null, open: false, relay: false, since: performance.now() };
    this.links.set(pid, link);
    pc.onconnectionstatechange = () => {
      if (['failed', 'closed'].includes(pc.connectionState) && !link.relay) this.useRelay(pid);
    };
    return link;
  }

  bindChannel(pid, link, ch) {
    link.ch = ch;
    ch.onopen = () => {
      link.open = true; link.relay = false;
      this.signal(pid, { k: 'direct' });
      this.onPeerReady?.(pid);
    };
    ch.onclose = () => { link.open = false; };
    ch.onmessage = (e) => { try { this.onMessage(pid, JSON.parse(e.data)); } catch (err) { console.error(err); } };
  }

  async waitIce(pc) {
    if (pc.iceGatheringState === 'complete') return;
    await new Promise((res) => {
      const t = setTimeout(res, 2500);
      pc.addEventListener('icegatheringstatechange', () => {
        if (pc.iceGatheringState === 'complete') { clearTimeout(t); res(); }
      });
    });
  }

  async connectToHost() {
    const pid = this.hostId;
    if (this.links.has(pid)) return;
    const link = this.newLink(pid);
    this.bindChannel(pid, link, link.pc.createDataChannel('jeu', { ordered: true }));
    await link.pc.setLocalDescription(await link.pc.createOffer());
    await this.waitIce(link.pc);
    if (this.links.get(pid) !== link) return;
    this.signal(pid, { k: 'offer', sdp: link.pc.localDescription });
  }

  async handleSignal(from, data) {
    if (!data) return;
    if (data.k === 'offer' && this.isHost) {
      this.dropLink(from);
      const link = this.newLink(from);
      link.pc.ondatachannel = (e) => this.bindChannel(from, link, e.channel);
      await link.pc.setRemoteDescription(data.sdp);
      await link.pc.setLocalDescription(await link.pc.createAnswer());
      await this.waitIce(link.pc);
      this.signal(from, { k: 'answer', sdp: link.pc.localDescription });
    } else if (data.k === 'answer') {
      const link = this.links.get(from);
      if (link && link.pc.signalingState === 'have-local-offer') await link.pc.setRemoteDescription(data.sdp);
    } else if (data.k === 'relay') {
      // l'autre côté n'arrive pas à se connecter en direct
      let link = this.links.get(from);
      if (!link) { link = { pc: null, ch: null, open: false, relay: true, since: performance.now() }; this.links.set(from, link); }
      if (!link.open) { link.relay = true; this.onPeerReady?.(from); }
    } else if (data.k === 'g') {
      this.onMessage(from, data.m);
    }
  }

  useRelay(pid) {
    const link = this.links.get(pid);
    if (!link || link.open) return;
    link.relay = true;
    console.warn('Connexion directe impossible, passage par le serveur');
    this.signal(pid, { k: 'relay' });
    this.onPeerReady?.(pid);
  }

  dropLink(pid) {
    const l = this.links.get(pid);
    if (!l) return;
    try { l.ch?.close(); l.pc?.close(); } catch (e) { /* déjà fermé */ }
    this.links.delete(pid);
    this.onPeerGone?.(pid);
  }

  signal(to, data) { this.outbox.push({ to, data }); }

  // ---- envoi des messages de jeu
  send(to, msg) {
    if (to === this.id) { queueMicrotask(() => this.onMessage(this.id, msg)); return; }
    const l = this.links.get(to);
    if (!l) return;
    if (l.open && l.ch?.readyState === 'open') {
      l.ch.send(JSON.stringify(msg));
    } else if (l.relay) {
      // en relais, on ne garde que le dernier instantané du monde pour ne pas saturer
      if (msg.t === 'state') this.relayState.set(to, { k: 'g', m: msg });
      else this.outbox.push({ to, data: { k: 'g', m: msg } });
    }
  }

  toHost(msg) { if (this.hostId) this.send(this.hostId, msg); }

  connectedPeers() { return [...this.links.entries()].filter(([, l]) => l.open || l.relay).map(([id]) => id); }
}
