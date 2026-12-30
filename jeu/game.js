// Œufs contre tous : boucle de jeu, commandes, caméra, interface, mode en ligne. Moteur repris de Chicken Espion HD.
import { THREE, clamp, lerp, buildWorld, MAPS } from './world.js';
import { LAY, U, Geo, rng, mat4, boxShape, cylShape, tubeShape, ballShape } from './geo.js';
import { buildTextures } from './tex.js';
import { BREEDS, Flock, Farmer, crateGeo } from './hen.js';
import { Fx } from './fx.js';
import { Phys, init as physReady } from './phys.js';
import { Post } from './post.js';
import { G, WP, NAG, hooks, setup, step, poids, vieMax, doper, ray, rayEnts, eye, muzzle, dirTo, gunTick, fire, reload, act, ev, hostAct, give, hostTick, projTick, dropTick, respawn, isHost, alive, ang, nrm, matOf, thin, fallT, DIR4, layTree } from './sim.js';
import { BALLES, TYPES, NIV, NMON, ART, OEUF, CALME, prix, prixNiv, coutRep, peutPoser, poser, poserDef, recu, repos, joueuses, corps } from './siege.js';
import { Snd } from './snd.js';
import { ACCUEIL } from './accueil.js';
import { Net, VERSION } from './net.js';
import { HATS, SPECS, GUNS, COU, PERKS, POW, cleanPow, KINDS, fmt, pts, cleanFit, cleanSave, load2, save2 } from './shop.js';

const $ = id => document.getElementById(id), show = (id, v) => { const e = $(id); if (e.hidden === v) e.hidden = !v; };
const text = (id, t) => { const e = $(id); if (e._t !== t) { e._t = t; e.textContent = t; } };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
/* Le lanceur Windows sert le jeu sur ce port et sait fermer la fenêtre. */
const LANCEUR = location.hostname === '127.0.0.1' && location.port[0] === '4' && location.port.length === 5, native = m => { try { if (window.chrome?.webview) { window.chrome.webview.postMessage(m); return true; } } catch { } if (!LANCEUR || m !== 'quit') return false; fetch('/_/quitter', { method: 'POST' }).catch(() => { }); return true; };

/* ---------- Réglages gardés sur le PC ---------- */
const O = { nick: '', sens: 1, vol: .7, q: 2, map: 0, diff: 1, nr: 0, rm: 0, mus: .5, pts: 0, rev: 0, vue1: 1, rec: 0 };
const BUTS = [10, 20, 30, 0], COURSE = 4.3, MARCHE = 2.5;
/* Les cartes où tout le monde peut marcher : ni lave, ni vide, ni parcours. */
const JOUE = MAPS.map((m, i) => i).filter(i => !(MAPS[i].vide || [14, 17, 18].includes(MAPS[i].id)));
try { Object.assign(O, JSON.parse(localStorage.getItem('oeufs-contre-tous') || '{}')); } catch { }
{ const b = await load2(); if (b && (b.rev | 0) > (O.rev | 0)) Object.assign(O, b); } cleanSave(O); if (!JOUE.includes(O.map)) O.map = 0; if (!(O.nr in BUTS)) O.nr = 0;
const save = () => { O.rev = (O.rev | 0) + 1; const o = { ...O, q: typeof perf === 'undefined' ? O.q : perf.q }; try { localStorage.setItem('oeufs-contre-tous', JSON.stringify(o)); } catch { } save2(JSON.parse(JSON.stringify(o))); };

/* ---------- Rendu ---------- */
const rd = new THREE.WebGLRenderer({ canvas: $('c'), antialias: false, powerPreference: 'high-performance' });
rd.toneMapping = THREE.NoToneMapping; rd.shadowMap.enabled = true; rd.shadowMap.type = THREE.PCFSoftShadowMap; rd.info.autoReset = true;
const Q0 = O.q, scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(62, 1, .06, 460);
try { await Promise.race([Promise.all([document.fonts.load("40px Lilita"), document.fonts.load("40px Titre")]), new Promise(r => setTimeout(r, 1500))]); } catch { } await new Promise(r => setTimeout(r, 30)); { const t = buildTextures(rd); U.tA.value = t.tA; U.tN.value = t.tN; } await Promise.race([physReady, new Promise(r => setTimeout(r, 6000))]);
const flock = new Flock(scene, Q0), flatMat = flock.pm, fx = new Fx(scene, Q0), phys = new Phys(scene, Q0), farmer = new Farmer(scene, flatMat); let post = new Post(rd, O.q);
const cG = crateGeo(), crateM = [], dropM = new Map(), projM = [];
const cornG = new THREE.SphereGeometry(.021, 10, 7); cornG.scale(1.15, .62, .85); const cornM = new THREE.InstancedMesh(cornG, new THREE.MeshStandardMaterial({ color: '#f0b02c', roughness: .42 }), 300); cornM.frustumCulled = false; cornM.receiveShadow = cornM.castShadow = true; scene.add(cornM);
let UK = 1, scale = 1; function size() { const w = innerWidth, h = innerHeight; if (!w || !h) return; UK = typeof taille === 'function' ? taille() : 1; const k = Math.min(devicePixelRatio, [864, 1080, 1620][O.q] / h) * scale; /* lignes de l'image : jamais plus que l'écran */ rd.setPixelRatio(k); rd.setSize(w, h, false); if (post.Q !== O.q) { post.free(); post = new Post(rd, O.q); } post.size(Math.max(2, w * k | 0), Math.max(2, h * k | 0)); cam.aspect = w / h; cam.updateProjectionMatrix(); }
addEventListener('resize', size);
let W = null, falls = [], jobs = [], shT = 0;
function light() { if (!W) return; const s = W.sun.shadow, m = [1024, 2048, 4096][O.q]; W.sun.castShadow = true; if (s.mapSize.x !== m) { s.mapSize.setScalar(m); s.map?.dispose(); s.map = null; } if (W.grass) W.grass.geometry.instanceCount = W.nGrass * Math.min(1, [.25, .6, 1][O.q] / [.25, .6, 1][Q0]); }
let oldW = null;
function world(id) { oldW?.dispose(); oldW = W; if (W) scene.remove(W.group); W = buildWorld(scene, id, Q0, rd); light(); flock.blob.visible = !!(W.map.dedans || W.map.lampes); flock.bocal.visible = flock.col.visible = farmer.casque.visible = !!(W.map.nage || W.map.casque); para.visible = false; W.reflets?.(); falls = []; jobs = []; fx.world(W.map); Snd.room(W.map.echo || 0); Snd.eau(W.map.air ?? (W.map.nage ? 2 : W.map.eau ? 1 : 0)); if (Snd.snow !== !!(W.map.snow || W.map.wind)) { Snd.snow = !!(W.map.snow || W.map.wind); Snd.ambient(); } return W; }
const later = (t, f) => jobs.push({ t, f, w: W });
/* Si l'ordinateur peine, on baisse la définition petit à petit plutôt que de laisser le jeu saccader. */
const perf = { e: 1 / 60, t: 0, last: 0, bad: 0, q: O.q };
function adapt(dt) {
  if (window.CE_TEST || dt > .3 || document.hidden || perf.stop) return; perf.e += (dt - perf.e) * .03; if ((perf.t += dt) < 3.5) return; perf.t = 0; if (perf.e < 1 / 42) { perf.last = 0; return; }
  if (perf.last && perf.e > perf.last * .95 && ++perf.bad > 2) { perf.stop = true; O.q = perf.q; scale = 1; } else { perf.last = perf.e; if (scale > .62 && perf.bad < 1) scale -= .14; else if (O.q > 0) { O.q--; scale = .86; perf.bad = 0; perf.last = 0; } else perf.stop = true; } size(); light();
}

/* ---------- État local ---------- */
const K = {}, C = { yaw: 0, pitch: -.12, sh: 1, d: 2, zoom: 4, x: 0, y: 1, z: 0 };
const S = { run: false, paused: false, view: 'home', back: 'home', lockT: 0, spec: null, rec: [], recE: [], recT: 0, rep: null, snapT: 0, pT: 0, msgT: 0, keysT: 0, crumbs: [], rows: [], hitT: 0, dmg: 0, chat: [], book: {}, lobby: [], round: 0, crouch: false, hudT: 0, tab: false, down: {} };
const inPlay = () => S.run && !S.paused && G.me && !G.me.dead && !S.rep;

/* ---------- Icônes d'armes ---------- */
const P_ = { 2: '<path d="M6 8h30v5H22l-2 3h-5l-4 9H4l4-12H6z"/>', 3: '<path d="M3 9h10l2-2h18v3h8v3h-8v2h-8l2 9h-5l-2-9h-5l-1 4h-5v-4H3z"/>', 4: '<path d="M2 14l10-4h30v4H22l-4 3h-6L4 22z"/><path d="M14 7h28v2H14z"/>', 5: '<path d="M22 4c5 0 9 8 9 13a9 9 0 0 1-18 0c0-5 4-13 9-13z"/><path d="M27 5l6-3 1 2-6 3z"/>', 6: '<path d="M1 15l9-4h33v2.500H24l-4 3.500h-6L3 21z"/><path d="M15 5h13v3.500H15z"/>', 7: '<path d="M4 9h28v9H4z"/><path d="M32 9l10 4.500L32 18z"/><path d="M14 18h5v6h-5z"/>', 8: '<path d="M2 12.500h26v2.500H2z"/><path d="M28 6h14v2H30v4h12v2.500H30v4h12v2H28z"/>', 9: '<path d="M1 10h9l2-2h6v13h-6l-2-3H8l-2 7H2l2-9H1z"/><path d="M18 3h12a3 3 0 0 1 3 3v13a3 3 0 0 1-3 3H18zM21 7v3h9V7zM21 12v3h9v-3z" fill-rule="evenodd"/><path d="M33 5h10v7H33z"/>', 10: '<path d="M1 9h9V6h12v4h20v2H22v1h20v2H22v1h20v2H22v3H10l-2 4H3l2-7H1z"/>', 11: '<path d="M8 5h14v3h20v4H22v3h-5l5 11h-4l-4-8-4 8H6l5-11H8z"/>', 12: '<circle cx="22" cy="13.500" r="3.200"/><path d="M22 9a5 5 0 0 1 3 1l5-8a14 14 0 0 0-16 0l5 8a5 5 0 0 1 3-1zM17 14H7a14 14 0 0 0 8 12l5-8a5 5 0 0 1-3-4zm10 0h10a14 14 0 0 1-8 12l-5-8a5 5 0 0 0 3-4z"/>', 15: '<path d="M23 2c1 5 8 8 8 15a9 9 0 0 1-18 0c0-4 2-6 4-9 0 3 1 4 2 5 1-4 1-8 4-11z"/>', 14: '<path d="M22 1l3 7 7-4-2 7 8 2-7 4 4 6-8-1-1 5-4-4-4 4-1-5-8 1 4-6-7-4 8-2-2-7 7 4z"/>', 13: '<path d="M22 3c4 3 7 8 7 13a7 7 0 0 1-14 0c0-5 3-10 7-13z"/>', 0: '<path d="M22 3l3 7 8-3-3 8 7 3-8 2 1 7-7-4-6 4 1-7-8-2 7-4-4-8 7 3z"/>' };
const ico = w => { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 44 27'); s.setAttribute('fill', '#fff6e2'); s.innerHTML = P_[w] || P_[0]; return s; };

/* ---------- Déroulement d'une manche ---------- */
const nick = () => (O.nick || '').trim().slice(0, 14) || 'Toi';
function startRound(cfg) { // chez l'hôte ou en solo : une partie = une carte, autant de vagues qu'on tient
  S.round = 1; const seed = Math.floor(Math.random() * 1e9), people = [{ key: 'me', name: nick(), fit: O.fit }, ...(G.mode === 'host' ? S.lobby.filter(p => p.key !== 'me') : [])].slice(0, NAG); let map = cfg.map; if (cfg.rm) { const l = JOUE.filter(i => i !== S.lm); map = l[Math.random() * l.length | 0]; } S.lm = map;
  const names = Array.from({ length: NAG }, (_, i) => people[i]?.name || ''), r = { siege: 1, n: 1, tot: 1, but: cfg.but, diff: cfg.diff, map, seed, nb: NMON, len: 300, names, pris: names.map((_, i) => i < people.length ? 1 : 0), fit: names.map((_, i) => people[i]?.fit || null) };
  begin(r); G.ents.forEach(e => { if (!e.agent) return; const p = people[e.id]; e.key = p ? p.key : 'x' + e.id; e.human = !!p; e.b0 = [0, 0, 0, 0]; e.ctrl = !p ? 'vide' : p.key === 'me' ? 'me' : 'net'; e.nt = null; if (p) p.id = e.id; if (p?.key === 'me') G.me = e; });
  S.r = r; S.cfg = cfg; G.phase = 'ready'; G.left = 2.5; aimMe(); purse(0); equip(); rows();
  if (G.mode === 'host') people.forEach(p => p.key !== 'me' && Net.to(p.key, startMsg(p.id)));
}
const startMsg = id => ({ k: 'start', r: S.r, you: id, dead: W.props.filter(p => p.dead).map(p => [p.i, p.dir ?? 0]), brk: W.parts.filter(p => !p.alive && p.pr?.mode === 'build').map(p => p.id), xc: G.extra, sem: Object.entries(G.seme).map(([k, q]) => [+k, ...q]), open: G.crates.map((c, i) => c.open ? i : -1).filter(i => i >= 0), drops: G.drops.filter(d => d.on), ph: G.phase, left: G.left, sg: { v: G.vague, c: G.calme, o: G.oeuf.hp, en: G.entrees, m: G.ents.filter(e => e.mon && !e.off).map(e => [e.id, e.mt, e.x, e.z, e.hp, e.breed]), d: G.defs.filter(d => d.on).map(d => [d.id, d.t, d.x, d.z, d.yaw, d.hp, d.own, d.lv]), h: G.ents.filter(e => e.agent).map(e => [e.off ? 1 : 0, e.or, e.has, e.ach, e.deg, e.air, e.nuke]) } });
function begin(r) {
  nettoie(); G.diff = r.diff ?? 1; G.but = r.but | 0; world(r.map); setup(r, W); poseOeuf(); G.ents.forEach(e => { if (e.agent) e.fit = r.fit?.[e.id] ? cleanFit(r.fit[e.id]) : null; }); phys.world(W.cols, W.map.phy, W.solP || W.solR); G.me = null; flock.colors(G.ents); farmer.i = 0; S.spec = null; S.rep = null; S.rec = []; S.recE = []; S.crumbs = []; S.crouch = false; S.lastKo = null;
  crateM.forEach(m => scene.remove(m)); crateM.length = 0; dropM.forEach(m => scene.remove(m)); dropM.clear(); projM.forEach(m => m.visible = false);
  for (const c of G.crates) { const m = new THREE.Mesh(cG, flatMat); m.castShadow = m.receiveShadow = true; m.position.set(c.x, 0, c.z); m.rotation.y = c.ry; scene.add(m); crateM.push(m); }
  $('feed').textContent = ''; S.run = true; show('game', true); show('cine', false); S.keysT = 22; drawKeys(); S.fin = false; S.paused = false; S.pose = null; S.alT = 0; S.boss = 0; S.nukT = 0; S.vols = [];
}
function aimMe() { const e = G.me, O2 = G.oeuf; if (!e) return; C.yaw = Math.atan2(e.x - O2.x, e.z - O2.z); { let b = -1; for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, d = ray([e.x, .6, e.z], [Math.sin(a), 0, Math.cos(a)], 30).t; if (d > b + 1) { b = d; C.yaw = a; } } } e.yaw = C.yaw; C.pitch = -.06; C.d = 2; C.fp = O.vue1 ? 1 : 0; msg('Protège l\'œuf d\'or', G.but ? 'Tiens ' + G.but + ' vagues sans qu\'elles cassent la coquille.' : 'Tiens le plus de vagues possible.', 4); S.nvD = false; if (W.map.noir) tip('Il fait nuit noire. ' + kn('noct') + ' : vision nocturne', 9); }
function rows() { S.rows = G.ents.filter(e => e.agent && (!e.off || e.human)).map(e => { const b = e.b0 || [0, 0, 0, 0]; return [e.name, b[0] + e.pts, b[1] + e.kills, b[2] + e.heads, b[3] + e.inno, e.id, e.dead ? 1 : 0]; }); if (isHost()) ev('sb', S.rows); }
/* ---------- Cagnotte et bonus ---------- */
/* Les points d'une manche s'ajoutent à la cagnotte au fur et à mesure, et les points perdus en sont retirés. Elle ne descend jamais sous zéro. */
function purse(base) { if (S.r?.n === 1 || !S.gain) S.gain = 0; S.base = base; S.got = 0; S.bank = true; }
function bank() {
  const t = G.me && S.rows.find(q => q[5] === G.me.id)?.[1]; if (!S.bank || !Number.isFinite(t)) return; const d = Math.max(-O.pts, t - S.base - S.got);
  if (d) { O.pts += d; S.gain += d; S.got += d; save(); purseText(); } if (G.phase === 'end') { S.bank = false; }
}
function purseText() { text('pw', fmt(O.pts)); text('pwl', O.pts > 1 ? 'points à dépenser' : 'point à dépenser'); }
/* Au départ : les armes gardées de la manche gagnée, puis les bonus de la boutique. */
const names = m => [3, 4, 5, 6, 7, 8, 9, 10].filter(w => m.has[w]).map(w => WP[w].n.toLowerCase());
function equip() {
  const m = G.me, P = O.perk, l = []; S.pk = null; S.kevT = 0; S.sauve = false; if (!m) return drawPow(null); const b = O.bag;
  if (P.box) { const w = [2, 3, 4, 5, 6][Math.random() * 5 | 0]; give(m, w); m.weap = w; l.push('Colis surprise : ' + WP[w].n.toLowerCase() + '.'); }
  const sp = POW.filter(k => P[k] > 0); doper(m, cleanPow(sp)); if (sp.length) { const q = sp.map(k => PERKS.find(p => p[0] === k)[1]); l.unshift(q.length > 4 ? q.length + ' spéciaux actifs, aucune touche à presser. La liste est en bas à droite.' : (q.length > 1 ? 'Spéciaux actifs, aucune touche à presser : ' + q.slice(0, -1).join(', ') + ' et ' : 'Spécial actif, aucune touche à presser : ') + q.at(-1) + '.'); if (G.mode === 'client') Net.send({ k: 'pow', p: sp }); } S.powT = null; drawPow(m);
  S.pk = { fait: {}, l: P.box > 0 ? ['box'] : [] }; if (l.length) tip(l.join(' '), 8); if (G.phase !== 'ready') spend(); if (m.pow.tire) { if (isHost()) m.or += 250; S.pk.t0 = 1; }
}
/* Un pouvoir n'est décompté que s'il a vraiment servi pendant la manche. Sinon il est gardé pour la suivante. */
function servi(k) { if (G.phase !== 'play' || !S.pk || S.pk.fait[k] || !G.me?.pow?.[k]) return; S.pk.fait[k] = 1; if (O.perk[k] > 0) O.perk[k]--; save(); }
function usages(m, dt) {
  const p = m.pow, u = S.pk; if (u?.t0 && G.phase === 'play') { u.t0 = 0; servi('tire'); } if (!p || !u || m.dead || G.phase !== 'play') return; const h = m.hp, d = h - (u.h ?? h); u.h = h;
  if (m.arm < 50) { if (u.arm) servi('kev'); } else u.arm = 1; if (h > 149) u.plein = 1; else if (u.plein) servi('vie');
  if (d > 0 && d < 2) servi('soin'); if (m.moveSp > 4.5 && Math.hypot(m.vx, m.vz) > 3 && (u.court = (u.court || 0) + dt) > 1) servi('vite'); if (m.st < .75) servi('sou');
  if (m.rel > 0) servi('main'); if (p.vamp && m.kills > (u.kk ?? 0)) servi('vamp'); u.kk = m.kills;
}
const gardes = () => S.pk && G.me?.pow ? POW.filter(k => G.me.pow[k] && !S.pk.fait[k] && O.perk[k] > 0).map(k => PERKS.find(p => p[0] === k)[1].toLowerCase()) : [];
/* La manche commence pour de bon : chaque bonus de longue durée en consomme une. */
function spend() { if (!S.pk || S.pk.paid) return; S.pk.paid = true; O.bag = null; for (const k of S.pk.l) if (O.perk[k] > 0) O.perk[k]--; save(); }
/* Les spéciaux en cours, en bas à droite ; ceux qui ont servi sont barrés. */
function drawPow(m) {
  const l = m?.pow ? POW.filter(k => m.pow[k]) : [], us = k => (k === 'kev' && !(m.arm > 0)) || (k === 'vie2' && S.sauve), t = l.map(k => k + (us(k) ? '-' : '')).join(); if (S.powT === t) return; S.powT = t;
  const b = $('pow'); b.textContent = ''; if (l.length) b.append(el('b', '', 'Actifs cette partie')); for (const k of l) b.append(el('span', us(k) ? 'us' : '', PERKS.find(p => p[0] === k)[1]));
}
/* ---------- Événements : images, sons, messages ---------- */
const near = (x, z) => { const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz); return [1 / (1 + d * .11), 0, d]; };
Snd.los = (x, y, z) => { const o = [cam.position.x, cam.position.y, cam.position.z], d = Math.hypot(x - o[0], y - o[1], z - o[2]); return !ray(o, dirTo(o, [x, y, z]), d - .4).c; };
const IS = { wood: 'iw', metal: 'im', stone: 'is', hay: 'ih', snow: 'id', dirt: 'id' }; let impB = 0;
/* Tout ce que la balle rencontre, du canon jusqu'au bout : trous, éclats, étincelles, poussière. */
function impacts(o, q, own) {
  const d = dirTo(o, q); let f = o, left = Math.hypot(q[0] - o[0], q[1] - o[1], q[2] - o[2]) + .14;
  for (let n = 0; n < 4 && left > .02; n++) {
    const h = ray(f, d, left); if (!h.c) return; if (h.c.ground && !W.map.snow && W.water(f[0] + d[0] * h.t, f[2] + d[2] * h.t)) { const x = f[0] + d[0] * h.t, z = f[2] + d[2] * h.t; fx.splash(x, .04, z); if (impB > 0) { impB--; Snd.at('id', x, .1, z, { g: .4, rate: 1.7 }); } return; } const p = [f[0] + d[0] * h.t, f[1] + d[1] * h.t, f[2] + d[2] * h.t], k = matOf(h.c), nn = nrm(h.c, p), b = h.c.part, ax = nn.findIndex(v => Math.abs(v) > .99); if (b && ax >= 0 && b.prims.length === 1) p[ax] = nn[ax] > 0 ? b.bb[ax + 3] : b.bb[ax];
    fx.impact(p, nn, k, h.c.prop?.tint || '#b58a5c', h.c.ground ? null : b && !h.c.ax || h.c.silo ? b || null : 0); if (impB > 0) { impB--; Snd.at(IS[k], ...p, { g: .55, ref: 1.6, roll: 1.2 }); if (k === 'metal' && Math.random() < .3) Snd.at('whiz', ...p, { g: .4, rate: 1.2 }); }
    if (h.c.silo) { fx.leak(p, nn); if (own && isHost() && G.extra.length < 60) { const l = []; for (let i = 0; i < 4; i++) l.push([p[0] + nn[0] * (.5 + Math.random() * .8) + (Math.random() - .5) * .5, p[2] + nn[2] * (.5 + Math.random() * .8) + (Math.random() - .5) * .5].map(v => Math.round(v * 100) / 100)); ev('corn', l); } }
    if (!thin(h.c)) return; const e = [p[0] + d[0] * .04, p[1] + d[1] * .04, p[2] + d[2] * .04]; fx.chips(...e, h.c.prop.tint, 6, .022, 4, d); f = [p[0] + d[0] * .13, p[1] + d[1] * .13, p[2] + d[2] * .13]; left -= h.t + .13;
  }
}
function flutter(n, x, z, r) { const l = G.ents.filter(v => !v.agent && !v.dead && Math.hypot(v.x - x, v.z - z) < r); for (let i = 0; i < n && l.length; i++) { const v = l[Math.random() * l.length | 0]; Snd.at('fl', v.x, v.y + .4, v.z, { g: .5, at: .08 + Math.random() * .9, wall: false }); if (Math.random() < .5) Snd.at(Math.random() < .5 ? 'sq' : 'ck', v.x, v.y + .5, v.z, { g: .4, at: .1 + Math.random() * 1.1, wall: false }); } }
hooks.send = (t, a) => Net.send({ k: 'a', t, a });
hooks.onEv = (t, a, mine) => {
  if (!mine && G.mode === 'host') Net.all({ k: 'e', t, a });
  if (!mine && G.mode === 'client' && (t === 'shot' || t === 'swing' || t === 'coo') && G.ents[a[0]] === G.me && t !== 'coo') return;
  if (['shot', 'proj', 'boom', 'kill', 'hit', 'prop', 'brk', 'tree'].includes(t)) { S.recE.push([S.clock, t, a]); if (S.recE.length > 160) S.recE.shift(); }
  seeEv(t, a);
};
S.clock = 0; let T = 0;
function seeEv(t, a, rep) {
  const e = G.ents[a[0]], f = E[t]; if (f) f(a, e, rep);
}
const E = {
  shot(a, e, rep) {
    if (!e) return; const w = a[1], m = bout(e), me = e === G.me && !rep && !S.rep, d = a[2][0] ? dirTo(m, a[2][0]) : [Math.sin(e.yaw), 0, Math.cos(e.yaw)]; e.rev = Math.max(e.rev, 5); e.kick = 1; { const k = { 2: .02, 3: .11, 4: .25, 6: .45, 7: .12 }[w] || .05; m[0] += d[0] * k; m[1] += d[1] * k + .01; m[2] += d[2] * k; } const sil = !!e.pow?.sil; if (sil && e === G.me && !rep) servi('sil'); if (sil) { for (let i = 0; i < 3; i++) m[i] += d[i] * .17; fx.puff(...m, '#cfd3d6', 2, .03, .35, .3, .1, .5); } else fx.muzzle(m, d, w, e === G.me && C.vmOn ? .42 : 1); impB = 3; // de près, la flamme prendrait toute la vue
   
    a[2].forEach((q, i) => { if (w !== 4 || i % 3 === 0) fx.tracer(m, q, BALLES.includes(w) && e.ach?.feu > 0); impacts(m, q, !rep); }); sil ? Snd.pfft(w, ...m, me) : Snd.shot(w, ...m, me); if (w === 3 || w === 10) fx.shell(m[0] - d[0] * .3, m[1] + .03, m[2] - d[2] * .3, e.yaw, 3);
    if (w === 6) later(.42, () => { if (e.dead) return; const q = bout(e); me ? Snd.ui('bolt', .5) : Snd.at('bolt', ...q, { g: .5 }); later(.22, () => fx.shell(q[0], q[1], q[2], e.yaw, 6)); }); if (w === 4 && e.mag[4] <= 0) later(.55, () => { const q = bout(e); for (let i = 0; i < 2; i++) fx.shell(q[0], q[1], q[2], e.yaw + 2.6, 4); });
    if (!me && a[2][0]) { const q = a[2][0], p = cam.position, L = Math.hypot(q[0] - m[0], q[1] - m[1], q[2] - m[2]), t = (p.x - m[0]) * d[0] + (p.y - m[1]) * d[1] + (p.z - m[2]) * d[2]; if (t > 1.5 && t < L) { const c = [m[0] + d[0] * t, m[1] + d[1] * t, m[2] + d[2] * t]; if (Math.hypot(c[0] - p.x, c[1] - p.y, c[2] - p.z) < 1.7) Snd.at('whiz', ...c, { g: .9, ref: 1, wall: false }); } }
    G.panicSee = 3;
  },
  swing(a, e, rep) { if (!e) return; e.kick = 1; Snd.at('draw', e.x, e.y + .4, e.z, { g: .5, rate: 1.5 }); if (rep) return; const o = [e.x, e.y + .35, e.z], d = [Math.sin(e.yaw), 0, Math.cos(e.yaw)]; impB = 1; impacts(o, [o[0] + d[0] * 1.35, o[1], o[2] + d[2] * 1.35], false); },
  proj(a, e, rep) { const mec = a[8]; if (rep) return; const q = { w: a[1], x: a[2], y: a[3], z: a[4], vx: a[5], vy: a[6], vz: a[7], own: e || null, t: WP[a[1]]?.fuse || 4 }; G.projs.push(q); if (mec && a[1] === 7) { Snd.at('whiz', a[2], a[3], a[4], { g: .8, ref: 6, rate: .6, wall: false }); return; } if (mec) e = null; const v = Math.hypot(a[5], a[6], a[7]) || 1, d = [a[5] / v, a[6] / v, a[7] / v]; const sil = !!e?.pow?.sil; if (sil && e === G.me && a[1] !== 5) servi('sil'); if (a[1] === 7) { sil ? Snd.pfft(7, a[2], a[3], a[4], e === G.me) : Snd.shot(7, a[2], a[3], a[4], e === G.me); fx.muzzle([a[2], a[3], a[4]], d, 7); for (let i = 0; i < 9; i++) fx.sm.put({ x: a[2] - d[0] * .7, y: a[3], z: a[4] - d[2] * .7, vx: -d[0] * (2 + i * .5), vy: .3, vz: -d[2] * (2 + i * .5), life: 1.6 + Math.random(), s0: .1, s1: .6, c: [.55, .53, .5], a: .45, drag: 2.6 }); } else if (a[1] === 9) { sil ? Snd.pfft(9, a[2], a[3], a[4], e === G.me) : Snd.shot(9, a[2], a[3], a[4], e === G.me); fx.muzzle([a[2], a[3], a[4]], d, 9); if (e) e.kick = 1; } else Snd.at('pin', a[2], a[3], a[4], { g: .7 }); },
  boom(a) { const [g, , d] = near(a[0], a[2]); fx.boom(...a); Snd.boom(...a); phys.blast(a[0], a[1], a[2], 6, 11); S.shake = Math.min(1.3, 7 / (d + 3)); const k = W.map.dedans || W.map.eau || W.map.astre ? W.map.dust : W.map.snow ? '#e8eef4' : '#4f3d2a'; for (let i = 0; i < 16; i++) { const r = Math.random() * 6.28, v = 2 + Math.random() * 5, s = .03 + Math.random() * .07; phys.add('rock', s, s * .7, s, [a[0] + Math.sin(r) * .3, .12, a[2] + Math.cos(r) * .3], new THREE.Quaternion().random(), k, W.map.dedans ? LAY.smooth : W.map.eau ? LAY.soil : W.map.snow ? LAY.snow : LAY.soil, [Math.sin(r) * v, 3 + Math.random() * 5, Math.cos(r) * v], [v, 0, v], 16); } if (G.mode === 'client') { const q = G.projs.filter(q => Math.hypot(q.x - a[0], q.z - a[2]) < 3.5).sort((x, y) => x.t - y.t)[0]; if (q) G.projs.splice(G.projs.indexOf(q), 1); } },
  hit(a, e, rep) { if (!e) return; if (!rep && G.ents[a[2]] === G.me && e !== G.me) servi('deg'); fx.feathers(e.x, e.y + .4, e.z, BREEDS[e.breed].c, a[4] ? 2 : a[3] ? 9 : 5); if (a[4]) { Snd.at('im', e.x, e.y + .4, e.z, { g: .8, rate: 1.25 }); fx.sparks(e.x, e.y + .4, e.z, 6, 3); if (e === G.me && !rep) setTimeout(() => { if (!(G.me?.arm > 0) && !S.kevT) { S.kevT = 1; tip('Ton kevlar est détruit !', 3); } }, 150); } Snd.at('fw', e.x, e.y + .4, e.z, { g: .28, rate: .7 }); if (rep) return; const by = G.ents[a[2]]; if (e === G.me) { S.dmg = 1; Snd.ui('sq', .5); S.shake = Math.max(S.shake || 0, .3); } else if (Math.random() < .6) Snd.at('sq', e.x, e.y + .5, e.z, { g: .6 }); if (by === G.me && e !== G.me) { S.hitT = .22; $('hitm').classList.toggle('hd', !!a[3]); Snd.hit(a[3]); } },
  kill(a, v) {
    const by = G.ents[a[1]] || v; if (!v) return; const me = G.me, boum = [5, 7, 9].includes(a[2]) && S.bm, o = boum ? S.bm : [by.x, by.y + .3, by.z], dd = a[2] === 12 ? [(Math.random() - .5), .5, (Math.random() - .5)] : a[2] === 11 && S.tr ? dirTo(S.tr, [v.x, v.y + .4, v.z]) : by === v && !boum ? [0, 1, 0] : dirTo(o, [v.x, v.y + .5, v.z]), pw = { 2: 3, 3: 2.4, 4: 5.5, 5: 8, 6: 5, 7: 9, 8: 3.4, 9: 7.5, 10: 2.6, 11: 2, 12: 7 }[a[2]] || 3, sc = v.mon ? v.sc : 1;
    fx.feathers(v.x, v.y + .4 * sc, v.z, v.mt === 4 && v.mon ? '#d8402a' : BREEDS[v.breed].c, v.mt === 5 && v.mon ? 70 : S.nukT > 0 ? 6 : 20); v.dead = true; v.anim = 6; v.armed = false; v.bino = false; v.mortT = 0; v.vx = v.vz = 0; phys.unrag(v); const k = pw / Math.max(1, sc * .8); phys.rag(v, [dd[0] * k, 1 + k * .28, dd[2] * k]);
    if (v.mon) {
      const T2 = TYPES[v.mt]; Snd.at(v.mt === 1 ? 'sq' : 'cak', v.x, v.y + .4, v.z, { g: v.mt === 5 ? 1.4 : .5, rate: v.mt === 5 ? .55 : v.mt === 1 ? 1.5 : v.mt === 2 ? .8 : 1, ref: v.mt === 5 ? 7 : 2.5 }); if (G.mode === 'client' && me) me.or += T2.or; if (by === me && v !== me) { S.hitT = .24; $('hitm').classList.toggle('hd', !!a[3]); Snd.hit(a[3]); if (Math.hypot(v.x - cam.position.x, v.z - cam.position.z) < 30) S.vols.push({ x: v.x, y: v.y + .7 * sc, z: v.z, t: 1, n: '+' + T2.or }); if (S.vols.length > 8) S.vols.shift(); }
      if (T2.boss) { feed(by, v, a[2], a[3]); msg('Le colosse est tombé !', '+' + T2.or + ' pièces pour tout le monde', 3); S.shake = Math.max(S.shake || 0, .8); Snd.good(); } return;
    }
    feed(by, v, a[2], a[3]); if (isHost()) rows(); Snd.at('cak', v.x, v.y + .4, v.z, { g: .55 });
    if (v === me) { K.aim = K.fire = false; S.pose = null; Snd.lose(); S.spec = null; msg('Tu es K.O.', (by === v ? 'Tu t\'es assommée toute seule.' : 'Les poules t\'ont eue.') + ' Retour près de l\'œuf dans 7 secondes.', 5); }
  },
  prop(a, _, rep) {
    const p = W.props[a[0]]; if (!p) return; const by = G.ents[a[1]], o = by ? [by.x, by.y + .4, by.z] : [p.x, 0, p.z], d = dirTo(o, [p.x, p.y + .4, p.z]), f = { 5: 8, 7: 9, 4: 5, 9: 7.5 }[a[2]] || 3.2, c = [p.x - d[0] * p.r, p.y + p.h * .4, p.z - d[2] * p.r];
    if (!p.dead) { p.dead = true; if (p.mode === 'burn') { p.parts.forEach(q => W.char(q)); fx.fire(p.x, 1.2, p.z, 34, 1.15); burnBits(p); } else { p.cols.forEach(q => q.off = true); phys.drop(p.cols); p.parts.forEach(q => { q.alive = false; W.hide(q); fx.undecal(q); }); if (W.frP.includes(p)) { const m = new THREE.Matrix4().makeScale(0, 0, 0); W.frP.forEach((q, i) => q === p && W.fr.setMatrixAt(i, m)); W.fr.instanceMatrix.needsUpdate = true; } } }
    if (p.mode !== 'burn') p.parts.forEach(q => phys.shatter(q, c, f, d, false)); const k = p.snd; fx.dust(p.x, p.y + .1, p.z, p.r * .7, k === 'hay' ? '#d8c08a' : k === 'snow' ? '#f2f6fa' : k === 'splat' ? p.tint : '#b7a48a', k === 'splat' ? 4 : 11); fx.chips(p.x, p.y + p.h * .4, p.z, p.tint, k === 'hay' ? 60 : 24, k === 'hay' ? .03 : .035, 4.5, d, 3);
    Snd.at({ wood: 'bw', metal: 'mf', hay: 'ih', snow: 'ih', splat: 'splat', glass: 'gl' }[k] || 'bw', p.x, p.y + .4, p.z, { g: 1.1, ref: 3 }); if (k === 'wood') Snd.at('fw', p.x, .3, p.z, { g: .7, at: .25 });
  },
  /* Des pièces d'un bâtiment cèdent (a[0]) et celles qu'elles portaient tombent (a[1]). */
  brk(a, _, rep) {
    const [ids, fl, o, f, dir, by, w, big] = a, P = W.parts; let n = 0, top = 0; phys.lite = ids.length > 24; const gone = (p, soft) => { if (!rep) { W.hide(p); fx.undecal(p); } phys.shatter(p, soft ? [p.c[0] + (p.c[0] - o[0]) * -.2, p.c[1] + 1, p.c[2] + (p.c[2] - o[2]) * -.2] : o, soft ? .9 : f, dir || null, soft); };
    for (const i of ids) { const p = P[i]; if (!p || (!p.alive && !rep)) continue; p.alive = false; p.cols.forEach(c => c.off = true); phys.drop(p.cols); gone(p, false); if (n++ < 6) { const t = p.pr.tint; fx.chips(...p.c, t, 12, .03, f, dir || 0, 2.4); fx.puff(...p.c, '#cdb898', 3, .16, .6, .45, .4, 2); } if (n < 4) Snd.at(p.pr.snd === 'hay' ? 'ih' : p.pr.snd === 'stone' ? 'is' : 'bw', ...p.c, { g: p.k === 'post' || p.k === 'beam' ? 1.3 : .9, ref: 3, rate: p.k === 'post' || p.k === 'beam' ? .78 : 1, at: n * .03 }); if (p.k === 'win') Snd.at('gl', ...p.c, { g: .8 }); }
    for (const i of fl) { const p = P[i]; if (!p || (!p.alive && !rep)) continue; p.alive = false; p.cols.forEach(c => c.off = true); phys.drop(p.cols); later(fallT(p, o), () => { gone(p, true); if (Math.random() < .3) fx.puff(...p.c, '#c9b596', 2, .3, .5, .4, .2, 2.4); }); top = Math.max(top, p.bb[4]); }
    if (fl.length) { Snd.at('cr', ...o, { g: 1, ref: 4 }); later(Math.sqrt(top / 4.9) * .9 + .12, () => { const k = Math.min(1, fl.length / 40); fx.dust(o[0], .1, o[2], 1 + k * 4, W.map.snow ? '#e3e8ee' : '#b3a084', Math.min(40, 6 + fl.length * .4) | 0); if (fl.length > 14) { Snd.at('col', o[0], 1, o[2], { g: .7 + k * .7, ref: 7, roll: .7, max: 160, wall: false }); S.shake = Math.max(S.shake || 0, (.25 + k * .7) * 8 / (near(o[0], o[2])[2] + 6)); } }); }
    for (const p of new Set([...ids, ...fl].map(i => P[i]?.pr))) if (p) for (const c of p.cols) if (c.pile) { let y = 0; for (const q of p.parts) if (q.alive) y = Math.max(y, q.bb[4]); c.y1 = y; if (y < .12) { c.off = true; phys.drop([c]); } }
    { const t = [...ids, ...fl].map(i => P[i]).filter(p => p?.k === 'tank'); if (t.length > 2 && !rep) { const q = t[0].pr; for (let k = 0; k < 5; k++) later(k * .12, () => fx.splash(q.x + (Math.random() - .5) * 1.6, Math.max(.1, 4 - k), q.z + (Math.random() - .5) * 1.6, 3)); later(.8, () => { fx.splash(q.x, .1, q.z, 5); Snd.at('id', q.x, .3, q.z, { g: 1.4, ref: 6, rate: .5 }); }); } }
    if (big >= 0) { const p = W.props[big]; fx.dust(p.x + (o[0] - p.x) * .6, .4, p.z, 4.5, W.map.snow ? '#e3e8ee' : '#b3a084', 22); if (!rep) { if (p.kind === 'barn') tip('La charpente a cédé : la grange s\'écroule !', 4); } }
  },
  tree(a, _, rep) {
    const p = W.props[a[0]]; if (!p || rep || p.dead) return; p.dead = true; p.dir = a[1]; p.cols.forEach(c => c.off = true); phys.drop(p.cols); falls.push({ p, a: a[1], t: 0, v: 0 }); Snd.at('tree', p.x, 1, p.z, { g: 1.2, ref: 6, wall: false }); Snd.at('cr', p.x, 1, p.z, { g: .9, ref: 4 }); fx.chips(p.x, .4, p.z, '#cfa878', 34, .04, 4, null, 3); fx.puff(p.x, .4, p.z, '#c9b08a', 5, .2, .6, .5);
  },
  sem(a) { for (const [k, x, z] of a) { const c = G.corn[k]; if (!c || !Number.isFinite(x + z)) continue; Object.assign(c, { x, z, on: true }); G.seme[k] = [x, z]; } },
  corn(a) { if (G.extra.length > 70) return; for (const c of a) { G.extra.push(c); G.corn.push({ x: c[0], z: c[1], on: true }); } },
  crate(a, _) { const c = G.crates[a[0]], e = G.ents[a[1]]; if (!c || c.open) return; openCrate(a[0]); Snd.at('bw', c.x, .2, c.z, { g: .7 }); fx.chips(c.x, .2, c.z, '#e3d3b0', 16, .03, 3.2); for (let i = 0; i < 9; i++) phys.add(i % 3 ? 'p2' : 'p1', .09, .2 + Math.random() * .18, .018, [c.x + (Math.random() - .5) * .3, .1 + Math.random() * .25, c.z + (Math.random() - .5) * .3], new THREE.Quaternion().random(), '#e3d3b0', LAY.wood, [(Math.random() - .5) * 3, 1.5 + Math.random() * 2, (Math.random() - .5) * 3], [6, 3, 5]); if (e) { if (e !== G.me || G.mode !== 'client') { if (e.ctrl !== 'net') give(e, a[2]); } else give(e, a[2]); if (e === G.me) { Snd.good(); msg(WP[a[2]].n, 'Touche ' + kn('w' + a[2]) + ' pour la prendre en main', 2.4); } } },
  drop(a) { const d = { id: a[0], x: a[1], y: a[2], z: a[3], w: a[4], on: true }; if (Number.isFinite(a[5])) { d.lx = a[5]; d.lz = a[6]; } G.drops.push(d); addDrop(d); },
  pick(a) { const d = G.drops.find(d => d.id === a[0]), e = G.ents[a[1]]; if (!d) return; d.on = false; const m = dropM.get(d.id); if (m) { scene.remove(m); dropM.delete(d.id); } if (e === G.me) { if (d.w === 2) e.grain += 6; else give(e, d.w); Snd.good(); msg(WP[d.w].n, d.w === 2 ? '6 grains récupérés' : 'Touche ' + kn('w' + d.w) + ' pour la prendre en main', 2); } },
  crumb(a) { const n = a[2] ? 0 : 9, t = performance.now(); Snd.at('id', a[0], .1, a[1], { g: .3, rate: 1.7 }); for (let i = 0; i < n; i++) { const q = Math.random() * 6.28, d = Math.sqrt(Math.random()) * (a[2] ? 1.5 : .6); S.crumbs.push([a[0] + Math.sin(q) * d, a[1] + Math.cos(q) * d, t + 7000 + Math.random() * 8000]); } if (S.crumbs.length > 160) S.crumbs.splice(0, S.crumbs.length - 160); },
  coo(a, e) { if (!e) return; if (Math.random() < .2) Snd.at('cak', e.x, e.y + .5, e.z, { g: .32, ref: 1.8 }); else Snd.at('ck', e.x, e.y + .5, e.z, { g: .3, ref: 1.6 }); if (e.ctrl === 'ai') { e.cooT = .5; } },
  brule(a, e) { if (!e) return; const me = e === G.me; if (W.lave?.doux) { fx.puff(e.x, W.lave.y + .15, e.z, W.lave.doux, 12, .2, 2.6, 2.2, .5, .8); me ? Snd.ui('splat', .5, .8) : Snd.at('splat', e.x, e.y, e.z, { g: .35 }); if (me && !S.douT) { S.douT = 1; tip(W.lave.dit || 'Raté ! Volette (Espace) pour remonter.', 4); } return; } for (let i = 0; i < 9; i++) fx.fi.put({ x: e.x + (Math.random() - .5) * .3, y: e.y + .1, z: e.z + (Math.random() - .5) * .3, vx: (Math.random() - .5) * 2, vy: 1.5 + Math.random() * 2.5, vz: (Math.random() - .5) * 2, life: .4 + Math.random() * .5, s0: .12, s1: .03, c: [6, 2.4, .5], c2: [1.6, .2, .02], cell: 2, drag: 1.2, fin: .05 }); fx.smoke(e.x, e.y + .3, e.z, '#4a4240', 8, .2, 1.6); fx.feathers(e.x, e.y + .4, e.z, BREEDS[e.breed].c, 7); me ? Snd.friture() : Snd.at('ih', e.x, e.y, e.z, { g: .7, rate: 1.7 }); if (me) { S.dmg = 1; S.shake = Math.max(S.shake || 0, .4); if (!S.brT) { S.brT = 1; tip('Ça brûle ! Voltige (' + kn('fly') + ') pour revenir sur un îlot.', 4); } } },
  sauve(a, e) { if (!e) return; const me = e === G.me; fx.feathers(e.x, e.y + .4, e.z, '#ffd873', 26); fx.sparks(e.x, e.y + .5, e.z, 14, 3); if (me) { servi('vie2'); S.sauve = true; Snd.good(); msg('Deuxième vie !', 'Tu te relèves avec 50 points de vie. Cache-toi vite.', 3); } else Snd.at('sq', e.x, e.y + .5, e.z, { g: .7, rate: 1.3 }); },
  sqk(a, e) { if (e) Snd.at('sq', e.x, e.y + .5, e.z, { g: .55 }); },
  spawn(a, e) { if (!e) return; phys.unrag(e); Object.assign(e, { dead: false, hp: vieMax(e), inv: 2, anim: 0, armed: false, rev: 9, x: a[1], z: a[2], y: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, ground: true, st: 1, cd: 0, rel: 0, a: null, nt: null }); fx.puff(e.x, .4, e.z, '#ffe6a0', 8, .3, .8, .5); if (e === G.me) { S.spec = null; Snd.good(); msg('Te revoilà', 'L\'œuf compte sur toi', 1.6); } if (isHost()) rows(); },
  /* ----- Le siège ----- */
  calme(a) { G.calme = CALME; G.vague = a[0]; S.reste = 0; if (a[0]) { Snd.good(); msg('Vague ' + a[0] + ' repoussée !', '+' + a[1] + ' pièces. ' + kn('arme') + ' : ouvrir l\'armurerie', 4.5); O.rec = Math.max(O.rec | 0, a[0]); if (isHost()) rows(); } else msg('Prépare-toi', kn('arme') + ' : ouvrir l\'armurerie. ' + kn('vag') + ' : lancer la première vague', 7); if (S.view === 'arme') armurerie(); },
  vague(a) { G.vague = a[0]; G.calme = 0; G.entrees = a[2]; S.tot = S.reste = a[1]; const boss = a[0] % 5 === 0; Snd.rooster(); for (let i = 0; i < 3; i++) Snd.tone('triangle', boss ? 196 : 294, boss ? 180 : 294, .3, .12, i * .22); msg('Vague ' + a[0], boss ? 'Un colosse arrive avec elles' : NOUV[a[0]] || a[1] + ' poules en approche', 3.4); if (S.view === 'arme') armurerie(); },
  poule(a) { const e = G.ents[a[0]]; if (!e) return; phys.unrag(e); poser(e, a); flock.color1(e); fx.puff(e.x, .3, e.z, W.map.snow ? '#eef4f9' : W.map.dust || '#c9b596', a[1] === 5 ? 22 : 4, .3 * e.sc, .9, .5, .4, 1.6); if (a[1] === 5) { S.shake = Math.max(S.shake || 0, .5); Snd.at('co', e.x, 1.5, e.z, { g: 2, ref: 12, rate: .5, wall: false }); } },
  oeuf(a) { const O2 = G.oeuf; if (!O2) return; const b = O2.hp; O2.hp = a[0]; if (a[0] < b) { S.oeT = .4; Snd.at('is', O2.x, .9, O2.z, { g: .55, rate: 1.3 }); fx.chips(O2.x + (Math.random() - .5) * .7, .6 + Math.random() * .6, O2.z + (Math.random() - .5) * .7, '#f2c04a', 5, .022, 2.6); if (!(S.alT > 0) && G.me) { S.alT = 9; if (Math.hypot(G.me.x - O2.x, G.me.z - O2.z) > 5 || a[0] < O2.max * .3) { tip(a[0] < O2.max * .3 ? 'L\'œuf va craquer ! ' + kn('arme') + ' : le réparer' : 'Elles picorent l\'œuf !', 3); Snd.tone('square', 740, 520, .2, .05); Snd.tone('square', 740, 520, .2, .05, .26); } } } fele(); },
  feu(a) { const v = G.ents[a[0]]; if (!v?.mon) return; if (!(v.feuV > 0)) Snd.at('fl', v.x, v.y + .3, v.z, { g: .35, rate: .6 }); v.feuV = a[1]; },
  bex(a) { const r = a[0]; for (let i = 1; i < a.length; i++) fx.petard(...a[i], r); const q = a[1]; if (!q || T - (S.bexT || 0) < .055) return; S.bexT = T; Snd.at('boomf', ...q, { g: .34 + r * .16, ref: 3, rate: 2.15 - r * .35, wall: false }); const d = Math.hypot(q[0] - cam.position.x, q[2] - cam.position.z); if (d < 7) S.shake = Math.max(S.shake || 0, .1 * r); },
  achat(a, e) { if (!e) return; recu(e, a[1], a[3]); const q = ART[a[1]]; if (e !== G.me) return; Snd.good(); if (q.w) { pickW(q.w); } if (a[1] === 'soin') e.hp = vieMax(e); if (a[1] === 'air' || a[1] === 'nuke') tip(kn(a[1]) + ' : ' + q.n.toLowerCase(), 4); if (S.view === 'arme') armurerie(); },
  pose(a) { const d = poserDef(a); phys.fix(d.col); batir(d); Snd.at('bw', d.x, .3, d.z, { g: .8 }); fx.puff(d.x, .15, d.z, W.map.dust || '#c9b596', 5, .4, .6, .4); },
  def(a) { const d = G.defs.find(d => d.id === a[0]); if (!d || !d.on) return; d.hp = a[1]; d.tr = .2; Snd.at(d.t === 'barr' ? 'iw' : 'im', d.x, .5, d.z, { g: .5 }); fx.chips(d.x, .5, d.z, '#b58a5c', 4, .025, 2.6); if (d.hp > 0) return; d.on = false; d.col.off = true; phys.drop([d.col]); if (d.g) { scene.remove(d.g); d.g = null; } Snd.at('bw', d.x, .4, d.z, { g: 1.1, ref: 3 }); fx.dust(d.x, .1, d.z, .6, '#b7a48a', 9); for (let i = 0; i < 9; i++) phys.add(i % 3 ? 'p2' : 'p1', .1, .25 + Math.random() * .4, .03, [d.x + (Math.random() - .5) * .7, .2 + Math.random() * .6, d.z + (Math.random() - .5) * .7], new THREE.Quaternion().random(), i % 3 ? '#a87c4c' : '#8a6238', LAY.wood, [(Math.random() - .5) * 4, 2 + Math.random() * 2.5, (Math.random() - .5) * 4], [6, 3, 5], 25); if (d.own === G.me?.id && d.t !== 'barr') tip('Une de tes tourelles est détruite !', 3); },
  niv(a) { const d = G.defs.find(d => d.id === a[0]), e = G.ents[a[3]]; if (!d) return; const mieux = a[1] > d.lv || (d.lvV || 1) < a[1]; d.lv = d.lvV = a[1]; d.max = a[2]; d.hp = a[2]; if (e) e.or = a[4]; batir(d); fx.sparks(d.x, 1, d.z, 14, 3); if (e === G.me) { Snd.good(); tip(mieux ? ART[d.t].n + ' au niveau ' + d.lv : ART[d.t].n + ' réparée', 2.4); } },
  tir(a) { const d = G.defs.find(d => d.id === a[0]); if (!d) return; d.vis = Math.atan2(a[1] - d.x, a[3] - d.z); d.kick = 1; const s = Math.sin(d.vis), c = Math.cos(d.vis), m = [d.x + s * .95, 1.12, d.z + c * .95], u = dirTo(m, [a[1], a[2], a[3]]); S.tr = m; if (d.t === 'tour') { fx.muzzle(m, u, 3, .7); fx.tracer(m, [a[1], a[2], a[3]]); Snd.at('smg', ...m, { g: .55, ref: 3, rate: 1.1 }); } else { fx.muzzle(m, u, 9, .8); Snd.at('lg', ...m, { g: .8, ref: 4, rate: .95 }); } },
  avion(a, e) { S.avion = { t: 0, x: a[1], z: a[2], y: a[3] }; if (e) e.air = Math.max(0, (e.air || 0) - 1); S.cibT = 2.8; cible.position.set(a[1], .05, a[2]); if (e === G.me) msg('Frappe aérienne en route', '', 1.6); Snd.tone('sawtooth', 70, 135, 1.7, .11); Snd.tone('sawtooth', 135, 60, 1.9, .11, 1.7); Snd.tone('square', 74, 140, 1.7, .04); },
  nuke(a, e) { if (e) e.nuke = Math.max(0, (e.nuke || 0) - 1); for (let i = 0; i < 4; i++) Snd.tone('square', 900, 900, .1, .09, i * .25); msg('Bombe atomique !', 'Ferme les yeux', 1.4); later(1.05, champignon); },
  sb(a) { S.rows = a; bank(); if (S.tab) drawTab(); },
  end(a) { if (isHost()) rows(); G.phase = 'end'; G.calme = 0; if (G.mode === 'client') G.left = 9; S.pose = null; if (S.paused) { S.paused = false; menu(null); if (!S.free) lock(); } S.gagne = !!a[0]; if (a[0]) { Snd.win(); msg('L\'œuf est sauvé !', 'Tu as tenu les ' + a[1] + ' vagues.', 8); } else { eclate(); Snd.lose(); msg('L\'œuf est cassé', 'Tu as tenu jusqu\'à la vague ' + a[1] + '.', 8); } },
};
function burnBits(p) { for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, v = 2 + Math.random() * 6; phys.add(i % 4 ? 'box' : 'cyl', .05 + Math.random() * .3, .05 + Math.random() * .2, i % 4 ? .02 : .1, [p.x + Math.sin(a) * .7, 1 + Math.random() * .6, p.z + Math.cos(a) * .7], new THREE.Quaternion().random(), i % 2 ? '#2a5a3a' : '#2b2d30', LAY.metal, [Math.sin(a) * v, 3 + Math.random() * 5, Math.cos(a) * v], [v * 2, v, v]); } }
hooks.land = d => { Snd.at('im', d.x, d.y, d.z, { g: .4, rate: .8 }); fx.puff(d.x, d.y + .05, d.z, W.map.snow ? '#eef4f9' : '#a08a68', 2, .1, .4, .3); };
const m_y = v => v.y < -.3;
/* Bruits des pièges : le trampoline fait « boing », le reste fait « ouille ». */
hooks.piege = (e, p) => { const me = e === G.me, g = me ? .5 : .28; if (!me && Math.hypot(e.x - cam.position.x, e.z - cam.position.z) > 16) return; if (p.k === 'trampo') { if (me) { Snd.tone('sine', 170, 520, .28, .16); Snd.tone('triangle', 340, 880, .2, .05, .03); } else Snd.at('bounce', e.x, e.y, e.z, { g: .4, rate: .7 }); return; } if (me) { Snd.ui('bounce', .8, .8); Snd.ui('col', .25, 1.6); S.shake = Math.max(S.shake || 0, .5); C.kick = 0; } else Snd.at('bounce', e.x, e.y, e.z, { g, rate: .9 }); fx.puff(e.x, e.y + .3, e.z, W.map.dust || '#fff', 4, .14, .7, .6, .3, .8); };
hooks.bounce = p => { Snd.at('bounce', p.x, p.y, p.z, { g: .6 }); };
/* Les arbres basculent autour de leur souche, puis s'écrasent. */
const AX = new THREE.Vector3(), IC = new THREE.Vector3(1, 1, 1);
function topple(dt) { for (const f of falls) { const p = f.p, [dx, dz] = DIR4[f.a], end = 1.5; if (f.done) { if (f.sh > 0) { f.sh -= dt; f.t = end - Math.sin(f.sh * 22) * f.sh * .09; } else continue; } else { f.v += (.35 + f.t * 2.3) * dt; f.t += f.v * dt; if (f.t >= end) { f.t = end; f.done = 1; f.sh = .5; p.lay = layTree(p, f.a); phys.fix(p.lay); const L = 2.5 * p.s, x = p.x + dx * L, z = p.z + dz * L, sn = W.map.snow, c = sn ? '#eef4fa' : p.fir ? '#4c7040' : W.map.C.leaf[0]; Snd.at('col', x, .5, z, { g: .7, ref: 6, rate: 1.25, wall: false }); Snd.at('fw', x, .5, z, { g: 1, ref: 4, rate: .6 }); fx.dust(x, .1, z, 1.6, sn ? '#eef3f8' : '#b3a084', 22); fx.chips(x, .8, z, c, 90, .05, 5, null, 3.4); S.shake = Math.max(S.shake || 0, 4 / (near(x, z)[2] + 4)); } } AX.set(dz, 0, -dx); p.mesh.quaternion.setFromAxisAngle(AX, f.t); p.mesh.position.y = .1 * Math.min(1, f.t); } }
function openCrate(i) { const c = G.crates[i], m = crateM[i]; if (!c || c.open) return; c.open = true; c.col.off = true; if (m) scene.remove(m); }
function addDrop(d) { const m = new THREE.Mesh(flock.weapGeo[d.w], flatMat); m.position.set(d.x, d.y + .05, d.z); m.rotation.set(0, d.id * 1.7, Math.PI / 2); m.scale.setScalar(1.15); m.castShadow = true; scene.add(m); dropM.set(d.id, m); }
function who(e) { return el('span', e === G.me ? 'moi' : e.mon ? 't0' : 't1', e === G.me ? 'Toi' : e.mon ? TYPES[e.mt].n : e.name); }
function feed(by, v, w, head) { if (!by) return; const d = el('div'); d.append(who(by), ico(by.mon && !w ? 13 : w), who(v)); if (head) d.append(el('span', 'moi', 'tête')); const f = $('feed'); f.append(d); while (f.children.length > 6) f.firstChild.remove(); setTimeout(() => d.remove(), 7000); }
function msg(a, b, t, c) { text('m1', a); $('m1').style.color = c || ''; text('m2', b || ''); S.msgT = t; $('msg').style.opacity = 1; }
let tipT = 0; function tip(t, s) { text('tip', t); tipT = s; }
/* ---------- Le siège à l'image : œuf d'or, défenses, avion, bombe ---------- */
const NOUV = { 1: 'Elles veulent ton œuf', 2: 'Des poussins rapides arrivent', 3: 'Des coqs costauds arrivent', 4: 'Des poules volantes arrivent', 6: 'Attention aux poules-bombes rouges' };
const HPI2 = Math.PI / 2, geoS = {}, MB = LAY.metal, WB = LAY.wood;
const bat = (k, fn) => geoS[k] || (geoS[k] = (() => { const G2 = new Geo(rng(31)); fn(G2); return G2.build(); })());
const oeufO = (() => { // coquille d'or, avec des fissures dessinées au fur et à mesure
  const g = new THREE.Group(), c = document.createElement('canvas'); c.width = 1024; c.height = 512; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const ce = document.createElement('canvas'); ce.width = 1024; ce.height = 512; const te = new THREE.CanvasTexture(ce); te.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, emissiveMap: te, emissive: '#ffffff', emissiveIntensity: 1, metalness: .55, roughness: .3, envMapIntensity: 1.3 }), s = new THREE.SphereGeometry(.5, 48, 36), p = s.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / .5, k = y > 0 ? 1 - y * y * .17 - y * .06 : 1; p.setXYZ(i, p.getX(i) * k, p.getY(i) * (y > 0 ? 1.5 : 1.18), p.getZ(i) * k); } s.computeVertexNormals();
  const o = new THREE.Mesh(s, m); o.castShadow = o.receiveShadow = true; o.position.y = .72; g.add(o);
  const nid = new THREE.Mesh(bat('nid', G2 => { const r = rng(8), I = new THREE.Matrix4(), C2 = ['#dcb258', '#c99a42', '#e8c777', '#b98a3a']; for (let i = 0; i < 190; i++) { const a = r() * 6.283, h = .03 + r() * .24, R1 = .5 + r() * .2 - h * .22 + (h > .2 ? .05 : 0), l = .35 + r() * .4, w = .007 + r() * .008, q = [-1, -.33, .33, 1].map(u => { const b = a + u * l * .85, R2 = R1 + (r() - .5) * .07; return [Math.sin(b) * R2, h + (r() - .5) * .07, Math.cos(b) * R2]; }); G2.add(tubeShape(q, w, 5), I, C2[i % 4], LAY.straw, .1); } G2.add(tubeShape(Array.from({ length: 25 }, (_, i) => { const a = i / 24 * 6.283; return [Math.sin(a) * .56, .11, Math.cos(a) * .56]; }), .12, 10), I, '#c49a48', LAY.straw, .1); }), flatMat); nid.castShadow = nid.receiveShadow = true; g.add(nid); g.visible = false; scene.add(g);
  const r = rng(77), fis = Array.from({ length: 26 }, (_, i) => { let x = i % 2 ? r() * 1024 : (i * 163) % 1024, y = 110 + r() * 290, a = r() * 6.283; const l = [[x, y]]; for (let k = 0; k < 9 + r() * 9; k++) { a += (r() - .5) * 1.7; const d = 14 + r() * 26; x += Math.cos(a) * d; y += Math.sin(a) * d * .8; l.push([x, y]); } return l; });
  const dessine = n => { const q = c.getContext('2d'), e = ce.getContext('2d'), gr = q.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, '#ffe08a'); gr.addColorStop(.5, '#f3b52e'); gr.addColorStop(1, '#c97f14'); q.fillStyle = gr; q.fillRect(0, 0, 1024, 512); const s2 = rng(5); for (let i = 0; i < 500; i++) { q.fillStyle = i % 3 ? 'rgba(160,96,10,.16)' : 'rgba(255,244,190,.3)'; q.beginPath(); q.ellipse(s2() * 1024, s2() * 512, 1 + s2() * 4, 1 + s2() * 3, 0, 0, 7); q.fill(); } e.fillStyle = '#241500'; e.fillRect(0, 0, 1024, 512); q.lineJoin = e.lineJoin = 'round'; for (let i = 0; i < n; i++) for (const dx of [-1024, 0, 1024]) { const f = w => (k, col) => { k.strokeStyle = col; k.lineWidth = w; k.beginPath(); fis[i].forEach(([x, y], j) => j ? k.lineTo(x + dx, y) : k.moveTo(x + dx, y)); k.stroke(); }; f(9)(q, 'rgba(90,44,4,.55)'); f(4)(q, '#2c1402'); f(3)(e, '#ff9a2a'); } t.needsUpdate = te.needsUpdate = true; };
  return { g, o, m, dessine, n: -1 };
})();
function fele() { const O2 = G.oeuf; if (!O2) return; const n = Math.round((1 - O2.hp / O2.max) * 26); if (n !== oeufO.n) { oeufO.n = n; oeufO.dessine(n); } }
function poseOeuf() { const O2 = G.oeuf; oeufO.g.position.set(O2.x, 0, O2.z); oeufO.g.visible = true; oeufO.o.visible = true; oeufO.m.emissiveIntensity = W.map.noir ? 3 : 1; oeufO.n = -1; fele(); }
function eclate() { const O2 = G.oeuf; if (!O2) return; oeufO.o.visible = false; O2.col.off = true; phys.drop([O2.col]); for (let i = 0; i < 34; i++) { const a = Math.random() * 6.28, y = Math.random(), v = 2 + Math.random() * 4; phys.add('rock', .1 + Math.random() * .16, .03, .1 + Math.random() * .14, [O2.x + Math.sin(a) * .4, .3 + y, O2.z + Math.cos(a) * .4], new THREE.Quaternion().random(), i % 3 ? '#f3b52e' : '#ffe9b0', LAY.metal, [Math.sin(a) * v, 2 + Math.random() * 4, Math.cos(a) * v], [9, 4, 7]); } for (let i = 0; i < 5; i++) fx.splash(O2.x, .5, O2.z, 3); fx.feathers(O2.x, .8, O2.z, '#ffe07a', 40); fx.puff(O2.x, .6, O2.z, '#ffe9b0', 16, .5, 1.6, .7, .8, 2.4); Snd.at('gl', O2.x, .6, O2.z, { g: 1.6, ref: 8, wall: false }); Snd.at('splat', O2.x, .6, O2.z, { g: 1.6, ref: 8, wall: false }); S.shake = 1.1; S.finC = { t: 0, a: Math.random() * 6.28 }; }
/* Une tourelle : trépied de bois, caisse de munitions et une arme de la collection qui tourne dessus. */
function maille(t, lv) {
  const g = new THREE.Group(), I = new THREE.Matrix4(), mk = geo => { const o = new THREE.Mesh(geo, flatMat); o.castShadow = o.receiveShadow = true; return o; };
  if (t === 'barr') { g.add(mk(bat('barr', G2 => { const W1 = '#a87c4c', W2 = '#8a6238', b = (w, h, d, x, y, z, c, rz = 0, rx = 0) => G2.add(boxShape(w, h, d), mat4(x, y, z, rx, 0, rz), c, WB, .16); for (const s of [-1, 0, 1]) { b(.09, 1, .09, s * .74, .5, 0, W2); b(.07, .8, .07, s * .74, .33, -.2, W2, 0, .62); } for (let i = 0; i < 4; i++) b(1.7, .165, .035, (i % 2 - .5) * .05, .16 + i * .235, .062, i % 2 ? W1 : '#b98d5a', (i % 2 - .5) * .035); b(1.72, .1, .03, 0, .5, .095, W2, .46); for (const s of [-1, 0, 1]) for (let i = 0; i < 4; i++) G2.add(cylShape(.011, .011, .012, 8), mat4(s * .74, .16 + i * .235, .083, HPI2), '#5c6167', MB, 0); }))); return g; }
  g.add(mk(bat('pied' + t + lv, G2 => { const c = lv === 3 ? '#e0a92c' : lv === 2 ? '#aab2ba' : '#8a6238'; for (let i = 0; i < 3; i++) { const a = i / 3 * 6.283 + .5; G2.add(tubeShape([[Math.sin(a) * .36, 0, Math.cos(a) * .36], [Math.sin(a) * .2, .45, Math.cos(a) * .2], [Math.sin(a) * .06, .9, Math.cos(a) * .06]], [.042, .036, .032], 10), I, '#8a6238', WB, .1); } G2.add(cylShape(.11, .13, .07, 22), mat4(0, .9, 0), '#54595f', MB, .03); G2.add(cylShape(.045, .045, .14, 16), mat4(0, .98, 0), '#6b7077', MB, .03); for (const y of [.3, .55]) G2.add(tubeShape(Array.from({ length: 13 }, (_, i) => { const a = i / 12 * 6.283, R2 = .3 - y * .25; return [Math.sin(a) * R2, y, Math.cos(a) * R2]; }), .016 + lv * .004, 8), I, c, lv > 1 ? MB : WB, .05); G2.add(boxShape(.24, .2, .3), mat4(.25, .1, -.2, 0, .5), t === 'canon' ? '#66743f' : '#e3d3b0', WB, .1); G2.add(boxShape(.25, .03, .31), mat4(.25, .2, -.2, 0, .5), '#a8281e', LAY.cloth, .05); })));
  const h = new THREE.Group(), a = mk(flock.weapGeo[t === 'canon' ? 9 : lv === 3 ? 10 : 3]), k = t === 'canon' ? 2 : lv === 3 ? 1.75 : 2.1; a.scale.setScalar(k + (lv - 1) * .12); a.position.set(0, .04, .02); h.position.y = 1.04; h.add(a); g.add(h); if (lv === 2 && t === 'tour') { const b = a.clone(); a.position.x = -.09; b.position.x = .09; h.add(b); } if (lv > 1) { const s = mk(bat('bouc' + lv, G2 => { for (const q of [-1, 1]) G2.add(boxShape(.24, .34, .025), mat4(q * .23, .06, .22, 0, q * .3), lv === 3 ? '#e0a92c' : '#8d949a', MB, .06); })); h.add(s); } g.h = h; return g;
}
function batir(d) { if (d.g) scene.remove(d.g); d.g = maille(d.t, d.lv); d.g.position.set(d.x, 0, d.z); if (d.t === 'barr') d.g.rotation.y = Math.abs(Math.sin(d.yaw)) > .7071 ? Math.sign(Math.sin(d.yaw)) * HPI2 : Math.cos(d.yaw) > 0 ? 0 : Math.PI; d.g.visible = d.on; scene.add(d.g); }
/* Fantôme de placement */
const fant = { g: null, t: '', m: [new THREE.MeshBasicMaterial({ color: '#7dff8a', transparent: true, opacity: .42, depthWrite: false }), new THREE.MeshBasicMaterial({ color: '#ff5a44', transparent: true, opacity: .42, depthWrite: false })] };
function viseSol(m) { const o = eye(m), y = clamp(C.pitch, -1.2, -.02), d = clamp(.62 / Math.tan(-y), 1.1, 5); return [m.x + Math.sin(C.yaw) * d, m.z + Math.cos(C.yaw) * d]; }
function fantome(m) {
  const k = S.pose && m && !m.dead && !S.paused ? S.pose : ''; if (k !== fant.t) { if (fant.g) scene.remove(fant.g); fant.g = null; fant.t = k; if (k) { fant.g = maille(k, 1); fant.g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = false; }); scene.add(fant.g); } } if (!k) return;
  const [x, z] = viseSol(m), ok = m.or >= prix(m, k) && peutPoser(k, x, z, C.yaw); S.poseP = [x, z, C.yaw, ok]; fant.g.position.set(x, 0, z); fant.g.rotation.y = k === 'barr' ? Math.abs(Math.sin(C.yaw)) > .7071 ? Math.sign(Math.sin(C.yaw)) * HPI2 : Math.cos(C.yaw) > 0 ? 0 : Math.PI : C.yaw; fant.g.traverse(o => { if (o.isMesh) o.material = fant.m[ok ? 0 : 1]; });
}
/* Biplan de la frappe aérienne, viseur au sol */
const biplan = (() => { const o = new THREE.Mesh(bat('avion', G2 => { const I = new THREE.Matrix4(), RO = '#c8392b', CR = '#fff1d2', BO = '#8a6238'; G2.add(tubeShape([[0, 0, 2.1], [0, .02, 1.7], [0, .05, .8], [0, .05, -.6], [0, .12, -2.4]], [.34, .46, .48, .4, .13], 20), I, RO, LAY.paint, .05); G2.add(cylShape(.4, .4, .16, 24), mat4(0, 0, 2.1, HPI2), '#3b3f44', MB, .05); G2.add(boxShape(7, .07, 1.05), mat4(0, 1.05, .75), RO, LAY.cloth, .05); G2.add(boxShape(6.2, .07, .95), mat4(0, -.28, .6), RO, LAY.cloth, .05); for (const s of [-1, 1]) { for (const [y, w] of [[1.1, 1], [-.33, .95]]) G2.add(boxShape(.55, .075, w + .02), mat4(s * 2.5, y, y > 0 ? .75 : .6), CR, LAY.cloth, 0); for (const x of [1.1, 2.7]) for (const z of [.4, 1]) G2.add(cylShape(.03, .03, 1.36, 8), mat4(s * x, .38, z), BO, WB, 0); G2.add(cylShape(.26, .26, .1, 18), mat4(s * .7, -.95, 1, 0, 0, HPI2), '#22242a', LAY.rubber, 0); G2.add(tubeShape([[s * .25, -.3, 1], [s * .7, -.95, 1]], .035, 7), I, '#3b3f44', MB, 0); } G2.add(boxShape(2.3, .05, .7), mat4(0, .2, -2.2), RO, LAY.cloth, .05); G2.add(boxShape(.05, .95, .75), mat4(0, .62, -2.25), CR, LAY.cloth, .05); G2.add(ballShape(16, 12), mat4(0, .55, -.15, 0, 0, 0, .2, .24, .2), '#f3efe4', LAY.skin, 0); G2.add(ballShape(12, 9), mat4(0, .6, .06, 0, 0, 0, .14, .07, .07), '#23242a', MB, 0); }), flatMat), h = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), new THREE.MeshBasicMaterial({ color: '#d9d2c4', transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false })); h.position.z = 2.24; o.add(h); o.castShadow = true; o.frustumCulled = false; o.visible = false; scene.add(o); return o; })();
const cible = new THREE.Mesh(new THREE.RingGeometry(2.4, 2.9, 40).rotateX(-HPI2), new THREE.MeshBasicMaterial({ color: '#ff4a2a', transparent: true, opacity: .7, depthWrite: false, fog: false })); cible.visible = false; scene.add(cible);
/* Le champignon : éclair blanc, colonne de fumée derrière la ferme, souffle. */
function champignon() {
  const f = $('eclair'); f.style.transition = 'none'; f.style.opacity = 1; f.getBoundingClientRect(); f.style.transition = 'opacity 2.6s ease-in'; f.style.opacity = 0; S.nukT = 1.5; S.shake = 1.3; S.nukL = 2.2; const O2 = G.oeuf, a = Math.atan2(O2.x - cam.position.x, O2.z - cam.position.z), dd = W.map.dedans ? 6 : 46, x = O2.x + Math.sin(a) * dd, z = O2.z + Math.cos(a) * dd; Snd.boom(cam.position.x + Math.sin(a) * 4, 1, cam.position.z + Math.cos(a) * 4); Snd.tone('sine', 62, 24, 3.4, .5); Snd.tone('sawtooth', 48, 22, 2.6, .16);
  phys.blast(O2.x, 0, O2.z, 40, 7); if (W.map.dedans) { fx.boom(x, .4, z); return; } for (let i = 0; i < 26; i++) { const h = i * .75; fx.sm.put({ x: x + (Math.random() - .5) * 3, y: h, z: z + (Math.random() - .5) * 3, vy: 2.4, vx: 0, vz: 0, life: 7 + Math.random() * 3, s0: 2.4, s1: 6, c: [1.5, .62, .22], c2: [.3, .25, .22], a: .85, drag: .3, fin: .04 }); } for (let i = 0; i < 38; i++) { const b = i / 38 * 6.283 * 3, q = 2 + (i % 3) * 3; fx.sm.put({ x: x + Math.sin(b) * q, y: 17 + (i % 4), z: z + Math.cos(b) * q, vx: Math.sin(b) * 2.6, vy: 2.4 - q * .16, vz: Math.cos(b) * 2.6, life: 8 + Math.random() * 3, s0: 4, s1: 10, c: [2.2, .95, .3], c2: [.36, .29, .25], a: .85, drag: .5, fin: .04 }); }
  for (let i = 0; i < 40; i++) { const b = i / 40 * 6.283; fx.sm.put({ x: O2.x + Math.sin(b) * 2, y: .3, z: O2.z + Math.cos(b) * 2, vx: Math.sin(b) * 17, vy: .5, vz: Math.cos(b) * 17, life: 1.8, s0: .5, s1: 2.6, c: [.7, .62, .5], a: .5, drag: 1.1 }); }
}
function nettoie() { S.vit = null; oeufO.o.rotation.set(0, 0, 0); for (const d of G.defs || []) if (d.g) { scene.remove(d.g); d.g = null; } G.defs = []; oeufO.g.visible = false; biplan.visible = cible.visible = false; S.avion = null; S.pose = null; fantome(null); S.finC = null; }
/* Tout ce qui bouge à l'image pendant le siège */
function decor(dt) {
  const O2 = G.oeuf; if (G.mode === 'menu') { for (const d of S.vit?.d || []) if (d.g?.h) { d.kick = Math.max(0, d.kick - dt * 9); const h = d.g.h; d.va = (d.va ?? d.yaw) + ang(d.va ?? d.yaw, d.vis) * Math.min(1, dt * 7); h.rotation.y = d.va; h.position.z = -Math.cos(d.va) * d.kick * .05; h.position.x = -Math.sin(d.va) * d.kick * .05; h.rotation.x = d.t === 'canon' ? -.22 : .04; } return; } if (!O2) return; S.oeT = Math.max(0, (S.oeT || 0) - dt); S.alT = Math.max(0, (S.alT || 0) - dt); S.nukT = Math.max(0, (S.nukT || 0) - dt); { const o = oeufO.o, k = S.oeT; o.rotation.z = Math.sin(T * 46) * .07 * k * 2.5; o.rotation.x = Math.cos(T * 39) * .05 * k * 2.5; }
  for (const d of G.defs) { if (!d.g || !d.on) continue; d.tr = Math.max(0, (d.tr || 0) - dt); d.g.position.x = d.x + (d.tr > 0 ? Math.sin(T * 70) * .02 : 0); if (d.g.h) { d.kick = Math.max(0, d.kick - dt * 9); const h = d.g.h; d.va = (d.va ?? d.yaw) + ang(d.va ?? d.yaw, d.vis) * Math.min(1, dt * 14); h.rotation.y = d.va; h.position.z = -Math.cos(d.va) * d.kick * .05; h.position.x = -Math.sin(d.va) * d.kick * .05; h.rotation.x = d.t === 'canon' ? -.22 : .04; } }
  const A = S.avion; if (A) { A.t += dt; const u = (A.t - 2.35) * 21, H2 = 8.6 + Math.abs(u) * .05; biplan.visible = !W.map.dedans; biplan.position.set(A.x + Math.sin(A.y) * u, H2, A.z + Math.cos(A.y) * u); biplan.rotation.set(Math.sin(T * 2) * .02, A.y, Math.sin(T * 1.4) * .06); if (A.t > 6) { S.avion = null; biplan.visible = false; } } S.cibT = Math.max(0, (S.cibT || 0) - dt); cible.visible = S.cibT > 0; if (cible.visible) { cible.material.opacity = .45 + .35 * Math.sin(T * 14); cible.scale.setScalar(1 + .06 * Math.sin(T * 9)); }
  for (const v of S.vols) { v.t -= dt * 1.1; v.y += dt * .8; } S.vols = S.vols.filter(v => v.t > 0); fantome(G.me); { let n = 0; for (const e of G.ents) if (e.feuV > 0) { e.feuV -= dt; if (!e.dead && !e.off) n++; } const k = fx.k * Math.min(1, 14 / Math.max(1, n)) * 24 * dt; if (n) for (const e of G.ents) if (e.feuV > 0 && !e.dead && !e.off) for (let i = Math.floor(k * Math.min(3, e.sc) + Math.random()); i > 0; i--) fx.flamme(e.x, e.y, e.z, e.sc); } for (const e of G.ents) if (e.mon && !e.dead && e.mt === 4 && Math.random() < dt * 9) fx.fi.put({ x: e.x - Math.sin(e.yaw) * .1, y: e.y + .74, z: e.z - Math.cos(e.yaw) * .1, vx: (Math.random() - .5) * .8, vy: .8 + Math.random(), vz: (Math.random() - .5) * .8, life: .25 + Math.random() * .2, s0: .03, s1: .008, c: [9, 5, 1.2], cell: 2, drag: 1, fin: .02 });
}
const defBy = m => { let b = 1.35, k = null; for (const d of G.defs) if (d.on) { const q = Math.hypot(d.x - m.x, d.z - m.z), f = q + Math.abs(ang(C.yaw, Math.atan2(d.x - m.x, d.z - m.z))) * .3; if (q < 1.6 && f < b) { b = f; k = d; } } return k; };
/* Radar : le haut, c'est là où tu regardes. */
const rad = $('radar').getContext('2d'); let radT = 0;
function radar(dt) {
  if ((radT -= dt) > 0) return; radT = .06; const N = 300, c = N / 2, P2 = 17, k = c / P2, m = G.me, O2 = G.oeuf; rad.clearRect(0, 0, N, N); if (!O2) return; const px = m && !m.dead ? m.x : O2.x, pz = m && !m.dead ? m.z : O2.z, sn = Math.sin(C.yaw), cs = Math.cos(C.yaw), pt = (x, z) => { const dx = x - px, dz = z - pz; let u = -(dx * cs - dz * sn), v = -(dx * sn + dz * cs); const l = Math.hypot(u, v), mx = P2 - 1; if (l > mx) { u *= mx / l; v *= mx / l; } return [c + u * k, c + v * k, l > mx]; };
  rad.strokeStyle = 'rgba(255,246,226,.16)'; rad.lineWidth = 2; for (const q of [.36, .7]) { rad.beginPath(); rad.arc(c, c, c * q, 0, 7); rad.stroke(); } const dot = (x, z, r2, col, sq) => { const [a, b, bord] = pt(x, z); rad.fillStyle = col; rad.globalAlpha = bord ? .7 : 1; rad.beginPath(); sq ? rad.rect(a - r2, b - r2, r2 * 2, r2 * 2) : rad.arc(a, b, r2, 0, 7); rad.fill(); rad.globalAlpha = 1; };
  for (const d of G.defs) if (d.on) dot(d.x, d.z, d.t === 'barr' ? 5 : 7, d.t === 'barr' ? '#b98d5a' : '#7cc6ff', 1); if (!(G.calme > 0)) for (const q of G.entrees || []) { const [a, b] = pt(q[0], q[1]); rad.strokeStyle = 'rgba(255,120,80,.75)'; rad.lineWidth = 4; rad.beginPath(); rad.arc(a, b, 10 + (T * 14) % 9, 0, 7); rad.stroke(); }
  { const [a, b] = pt(O2.x, O2.z); rad.fillStyle = '#ffd23e'; rad.strokeStyle = '#3a2215'; rad.lineWidth = 3; rad.beginPath(); rad.ellipse(a, b, 9, 12, 0, 0, 7); rad.fill(); rad.stroke(); } for (const e of G.ents) if (e.mon && !e.dead) dot(e.x, e.z, [5, 3.5, 7.5, 5, 6, 13][e.mt], ['#fff6e2', '#ffe15a', '#e0843a', '#bfe4ff', '#ff4a2a', '#ff2a1a'][e.mt]); for (const e of joueuses()) if (e !== m && !e.dead) dot(e.x, e.z, 7, '#8dff9a');
  if (m && !m.dead) { rad.fillStyle = '#fff'; rad.strokeStyle = '#3a2215'; rad.lineWidth = 3; rad.beginPath(); rad.moveTo(c, c - 12); rad.lineTo(c + 9, c + 9); rad.lineTo(c, c + 4); rad.lineTo(c - 9, c + 9); rad.closePath(); rad.fill(); rad.stroke(); }
}
/* ---------- Armurerie ---------- */
const RAYONS = [['Armes', ['w2', 'w4', 'w3', 'w5', 'w6', 'w9', 'w7', 'w10']], ['Défenses à poser', ['barr', 'tour', 'canon']], ['Munitions spéciales', ['perce', 'feu', 'boumb', 'deg'], 'Pour le revolver, le fusil de chasse, la mitraillette, la carabine et le minigun. Tout se cumule.'], ['Grands moyens et réparations', ['air', 'nuke', 'soin', 'rep']]], ICO = { perce: '<path d="M1 11h24V6l17 7.500L25 21v-5H1z"/><path d="M9 3h3v21H9zM16 3h3v21h-3z" opacity=".55"/>', feu: 15, boumb: 14, barr: '<path d="M4 3h4v21H4zM20 3h4v21h-4zM36 3h4v21h-4z" opacity=".7"/><path d="M1 6h42v4H1zM1 12h42v4H1zM1 18h42v4H1z"/>', tour: 11, canon: 9, air: '<path d="M4 7h36v3H4zM7 15h30v3H7z"/><path d="M18 5h8l-1 17h-6z"/><path d="M15 22h14v2.500H15z"/>', nuke: 12, deg: '<path d="M9 24V10c0-4 2-7 4-7s4 3 4 7v14zM19 24V10c0-4 2-7 4-7s4 3 4 7v14zM29 24V10c0-4 2-7 4-7s4 3 4 7v14z"/>', soin: '<path d="M18 3h8v7h7v8h-7v7h-8v-7h-7v-8h7z"/>', rep: 13 };
function icoA(k) { const q = ART[k], i = q.w || ICO[k], s = ico(typeof i === 'number' ? i : 0); if (typeof i === 'string') s.innerHTML = i; return s; }
function armurerie() {
  const m = G.me, b = $('ar'); if (!m) return; const foc = b.contains(document.activeElement) ? document.activeElement.dataset.k : ''; b.textContent = ''; text('aor', fmt(m.or)); const calme = G.calme > 0; text('ah', calme ? 'La vague ' + (G.vague + 1) + ' attend' : 'Vague ' + G.vague + ' en cours'); show('alv', calme); text('alv', 'Lancer la vague ' + (G.vague + 1));
  for (const [t, l, aide] of RAYONS) { b.append(el('h3', '', t)); if (aide) b.append(el('p', 'aide', aide)); const g = el('div', 'gar'); for (const k of l) { const q = ART[k], p = prix(m, k), n = m.ach?.[k] || 0, a = q.w && m.has[q.w], max = q.max && n >= q.max, plein = k === 'rep' && G.oeuf.hp >= G.oeuf.max || k === 'soin' && m.hp >= vieMax(m), no = a || max || plein || m.or < p || (m.dead && k !== 'rep'), o = el('button', 'op ar' + (a ? ' own' : no ? ' cher' : '')); o.type = 'button'; o.dataset.k = k; o.disabled = no;
    const c = el('span', 'tx'); c.append(el('b', '', q.n), el('small', '', q.l ? (n && !max ? 'Niveau ' + n + '. Ensuite : ' + q.l[n][0].toLowerCase() + q.l[n].slice(1) : q.l[Math.min(n, 2)]) : k === 'deg' && n ? q.t + ' Niveau ' + n + '.' : k === 'air' && m.air ? q.t + ' Tu en as ' + m.air + '.' : k === 'nuke' && m.nuke ? q.t + ' Tu en as ' + m.nuke + '.' : q.t)); o.append(icoA(k), c, el('i', '', a ? 'À toi' : max ? 'Max' : plein ? 'Inutile' : fmt(p))); o.onclick = () => { if (q.pose) { S.pose = k; Snd.click(); resume(); tip(kn('fire') + ' : poser. ' + kn('aim') + ' : arrêter. Regarde plus haut pour poser plus loin.', 6); } else act(m, 'achat', [k]); }; g.append(o); } b.append(g); }
  if (foc) (b.querySelector(`[data-k="${foc}"]:not(:disabled)`) || $('ares')).focus({ preventScroll: true });
}
function ouvrir() { if (!S.run || S.paused || G.phase !== 'play' || !G.me) return; S.pose = null; S.paused = true; for (const k in K) K[k] = false; S.tab = false; Snd.click(); armurerie(); menu('arme'); if (document.pointerLockElement) document.exitPointerLock(); }

/* ---------- Commandes ---------- */
/* Chaque action a sa touche, modifiable dans le menu. Les touches sont repérées par leur place sur le clavier. */
const ORD = [8, 2, 4, 3, 6, 9, 7, 5, 10]; // l'ordre des armes, de 1 à 9
const ACT = [
  ['Bouger', [['av', 'avancer', 'KeyW'], ['re', 'reculer', 'KeyS'], ['ga', 'aller à gauche', 'KeyA'], ['dr', 'aller à droite', 'KeyD'], ['run', 'courir', 'ShiftLeft'], ['fly', 'voleter, ou roulade en courant', 'Space'], ['duck', 'couver (maintenir)', 'ControlLeft'], ['sit', 'couver (une pression)', 'KeyX']]],
  ['Poule', [['use', 'picorer, améliorer, réparer', 'KeyE'], ['coo', 'glousser', 'KeyF'], ['look', 'guetter', 'KeyL'], ['dance', 'danser', 'KeyT'], ['bino', 'jumelles', 'KeyJ'], ['noct', 'vision nocturne', 'KeyN'], ['vue', 'première personne', 'KeyC']]],
  ['Combat', [['aim', 'viser', 'Mouse2'], ['fire', 'tirer', 'Mouse0'], ['rel', 'recharger', 'KeyR'], ['sh', 'changer d\'épaule', 'KeyV']]],
  ['Défense de l\'œuf', [['arme', 'ouvrir l\'armurerie', 'KeyB'], ['vag', 'lancer la vague', 'KeyP'], ['air', 'frappe aérienne', 'KeyG'], ['nuke', 'bombe atomique', 'KeyH']]],
  ['Armes', ORD.map((w, i) => ['w' + w, WP[w].n.toLowerCase(), 'Digit' + (i + 1)])],
  ['Partie', [['tab', 'scores', 'Tab'], ['chat', 'discuter en ligne', 'Enter']]],
];
const ACTS = ACT.flatMap(g => g[1]), LAB = Object.fromEntries(ACTS.map(a => [a[0], a[1]])), DEF = Object.fromEntries(ACTS.map(a => [a[0], a[2]])), B = { ...DEF };
{ const k = O.keys && typeof O.keys === 'object' ? O.keys : {}, t = { ...DEF }; for (const a in DEF) if (typeof k[a] === 'string' && /^[A-Z][A-Za-z0-9]{1,20}$/.test(k[a])) t[a] = k[a]; for (const a in DEF) if (!k[a] && Object.keys(t).some(b => b !== a && t[b] === t[a])) t[a] = ['Digit8', 'Digit9', 'Digit0', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'].find(c => !Object.values(t).includes(c)) || t[a]; /* une action ajoutée par une mise à jour ne prend pas une touche déjà choisie */ if (new Set(Object.values(t)).size === ACTS.length) Object.assign(B, t); }
const ALIAS = { ArrowUp: 'av', ArrowDown: 're', ArrowLeft: 'ga', ArrowRight: 'dr', NumpadEnter: 'chat', Mouse1: 'bino' }, actOf = code => ACTS.find(a => B[a[0]] === code)?.[0] || ALIAS[code];
const NOM = { Space: 'Espace', ShiftLeft: 'Maj', ShiftRight: 'Maj droite', ControlLeft: 'Ctrl', ControlRight: 'Ctrl droite', AltLeft: 'Alt', AltRight: 'Alt Gr', Tab: 'Tab', Enter: 'Entrée', NumpadEnter: 'Entrée du pavé', Backspace: 'Retour arrière', CapsLock: 'Verr. Maj', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Delete: 'Suppr', Insert: 'Inser', Home: 'Début', End: 'Fin', PageUp: 'Page haut', PageDown: 'Page bas', NumpadAdd: 'Pavé +', NumpadSubtract: 'Pavé -', NumpadMultiply: 'Pavé *', NumpadDivide: 'Pavé /', NumpadDecimal: 'Pavé .', Mouse0: 'Clic gauche', Mouse1: 'Clic molette', Mouse2: 'Clic droit', Mouse3: 'Souris 4', Mouse4: 'Souris 5' };
const FR = { KeyQ: 'A', KeyW: 'Z', KeyA: 'Q', KeyZ: 'W', KeyM: ',', Semicolon: 'M', Comma: ';', Period: ':', Slash: '!', Quote: 'ù', Backquote: '²', Minus: ')', Equal: '=', BracketLeft: '^', BracketRight: '$', Backslash: '*', IntlBackslash: '<' };
let layout = null; const keyName = c => NOM[c] || (/^Digit\d$/.test(c) ? c[5] : /^Numpad\d$/.test(c) ? 'Pavé ' + c[6] : /^F\d+$/.test(c) ? c : (layout?.get(c) || FR[c] || c.replace(/^Key/, '')).toUpperCase()), kn = a => keyName(B[a]);
navigator.keyboard?.getLayoutMap?.().then(m => { layout = m; keysChanged(); }).catch(() => { });
const KEYS = () => [[['av', 'ga', 're', 'dr'].map(kn), 'bouger'], [[kn('run')], 'courir'], [[kn('fly')], 'voleter'], [[kn('fire')], 'tirer'], [[kn('aim')], 'viser'], [[kn('rel')], 'recharger'], [[kn('w8'), 'à', kn('w10')], 'changer d\'arme (ou molette)'], [[kn('arme')], 'armurerie'], [[kn('vag')], 'lancer la vague'], [[kn('use')], 'picorer, améliorer une tourelle'], [[kn('air')], 'frappe aérienne'], [[kn('nuke')], 'bombe atomique'], ...(W?.map.noir ? [[[kn('noct')], 'vision nocturne']] : []), [[kn('vue')], 'première personne ou vue de dos'], [[kn('tab')], 'scores']];
function kb(box, list, cut) { box.textContent = ''; for (const [k, t] of list) { const l = el(cut ? 'div' : 'div'); k.forEach((x, i) => { if (i) l.append(' '); l.append(el('kbd', '', x)); }); if (cut) { l.append(el('span', '', t)); box.append(l); } else { box.append(l, el('span', '', t)); } } }
function drawKeys() { kb($('keys'), KEYS(), true); $('keys').style.opacity = 1; }
function drawHow() { kb($('kl'), [...KEYS(), [[kn('duck')], 'couver (s\'accroupir)'], [[kn('bino')], 'jumelles (molette : zoom)'], [[kn('noct')], 'vision nocturne, sur les cartes de nuit'], [[kn('sh')], 'changer d\'épaule'], [[kn('coo')], 'glousser'], [[kn('dance')], 'danser'], [[kn('chat')], 'discuter en ligne'], [['Échap'], 'menu'], [['F11'], 'plein écran']]); }
function keysChanged() { drawKeys(); drawHow(); drawBind(); slots.forEach((d, i) => { d.firstChild.textContent = kn('w' + ORD[i]); }); }
/* Le menu des touches */
const bindB = {}; function drawBind() {
  const box = $('kb'); if (!box.firstChild) for (const [g, l] of ACT) { box.append(el('h3', '', g)); for (const [a, t] of l) { const d = el('div', 'kr'), b = bindB[a] = el('button', 'kc'); b.type = 'button'; b.onclick = () => { S.bind = a; S.bindT = performance.now(); Snd.click(); text('ki', 'Appuie sur une touche ou un bouton de souris pour « ' + t + ' ». Échap pour annuler.'); drawBind(); }; d.append(el('span', '', t), b); box.append(d); } }
  for (const a in bindB) { const b = bindB[a], on = S.bind === a; b.textContent = on ? 'Appuie…' : kn(a); b.classList.toggle('on', on); b.setAttribute('aria-label', LAB[a] + ' : ' + kn(a)); }
}
const KI = 'Clique sur une touche pour la changer.';
function setBind(code) {
  const a = S.bind, old = B[a], o = ACTS.find(q => q[0] !== a && B[q[0]] === code)?.[0]; S.bind = null; if (code) { B[a] = code; if (o) B[o] = old; O.keys = { ...B }; save(); Snd.click(); }
  text('ki', !code ? KI : '« ' + LAB[a] + ' » : ' + keyName(code) + '.' + (o ? ' Cette touche était prise, donc « ' + LAB[o] + ' » passe sur ' + keyName(old) + '.' : '')); keysChanged();
}
const NOKEY = /^(Escape|F11|F12|Meta.*|ContextMenu|OS.*|)$/, stopE = e => { e.preventDefault(); e.stopImmediatePropagation(); };
addEventListener('keydown', e => { if (!S.bind || S.view !== 'keys') return; stopE(e); if (e.repeat) return; if (e.code === 'Escape') return setBind(null); if (NOKEY.test(e.code)) return text('ki', 'Cette touche est réservée, choisis-en une autre.'); S.eatK = e.code; setBind(e.code); }, true);
addEventListener('keyup', e => { if (S.eatK === e.code) { S.eatK = null; stopE(e); } }, true);
addEventListener('mousedown', e => { if (!S.bind || S.view !== 'keys') return; stopE(e); if (performance.now() - S.bindT < 280) return S.eatM = true; S.eatM = true; setBind('Mouse' + e.button); }, true);
addEventListener('mouseup', e => { if (S.eatM) { stopE(e); setTimeout(() => { S.eatM = false; }, 0); } }, true);
for (const t of ['click', 'auxclick']) addEventListener(t, e => { if (S.eatM) stopE(e); }, true);
$('kdef').onclick = () => { Object.assign(B, DEF); delete O.keys; S.bind = null; save(); Snd.click(); text('ki', 'Touches d\'origine remises.'); keysChanged(); };
document.querySelectorAll('.tokeys').forEach(b => b.onclick = () => { S.kfrom = S.view; S.bind = null; Snd.click(); text('ki', KI); drawBind(); menu('keys'); });
$('kback').onclick = () => { S.bind = null; Snd.click(); menu(S.kfrom || 'opt'); };
/* La souris est tenue par le jeu. Windows peut refuser de la rendre juste après un Alt+Tab ou Échap : on redemande pendant 2 s.
   Si c'est toujours non, on joue avec la souris libre, et chaque clic réessaie. */
let lkN = 0, lkP = 0, lkT = 0; const held = () => document.pointerLockElement === $('c');
function lock() {
  const c = $('c'), id = ++lkP; if (held()) return; lkN = 0;
  const no = () => { if (id !== lkP || held() || !S.run || S.paused) return; if (!document.hasFocus()) native('focus'); if (++lkN < 9) setTimeout(ask, 250); else S.free = true; };
  const ask = () => { if (id !== lkP || held() || !S.run || S.paused) return; try { const p = c.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(e => { if (e?.name !== 'NotSupportedError') return no(); try { c.requestPointerLock()?.catch?.(no); } catch { no(); } }); } catch { no(); } }; ask();
}
/* Tout est relâché : touches, boutons, visée en cours. */
function drop() { for (const k in K) K[k] = false; S.use = 0; S.click = false; S.tab = false; show('tab', false); }
/* La fenêtre n'est plus devant : on rend la souris et on met en pause, pour repartir proprement au retour. */
let front = false; function away() { front = false; drop(); if (S.chatOn) { S.chatOn = false; show('ci', false); $('ci').blur(); } lkP++; if (document.pointerLockElement) document.exitPointerLock(); if (S.run && !S.paused && !window.CE_TEST) pause(); }
addEventListener('blur', away); document.addEventListener('visibilitychange', () => { if (document.hidden) away(); });
setInterval(() => { if (document.hasFocus()) front = true; else if (front) away(); }, 200);
document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) { S.free = false; lkT = performance.now(); if (S.paused) { S.view === 'pause' ? resume() : document.exitPointerLock(); } } else if (S.run && !S.paused && !S.chatOn && !S.fin && G.phase !== 'end' && !window.CE_TEST) pause(); });
const BTN = [['Mouse0', 1], ['Mouse2', 2], ['Mouse1', 4], ['Mouse3', 8], ['Mouse4', 16]]; // un bouton relâché hors de la fenêtre ne reste pas enfoncé
addEventListener('mousemove', e => { if (!inPlay() && !(S.run && G.me?.dead && !S.paused)) return; if (!held() && !S.free) return; for (const [c, b] of BTN) { const a = actOf(c); if (a && K[a] && !(e.buttons & b)) release(c); } if (performance.now() - lkT < 120) return; const s = .0021 * O.sens * cam.fov / 62; C.yaw -= clamp(e.movementX, -400, 400) * s; C.pitch = clamp(C.pitch - clamp(e.movementY, -400, 400) * s, -1.25, 1.2); });
addEventListener('mousedown', e => { if (!S.run || S.paused) return; if (e.button) e.preventDefault(); if (!held()) { lock(); if (!S.free) return; } press('Mouse' + e.button); });
addEventListener('mouseup', e => release('Mouse' + e.button));
addEventListener('contextmenu', e => e.preventDefault());
addEventListener('wheel', e => { if (!inPlay()) return; const d = Math.sign(e.deltaY), m = G.me; if (m.bino) { C.zoom = clamp(C.zoom - d * .8, 2, 9); return; } if (scoped(m)) { C.sz = clamp((C.sz || 4) * (d > 0 ? 1 / 1.2 : 1.2), 2, 10); Snd.ui('holst', .12, 2); return; } let i = ORD.indexOf(m.weap); for (let k = 0; k < 9; k++) { i = (i + d + 9) % 9; if (m.has[ORD[i]]) break; } pickW(ORD[i]); }, { passive: true });
function pickW(w) { const m = G.me; if (!m || m.dead) return; S.pose = null; if (!m.has[w]) { tip('Pas encore à toi. ' + kn('arme') + ' : l\'acheter à l\'armurerie', 2); return; } if (m.weap === w) return; m.weap = w; m.rel = 0; m.cd = Math.max(m.cd, .25); Snd.ui('draw', .3, 1.15); }
/* La carabine a une vraie lunette : vue à travers l'arme, zoom à la molette, visée qui respire. */
const scoped = m => !!(m && m === G.me && !m.dead && m.armed && K.aim && m.weap === 6 && m.drawT > .13 && !S.pose);
/* Première personne : touche C sur toutes les cartes, et toujours avec la vision nocturne puisqu'on regarde à travers ses verres. C.fp va de 0 (derrière elle) à 1 (dans ses yeux). */
const verres = m => !!(m && m === G.me && !m.dead && (O.vue1 || (m.lun && W.map.noir)) && !S.rep && G.mode !== 'menu');
function premiere(m, e, dt) {
  const q = C.fp = clamp((C.fp || 0) + (e === m && verres(m) ? 1 : -1) * dt * 6.5, 0, 1); C.vmOn = false; if (e !== m || !m || m.dead) { C.fp = 0; return; } if (!q) return;
  const s = q * q * (3 - 2 * q), v = Math.hypot(m.vx, m.vz), bas = m.roll > 0 ? -.3 : m.anim === 1 ? -.24 : m.anim === 3 ? -.17 : 0; C.fh = (C.fh || 0) + (bas - (C.fh || 0)) * (1 - Math.exp(-dt * 13)); if (m.ground && v > .2) C.pas = (C.pas || 0) + dt * (4.5 + v * 2.6); const pas = m.ground ? Math.min(1, v / 2) : 0, bob = Math.sin((C.pas || 0) * 2) * .012 * pas, lat = Math.sin(C.pas || 0) * .012 * pas;
  const sn = Math.sin(C.yaw), cs = Math.cos(C.yaw), y = C.py + .7 + C.fh + bob + (S.shake > 0 ? (Math.random() - .5) * S.shake * .05 : 0); let lib = .4; for (const a of [-.6, 0, .6]) lib = Math.min(lib, ray([m.x, y, m.z], [Math.sin(C.yaw + a), 0, Math.cos(C.yaw + a)], .4).t); const av = clamp(lib - .19, -.13, .1); C.av = Math.min(av, (C.av ?? .1) + dt * .8); // le bec contre un mur, l'œil recule pour ne pas passer au travers
  cam.position.set(lerp(cam.position.x, m.x + sn * C.av - cs * lat, s), lerp(cam.position.y, y, s), lerp(cam.position.z, m.z + cs * C.av + sn * lat, s)); C.vi = (C.vi || 0) + ((K.aim && m.weap !== 8 && !S.pose ? 1 : 0) - (C.vi || 0)) * (1 - Math.exp(-dt * 14)); cam.fov = lerp(cam.fov, lerp(72 + Math.min(1, v / 4) * 4, 50, C.vi), s); cam.updateProjectionMatrix();
  if (q > .55 && m.armed && !S.pose) { // l'arme, tenue en bas à droite de la vue
    const ck = m.kick || 0, up = 1 - Math.min(1, (m.drawT || 0) / .2), re = C.rel = (C.rel || 0) + ((m.rel > 0 ? 1 : 0) - (C.rel || 0)) * (1 - Math.exp(-dt * 11)), M = C.vm || (C.vm = new THREE.Matrix4()), N = C.vn || (C.vn = new THREE.Matrix4()); cam.updateMatrix(); cam.updateMatrixWorld(); M.copy(cam.matrixWorld).multiply(N.makeTranslation(lerp(.15, .045, C.vi) * C.sh + lat * .6, lerp(-.2, -.155, C.vi) + bob * .7 - up * .28 - re * .07 - (m.weap === 10 ? .03 : 0), (m.weap === 8 ? -.3 - Math.sin(Math.min(1, ck) * 3.1416) * .42 : -.3 + ck * .05))).multiply(N.makeRotationY(Math.PI + .05 * C.sh)).multiply(N.makeRotationX((m.weap === 8 ? .06 : -ck * (m.weap === 10 ? .04 : m.weap === 3 ? .09 : .2)) + re * .5 + up * .6)); C.vmOn = true;
  }
}
/* Bout du canon : celui de l'arme qu'on voit quand on est en première personne. */
const bout = e => e === G.me && C.vmOn && !scoped(e) ? new THREE.Vector3(0, .04, .28).applyMatrix4(C.vm).toArray() : muzzle(e);
function changeVue(m) {
  if (m.lun && W.map.noir) { tip('La vision nocturne se joue toujours en première personne. ' + kn('noct') + ' pour l\'éteindre.', 3); return; }
  O.vue1 = O.vue1 ? 0 : 1; save(); Snd.ui('holst', .22, O.vue1 ? 1.5 : 1.2); tip(O.vue1 ? 'Première personne. ' + kn('vue') + ' pour repasser derrière ta poule.' : 'Vue de derrière.', 2.4);
}
/* Vision nocturne : sur les cartes de nuit seulement. Les verres font deux lueurs vertes que tout le monde peut voir. */
function nocturne(m) {
  if (!W.map.noir) { tip('La vision nocturne sert sur les cartes de nuit.', 2.4); return; }
  m.lun = S.nvD = !m.lun; if (m.lun) { Snd.tone('sine', 1800, 5200, .5, .03); Snd.tone('square', 90, 90, .06, .04); } else { Snd.tone('sine', 4200, 900, .22, .025); Snd.ui('holst', .2, 1.6); }
  if (m.lun && !S.nvT) { S.nvT = 1; tip('Tu regardes à travers tes verres. ' + kn('noct') + ' pour les éteindre.', 5); }
}
function toggleBino() { const m = G.me; if (!m || m.dead) return; m.bino = !m.bino; C.zoom = 4; Snd.click(); }
addEventListener('keydown', e => {
  if (e.code === 'F11') { e.preventDefault(); full(); return; }
  if (S.view === 'arme' && actOf(e.code) === 'arme' && !e.repeat) { e.preventDefault(); resume(); return; }
  if (e.code === 'Escape' && !$('menu').hidden) { const b = document.querySelector(`[data-v="${S.view}"] .ret`); if (b) { e.preventDefault(); if (!e.repeat) b.click(); return; } }
  if (S.chatOn) { if (e.code === 'Enter' || e.code === 'NumpadEnter') { const v = $('ci').value.trim().slice(0, 120); if (v) say(v); closeChat(); } else if (e.code === 'Escape') closeChat(); return; }
  if (!S.run || e.target.tagName === 'INPUT') return;
  if (e.code === 'Escape' && S.free) { S.paused ? resume() : pause(); return; }
  if (e.code === 'AltLeft' || e.code === 'AltRight') e.preventDefault(); if (S.paused) return; e.preventDefault(); if (!e.repeat) press(e.code);
});
addEventListener('keyup', e => release(e.code));
function press(code) {
  const a = actOf(code), m = G.me; if (a) K[a] = true;
  if (a === 'tab') { S.tab = true; drawTab(); show('tab', true); return; }
  if (a === 'chat') { K.chat = false; if (G.mode === 'solo') { if (G.phase === 'play' && G.calme > 0) act(m, 'vague', []); } else openChat(); return; }
  if (a === 'arme') { ouvrir(); return; } if (a === 'vag') { if (G.phase === 'play' && G.calme > 0) act(m, 'vague', []); return; }
  if (m?.dead && a === 'noct') { S.nvD = !S.nvD; return; } if (m?.dead) { if (a === 'fire' || code === 'Mouse0') nextSpec(); return; } if (!inPlay() || !a) return;
  if (a === 'aim' && S.pose) { S.pose = null; K.aim = false; return; } if (a === 'air') return lancerAir(m); if (a === 'nuke') return void (m.nuke > 0 ? act(m, 'bombe', []) : tip('Pas de bombe atomique. ' + kn('arme') + ' : en acheter une', 2.4)); if (a === 'use' && defBy(m)) return void act(m, 'amel', [defBy(m).id]); if (a === 'fire') S.click = true; else if (a === 'use') S.use = .4; else if (a[0] === 'w' && LAB[a]) pickW(+a.slice(1)); else if (a === 'rel') { if (reload(m)) Snd.ui('rl' + (m.weap === 10 ? 3 : m.weap), .55, m.pow?.main ? 1.6 : 1); } else if (a === 'bino') toggleBino(); else if (a === 'noct') nocturne(m); else if (a === 'vue') changeVue(m); else if (a === 'sh') C.sh *= -1; else if (a === 'sit') S.crouch = !S.crouch; else if (a === 'coo') { act(m, 'coo', []); m.cooT = .55; }
  else if (a === 'fly') { if (m.ground && K.run && Math.hypot(m.vx, m.vz) > 3 && m.st > .2 && K.re) { m.roll = .5; m.st -= .22; m.ry = Math.atan2(m.vx, m.vz); } else if (m.ground && m.st > .06) { m.vy = 2.4; m.ground = false; Snd.ui('fl', .3); } }
}
function release(code) { const a = actOf(code); if (!a) return; K[a] = false; if (a === 'tab') { S.tab = false; show('tab', false); } }
let fulls = false; function full() { fulls = !fulls; if (!native('full')) { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.().catch(() => { }); } }

/* ---------- Ma poule ---------- */
function lancerAir(m) { if (!(m.air > 0)) return tip('Pas de frappe aérienne. ' + kn('arme') + ' : en acheter une', 2.4); const d = fwd(), o = [cam.position.x, cam.position.y, cam.position.z], t = Math.min(ray(o, d, 40).t, d[1] < -.02 ? o[1] / -d[1] : 40, 26); act(m, 'frappe', [o[0] + d[0] * t, o[2] + d[2] * t, C.yaw + Math.PI / 2]); }
function mine(m, dt) {
  gunTick(m, dt); m.cooT = Math.max(0, (m.cooT || 0) - dt);
  usages(m, dt); m.rev = 9; if (m.dead) return; const vt = m.pow?.vite ? 1.4 : 1, f = (K.av ? 1 : 0) - (K.re ? 1 : 0), s = (K.dr ? 1 : 0) - (K.ga ? 1 : 0), on = inPlay(), mvv = on && (f || s);
  const sn = Math.sin(C.yaw), cs = Math.cos(C.yaw); let x = sn * f - cs * s, z = cs * f + sn * s; const l = Math.hypot(x, z) || 1; x /= l; z /= l;
  const canP = on && m.ground && !(m.roll > 0) && !S.pose; peckTick(m, dt, canP, mvv); const peck = m.pk > 0, duck = on && (K.duck || S.crouch), look = on && K.look, dance = on && K.dance && m.ground, was = m.armed;
  m.armed = !!(on && m.weap > 1 && !m.bino && !(m.roll > 0) && !peck && !dance && G.phase !== 'end'); m.vise = m.armed && K.aim; m.drawT = m.armed ? (m.drawT || 0) + dt : 0; 
  let sp = !mvv || m.bino || dance || peck ? 0 : K.run && m.st > .02 && !duck && !K.aim ? COURSE * vt : duck ? .8 : scoped(m) ? 1.1 : K.aim ? 1.6 : MARCHE * (vt > 1 ? 1.25 : 1);
  m.moveSp = sp; if (sp > 3.4 && m.ground) m.st = Math.max(0, m.st - dt * (m.pow?.sou ? .045 : .11)); if (sp > 4.5 && m.ground && (m.pou = (m.pou || 0) - dt) <= 0) { m.pou = .09; fx.puff(m.x, m.y + .06, m.z, W.map.snow ? '#eef3f8' : W.map.dust || '#c9b596', 1, .1, .3, .3, .3, .7); }
  if (m.roll > 0) { m.roll -= dt; m.wx = Math.sin(m.ry) * 6; m.wz = Math.cos(m.ry) * 6; m.vx = m.wx; m.vz = m.wz; m.anim = 5; if (m.roll <= 0) m.anim = 0; } else { m.wx = x * sp; m.wz = z * sp; m.anim = peck ? 1 : dance ? 7 : m.cooT > 0 && !mvv ? 4 : duck ? 3 : 0; }
  m.flap = !!(on && K.fly && m.st > 0 && !(m.roll > 0) && (!m.ground || m.vy > 0)); if (m.flap && !m.ground && sp) { m.wx = x * 3.6 * vt; m.wz = z * 3.6 * vt; } if (m.flap && (m.ft = (m.ft || 0) - dt) <= 0) { m.ft = .34; Snd.ui('fl', .26); }
  if (m.armed) { m.yaw += ang(m.yaw, C.yaw) * Math.min(1, dt * 18); m.pitch = C.pitch; } else if (C.fp > .55 && !mvv && m.ground && !(m.roll > 0) && !dance && !peck) m.yaw += ang(m.yaw, C.yaw) * Math.min(1, dt * 9); // à l'arrêt, la poule se tourne là où on regarde
  step(m, dt);
  if (m.glis) { // on patine : un peu de givre sous les pattes et un crissement
    const g = Math.hypot(m.vx - m.wx, m.vz - m.wz); if (g > 1.1 && (m.giv = (m.giv || 0) - dt) <= 0) { m.giv = .13; fx.puff(m.x, .05, m.z, '#eaf6ff', 2, .08, .5, .4, .18, .6); Snd.ui('sn', Math.min(.16, g * .035), 1.75); }
    if (!S.glT && Math.hypot(m.vx, m.vz) > .5) { S.glT = 1; tip(W.map.snow ? 'Ça glisse ! Sur la neige, tes pattes accrochent de nouveau.' : 'Ça glisse ! Sur les tapis, tes pattes accrochent de nouveau.', 6); }
  }
  if (W.lave && !m.dead && m.y < W.lave.y + .1) { m.y = W.lave.y + .1; m.vy = W.lave.J || 5.4; m.ground = false; m.st = Math.max(m.st, .6); if ((m.laT || 0) <= 0) { m.laT = .5; act(m, 'lave', []); } } m.laT = Math.max(0, (m.laT || 0) - dt);
  if (W.sol && !W.lave && m.y < -7) { // tombée dans le vide : on la remonte en parachute, contre 50 points de vie
    act(m, 'chute', []); let x = m.sx ?? 0, z = m.sz ?? 0; for (let i = 0; i < 200; i++) { const a = Math.random() * 6.28, d = 1 + i * .06, u = (m.sx ?? 0) + Math.sin(a) * d, v = (m.sz ?? 0) + Math.cos(a) * d; if (W.free(u, v)) { x = u; z = v; break; } }
    if (!m.dead) { Object.assign(m, { x, z, y: 6.5, vx: 0, vz: 0, vy: 0, ground: false, para: true, st: 1 }); C.py = undefined; Snd.ui('fl', .6); msg('Rattrapée de justesse !', 'Tomber dans le vide coûte ' + (W.map.chute ?? 50) + ' points de vie', 3.2); }
  }
  // tirer
  if (S.pose) { if (S.click) { const p = S.poseP; if (p?.[3]) { act(m, 'achat', [S.pose, p[0], p[1], p[2]]); if (m.or - prix(m, S.pose) < prix(m, S.pose) && G.mode === 'client') S.pose = null; else if (m.or < prix(m, S.pose)) S.pose = null; } else { Snd.ui('dry', .4); tip(m.or < prix(m, S.pose) ? 'Pas assez de pièces' : 'Pas la place ici', 1.6); } } S.click = false; return; }
  const q = WP[m.weap], go = on && (q.auto || q.melee || m.weap === 2 || m.weap === 4 ? K.fire || S.click : S.click); S.click = false;
  if (go && m.weap > 1 && !m.bino) {
    if (m.armed && G.phase === 'play' && m.drawT > .12) { if (q.mag && m.mag[m.weap] <= 0 && m.rel <= 0) { Snd.ui('dry', .5); } const a = aim(m); if (fire(m, a[0], a[1])) { C.kick = (C.kick || 0) + (m.weap === 10 ? .0035 : q.auto ? .007 : q.melee ? 0 : .024); if (m.rel > 0) Snd.ui('rl' + (m.weap === 10 ? 3 : m.weap), .55, m.pow?.main ? 1.6 : 1, .35); } }
  }
}
function fwd() { const y = C.yaw + (C.wx || 0), p = C.pitch + (C.wy || 0); return [Math.sin(y) * Math.cos(p), Math.sin(p), Math.cos(y) * Math.cos(p)]; }
function aim(m) { // on vise ce que montre le viseur, puis on tire depuis la poule
  const d = fwd(), skip = scoped(m) || C.fp > .55 ? 0 : Math.hypot(cam.position.x - m.x, cam.position.z - m.z) + .15, o = [cam.position.x + d[0] * skip, cam.position.y + d[1] * skip, cam.position.z + d[2] * skip], t = ray(o, d, 90).t, h = rayE(o, d, t, m), p = [o[0] + d[0] * h, o[1] + d[1] * h, o[2] + d[2] * h], s = WP[m.weap].proj ? muzzle(m) : eye(m); return [s, dirTo(s, p)];
}
/* Parachute de secours */
const para = (() => { const G2 = new THREE.Group(), n = 12, c = document.createElement('canvas'); c.width = 384; c.height = 32; const q = c.getContext('2d'); for (let i = 0; i < n; i++) { q.fillStyle = i % 2 ? '#fff6e2' : '#c8392b'; q.fillRect(i * 32, 0, 32, 32); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const d = new THREE.Mesh(new THREE.SphereGeometry(.95, 36, 12, 0, 6.2832, 0, 1.25), new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: .8 })); d.scale.y = .75; d.position.y = 1.35; d.castShadow = true; const p = []; for (let i = 0; i < n; i++) { const a = i / n * 6.2832; p.push(Math.sin(a) * .9, 1.6, Math.cos(a) * .9, 0, .45, 0); } const l = new THREE.BufferGeometry(); l.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); G2.add(d, new THREE.LineSegments(l, new THREE.LineBasicMaterial({ color: '#3a2a1c' }))); G2.visible = false; scene.add(G2); return G2; })();
/* Lance-grenades : des points montrent la courbe jusqu'au premier rebond. On est seul à les voir. */
const arcP = (r, o) => { const m = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 7), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false, ...o }), 56); m.frustumCulled = false; m.visible = false; scene.add(m); return m; }, arcM = arcP(.02, { color: '#ffe27a' }), arcB = arcP(.031, { color: '#1a0f08', side: THREE.BackSide }), arcX = new THREE.Matrix4(); arcB.instanceMatrix = arcM.instanceMatrix;
function arc(m) {
  const on = m && m.weap === 9 && m.armed && !S.pose && !m.dead && m.drawT > .16 && m.rel <= 0 && G.mode !== 'menu'; arcM.visible = arcB.visible = !!on; if (!on) return; const q = WP[9], [o, d] = aim(m), h = .045; let [x, y, z] = o, vx = d[0] * q.speed, vy = d[1] * q.speed + q.up, vz = d[2] * q.speed, n = 0;
  const pose = (x, y, z, s) => { const k = s * (.55 + Math.hypot(x - cam.position.x, y - cam.position.y, z - cam.position.z) * .11); arcM.setMatrixAt(n++, arcX.makeScale(k, k, k).setPosition(x, y, z)); };
  for (let i = 0; i < 54; i++) { vy -= poids() * h; const v = Math.hypot(vx, vy, vz), u = [vx / v, vy / v, vz / v], l = v * h, a = ray([x, y, z], u, l), e = rayEnts([x, y, z], u, l, m), t = Math.min(e.e ? e.t : 9, a.c && !a.c.glass ? a.t : 9); if (t < l) { pose(x + u[0] * t, y + u[1] * t + .01, z + u[2] * t, 2.6); break; } x += vx * h; y += vy * h; z += vz * h; if (i > 0) pose(x, y, z, 1); }
  arcM.count = arcB.count = n; arcM.instanceMatrix.needsUpdate = true;
}
function rayE(o, d, max, self) { let b = max; for (const v of G.ents) { if (v.dead || v === self || (v.agent && G.siege)) continue; const sc = v.mon ? v.sc : 1, a = v.x - o[0], c = v.y + .4 * sc - o[1], e = v.z - o[2], p = a * d[0] + c * d[1] + e * d[2]; if (p > 0 && p < b && a * a + c * c + e * e - p * p < .11 * sc * sc) b = p; } return b; }
/* Une pression brève suffit : la poule se tourne vers ce qu'il y a à prendre et donne un coup de bec. */
const PK = .75, near2 = (o, m, r) => Math.hypot(o.x - m.x, o.z - m.z) < r;
const dropBy = m => G.drops.filter(d => d.on && near2(d, m, 1.05) && d.y - m.y < 1.15 && m.y - d.y < 1).sort((a, b) => Math.hypot(a.x - m.x, a.z - m.z) - Math.hypot(b.x - m.x, b.z - m.z))[0], crateBy = m => m.y < .5 ? G.crates.find(c => !c.open && near2(c, m, .95)) : undefined;
function cornBy(m) { let b = .85, k = null; if (m.y < .5) for (const c of G.corn) if (c.on) { const d = Math.hypot(c.x - m.x, c.z - m.z), f = d + Math.abs(ang(m.yaw, Math.atan2(c.x - m.x, c.z - m.z))) * .08; if (d < .85 && f < b) { b = f; k = c; } } return k; }
function peckTick(m, dt, can, moving) {
  S.use = Math.max(0, (S.use || 0) - dt); m.gt = Math.max(0, (m.gt || 0) - dt);
  if (!can) { m.pk = 0; if ((S.use > 0 || K.use) && !m.gt && inPlay()) { const d = dropBy(m); if (d) { act(m, 'pick', [d.id]); S.use = 0; m.gt = .35; } } return; } // en plein saut ou l'arme à l'aile, on attrape au vol
  if (S.use > 0 ? !(m.pk > PK - .35) : K.use && !(m.pk > 0)) { m.pk = PK; m.pd = 0; S.use = 0; m.pt = dropBy(m) || crateBy(m) || cornBy(m); }
  if (!(m.pk > 0)) return; m.pk -= dt; if (m.pt) m.yaw += ang(m.yaw, Math.atan2(m.pt.x - m.x, m.pt.z - m.z)) * Math.min(1, dt * 16);
  if (!m.pd && m.pk <= PK - .18) { m.pd = 1; tac(m); } if (moving && m.pk < PK - .3) m.pk = 0;
}
function tac(m) {
  Snd.ui('is', .16, 1.8); const d = dropBy(m); if (d) { act(m, 'pick', [d.id]); return; }
  const c = crateBy(m); if (c) { act(m, 'crate', [G.crates.indexOf(c)]); return; }
  const t = m.pt?.on && G.corn.includes(m.pt) ? m.pt : cornBy(m); if (!t) return; let n = 0; G.corn.forEach((q, k) => { if (n < 2 && q.on && (q === t || Math.hypot(q.x - t.x, q.z - t.z) < .3)) { n++; act(m, 'eat', [k]); q.on = false; if (G.mode === 'client') m.hp = Math.min(vieMax(m), m.hp + 8); } }); Snd.tone('triangle', 700, 980, .06, .12);
}
function nextSpec() { const l = joueuses().filter(e => !e.dead); if (!l.length) return; const i = l.indexOf(S.spec); S.spec = l[(i + 1) % l.length]; tip('Tu observes ' + S.spec.name, 2); }

/* ---------- Caméra ---------- */
function camera(dt) {
  const k = 1 - Math.exp(-dt * 14); let fov = 62; const m = G.me; S.shake = Math.max(0, (S.shake || 0) - dt * 2.2);
  S.close = false; C.vmOn = false;
  if (S.finC && G.oeuf) { const F = S.finC, O2 = G.oeuf; F.t += dt; const a = F.a + F.t * .22, L = 3.4, d = [Math.sin(a), .42, Math.cos(a)], o = [O2.x, .7, O2.z], n = Math.hypot(...d), u = d.map(v => v / n), h = Math.max(.7, Math.min(L, ray(o, u, L + .2).t - .2)); cam.position.set(o[0] + u[0] * h, Math.max(.3, o[1] + u[1] * h), o[2] + u[2] * h); if (S.shake > 0) cam.position.y += (Math.random() - .5) * S.shake * .1; cam.fov = 55; cam.updateProjectionMatrix(); cam.lookAt(O2.x, .5, O2.z); C.fp = 0; return; }
  let e = m, dist = 2.05, sh = .42, up = .78;
  if (!m || m.dead) { if (S.spec?.dead) S.spec = null; e = S.spec || m || joueuses()[0]; dist = 3; sh = 0; up = .8; }
  if (!e) { cam.position.set(0, 6, 14); cam.lookAt(0, 1, 0); return; }
  if (e === m && m.bino) { cam.position.set(e.x + Math.sin(C.yaw) * .2, e.y + .74, e.z + Math.cos(C.yaw) * .2); cam.fov += (62 / C.zoom - cam.fov) * k; cam.updateProjectionMatrix(); const d = fwd(); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); if (!m.dead) m.yaw += ang(m.yaw, C.yaw) * k; return; }
  if (e === m && scoped(m)) {
    C.rc = ((C.rc || 0) + (C.kick || 0) * 1.1) * Math.exp(-dt * 3.6); C.kick = 0; C.ry = (C.ry || 0) + (C.rc - (C.ry || 0)) * Math.min(1, dt * 34); // le recul lève la lunette, puis elle revient
    const t = S.clock, v = Math.hypot(m.vx, m.vz), A = !m.ground ? .012 : m.anim === 3 && v < .2 ? .0007 : .0026 + v * .0035, q = Math.min(1, dt * 5); C.sa = (C.sa || 0) + (A - (C.sa || 0)) * q; C.wx = (Math.sin(t * .93) + .5 * Math.sin(t * 2.17 + 1)) * C.sa; C.wy = (Math.sin(t * 1.31 + 2) * .8 + .4 * Math.sin(t * 2.9)) * C.sa + C.ry;
    const d = fwd(), o = eye(m); cam.position.set(o[0] + d[0] * .05, o[1], o[2] + d[2] * .05); if (S.shake > 0) cam.position.y += (Math.random() - .5) * S.shake * .04; cam.fov += (62 / (C.sz = C.sz || 4) - cam.fov) * (1 - Math.exp(-dt * 22)); cam.updateProjectionMatrix(); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]);
    const p = [cam.position.x, cam.position.y, cam.position.z]; S.range = rayE(p, d, ray(p, d, 120).t, m); return;
  }
  C.wx = C.wy = C.sa = C.rc = C.ry = 0; if (e === m && m.armed) { dist = K.aim ? 1.2 : 1.75; sh = .46; fov = K.aim ? 48 : 66; }
  if (e.anim === 3) up -= .14;
  C.kick = (C.kick || 0) * Math.exp(-dt * 9); if (C.kick > .0005 && e === m) C.pitch = Math.min(1.2, C.pitch + C.kick * dt * 9);
  C.d += (dist - C.d) * k; C.sx = (C.sx || 0) + (sh * C.sh - (C.sx || 0)) * k; C.py = !(Math.abs(C.py - e.y) < 2) ? e.y : C.py + (e.y - C.py) * (1 - Math.exp(-dt * 18));
  const d = fwd(), p = [e.x, C.py + up, e.z], rt = [-Math.cos(C.yaw), 0, Math.sin(C.yaw)], tgt = [p[0] + rt[0] * C.sx - d[0] * C.d, p[1] - d[1] * C.d, p[2] + rt[2] * C.sx - d[2] * C.d], v = dirTo(p, tgt), L = Math.hypot(tgt[0] - p[0], tgt[1] - p[1], tgt[2] - p[2]), h = Math.max(.25, Math.min(L, ray(p, v, L + .2).t - .16));
  S.close = h < .8; cam.position.set(p[0] + v[0] * h, Math.max(.1, p[1] + v[1] * h), p[2] + v[2] * h); if (S.shake > 0) { cam.position.x += (Math.random() - .5) * S.shake * .12; cam.position.y += (Math.random() - .5) * S.shake * .12; }
  C.fov = (C.fov || 62) + (fov - (C.fov || 62)) * k; cam.fov = C.fov; cam.updateProjectionMatrix(); cam.lookAt(cam.position.x + d[0], cam.position.y + d[1], cam.position.z + d[2]); premiere(m, e, dt);
}

/* ---------- Enregistrement et ralenti du dernier K.O. ---------- */
/* Les autres joueurs doivent savoir qui reprend son déguisement plus vite. */
const tellPow = () => Net.all({ k: 'pw', l: G.ents.filter(e => e.pow && e.agent).map(e => [e.id, Object.keys(e.pow)]) });
const pack = () => { const o = []; for (const e of G.ents) { o.push(Math.round(e.x * 60), Math.round(e.y * 60), Math.round(e.z * 60), Math.round(((e.yaw % 6.28318) + 6.28318) % 6.28318 * 60), e.anim | (e.ground ? 8 : 0) | (e.flap ? 16 : 0) | (e.dead ? 32 : 0) | (e.armed ? 64 : 0) | (e.rev > 0 ? 128 : 0) | (e.bino ? 256 : 0) | (e.lun ? 512 : 0)); if (e.agent) o.push(e.weap, Math.round((e.pitch || 0) * 50)); } return o; };
function unpack(w, fn) { let i = 0; for (const e of G.ents) { const p = [w[i] / 60, w[i + 1] / 60, w[i + 2] / 60, w[i + 3] / 60, w[i + 4]]; i += 5; let wp = 0, pt = 0; if (e.agent) { wp = w[i]; pt = w[i + 1] / 50; i += 2; } if (p.every(Number.isFinite)) fn(e, p, wp, pt); } }
const flags = (e, f) => { e.anim = f & 7; e.ground = !!(f & 8); e.flap = !!(f & 16); e.armed = !!(f & 64); if (f & 128) e.rev = Math.max(e.rev, .3); e.bino = !!(f & 256); e.lun = !!(f & 512); };
/* ---------- Un pas de simulation ---------- */
function sim(dt) {
  S.clock += dt; const host = isHost(); for (const j of jobs) if ((j.t -= dt) <= 0) { j.done = 1; if (j.w === W) j.f(); } if (jobs.length) jobs = jobs.filter(j => !j.done); G.panicSee = Math.max(0, (G.panicSee || 0) - dt);
  for (const e of G.ents) if (e.agent) e.rev = 9; if (G.siege) corps(dt, e => phys.unrag(e));
  if (host) {
    if (G.mode !== 'menu') {
      G.left -= dt; if (G.phase === 'ready') { const s = Math.ceil(G.left); if (s !== S.cd && s > 0 && s < 4) Snd.beep(); S.cd = s; if (G.left <= 0) { G.phase = 'play'; G.left = G.len; ev('go', []); } } 
    }
    hostTick(dt); lerpNet(dt, e => e.ctrl === 'net'); if (G.phase === 'play' && (S.rowT = (S.rowT || 0) - dt) <= 0) { S.rowT = 4; rows(); }
  } else { G.left = Math.max(0, G.left - dt); lerpNet(dt, e => e !== G.me || e.dead); for (const e of G.ents) if (e.dead && e.resp > 0) e.resp -= dt; if (G.calme > 0) G.calme = Math.max(.01, G.calme - dt); }
  if (W.pieges.length || W.prog) { const c = G.phase === 'play' ? G.len - G.left : 0; if (G.phase === 'ready') W.tp = 0; else if (G.phase !== 'play') W.tp += dt; else { const e = c - (W.tp += dt); W.tp += Math.abs(e) > .7 ? e : e * Math.min(1, dt * 2); } } // l'horloge des pièges suit celle de la manche, sans à-coups
  if (W.lave || W.prog) dalles(G.phase === 'play' ? G.len - G.left : 0);
  projTick(dt); dropTick(dt); for (const d of G.drops) if (d.on) dropM.get(d.id)?.position.set(d.x, d.y + .05, d.z); if (G.me) mine(G.me, dt);
}
/* Le sol est de la lave : à tour de rôle, un groupe de dalles tremble puis s'enfonce. Le temps de la manche décide de tout, donc c'est pareil chez tous les joueurs. */
function dalles(t) {
  if (W.prog) { // des couleurs annoncées à l'avance : elles tremblent, tombent, puis reviennent
    const q = W.prog, c = Math.floor(t / q.P), u = t - c * q.P, s = u < q.calme ? 0 : u < q.calme + q.alerte ? 1 : 2, k = c * 3 + s; W.prU = u - (s ? q.calme : 0) - (s > 1 ? q.alerte : 0); W.prS = s; if (k === W.prK) return; W.prK = k; const l = W.prL = q.ordre(c, t, S.r?.seed || 0); W.et.fill(0); if (s) for (const g of l) W.et[g] = s;
    if (S.run && s === 1) { msg(q.titre(l), q.sous, q.alerte, l.length === 1 ? q.teintes?.[l[0] - 1] : ''); for (let i = 0; i < Math.floor(q.alerte); i++) Snd.tone('square', 620 + i * 90, 620 + i * 90, .09, .05, i); } else if (S.run && s === 2) { Snd.tone('sawtooth', 420, 90, .5, .06); Snd.ui('col', .3, 1.1); S.shake = Math.max(S.shake || 0, .25); } return;
  }
  const P = 34, c = Math.floor(t / P), g = c % 2 + 1, u = t - c * P, s = u < P - 13 ? 0 : u < P - 7.5 ? 1 : 2, o = W.et[g]; W.et[1] = W.et[2] = 0; W.et[g] = s; W.lave.t = u - (P - 7.5); W.lave.g = g; W.lave.s = s;
  if (s === 1 && o !== 1 && S.run) { msg(W.map.alerte[0], W.map.alerte[1], 3.4); for (let i = 0; i < 3; i++) Snd.tone('sawtooth', 330, 220, .32, .05, i * .45); Snd.ui('cr', .5, .7); S.shake = Math.max(S.shake || 0, .3); } else if (s === 2 && o === 1 && S.run) { Snd.ui('col', .45, .8); S.shake = Math.max(S.shake || 0, .35); } else if (s === 0 && o === 2 && S.run) Snd.ui('cr', .3, 1.2);
}
E.go = () => { spend(); if (G.mode === 'host') tellPow(); G.phase = 'play'; G.left = G.len; Snd.beep(1); if (isHost()) repos(); };
let ambT = 9, musT = 0; const stp = new Map();
/* La musique suit la partie : elle se tend quand ça tire, à la fin du temps ou quand il ne reste que trois agents. */
function score(dt) {
  if ((musT -= dt) > 0) return; musT = .25; const on = S.run && !(G.mode === 'menu'); Snd.music(on && S.r ? W.map.id : -1); if (!on) return;
  const k = G.phase !== 'play' || G.calme > 0 ? 0 : 1; Snd.mood(k, !!S.paused);
}
function ambience(dt) {
  const p = cam.position; if ((ambT -= dt) <= 0) { ambT = 14 + Math.random() * 26; const a = Math.random() * 6.28, d = 34 + Math.random() * 20, r = Math.random(); if (W.map.bruit) W.map.bruit(Snd, p, r, a); else if (W.map.dedans) { if (W.map.id === 8) { for (let i = 0; i < 1 + r * 3; i++) Snd.tone('square', 1150, 1150, .07, .012, i * .55); } else if (W.map.id === 7) { for (let i = 0; i < 4; i++) Snd.tone('triangle', i % 2 ? 880 : 1108, i % 2 ? 880 : 1108, .22, .014, i * .24 + (i > 1 ? .5 : 0)); } else Snd.at(r < .5 ? 'co' : 'ck', p.x + Math.sin(a) * d, 1, p.z + Math.cos(a) * d, { g: .5, ref: 7 }); } else if (!(G.panicSee > 0) && !(G.siege && !(G.calme > 0))) Snd.at(r < .3 ? 'cow' : r < .55 ? 'sheep' : r < .75 ? 'co' : 'ck', p.x + Math.sin(a) * d, 1, p.z + Math.cos(a) * d, { g: r < .75 ? 1.1 : .6, ref: 7, wall: false }); }
  if (W.lave && !W.lave.doux) for (let i = 0; i < 3; i++) if (Math.random() < dt * 26) { const a = Math.random() * 6.283, d = 2 + Math.random() * 17, x = p.x + Math.sin(a) * d, z = p.z + Math.cos(a) * d; if (!W.sol(x, z, .1)) fx.fi.put({ x, y: W.lave.y + .05, z, vx: (Math.random() - .5) * .7, vy: .7 + Math.random() * 1.5, vz: (Math.random() - .5) * .7, life: 1.4 + Math.random() * 2.2, s0: .035 + Math.random() * .03, s1: .008, c: [7, 2.6, .5], c2: [2.4, .4, .03], cell: 2, drag: .25, fin: .1 }); }
  for (const f of W.feux) { const d = Math.hypot(f[0] - p.x, f[2] - p.z); if (d < 15 && Math.random() < dt * 15 * f[3]) fx.fi.put({ x: f[0] + (Math.random() - .5) * .04 * f[3], y: f[1] + .02, z: f[2] + (Math.random() - .5) * .04 * f[3], vy: .42 + Math.random() * .25, life: .32 + Math.random() * .2, s0: .055 * f[3], s1: .02 * f[3], c: [3.4, 1.5, .34], c2: [1.4, .22, .02], cell: 2, drag: .6, fin: .06 }); }
  if (W.map.nage) { for (const e of G.ents) if (!e.dead && Math.abs(e.x - p.x) < 13 && Math.abs(e.z - p.z) < 13 && Math.random() < dt * (e.ground ? .22 : 3)) fx.bulles(e.x + Math.sin(e.yaw) * .2, e.y + .68, e.z + Math.cos(e.yaw) * .2, 1 + Math.random() * 3 | 0); for (const v of W.vents) if (Math.random() < dt * 7) fx.bulles(v[0], v[1] || .1, v[2], 1, .02, .2); }
  for (const e of G.ents) { if (e.dead || !e.ground) continue; const v = Math.hypot(e.vx, e.vz), near2 = e === G.me || (Math.abs(e.x - p.x) < 5 && Math.abs(e.z - p.z) < 5); if (v < .3 || !near2) continue; const t = (stp.get(e.id) || 0) + v * dt; if (t < (v > 2 ? .62 : .3)) { stp.set(e.id, t); continue; } stp.set(e.id, 0); const n = W.map.snow && e.y < .1 ? 'sn' : e.y > .25 || W.map.dedans ? 'sw' : 'sg', g = (e === G.me ? .1 : .08) * (v > 2 ? 1.8 : 1); Snd.at(n, e.x, e.y, e.z, { g, ref: 1.4, roll: 1.4, rate: 1.25, wall: false }); }
}
function lerpNet(dt, sel) { const k = 1 - Math.exp(-dt * 13); for (const e of G.ents) { const n = e.nt; if (!n || !sel(e)) continue; const ox = e.x, oz = e.z; if (Math.hypot(n[0] - e.x, n[2] - e.z) > 5) { e.x = n[0]; e.y = n[1]; e.z = n[2]; } e.x += (n[0] - e.x) * k; e.y += (n[1] - e.y) * k; e.z += (n[2] - e.z) * k; e.yaw += ang(e.yaw, n[3]) * k; const q = Math.min(1, dt * 12); e.vx += ((e.x - ox) / dt - e.vx) * q; e.vz += ((e.z - oz) / dt - e.vz) * q; } }
/* Fin de partie : le bilan. */
function finish() { rows(); ev('fin', [S.rows, S.gagne ? 1 : 0, G.vague]); }
E.fin = a => {
  S.rows = a[0]; S.fin = true; S.paused = true; for (const k in K) K[k] = false; S.tab = false; const me = G.me?.id, h = isHost(), v = a[2], l = [...S.rows].sort((x, y) => y[2] - x[2] || y[1] - x[1]);
  text('fh', a[1] ? 'L\'œuf est sauvé !' : 'L\'œuf est cassé'); text('fp', (a[1] ? 'Les ' + v + ' vagues sont repoussées.' : v > 1 ? 'Tu as repoussé ' + (v - 1) + (v > 2 ? ' vagues' : ' vague') + ' et cédé à la vague ' + v + '.' : 'Tu as cédé dès la première vague.') + ' Record : ' + (O.rec | 0) + (O.rec > 1 ? ' vagues.' : ' vague.') + (h ? '' : ' L\'hôte peut relancer une partie.'));
  const b = $('fl'); b.textContent = ''; l.forEach((r, i) => { const t = el('li', r[5] === me ? 'me' : ''), d = el('span', '', r[0]); d.append(el('small', '', r[3] + ' en pleine tête' + (r[4] ? ', ' + r[4] + ' fois K.O.' : ''))); t.append(el('b', '', i + 1), d, el('b', '', r[2] + ' K.O.')); b.append(t); });
  text('fb', S.gain > 0 ? 'Tu gagnes ' + pts(S.gain) + '. Tu en as maintenant ' + fmt(O.pts) + ' à dépenser dans la boutique.' : 'Tu as ' + pts(O.pts) + ' à dépenser dans la boutique.'); show('frj', h); show('fch', h); if (document.pointerLockElement) document.exitPointerLock(); save(); menu('fin');
};
$('frj').onclick = () => { Snd.click(); startRound(S.cfg); menu(null); lock(); };
$('fch').onclick = () => { Snd.click(); if (G.mode === 'host') { S.next = 'host'; text('sh', 'Partie entre amis'); } else { leave(); S.next = 'solo'; text('sh', 'Nouvelle partie'); } setupMenu(); menu('setup'); };
/* De la partie vers le menu principal, on demande d'abord. Échap veut dire « je reste ». */
const chez = () => { leave(); menu('home'); };
function sur(titre, texte, oui) { Snd.click(); if (S.view !== 'sur') S.sur = { de: S.view, oui }; text('qh', titre); text('qp', texte); menu('sur'); }
$('qn').onclick = () => { Snd.click(); menu(S.sur?.de || (S.run ? 'pause' : 'home')); }; $('qy').onclick = () => { Snd.click(); const f = S.sur?.oui; S.sur = null; f?.(); };
const amis = () => Net.role === 'host' && S.lobby.length > 1 ? ' C\'est toi l\'hôte : la partie s\'arrête aussi pour tes amis.' : Net.role === 'guest' ? ' Tes amis continuent sans toi.' : '';
$('fq').onclick = () => sur('Quitter la partie ?', 'Tu reviens au menu principal. Tes points sont gardés.' + amis(), chez);
function nextRound() { if (isHost() && !S.fin) finish(); }

/* ---------- Mode en ligne ---------- */
function netTick(dt) {
  if (G.mode === 'host' && (S.snapT -= dt) <= 0) { S.snapT = .05; if (Net.conns.size) { let c = ''; for (let i = 0; i < G.corn.length; i += 5) { let v = 0; for (let j = 0; j < 5; j++) if (G.corn[i + j]?.on) v |= 1 << j; c += v.toString(32); } const f = G.farmer; Net.all({ k: 's', w: pack(), h: G.ents.slice(0, NAG).map(e => Math.round(e.hp)), a: G.ents.slice(0, NAG).map(e => Math.ceil(e.arm || 0)), l: Math.round(G.left * 10) / 10, p: G.phase, c, f: [Math.round(f.x * 60), Math.round(f.z * 60), Math.round(f.yaw * 50), f.s], sg: [G.ents.slice(0, NAG).map(e => Math.round(e.or || 0)), Math.ceil(G.oeuf?.hp || 0), Math.round(G.calme * 10) / 10, G.vivantes | 0, G.file.length, G.ents.filter(e => e.mt === 5 && !e.dead && !e.off).map(e => [e.id, Math.round(e.hp)])] }); } }
  if (G.mode === 'client' && G.me && (S.pT -= dt) <= 0) { S.pT = .05; const m = G.me; if (!m.dead && !S.rep) Net.send({ k: 'p', d: [m.x, m.y, m.z, m.yaw, m.pitch, m.weap].map(v => Math.round(v * 100) / 100).concat(m.anim | (m.ground ? 8 : 0) | (m.flap ? 16 : 0) | (m.armed ? 64 : 0) | (m.rev > 0 ? 128 : 0) | (m.bino ? 256 : 0) | (m.lun ? 512 : 0)) }); }
}
const clean = (s, n = 14) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e]/g, '').trim().slice(0, n);
Net.on.msg = (from, m) => { try { G.mode === 'client' || Net.role === 'guest' ? fromHost(m) : fromGuest(from, m); } catch (e) { console.warn(e); } };
function fromGuest(id, m) {
  const p = S.lobby.find(p => p.key === id);
  if (m.k === 'hi') { if (p) return; if (m.v !== VERSION) return Net.to(id, { k: 'ver', v: VERSION }); if (S.lobby.length >= NAG) return Net.to(id, { k: 'full' }); const q = { key: id, name: clean(m.n) || 'Agent ' + (S.lobby.length + 1), fit: cleanFit(m.f) }; S.lobby.push(q); lobby(); note(q.name + ' a rejoint le salon'); if (G.mode === 'host' && S.run) seat(q); return; }
  if (!p) return; const e = G.mode === 'host' ? G.ents.find(e => e.key === id) : null;
  if (m.k === 'fit') { p.fit = cleanFit(m.f); return; } if (m.k === 'pow') { const e = G.mode === 'host' && G.ents.find(e => e.key === id); if (e && !e.dead && !e.pow && G.phase !== 'end') { doper(e, cleanPow(m.p)); if (e.pow.tire) e.or += 250; if (G.phase === 'play') tellPow(); } return; } if (m.k === 'c') return hear(p.name, String(m.m).slice(0, 120));
  if (!e) return;
  if (m.k === 'p' && Array.isArray(m.d) && m.d.length === 7 && m.d.every(Number.isFinite) && !e.dead) { const d = m.d; e.nt = [clamp(d[0], -W.bx - 1, W.bx + 1), clamp(d[1], -20, 20), clamp(d[2], -W.bz - 1, W.bz + 1), d[3]]; e.pitch = clamp(d[4], -1.5, 1.5); e.weap = clamp(d[5] | 0, 1, 10); flags(e, d[6]); }
  if (m.k === 'a' && ['achat', 'amel', 'vague', 'frappe', 'bombe'].includes(m.t) && Array.isArray(m.a) && m.a.length < 6 && m.a.every((v, i) => Number.isFinite(v) || (!i && typeof v === 'string' && Object.hasOwn(ART, v)))) { hostAct(e, m.t, m.a); return; }
  if (m.k === 'a' && Array.isArray(m.a) && ['shot', 'melee', 'proj', 'eat', 'crate', 'pick', 'coo', 'chute', 'lave', 'choc'].includes(m.t)) { if (m.t === 'shot' && (!Array.isArray(m.a[1]) || m.a[1].length > 12 || !m.a[1].every(q => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite)) || !Array.isArray(m.a[2]) || !Array.isArray(m.a[3]))) return; if (m.t === 'proj' && !(m.a.length === 7 && m.a.every(Number.isFinite) && WP[m.a[0]]?.proj)) return; hostAct(e, m.t, m.a); }
}
function seat(p) { // un ami arrive en cours de partie : il prend une place libre
  const e = G.ents.find(e => e.agent && e.off && !e.human); if (!e || G.phase === 'end') { Net.to(p.key, startMsg(-1)); return; } const O2 = G.oeuf;
  Object.assign(e, { off: false, dead: false, ctrl: 'net', nt: null, key: p.key, human: true, name: p.name, b0: [0, 0, 0, 0], pts: 0, kills: 0, heads: 0, inno: 0, hp: 100, pow: null, armed: false, wx: 0, wz: 0, x: O2.x + 1.8, z: O2.z, y: 0, anim: 0, or: 150 + G.vague * 130, fit: p.fit || null }); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, d = 1.4 + i * .06, x = O2.x + Math.sin(a) * d, z = O2.z + Math.cos(a) * d; if (W.free(x, z, .25)) { e.x = x; e.z = z; break; } } S.r.names[e.id] = p.name; S.r.pris[e.id] = 1; if (S.r.fit) S.r.fit[e.id] = e.fit; Net.to(p.key, startMsg(e.id)); Net.all({ k: 'nm', i: e.id, n: p.name, f: e.fit, x: e.x, z: e.z }); rows();
}
Net.on.leave = id => { const i = S.lobby.findIndex(p => p.key === id); if (i < 0) return; const p = S.lobby.splice(i, 1)[0]; lobby(); note(p.name + ' est parti'); const e = G.ents.find(e => e.key === id); if (e && G.mode === 'host') { e.key = 'x' + e.id; e.human = false; e.pow = null; e.ctrl = 'vide'; e.nt = null; e.off = e.dead = true; e.anim = 6; S.r.pris[e.id] = 0; Net.all({ k: 'parti', i: e.id }); rows(); } };
function fromHost(m) {
  if (m.k === 'lobby') { S.lobby = m.l.map(n => ({ name: clean(n, 18) })); lobby(true); } else if (m.k === 'full') { leave(); menu('online'); err('Ce salon est complet.'); } else if (m.k === 'ver') { leave(); menu('online'); err('Tu as la version ' + VERSION + ' et l\'hôte la version ' + clean(m.v, 8) + '. Fermez et relancez le jeu tous les deux : il se met à jour tout seul.'); } else if (m.k === 'c') hear(clean(m.n, 18), String(m.m).slice(0, 120)); else if (m.k === 'note') note(String(m.m).slice(0, 60), true);
  else if (m.k === 'nm') { const e = G.ents[m.i]; if (e) { e.name = clean(m.n, 18); if (m.f) e.fit = cleanFit(m.f); if (e !== G.me && e.off && Number.isFinite(m.x + m.z)) Object.assign(e, { off: false, dead: false, human: true, anim: 0, x: m.x, z: m.z, y: 0, hp: 100 }); } }
  else if (m.k === 'parti') { const e = G.ents[m.i]; if (e?.agent) { e.off = e.dead = true; e.anim = 6; e.human = false; } }
  else if (m.k === 'pw') { for (const [i, p] of m.l) { const e = G.ents[i]; if (e && e !== G.me) e.pow = cleanPow(p); } }
  else if (m.k === 'start') {
    const fresh = G.mode !== 'client' || m.r.n === 1; G.mode = 'client'; const r = m.r; r.map = clamp(r.map | 0, 0, MAPS.length - 1); r.nb = clamp(r.nb | 0, 0, 90); r.siege = 1; r.pris = Array.isArray(r.pris) ? r.pris : []; r.names = r.names.map(n => clean(n, 18)); r.tot = clamp(r.tot | 0, 0, 99); S.r = r; S.repDone = false; S.endT = 0; S.first = 0; begin(r); m.dead.forEach(([i, a]) => { const p = W.props[i]; if (!p) return; p.dead = true; if (p.mode === 'burn') { p.parts.forEach(q => W.char(q)); return; } p.cols.forEach(c => c.off = true); phys.drop(p.cols); p.parts.forEach(q => { q.alive = false; W.hide(q); }); if (p.mode === 'tree') { falls.push({ p, a: a & 3, t: 1.5, v: 0, done: 1, sh: .001 }); phys.fix(layTree(p, a & 3)); } }); (m.brk || []).forEach(i => { const p = W.parts[i]; if (p) { p.alive = false; W.hide(p); phys.drop(p.cols); } }); (m.xc || []).forEach(c => { G.extra.push(c); G.corn.push({ x: c[0], z: c[1], on: true }); }); E.sem(m.sem || []); { const q = m.sg; G.ents.forEach((e, i) => { if (!e.agent) return; const h = q.h[i]; e.human = !h[0]; Object.assign(e, { or: h[1], has: [...h[2]], ach: { ...h[3] }, deg: h[4], air: h[5], nuke: h[6] }); for (let w = 2; w < 11; w++) if (e.has[w]) e.mag[w] = WP[w].mag || 0; }); G.vague = q.v; G.calme = q.c; G.entrees = q.en; G.oeuf.hp = q.o; fele(); for (const a of q.d) E.pose([a[0], a[1], a[2], a[3], a[4], a[5], a[6], a[7]]); for (const a of q.m) E.poule(a); }
    G.phase = m.ph; G.left = m.left; G.me = G.ents[m.you] || null; if (G.me) { G.me.ctrl = 'me'; S.sync = m.ph !== 'ready'; aimMe(); purse(fresh ? 0 : S.rows[m.you]?.[1] || 0); equip(); } else { msg('Le salon est complet', 'Tu observes. Tu joueras à la prochaine partie.', 6); } menu(null); lock();
  } else if (m.k === 'e' && G.mode === 'client') hooks.onEv(m.t, m.a, 0);
  else if (m.k === 's' && G.mode === 'client' && S.run) {
    if (Array.isArray(m.sg)) { const q = m.sg; q[0].forEach((v, i) => { const e = G.ents[i]; if (e) e.or = v; }); if (G.oeuf && Math.abs(G.oeuf.hp - q[1]) > 1) { G.oeuf.hp = q[1]; fele(); } G.calme = q[2]; G.vivantes = q[3]; G.file.length = q[4]; for (const [i, h] of q[5]) if (G.ents[i]) G.ents[i].hp = h; } if (G.phase !== 'end' || m.p !== 'play') G.phase = m.p; if (Math.abs(G.left - m.l) > .4) G.left = m.l;
    unpack(m.w, (e, p, wp, pt) => { const dead = !!(p[4] & 32); if (e === G.me) { if (S.sync) { S.sync = false; e.x = p[0]; e.y = p[1]; e.z = p[2]; } if (dead && !e.dead) { e.dead = true; e.anim = 6; } if (!e.dead) return; } e.nt = p; if (!e.dead || !dead) { if (dead) { e.dead = true; e.anim = 6; } else { e.dead = false; flags(e, p[4]); } } if (wp) { e.weap = wp; e.pitch = pt; } });
    m.h.forEach((h, i) => { const e = G.ents[i]; if (e) { e.hp = h; e.arm = +m.a?.[i] || 0; } }); let n = 0; for (const ch of m.c) { const v = parseInt(ch, 32); for (let j = 0; j < 5; j++) { const c = G.corn[n++]; if (c) c.on = !!(v & (1 << j)); } } const f = G.farmer; f.x = m.f[0] / 60; f.z = m.f[1] / 60; f.yaw = m.f[2] / 50; f.s = m.f[3]; f.col.x0 = f.x - .24; f.col.x1 = f.x + .24; f.col.z0 = f.z - .24; f.col.z1 = f.z + .24;
  }
}
Net.on.state = (s, t) => {
  if (s === 'wait') { menu('lobby'); text('lh', Net.role === 'host' ? 'Création du salon' : 'Connexion au salon'); text('code', Net.role === 'host' ? '' : Net.code); text('lp', 'Un instant'); $('list').textContent = ''; show('lgo', false); }
  if (s === 'open') { if (Net.role === 'host') { S.lobby = [{ key: 'me', name: nick() }]; lobby(); } else { Net.send({ k: 'hi', n: nick(), f: O.fit, v: VERSION }); text('lp', 'Connecté. En attente de l\'hôte.'); } }
  if (s === 'error') { leave(); menu('online'); err(t); } if (s === 'lost') { leave(); menu('online'); err('L\'hôte a quitté la partie.'); }
};
function lobby(guest) { text('lh', 'Salon'); text('code', Net.code); text('lp', guest ? 'La partie commence dès que l\'hôte la lance.' : 'Donne ce code à tes amis : ils ouvrent Œufs contre tous, puis « Jouer entre amis ». Vous défendez le même œuf, jusqu\'à 8.'); const l = $('list'); l.textContent = ''; S.lobby.forEach((p, i) => l.append(el('li', '', p.name + (i ? '' : ', hôte')))); show('lgo', !guest); if (!guest && Net.role === 'host') Net.all({ k: 'lobby', l: S.lobby.map(p => p.name) }); if (S.run) { text('pc', 'Code du salon : ' + Net.code); show('pc', true); } }
function leave() { Net.close(); S.lobby = []; stop(); }
const err = t => text('err', t);
function say(v) { if (G.mode === 'client') Net.send({ k: 'c', m: v }); else hear(nick(), v); }
function hear(n, m) { if (G.mode === 'host' || Net.role === 'host') Net.all({ k: 'c', n, m }); line(n + ' : ' + m); }
function note(t, r) { if (Net.role === 'host' && !r) Net.all({ k: 'note', m: t }); line(t); }
function line(t) { const d = el('div', '', t.slice(0, 160)); $('cl').append(d); while ($('cl').children.length > 6) $('cl').firstChild.remove(); setTimeout(() => d.remove(), 12000); }
function openChat() { S.chatOn = true; for (const k in K) K[k] = false; show('ci', true); $('ci').value = ''; $('ci').focus(); }
function closeChat() { S.chatOn = false; show('ci', false); $('ci').blur(); if (!document.pointerLockElement && !S.free) lock(); }

/* ---------- Interface en jeu ---------- */
const slots = []; for (const w of ORD) { const d = el('div', 'no'); d.append(el('small', '', kn('w' + w)), ico(w)); $('slots').append(d); slots.push(d); }
const labs = Array.from({ length: 22 }, () => { const d = el('div'); d.hidden = true; $('lab').append(d); return d; }), pv = new THREE.Vector3();
function hud(dt) {
  const m = G.me, live = m && !m.dead && G.phase !== 'end', O2 = G.oeuf; S.msgT -= dt; $('msg').style.opacity = clamp(S.msgT * 2, 0, 1); tipT -= dt; S.keysT -= dt; if (S.keysT < 0 && $('keys').style.opacity !== '0') $('keys').style.opacity = 0;
  const calme = G.calme > 0, t = Math.max(0, Math.ceil(calme ? G.calme : 0)), reste = isHost() ? (G.vivantes | 0) + G.file.length : (G.vivantes | 0) + G.file.length; text('time', G.phase === 'ready' ? 'Prête ?' : G.phase === 'end' ? 'Fin' : calme ? '0:' + String(t).padStart(2, '0') : 'Vague ' + G.vague); text('rd', G.phase !== 'play' ? '' : calme ? kn('vag') + ' : lancer la vague ' + (G.vague + 1) + (G.but ? ' sur ' + G.but : '') : (reste > 1 ? reste + ' poules' : reste === 1 ? 'Plus qu\'une poule' : '') + (G.but ? ', vague ' + G.vague + ' sur ' + G.but : ''));
  { const k = calme || !S.tot ? 0 : clamp(reste / S.tot, 0, 1); show('avc', !calme && G.phase === 'play'); $('avb').style.width = k * 100 + '%'; } { const b = G.ents.filter(e => e.mt === 5 && e.mon && !e.dead && !e.off); show('boss', b.length > 0); if (b.length) { const h = b.reduce((a, e) => a + e.hp, 0), M2 = b.reduce((a, e) => a + e.hpM, 0); $('bossb').style.width = clamp(h / M2 * 100, 0, 100) + '%'; text('bossn', b.length > 1 ? b.length + ' colosses' : 'Colosse'); } }
  if (O2) { const k = O2.hp / O2.max; $('oeb').style.width = k * 100 + '%'; $('oeb').style.background = k < .3 ? 'var(--rouge)' : k < .6 ? '#e88a2c' : ''; text('oen', String(Math.ceil(O2.hp))); $('oe').classList.toggle('mal', S.oeT > 0); } radar(dt);
  show('bar', !!live); show('pow', !!live); const sc = !!(live && scoped(m)); show('scope', sc); show('cross', !!(live && m.armed && !sc && !S.pose)); if (sc) { text('sz', 'x' + (C.sz || 4).toFixed(1)); text('sd', S.range < 119 ? Math.round(S.range) + ' m' : '---'); if (!S.scT) { S.scT = 1; tip('Molette : régler le zoom. ' + kn('duck') + ' : stabiliser la visée.', 5); } } show('dot', !!(live && !m.armed && !m.bino)); show('bino', !!(live && m.bino)); show('tab', S.tab);
  S.hitT -= dt; $('hitm').style.opacity = S.hitT > 0 ? 1 : 0; S.dmg = Math.max(0, S.dmg - dt * 1.8); $('dmg').style.opacity = live ? Math.max(S.dmg * .8, m.hp < 35 ? .35 : 0) : 0;
  if (m) { const v = Math.round(m.or || 0); if (S.orV === undefined || Math.abs(v - S.orV) > 900 || v < S.orV) S.orV = v; else if (v > S.orV) S.orV = Math.min(v, S.orV + Math.max(1, Math.ceil((v - S.orV) * dt * 9))); text('or', fmt(S.orV)); show('gair', m.air > 0); show('gnuk', m.nuke > 0); if (m.air > 0) text('nair', kn('air') + ' : ' + m.air); if (m.nuke > 0) text('nnuk', kn('nuke') + ' : ' + m.nuke); }
  if (live) {
    if (m.bino) text('bz', 'x' + C.zoom.toFixed(1)); text('hp', String(Math.max(0, Math.round(m.hp)))); $('hb').style.width = clamp(m.hp / vieMax(m) * 100, 0, 100) + '%'; $('hb').style.background = m.hp < 35 ? 'var(--rouge)' : ''; $('sbn').style.width = m.st * 100 + '%'; show('kv', m.arm > 0); if (m.arm > 0) $('kvb').style.width = m.arm * 2 + '%'; text('st', m.st < .06 ? 'À bout de souffle' : 'Santé'); drawPow(m);
    slots.forEach((d, i) => { const w = ORD[i], c = (m.weap === w ? 'on' : '') + (m.has[w] ? '' : ' no'); if (d.className !== c) d.className = c; });
    const q = WP[m.weap]; text('wn', q.n); const a = $('am'), mg = Math.ceil(m.mag[m.weap]), s = q.mag ? mg + '|' + q.mag : '-'; if (a._t !== s) { a._t = s; a.textContent = q.mag ? mg : ''; if (q.mag) a.append(el('small', '', ' / ' + q.mag)); a.style.color = q.mag && !m.mag[m.weap] ? '#ff8b6e' : ''; } text('gr', m.rel > 0 ? 'Recharge…' : q.melee ? 'Corps à corps' : kn('rel') + ' : recharger');
    { const b = $('mun'), t = BALLES.includes(m.weap) ? ['perce', 'feu', 'boumb'].filter(k => m.ach?.[k]).map(k => k + m.ach[k]).join() : ''; if (b._t !== t) { b._t = t; b.textContent = ''; for (const q of t ? t.split(',') : []) { const s = el('span'); s.title = ART[q.slice(0, -1)].n; s.append(icoA(q.slice(0, -1)), q.slice(-1)); b.append(s); } show('mun', !!t); } }
    const d = defBy(m); if (tipT <= 0) { if (S.pose) { text('tip', ART[S.pose].n + ', ' + fmt(prix(m, S.pose)) + ' pièces. ' + kn('fire') + ' : poser, ' + kn('aim') + ' : arrêter'); show('tip', true); } else if (d) { const v = d.t !== 'barr' && d.lv < 3, ab = d.hp < d.max * .97; text('tip', ART[d.t].n + (d.t === 'barr' ? '' : ' niveau ' + d.lv) + ', solide à ' + Math.round(d.hp / d.max * 100) + ' %. ' + (v ? kn('use') + ' : améliorer et réparer (' + fmt(prixNiv(d)) + ')' : ab ? kn('use') + ' : réparer (' + fmt(coutRep(d)) + ')' : '')); show('tip', true); } else show('tip', false); } else show('tip', true);
  } else show('tip', tipT > 0);
  let n = 0; const put = (x, y, z, t, c, o = 1) => { pv.set(x, y, z).project(cam); if (pv.z > 1 || Math.abs(pv.x) > 1.05 || n >= labs.length) return; const l = labs[n++]; if (l.hidden) l.hidden = false; if (l._t !== t) { l._t = t; l.textContent = t; } l.style.color = c || ''; l.style.opacity = o; l.style.transform = `translate(${(pv.x * .5 + .5) * innerWidth}px,${(-pv.y * .5 + .5) * innerHeight}px) translate(-50%,-50%)`; };
  if (O2 && m && !S.finC && Math.hypot(O2.x - m.x, O2.z - m.z) > 7) put(O2.x, 1.75, O2.z, 'Œuf', '#ffd873'); for (const v of S.vols) put(v.x, v.y, v.z, v.n, '#ffd873', Math.min(1, v.t * 2)); for (const e of joueuses()) if (e !== m && !e.dead) put(e.x, e.y + 1.15, e.z, e.name, '#8dffb0'); for (const d of G.defs) if (d.on && d.hp < d.max * .55 && m && Math.hypot(d.x - m.x, d.z - m.z) < 14) put(d.x, 1.35, d.z, Math.round(d.hp / d.max * 100) + ' %', '#ffb199');
  for (; n < labs.length; n++) if (!labs[n].hidden) labs[n].hidden = true;
}
function drawTab() { const b = $('tb'); b.textContent = ''; const me = G.me?.id; text('th', 'Scores, vague ' + G.vague); [...S.rows].sort((a, c) => c[2] - a[2]).forEach(r => { const t = el('tr', (r[5] === me ? 'me ' : '') + (r[6] ? 'ko' : '')); t.append(el('td', '', r[0]), el('td', '', r[2]), el('td', '', r[3]), el('td', '', r[4]), el('td', '', r[1])); b.append(t); }); text('tp', (S.got > 0 ? '+' + pts(S.got) + ' cette partie. ' : '') + 'Ta cagnotte : ' + pts(O.pts) + '.'); }

/* ---------- Menus ---------- */
function menu(v) { if (v === 'home' && G.mode === 'menu' && G.phase === 'menu' && !S.vit) backdrop(); if (['home', 'pause', 'lobby', 'fin'].includes(v)) S.back = v; if (v === 'home') purseText(); if (v !== 'shop') { S.sel = null; S.try = null; } S.view = v; show('menu', !!v); $('panel').dataset.vue = v || ''; document.querySelectorAll('#panel>[data-v]').forEach(d => d.hidden = d.dataset.v !== v); if (v) { const f = document.querySelector(`[data-v="${v}"] .go:not([hidden])`); f?.focus({ preventScroll: true }); $('menu').scrollTop = 0; } show('game', S.run && !v); }
function pause() { if (!S.run || S.paused) return; S.paused = true; for (const k in K) K[k] = false; S.tab = false; show('pc', G.mode !== 'solo'); if (G.mode !== 'solo') text('pc', 'Code du salon : ' + Net.code); menu('pause'); }
function resume() { drop(); S.paused = false; menu(null); lock(); }
function stop() { S.run = false; S.gain = 0; S.paused = false; S.rep = null; S.book = {}; S.round = 0; G.mode = 'menu'; if (document.pointerLockElement) document.exitPointerLock(); backdrop(); }
const pick = (box, list, key, cb) => { const b = $(box); b.textContent = ''; list.forEach(([t, s], i) => { const o = el('button', 'op'); o.type = 'button'; o.append(el('b', '', t)); if (s) o.append(el('br'), s); o.setAttribute('aria-pressed', O[key] === i); o.onclick = () => { O[key] = i; save(); Snd.click(); box === 'omap' ? setupMenu() : pick(box, list, key, cb); cb?.(i); }; b.append(o); }); };
const COURT = ['Cour de ferme', 'Verger', 'Ferme enneigée', 'Far West', 'Fête du village', 'Moulin', 'Grande maison', 'Bureaux', 'Supermarché', 'Océan', 'Base marine', 'Maïs, la nuit', 'Temple', 'Lune', 'Avions', 'Banquise', 'Palais de glace', 'Volcan', 'Chambre géante', 'Forêt', 'Cimetière', 'Manoir', 'Vieille usine', 'Bonbons', 'Dalles', 'Foire', 'Îles volantes', 'Horloge'];
const court = i => COURT[MAPS[i].id] || MAPS[i].name;
function setupMenu() {
  const b = $('omap'); b.textContent = ''; for (const [t, x, y, large] of [['Dehors', 0, 6, 1], ['À l\'intérieur', 6, 9, 1], ['Sous l\'eau', 9, 11], ['Labyrinthes', 11, 13], ['Espace', 13, 14], ['Glace', 15, 17], ['Nuit noire', 19, 23, 1]]) { const l = JOUE.filter(i => MAPS[i].id >= x && MAPS[i].id < y); if (!l.length) continue; const d = el('div', large ? 'gm large' : 'gm'); d.append(el('p', 'lab', t)); for (const i of l) { const o = el('button', 'op'); o.type = 'button'; o.append(el('b', '', court(i))); o.setAttribute('aria-pressed', !O.rm && O.map === i); o.onclick = () => { O.map = i; O.rm = 0; save(); Snd.click(); setupMenu(); backdrop(true); }; d.append(o); } b.append(d); }
  { const o = $('oalea'); o.setAttribute('aria-pressed', !!O.rm); o.onclick = () => { O.rm = O.rm ? 0 : 1; save(); Snd.click(); setupMenu(); }; } text('osub', O.rm ? 'Une carte tirée au hasard à chaque partie' : MAPS[O.map].sub); pick('onr', [['10'], ['20'], ['30'], ['Sans fin']], 'nr'); pick('odiff', NIV.map(d => [d.n]), 'diff'); text('orec', O.rec > 0 ? 'Ton record : ' + O.rec + (O.rec > 1 ? ' vagues repoussées' : ' vague repoussée') : '');
}
document.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { Snd.start(); Snd.click(); menu(b.dataset.go === 'back' ? S.back : b.dataset.go === 'home' && Net.role === 'host' ? 'lobby' : b.dataset.go); });
$('solo').onclick = () => { Snd.start(); S.next = 'solo'; text('sh', 'Nouvelle partie'); setupMenu(); menu('setup'); };
$('online').onclick = () => { Snd.start(); err(''); $('nick').value = O.nick; menu('online'); };
$('start').onclick = () => { Snd.start(); G.mode = S.next; G.diff = O.diff; S.fin = false; startRound({ map: O.map, rm: O.rm, but: BUTS[O.nr], diff: O.diff }); menu(null); lock(); };
$('ares').onclick = () => { Snd.click(); resume(); }; $('alv').onclick = () => { Snd.click(); resume(); act(G.me, 'vague', []); }; $('arme2').onclick = () => { S.paused = false; ouvrir(); };
$('nick').oninput = e => { O.nick = clean(e.target.value); save(); };
$('mk').onclick = () => { if (!O.nick) return err('Choisis d\'abord ton nom.'); err(''); Net.host(); };
$('jn').onclick = () => { if (!O.nick) return err('Choisis d\'abord ton nom.'); const c = $('jc').value.trim(); if (c.length !== 5) return err('Le code fait 5 caractères.'); err(''); Net.join(c); };
$('lgo').onclick = () => { S.next = 'host'; text('sh', 'Partie entre amis'); setupMenu(); menu('setup'); };
$('lv').onclick = chez; $('res').onclick = resume; $('lea').onclick = () => sur('Quitter la partie ?', 'La partie s\'arrête pour toi. Tes points déjà gagnés sont gardés.' + amis(), chez); $('fs').onclick = full;
text('ver', 'Version ' + VERSION);
$('quit').onclick = () => { if (!native('quit')) window.close(); }; if (!LANCEUR) $('quit').hidden = true; else setInterval(() => fetch('/etat.json', { cache: 'no-store' }).catch(() => { }), 4000);
/* Dans une page web isolée, la liaison directe entre joueurs est bloquée. */
if (/claudeusercontent|claude\.ai/.test(location.hostname + document.referrer)) $('online').hidden = true;
$('sens').value = O.sens; $('sens').oninput = e => { O.sens = +e.target.value; save(); }; $('vol').value = O.vol; $('vol').oninput = e => { O.vol = +e.target.value; Snd.volume(O.vol); save(); }; Snd.volume(O.vol); $('mus').value = O.mus; $('mus').oninput = e => { O.mus = +e.target.value; Snd.musicVol(O.mus); save(); }; Snd.musicVol(O.mus);
pick('oq', [['Légère'], ['Normale'], ['Belle']], 'q', () => { scale = 1; Object.assign(perf, { stop: false, last: 0, t: 0, bad: 0, q: O.q }); size(); light(); });
/* ---------- Boutique ---------- */
/* S.sel = [rayon, numéro] ; rayon 3 = bonus. Choisir un article verrouillé l'essaie sur la poule du menu. */
function shop() {
  text('sp', fmt(O.pts)); text('spl', O.pts > 1 ? 'points' : 'point'); const b = $('shop'), act = b.contains(document.activeElement) ? document.activeElement.dataset.k : ''; b.textContent = '';
  const card = (k, i, n, sub, on) => { const o = el('button', 'op' + (S.sel && S.sel[0] === k && S.sel[1] === i ? ' sel' : '')); o.type = 'button'; o.dataset.k = k + '_' + i; o.setAttribute('aria-pressed', on); o.append(el('b', '', n), el('br'), el('span', '', sub)); o.onclick = () => choose(k, i); return o; };
  const sec = (t, c, l, note) => { const g = el('div', c); g.setAttribute('role', 'group'); g.setAttribute('aria-label', t); g.append(...l); b.append(el('h3', '', t)); if (note) b.append(el('p', 'nt', note)); b.append(g); };
  const bonus = t => PERKS.map(([id, n, d, p, k], i) => { if ((k === 1) !== t) return null; const c = card(9, i, n, d, O.perk[id] > 0), v = O.perk[id]; c.append(el('i', '', !v ? pts(p) : t ? (v > 1 ? 'Prêt pour ' + v + ' parties' : 'Prêt pour la prochaine partie') : '')); if (!v && p > O.pts) c.classList.add('cher'); return c; }).filter(Boolean);
  sec('Spéciaux, pour une partie', 'g2', bonus(true), 'Ils s\'activent tout seuls au début de la partie. Un pouvoir qui n\'a pas servi est gardé pour la suivante.');
  [['Chapeaux', HATS], ['Lunettes', SPECS], ['Armes', GUNS], ['Cou et dos', COU]].forEach(([t, l], k) => sec(t, 'g3', l.map(([n, p], i) => { const c = card(k, i, n, O.fit[k] === i ? 'Sur toi' : O.own[k].includes(i) ? 'Débloqué' : pts(p), O.fit[k] === i); if (!O.own[k].includes(i)) c.classList.add('lk', ...(p > O.pts ? ['cher'] : [])); return c; })));
  if (act) b.querySelector(`[data-k="${act}"]`)?.focus({ preventScroll: true });
  const s = S.sel, it = s && (s[0] === 9 ? [PERKS[s[1]][1], PERKS[s[1]][3]] : KINDS[s[0]][s[1]]), miss = it ? it[1] - O.pts : 0, own = s && s[0] < 9 && O.own[s[0]].includes(s[1]); show('sbuy', !!it && !own);
  if (it && !own) { text('sbt', miss > 0 ? 'Il te manque ' + pts(miss) + '.' : s[0] === 9 ? 'S\'active tout seul à ta prochaine partie.' : 'À toi pour toujours.'); text('sbb', it[0] + ' : ' + pts(it[1])); $('sbb').disabled = miss > 0; }
}
function choose(k, i) { Snd.click(); S.sel = [k, i]; S.try = null; if (k < 9) { const f = [...O.fit]; f[k] = i; if (O.own[k].includes(i)) wear(f); else S.try = f; } S.gunT = k === 2; shop(); }
function wear(f) { O.fit = cleanFit(f); save(); if (Net.role === 'guest') Net.send({ k: 'fit', f: O.fit }); }
$('sbb').onclick = () => {
  const s = S.sel; if (!s) return; const [k, i] = s, p = k === 9 ? PERKS[i][3] : KINDS[k][i][1]; if (O.pts < p || (k < 9 && O.own[k].includes(i))) return; O.pts -= p;
  if (k === 9) { const id = PERKS[i][0]; O.perk[id] = Math.min(99, O.perk[id] + PERKS[i][4]); save(); } else { O.own[k].push(i); const f = [...O.fit]; f[k] = i; S.try = null; wear(f); } Snd.good(); purseText(); shop(); $('shop').querySelector(`[data-k="${k}_${i}"]`)?.focus({ preventScroll: true });
};
document.querySelectorAll('.toshop').forEach(b => b.onclick = () => { Snd.start(); Snd.click(); S.sel = null; S.try = null; S.gunT = false; shop(); menu('shop'); });
/* L'accueil : le dernier nid tient bon au soleil couchant. « carte » montre à la place la carte choisie. */
function backdrop(carte) {
  nettoie(); G.siege = false; G.mode = 'menu'; G.phase = 'menu'; S.shake = 0; const id = O.map, o = MAPS[id]; if (!carte) MAPS[id] = ACCUEIL; try { world(id); } finally { MAPS[id] = o; }
  setup({ seed: 41 + id, nb: 44, names: Array(NAG).fill('') }, W); phys.world(W.cols, W.map.phy, W.solP || W.solR); G.me = null; farmer.i = 0; crateM.forEach(m => scene.remove(m)); crateM.length = 0; dropM.forEach(m => scene.remove(m)); dropM.clear(); S.crumbs = [];
  const st = W.map.star, e = G.ents[0]; let [x, z] = st; if (carte) for (let i = 0; i < 40 && !W.free(x, z, .5); i++) x += .3;
  if (carte) G.ents.forEach((q, i) => { q.ctrl = 'ai'; if (i && i < 9) { const a = i * 2.4, d = 1.5 + i * .35, nx = x + Math.sin(a) * d, nz = z + Math.cos(a) * d; if (W.free(nx, nz)) { q.x = nx; q.z = nz; } } if (i) q.agent = false; });
  else G.ents.forEach((q, i) => { q.agent = !i; q.ctrl = 'fig'; if (i) Object.assign(q, { mon: 1, armed: false, off: true, dead: true, xmas: false }); });
  Object.assign(e, { x, z, y: 0, ctrl: 'star', breed: 4, shade: 0, armed: true, weap: 10, pitch: .06, xmas: false, anim: 2, rev: 9 }); S.star = { x, z, a: st[2] }; G.projs = []; S.vit = null; if (!carte) G.farmer.off = true; if (!carte) vitrine0(); flock.colors(G.ents);
}
/* Qui attaque le nid de l'accueil : sorte, vie. */
const HORDE = [5, 0, 0, 2, 1, 0, 3, 0, 4, 1, 0, 2, 0, 3, 1, 0, 0, 4, 0, 1, 2, 0, 0, 3, 1, 0, 0, 0, 1, 2, 0, 0, 1, 0, 3, 0];
function vitrine0() {
  const V = S.vit = { t: 0, d: [], oe: [1.12, -1.75] }; oeufO.g.position.set(V.oe[0], 0, V.oe[1]); oeufO.g.visible = oeufO.o.visible = true; oeufO.o.rotation.set(0, 2.2, 0); oeufO.m.emissiveIntensity = 1.6; oeufO.n = -1; oeufO.dessine(5);
  for (const [t, lv, x, z, yaw] of [['tour', 3, 3.15, -1.75, 2.9], ['canon', 3, -2.95, -2.2, 3.3], ['tour', 2, -1.75, -3.7, 3.1], ['barr', 1, -4, -4.1, 0], ['barr', 1, 4.7, -4.3, 0]]) { const d = { id: V.d.length + 1, t, lv, x, z, yaw, vis: yaw, on: true, cd: Math.random(), kick: 0, hp: 1, max: 1, own: -1 }; batir(d); V.d.push(d); G.defs.push(d); }
  G.ents.forEach((e, i) => { if (i && i <= HORDE.length) naitV(e, HORDE[i - 1], Math.random()); });
}
function naitV(e, t, u) { // u : avance déjà parcourue
  const T2 = TYPES[t], b = T2.boss, x = b ? .4 : -.6 + (Math.random() - .5) * 15, z0 = b ? -13 : -15 - Math.random() * 7, bx = b ? -.1 : clamp(x * .45 + (Math.random() - .5) * 2, -3.4, 4.2), bz = b ? -6.2 : -3.9 - Math.random() * 1.2;
  phys.unrag(e); Object.assign(e, { mt: t, sc: T2.sc * (b ? 1 : .94 + (e.id % 7) * .02), breed: T2.b[e.id % T2.b.length], shade: ((e.id * 37) % 17 - 8) * .01, off: false, dead: false, rag: null, mortT: 0, x: x + (bx - x) * u, z: z0 + (bz - z0) * u, y: 0, vx: 0, vz: 0, yaw: 0, ground: t !== 3, flap: t === 3, anim: 0, but: [bx, bz], v: T2.v * (.62 + (e.id % 5) * .06), pv: [2, 1, 5, 2, 2, 46][t], a: null, feuV: 0 }); flock.color1(e);
}
function couche(e, d, k) { e.dead = true; e.anim = 6; e.mortT = 0; e.vx = e.vz = 0; e.flap = false; const s = Math.max(1, e.sc * .8); fx.feathers(e.x, e.y + .4 * e.sc, e.z, e.mt === 4 ? '#d8402a' : BREEDS[e.breed].c, e.mt === 5 ? 60 : 16); phys.unrag(e); phys.rag(e, [d[0] * k / s, 1.6 + k * .3 / s, d[2] * k / s]); if (e.mt === 4) boumV(e.x, e.y + .3, e.z, 1.5); }
function boumV(x, y, z, r) { fx.boom(x, y, z); phys.blast(x, y, z, 4, 8); for (const e of G.ents) if (e.mon && !e.dead && !e.off) { const d = Math.hypot(e.x - x, e.z - z); if (d < r + .2 * e.sc) { e.pv -= e.mt === 5 ? 9 : 9; if (e.pv <= 0) { const l = Math.max(.3, d); couche(e, [(e.x - x) / l, 0, (e.z - z) / l], 6); } } } }
function vitrine(dt) { // la horde avance, les tourelles la tiennent à distance. Sans bruit : on est au menu.
  const V = S.vit; if (!V || !(dt > 0)) return; V.t += dt;
  for (const e of G.ents) {
    if (!e.mon || e.off) continue; if (e.dead) { if ((e.mortT += dt) > 2.8) naitV(e, e.mt, 0); continue; }
    const dx = e.but[0] - e.x, dz = e.but[1] - e.z, l = Math.hypot(dx, dz), w = Math.sin(V.t * 1.3 + e.id * 1.7) * (l > 2 ? .35 : 0), c = Math.cos(w), s = Math.sin(w), la = l > .25; e.anim = la ? 0 : 1; if (la) { e.vx = (dx * c - dz * s) / l * e.v; e.vz = (dx * s + dz * c) / l * e.v; } else e.vx = e.vz = 0;
    e.x += e.vx * dt; e.z += e.vz * dt; const y = la ? Math.atan2(e.vx, e.vz) : 0; e.yaw += clamp(ang(e.yaw, y), -5 * dt, 5 * dt); if (e.mt === 3) { const h = l > 1.5 ? 1.5 + (e.id % 4) * .35 + Math.sin(V.t * 2 + e.id) * .2 : 0; e.y += (h - e.y) * Math.min(1, dt * 1.6); e.ground = e.y < .06; e.flap = !e.ground; if (e.ground) e.y = 0; }
    if (e.mt === 5 && la && (e.pas = (e.pas || 0) + dt) > .7) { e.pas = 0; fx.puff(e.x, .1, e.z, W.map.dust, 3, .3, .7, .35, .3, 1.8); }
  }
  const viv = G.ents.filter(e => e.mon && !e.off && !e.dead);
  for (const d of V.d) {
    if (d.t === 'barr') continue; d.cd -= dt; if ((d.sc = (d.sc || 0) - dt) <= 0) { d.sc = .5; const l = viv.filter(e => e.mt !== 5 || Math.random() < .3).map(e => [Math.hypot(e.x - d.x, e.z - d.z) + Math.random() * 2, e]).filter(q => q[0] < (d.t === 'canon' ? 13 : 9)).sort((a, b) => a[0] - b[0]); d.cib = l[d.t === 'canon' ? Math.min(3, l.length - 1) : 0]?.[1]; }
    const v = d.cib; if (!v || v.dead || v.off) { d.cib = null; continue; } d.vis = Math.atan2(v.x - d.x, v.z - d.z); if (d.cd > 0 || Math.abs(ang(d.va ?? d.yaw, d.vis)) > .3) continue; d.kick = 1; const s = Math.sin(d.vis), c = Math.cos(d.vis), k = d.t === 'canon' ? .95 : .85, m = [d.x + s * k, 1.13, d.z + c * k];
    if (d.t === 'canon') { d.cd = 4 + Math.random() * 3.5; fx.muzzle(m, [s, .2, c], 9); const w = W, x = v.x + v.vx * .5, z = v.z + v.vz * .5; later(.5, () => S.vit === V && W === w && boumV(x, .15, z, 1.7)); continue; }
    d.n = (d.n | 0) + 1; d.cd = d.n % 9 ? .13 : 1 + Math.random() * 1.3; const p = [v.x + (Math.random() - .5) * .2, v.y + .42 * v.sc, v.z], u = dirTo(m, p); fx.muzzle(m, u, d.lv === 3 ? 10 : 3); fx.tracer(m, p, d.lv === 3); fx.feathers(...p, BREEDS[v.breed].c, 3); if (--v.pv <= 0) couche(v, u, 2.6);
  }
}
function menuCam(t, dt) {
  const V = S.vit, s = S.star, e = G.ents[0]; if (!V) for (const q of G.ents) { if (q === e) continue; const px = cam.position.x, pz = cam.position.z, dx = S.star.x - px, dz = S.star.z - pz, u = clamp(((q.x - px) * dx + (q.z - pz) * dz) / (dx * dx + dz * dz), -.3, 1), ex = q.x - px - dx * u, ez = q.z - pz - dz * u, d = Math.hypot(ex, ez) || 1, lim = u > .8 ? .75 : 1.25; if (d < lim) { q.x += ex / d * .05; q.z += ez / d * .05; } }
  vitrine(Math.min(dt, .05)); if (S.camV) { const q = S.camV; e.fit = O.fit; cam.fov = q[6]; cam.updateProjectionMatrix(); cam.position.set(q[0], q[1], q[2]); cam.lookAt(q[3], q[4], q[5]); return; } // prise de vue de l'affiche
  const zm = S.zm = lerp(S.zm || 0, S.view === 'shop' ? 1 : 0, .07), gun = S.view === 'shop' && S.gunT, k = V ? 1 - zm : 0, a = s.a + Math.sin(t * .12) * (V ? .07 : .1) + k * .1, pw = (S.pw = lerp(S.pw || 480, S.view === 'setup' ? 920 : 480, .12)) * UK / innerWidth;
  const D = lerp(2.35, 2.55, k), F = lerp(44, 46, k) - zm * (S.gunT ? 8 : 19), hy = lerp(.62, .8, k), w = Math.tan((V ? lerp(44, 46, k) : 44) * Math.PI / 360) * D * cam.aspect * Math.min(pw * 1.468, pw + .12), rx = Math.cos(a), rz = -Math.sin(a), x = s.x + Math.sin(a) * D, z = s.z + Math.cos(a) * D;
  e.fit = S.try || O.fit; e.weap = gun ? 6 : 10; e.yaw = a + lerp(.35 - zm * (S.gunT ? .75 : .1), .4, k); cam.fov = F; cam.updateProjectionMatrix(); cam.position.set(x, hy, z); { const wz = w * (1 - zm * (S.gunT ? .15 : .42)) - k * .62; cam.lookAt(s.x - rx * wz, lerp(.66 - zm * (S.gunT ? .1 : -.06), .74, k), s.z - rz * wz); }
}

/* ---------- Boucle ---------- */
let last = performance.now();
function render(dt) {
  T += dt; const e = G.me && !G.me.dead && !S.rep ? G.me : S.rep ? S.rep.a : S.spec || G.ents[0], far = scoped(e) || (e === G.me && e?.bino) ? 14 : e === G.me && !e?.dead ? 5 : 0, cx = G.mode === 'menu' ? S.star.x : (e?.x || 0) + Math.sin(C.yaw) * far, cz = G.mode === 'menu' ? S.star.z : (e?.z || 0) + Math.cos(C.yaw) * far;
  decor(dt); if (G.mode === 'menu') menuCam(T, dt); else camera(dt);
  U.uT.value = T; const sp = W.map.sunP, g = 46 / W.sun.shadow.mapSize.x * 8; const fx0 = W.map.dedans ? 0 : 1; W.sun.target.position.set(Math.round(cx / g) * g * fx0, 0, Math.round(cz / g) * g * fx0); W.sun.position.set(W.sun.target.position.x + sp[0] * 1.6, sp[1] * 1.6, W.sun.target.position.z + sp[2] * 1.6);
  W.sky.position.set(cam.position.x, 0, cam.position.z); fx.mote.material.uniforms.sz.value = rd.domElement.height / 720 * (W.map.snow ? 1.9 : 1); W.spin.forEach(o => o.rotation.z = T * (o.userData.v || .5)); for (const f of W.anim) f(T); if (W.flammes && dt > 0) { const M = render.F || (render.F = new THREE.Matrix4()); for (const [o, i, m] of W.flammes) { const h = .75 + .32 * Math.sin(T * 9 + i * 2.1) + .2 * Math.sin(T * 17 + i * 5); o.setMatrixAt(i, M.makeTranslation(0, (h - 1) * .12, 0).multiply(m).scale(pv.set(1 + .15 * Math.sin(T * 7 + i), h, 1))); o.instanceMatrix.needsUpdate = true; } } // les flammes de la cheminée dansent if (e) U.uMe.value.set(e.x, e.y, e.z, 1); topple(dt); if (W.chimney && (S.chT = (S.chT || 0) - dt) < 0) { S.chT = .22; const c = W.chimney; fx.sm.put({ x: c[0], y: c[1], z: c[2], vx: .5, vy: .8, vz: .1, life: 7, s0: .2, s1: 1.9, c: [.5, .5, .52], a: .28, drag: .08, fin: .5 }); }
  const me = G.me, sees = v => G.mode !== 'menu' && v !== me && v.agent && !v.off && !v.dead ? 'b' : 0;
  flock.seed = S.r?.seed || 0; flock.lueur(W.map.noir ? 1 / (S.noir || 1) : 1); flock.moi = me; flock.fpM = C.vmOn ? C.vm : null; flock.pres = C.fp > .55 ? .24 : .42; flock.voir = null; flock.update(G.ents, dt, ((me?.bino && !me.dead) || scoped(me) || (C.fp > .55 && me && !me.dead && G.mode !== 'menu' && !S.rep)) ? me : S.close ? (me && !me.dead ? me : S.spec) : null, sees, G.mode === 'menu' ? null : cam.position); farmer.g.visible = !G.farmer.off; if (!G.farmer.off) farmer.update(G.farmer, dt); fx.update(dt, cam, (k, x, y, z) => Snd.at(k === 2 ? 'shellp' : 'shell', x, y, z, { g: .4, ref: 1.2, roll: 1.5 })); phys.step(dt, G.mode === 'menu' ? null : G.ents); for (const [k, L, x, y, z, v] of phys.hits) Snd.at(L === LAY.metal || L === LAY.iron ? 'im' : L === LAY.stone || L === LAY.soil ? 'is' : L === LAY.straw || L === LAY.snow ? 'ih' : 'fw', x, y, z, { g: v * .75, ref: 2, rate: .85 + Math.random() * .4 }); phys.hits.length = 0; { const f = [0, 0, 0], d = cam.getWorldDirection(pv); f[0] = d.x; f[1] = d.y; f[2] = d.z; Snd.listen(cam.position, f); }
  let n = 0; const M = render.M || (render.M = new THREE.Matrix4()); for (const c of G.corn) if (c.on && n < 300) cornM.setMatrixAt(n++, M.makeTranslation(c.x, .02, c.z)); const now = performance.now(); S.crumbs = S.crumbs.filter(c => c[2] > now); for (const c of S.crumbs) if (n < 300) cornM.setMatrixAt(n++, M.makeTranslation(c[0], .02, c[1])); cornM.count = n; cornM.instanceMatrix.needsUpdate = true;
  arc(me); { const v = !!(me?.para && !me.dead && !me.ground && !S.rep && G.mode !== 'menu'); para.visible = v; if (v) { para.position.set(me.x, me.y, me.z); para.rotation.set(Math.sin(T * 1.3) * .08, T * .2, Math.cos(T * 1.1) * .08); } }
  G.projs.forEach((p, i) => { const m = projM[i] || (projM[i] = (() => { const o = new THREE.Mesh(flock.weapGeo[5], flatMat); o.castShadow = true; scene.add(o); return o; })()); m.visible = true; m.geometry = p.w === 9 ? flock.grenGeo : flock.weapGeo[p.w === 5 ? 5 : 7]; m.scale.setScalar(p.w === 5 ? 1.5 : p.w === 9 ? 1.9 : .5); m.position.set(p.x, p.y, p.z); if (p.w !== 7) { m.rotation.x += dt * 9; m.rotation.z += dt * 5; if (p.w === 9 && dt > 0) fx.sm.put({ x: p.x, y: p.y, z: p.z, vx: 0, vy: .1, vz: 0, life: .55, s0: .03, s1: .13, c: [.7, .69, .66], a: .28, drag: 1, fin: .02 }); } else { m.lookAt(p.x + p.vx, p.y + p.vy, p.z + p.vz); if (dt > 0) { fx.sm.put({ x: p.x, y: p.y, z: p.z, vx: (Math.random() - .5) * .4, vy: .15, vz: (Math.random() - .5) * .4, life: 1.4 + Math.random(), s0: .07, s1: .4, c: [.6, .58, .55], a: .5, drag: 1.5, fin: .02 }); fx.fi.put({ x: p.x, y: p.y, z: p.z, life: .09, s0: .16, s1: .04, c: [9, 4, 1], cell: 2, fin: .001 }); } } }); for (let i = G.projs.length; i < projM.length; i++) projM[i].visible = false;
  { const M2 = W.map, on = M2.noir && G.mode !== 'menu' && !S.rep && (G.me && !G.me.dead ? G.me.lun : S.nvD); S.nv = M2.noir ? clamp((S.nv || 0) + (on ? 1 : -1) * Math.max(dt, .016) * 4.5, 0, 1) : 0; // amplificateur : tout le décor renvoie plus de lumière
    if (M2.noir) { const k = S.nv, n = M2.nv || {}, j = S.rep || (!k && !G.me) ? 1.6 : 1; const vu = !!S.rep || G.mode === 'menu' || !G.me || G.me.dead; S.jour = clamp((S.jour ?? 1) + (vu ? 1 : -1) * Math.max(dt, .016) * 1.5, 0, 1); const cl = Math.max(k, S.jour), q = lerp(.5, 1, cl); S.noir = lerp(M2.noirci ?? .3, 1, cl); if (on || vu || !S.run) S.nuT = 0; else if (G.phase === 'play' && (S.nuT = (S.nuT || 0) + dt) > 14) { S.nuT = 0; tip('Tu ne vois rien ? ' + kn('noct') + ' : vision nocturne', 4); } // sans les verres, on ne voit presque que les petites lumières. Menu, ralentis et spectateurs gardent une image lisible
      scene.environmentIntensity = M2.env * j * q * (1 + k * (n.env ?? 7)); W.sun.intensity = M2.sunI * q * (1 + k * (n.sun ?? 1.6)); U.uIk.value.x = (M2.ciel ?? .3) * (1 + k * (n.ciel ?? 0)); scene.fog.near = lerp(M2.fogD[0], M2.fogD[0] * 2.2, k); scene.fog.far = lerp(M2.fogD[1], M2.fogD[1] * 2.6, k); } }
  const me2 = G.me, menuV = G.mode === 'menu', rp = S.rep; let foc = 3, dof = 0; if (menuV) { foc = Math.hypot(S.star.x - cam.position.x, S.star.z - cam.position.z); dof = O.q ? S.vit ? (S.camV ? .1 : .3) + .45 * (S.zm || 0) : .75 : 0; } else if (rp && O.q) { const q = rp.t < rp.ko - .7 ? rp.a : rp.v, fd = Math.hypot(q.x - cam.position.x, q.z - cam.position.z); foc = rp.f = rp.f ? rp.f + (fd - rp.f) * Math.min(1, dt * 7) : fd; dof = .32; } else if (me2?.bino && !me2.dead && O.q) { foc = 12; dof = 0; }
  post.render(scene, cam, { sun: W.sunDir, sunC: W.sun.color, rays: W.map.rays, ex: W.map.exp * (W.map.noir ? S.noir : 1), dof, focus: foc, t: T, hurt: me2 && !me2.dead && !rp ? S.dmg : 0, vg: rp ? .8 : .5, nv: S.nv, ng: W.map.nv?.gain }); if (oldW) { oldW.dispose(); oldW = null; }
}
function tick(now) {
  const dt = Math.min(.1, (now - last) / 1000); last = now; if (!(dt > 0)) return; const stopd = S.run && S.paused && G.mode === 'solo';
  if (!stopd) { const n = Math.ceil(dt / .034); for (let i = 0; i < n; i++) sim(dt / n); netTick(dt); if (G.phase === 'end' && isHost() && G.left <= 0 && S.run && !S.rep && !S.fin) nextRound(); }
  return stopd ? 0 : dt;
}
function frame(now) { if (window.CE_STOP) return; requestAnimationFrame(frame); const dt = tick(now); if (dt === undefined) return; render(dt); score(Math.max(dt, .016)); if (S.run && !S.paused) { hud(dt); ambience(dt); } adapt(dt); }
try { const wk = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),33)']))); wk.onmessage = () => { if (G.mode === 'host' && !window.CE_STOP && performance.now() - last > 140) tick(performance.now()); }; } catch { }
hooks.none = 0; E.none = () => { };
window.CE = { phys, U, maps: MAPS, get post() { return post; }, get falls() { return falls; }, get jobs() { return jobs; }, G, S, C, K, O, Net, cam, rd, scene, sim, render, hud, tick, startRound, menu, begin, pickW, WP, fx, flock, nextRound, E, ev, hostAct, shop, equip, get W() { return W; }, TYPES, ART, ouvrir, JOUE, vitrine, backdrop };
size(); backdrop(); document.getElementById('load')?.remove(); drawKeys(); drawHow(); menu('home'); requestAnimationFrame(frame);
