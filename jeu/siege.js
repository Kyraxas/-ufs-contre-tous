// Œufs contre tous : les règles du siège. Vagues de poules, œuf d'or, argent, défenses, frappe aérienne et bombe.
// Tout ce qui compte est décidé par l'hôte (ou par le joueur seul), puis annoncé aux autres par des événements.
import { rng, clamp } from './world.js';
import { G, WP, ev, act, boom, hurt, go, halt, ang, ray, dirTo, poids, step } from './sim.js';
const R = Math.random, r2 = v => Math.round(v * 100) / 100;

/* ---------- Ennemis ---------- */
/* hp : vie, v : vitesse, d : dégâts d'un coup de bec, or : prix, pts : points pour la boutique, sc : taille, b : races possibles */
export const TYPES = [
  { n: 'Poule', hp: 30, v: 1.95, d: 5, or: 14, pts: 5, sc: 1, b: [0, 1, 3, 4] },
  { n: 'Poussin', hp: 12, v: 3.3, d: 3, or: 10, pts: 4, sc: .56, b: [4] },
  { n: 'Coq', hp: 130, v: 1.6, d: 14, or: 40, pts: 15, sc: 1.55, b: [5] },
  { n: 'Poule volante', hp: 26, v: 2.6, d: 5, or: 20, pts: 8, sc: .92, b: [0] },
  { n: 'Poule-bombe', hp: 30, v: 2.5, d: 0, or: 22, pts: 9, sc: 1.05, b: [1], bombe: 1 },
  { n: 'Colosse', hp: 1500, v: 1.05, d: 45, or: 450, pts: 150, sc: 3.4, b: [2], boss: 1 },
];
export const NIV = [{ n: 'Facile', hp: .7, d: .5, nb: .8 }, { n: 'Normal', hp: 1, d: 1, nb: 1 }, { n: 'Difficile', hp: 1.35, d: 1.5, nb: 1.2 }];
export const NMON = 78, CALME = 30, OEUF = 1000;

/* ---------- Armurerie ---------- */
/* p : prix, m : le prix est multiplié à chaque achat, w : arme, pose : se place au sol */
export const ART = {
  w2: { n: 'Revolver', t: 'Six coups, précis et rapide à sortir.', p: 120, w: 2 },
  w4: { n: 'Fusil de chasse', t: 'Deux cartouches qui balaient tout devant toi.', p: 250, w: 4 },
  w3: { n: 'Mitraillette', t: 'Trente balles en rafale.', p: 450, w: 3 },
  w5: { n: 'Œufs explosifs', t: 'Se lancent et rebondissent avant d\'exploser.', p: 550, w: 5 },
  w6: { n: 'Carabine à lunette', t: 'Une balle, une poule. Clic droit pour la lunette.', p: 700, w: 6 },
  w9: { n: 'Lance-grenades', t: 'Quatre grenades en cloche.', p: 1100, w: 9 },
  w7: { n: 'Lance-épis', t: 'Une roquette au maïs pour les gros paquets.', p: 1600, w: 7 },
  w10: { n: 'Minigun', t: 'Deux cents balles. Garde le clic enfoncé.', p: 2800, w: 10 },
  barr: { n: 'Barricade', t: 'Bloque le passage. Les poules doivent la casser.', p: 70, pose: 1, hp: 260 },
  tour: { n: 'Tourelle', t: 'Tire toute seule. Trois niveaux.', p: 300, pose: 1, m: 1.18, hp: 340 },
  canon: { n: 'Canon à grenades', t: 'Tourelle à explosions. Trois niveaux.', p: 950, pose: 1, m: 1.28, hp: 420 },
  air: { n: 'Frappe aérienne', t: 'Un avion bombarde la zone que tu vises.', p: 900, m: 1.15 },
  nuke: { n: 'Bombe atomique', t: 'Efface la vague. Les colosses perdent 60 % de leur vie.', p: 4500, m: 1.6 },
  /* Munitions spéciales : trois niveaux chacune, elles s'additionnent. l : ce que fait chaque niveau. */
  perce: { n: 'Balles pénétrantes', p: 500, m: 1.7, max: 3, l: ['La balle traverse une poule et touche la suivante.', 'La balle traverse deux poules, et mieux les planches.', 'La balle traverse quatre poules d\'affilée.'] },
  feu: { n: 'Balles enflammées', p: 700, m: 1.7, max: 3, l: ['La poule touchée brûle pendant 2 secondes et demie.', 'Le feu brûle plus fort et plus longtemps.', 'Le feu est terrible et saute sur les poules voisines.'] },
  boumb: { n: 'Balles explosives', p: 1000, m: 1.8, max: 3, l: ['Chaque balle fait une petite explosion à l\'impact.', 'L\'explosion est plus large et plus forte.', 'Une vraie déflagration à chaque balle.'] },
  deg: { n: 'Meilleures munitions', t: '+25 % de dégâts pour toutes tes armes.', p: 500, m: 1.7, max: 8 },
  soin: { n: 'Trousse de soin', t: 'Te rend toute ta vie.', p: 60 },
  rep: { n: 'Réparer l\'œuf', t: 'Rend 300 points à la coquille.', p: 180, m: 1.1 },
};
export const prix = (e, k) => Math.round(ART[k].p * Math.pow(ART[k].m || 1, e.ach?.[k] || 0) / 10) * 10;
export const prixNiv = d => Math.round((d.t === 'tour' ? 350 : 800) * d.lv);
export const DEFS = { tour: { r: 11, rate: .3, dmg: 10 }, canon: { r: 13, rate: 2.1, dmg: 0 } };

/* ---------- Munitions spéciales ---------- */
/* n : poules traversées ; d, k, s, mx : brûlure par seconde (fixe + part de la vie, au plus mx) et durée ; f, r : part des dégâts et rayon de l'explosion */
export const BALLES = [2, 3, 4, 6, 10], PERCE = [0, 1, 2, 4];
const FEU = [null, { d: 6, k: .05, s: 2.5, mx: 26 }, { d: 10, k: .07, s: 3, mx: 45 }, { d: 15, k: .09, s: 3.5, mx: 75 }], BOUMB = [null, { f: .35, r: .95 }, { f: .5, r: 1.25 }, { f: .65, r: 1.6 }];
export const perce = (e, w) => G.siege && BALLES.includes(w) ? PERCE[clamp(e.ach?.perce | 0, 0, 3)] : 0;
function enflammer(v, own, n, saute, s) { const F = FEU[n]; if (!F || v.dead || v.off) return; if (!(v.feu > 0)) v.feuT = .4; v.feu = Math.max(v.feu || 0, s || F.s); v.feuN = Math.max(v.feuN | 0, n); v.feuE = own; v.feuP = saute || (v.feuP && v.feu > 0); if (!(v.feuS > 0)) { v.feuS = .7; ev('feu', [v.id, r2(v.feu)]); } }
/* Chez l'hôte, autour d'un tir : note où sont les poules touchées, applique les dégâts, puis le feu et les explosions. */
export function munitions(e, w, ends, hits, tirer) {
  const A = e.ach || {}, f = clamp(A.feu | 0, 0, 3), B = BOUMB[clamp(A.boumb | 0, 0, 3)]; if (!G.siege || !BALLES.includes(w) || (!f && !B)) return tirer();
  const deg = 1 + .25 * (e.deg || 0), l = hits.map(h => { const v = G.ents[h[0]]; return v?.mon && !v.dead ? { v, x: v.x, y: v.y + .35 * v.sc, z: v.z, r: .4 * v.sc, d: clamp(+h[1] || 0, 0, 700) } : null; }).filter(Boolean); tirer(); if (G.phase !== 'play') return;
  if (f) for (const q of l) enflammer(q.v, e, f, f === 3); if (!B) return;
  const c = l.slice(0, 6); for (const p of ends.slice(0, 10)) { const [x, y, z] = p.map(Number); if (!Number.isFinite(x + y + z) || Math.hypot(x - e.x, z - e.z) > 60 || l.some(q => Math.hypot(q.x - x, q.y - y, q.z - z) < q.r + .35)) continue; const g = c.find(q => !q.v && Math.hypot(q.x - x, q.y - y, q.z - z) < .7); if (g) g.d += WP[w].dmg * deg; else if (c.length < 8) c.push({ x, y, z, d: WP[w].dmg * deg }); }
  if (!c.length) return; ev('bex', [B.r, ...c.map(q => [r2(q.x), r2(q.y), r2(q.z)])]);
  for (const q of c) for (const v of G.ents) { if (!v.mon || v.dead || v.off) continue; if (v === q.v) { hurt(v, q.d * B.f * .5, e, 14, 0); continue; } const d = Math.max(0, Math.hypot(v.x - q.x, v.y + .35 * v.sc - q.y, v.z - q.z) - .22 * v.sc); if (d < B.r) { hurt(v, q.d * B.f * (1 - d / B.r * .6), e, 14, 0); if (f) enflammer(v, e, f, f === 3); } }
}
/* Les flammes : une morsure toutes les 0,4 seconde. Au niveau 3, elles sautent une fois sur les voisines. */
function bruler(dt) {
  for (const v of G.ents) {
    if (!v.mon || !(v.feuS > 0 || v.feu > 0)) continue; v.feuS = Math.max(0, (v.feuS || 0) - dt); if (v.dead || v.off || !(v.feu > 0)) { v.feu = 0; continue; } v.feu -= dt; if ((v.feuT -= dt) > 0) continue; v.feuT = .4; const F = FEU[v.feuN], own = v.feuE;
    if (v.feuP) for (const o of G.ents) if (o.mon && !o.dead && !o.off && o !== v && !(o.feu > 0) && Math.hypot(o.x - v.x, o.y - v.y, o.z - v.z) < .35 + .4 * (o.sc + v.sc) && R() < .4) enflammer(o, own, v.feuN, false, 2);
    if (v.feu <= 0) { v.feuN = 0; v.feuP = false; } hurt(v, Math.min(F.mx, F.d + v.hpM * F.k) * .4 * (1 + .25 * (own?.deg || 0)), own, 15, 0);
  }
}

/* ---------- Mise en place ---------- */
/* L'œuf se pose à l'endroit le plus dégagé près du centre. */
const PREF = { 0: [-10.6, -2.6] };
function placeOeuf(W) {
  const [px, pz] = PREF[W.map.id] || [0, 0]; for (const m of [1.7, 1.3, 1, .8, .6]) { let b = null, bd = 1e9; for (let x = -W.bx + 3; x <= W.bx - 3; x += .5) for (let z = -W.bz + 3; z <= W.bz - 3; z += .5) { const d = Math.hypot(x - px, z - pz); if (d < bd && W.free(x, z, m) && !W.water(x, z, .9)) { bd = d; b = [x, z]; } } if (b) return b; } return [px, pz];
}
/* Champ de distances jusqu'à l'œuf : toutes les poules descendent la même pente, en contournant les murs. */
const S = .4;
function champ() {
  const W = G.W, nx = Math.ceil(W.bx * 2 / S), nz = Math.ceil(W.bz * 2 / S), N = nx * nz, C = new Uint8Array(N), D = new Float64Array(N).fill(1e9), M = .24;
  const pose = (c, v) => { const i0 = Math.max(0, Math.ceil((c.x0 - M + W.bx) / S - .5)), i1 = Math.min(nx - 1, Math.floor((c.x1 + M + W.bx) / S - .5)), j0 = Math.max(0, Math.ceil((c.z0 - M + W.bz) / S - .5)), j1 = Math.min(nz - 1, Math.floor((c.z1 + M + W.bz) / S - .5)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) C[j * nx + i] = Math.max(C[j * nx + i], v); };
  for (const c of W.cols) if (!(c.off || c.soft || c.farmer || c.oeuf || c.def || c.y0 > .5 || c.y1 < .28)) pose(c, 2); for (const d of G.defs) if (d.on) pose(d.col, 1);
  const O = G.oeuf, hp = [], push = (k, f) => { let i = hp.length; hp.push(0); while (i) { const p = (i - 1) >> 1; if (hp[p][1] <= f) break; hp[i] = hp[p]; i = p; } hp[i] = [k, f]; }, pop = () => { const t = hp[0], l = hp.pop(); if (hp.length) { let i = 0; for (; ;) { let c = i * 2 + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][1] < hp[c][1]) c++; if (hp[c][1] >= l[1]) break; hp[i] = hp[c]; i = c; } hp[i] = l; } return t; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const d = Math.hypot(-W.bx + (i + .5) * S - O.x, -W.bz + (j + .5) * S - O.z); if (d < .9) { D[j * nx + i] = d; push(j * nx + i, d); } }
  let mx = 0; while (hp.length) { const [k, f] = pop(); if (f > D[k]) continue; if (f > mx) mx = f; const i = k % nx, j = (k / nx) | 0; for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { if (!u && !v) continue; const p = i + u, q = j + v; if (p < 0 || q < 0 || p >= nx || q >= nz) continue; const m = q * nx + p; if (C[m] === 2 || (u && v && (C[j * nx + p] === 2 || C[q * nx + i] === 2))) continue; const g = f + (u && v ? 1.414 : 1) * S + (C[m] === 1 ? 2.2 : 0); if (g < D[m] - 1e-4) { D[m] = g; push(m, g); } } }
  G.champ = { D, C, nx, nz, mx };
}
const cel = (x, z) => { const F = G.champ, W = G.W; return clamp(Math.floor((z + W.bz) / S), 0, F.nz - 1) * F.nx + clamp(Math.floor((x + W.bx) / S), 0, F.nx - 1); };
export const loin = (x, z) => G.champ.D[cel(x, z)];
function pente(e) { // direction à suivre depuis la case où est la poule
  const F = G.champ, k = cel(e.x, e.z), i = k % F.nx, j = (k / F.nx) | 0; let b = F.C[k] === 2 ? 1e8 : F.D[k], g = null; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const p = i + u, q = j + v; if ((!u && !v) || p < 0 || q < 0 || p >= F.nx || q >= F.nz) continue; const m = q * F.nx + p, a = Math.max(Math.abs(u), Math.abs(v)); if (a === 2 && F.C[(j + (v / 2 | 0)) * F.nx + i + (u / 2 | 0)] === 2) continue; if (F.D[m] < b) { b = F.D[m]; g = m; } }
  if (g === null) return null; const x = -G.W.bx + (g % F.nx + .5) * S - e.x, z = -G.W.bz + (((g / F.nx) | 0) + .5) * S - e.z, l = Math.hypot(x, z) || 1; return [x / l, z / l];
}
export function installer(r) {
  const W = G.W, [x, z] = placeOeuf(W); G.oeuf = { x, z, hp: OEUF, max: OEUF, col: { x0: x - .5, x1: x + .5, y0: 0, y1: 1.25, z0: z - .5, z1: z + .5, oeuf: 1, stone: 1 } }; W.cols.push(G.oeuf.col); W.one.push(G.oeuf.col);
  G.defs = []; G.vague = 0; G.calme = 0; G.file = []; G.bossK = 0; G.tVague = 0; G.entrees = []; G.dId = 0; champ();
  G.ents.forEach(e => {
    if (e.agent) { const a = e.id / 8 * 6.283; for (const d of [2.3, 1.9, 2.9, 3.6, 1.5]) { const X = x + Math.sin(a) * d, Z = z + Math.cos(a) * d; e.x = X; e.z = Z; if (W.free(X, Z, .25)) break; } e.off = e.dead = !r.pris?.[e.id]; Object.assign(e, { or: 150, ach: {}, deg: 0, air: 0, nuke: 0, weap: 8, rev: 9, has: [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0], team: -1, anim: e.off ? 6 : 0 }); }
    else Object.assign(e, { mon: 1, off: true, dead: true, ctrl: 'mon', anim: 6, x: 0, z: 0, y: -30, mt: 0, sc: 1, ground: true });
  });
}
export const joueuses = () => G.ents.filter(e => e.agent && !e.off);

/* ---------- Vagues ---------- */
/* La même recette pour tous : plus de poules, plus de sortes de poules, et un colosse toutes les cinq vagues. */
export function recette(n, nj) {
  const N = NIV[G.diff] || NIV[1], nb = Math.round((4 + n * 2.2 + .75 * Math.pow(n, 1.5)) * N.nb * (1 + .55 * (nj - 1))), l = [], P = [[0, 10], [1, n >= 2 ? 4 : 0], [2, n >= 3 ? Math.min(4.5, 1 + n * .28) : 0], [3, n >= 4 ? 2.6 : 0], [4, n >= 6 ? 1.8 : 0]], T = P.reduce((a, p) => a + p[1], 0);
  for (let i = 0; i < nb; i++) { let u = R() * T, k = 0; while (u > P[k][1]) u -= P[k++][1]; l.push(k); } if (n % 5 === 0) for (let i = 0; i < Math.min(3, Math.ceil(n / 10)); i++) l.splice(Math.floor(l.length * (.35 + .3 * i)), 0, 5); return l;
}
function entrees(n) { // d'où elles arrivent : quelques endroits éloignés de l'œuf
  const W = G.W, F = G.champ, l = []; for (let i = 0; i < 700; i++) { const x = (R() * 2 - 1) * (W.bx - .7), z = (R() * 2 - 1) * (W.bz - .7), d = loin(x, z); if (d > 1e8 || !W.free(x, z, .35)) continue; const bord = Math.min(W.bx - Math.abs(x), W.bz - Math.abs(z)); l.push([x, z, d - bord * (W.map.dedans || W.map.laby ? 0 : 1.6)]); }
  l.sort((a, b) => b[2] - a[2]); const o = [], nb = Math.min(4, 1 + Math.floor(n / 3)), haut = l.slice(0, Math.max(30, l.length * .4 | 0)); for (let t = 0; t < 200 && o.length < nb && haut.length; t++) { const q = haut[R() * haut.length | 0]; if (o.every(p => Math.hypot(p[0] - q[0], p[1] - q[1]) > (t < 120 ? 11 : 4))) o.push(q); } return o.length ? o : l.slice(0, 1);
}
export function lancer() { // l'hôte ouvre la vague suivante
  if (G.phase !== 'play' || !(G.calme > 0)) return; G.calme = 0; G.vague++; G.file = recette(G.vague, joueuses().length || 1); G.entrees = entrees(G.vague); G.tVague = 0; G.sp = 1.2; ev('vague', [G.vague, G.file.length, G.entrees.map(q => [r2(q[0]), r2(q[1])])]);
}
export function repos() { G.calme = CALME; ev('calme', [G.vague, 0]); }
function naitre(t) {
  const e = G.ents.find(q => q.mon && q.off) || G.ents.find(q => q.mon && q.dead && q.mortT > 1.2); if (!e) return false; const T = TYPES[t], N = NIV[G.diff] || NIV[1], W = G.W; let x = 0, z = 0; for (let i = 0; i < 40; i++) { const q = G.entrees[R() * G.entrees.length | 0], a = R() * 6.283, d = R() * (1.5 + i * .12); x = clamp(q[0] + Math.sin(a) * d, -W.bx + .6, W.bx - .6); z = clamp(q[1] + Math.cos(a) * d, -W.bz + .6, W.bz - .6); if (W.free(x, z, .3) && loin(x, z) < 1e8) break; }
  const hp = Math.round(T.hp * N.hp * (1 + (G.vague - 1) * .085) * (T.boss ? 1 + .6 * ((joueuses().length || 1) - 1) : 1)); ev('poule', [e.id, t, r2(x), r2(z), hp, T.b[R() * T.b.length | 0]]); return true;
}
/* Une poule entre en jeu : appliqué chez tout le monde. */
export function poser(e, a) {
  const T = TYPES[a[1]] || TYPES[0], O = G.oeuf, x = a[2], z = a[3]; Object.assign(e, { mt: a[1], sc: T.sc * (T.boss ? 1 : .94 + (e.id % 7) * .02), hp: a[4], hpM: a[4], breed: a[5], shade: ((e.id * 37) % 17 - 8) * .01, x, z, y: 0, vx: 0, vy: 0, vz: 0, wx: 0, wz: 0, yaw: Math.atan2(O.x - x, O.z - z), ground: true, flap: false, anim: 0, st: 1, dead: false, off: false, nt: null, rag: null, mortT: 0, tk: R(), bec: .4 + R() * .5, cible: null, coin: 0, fache: 0, hitw: false, blq: 0, a: null, at: 0, sq: 1 + R() * 5, feu: 0, feuN: 0, feuS: 0, feuT: 0, feuP: false, feuE: null, feuV: 0 });
}

/* ---------- Intelligence des assaillantes ---------- */
function assaut(e, dt) {
  const T = TYPES[e.mt], O = G.oeuf, N = NIV[G.diff] || NIV[1], sc = e.sc, W = G.W; e.flap = false; e.anim = 0; e.fache = Math.max(0, e.fache - dt); if ((e.sq -= dt) <= 0) { e.sq = 4 + R() * 9; if (R() < .5) ev('sqk', [e.id]); }
  if ((e.tk -= dt) <= 0) { // proie : l'œuf, sauf si une joueuse est tout près
    e.tk = .25 + R() * .25; const vue = e.fache > 0 ? 5.5 : T.boss ? 2.6 : e.id % 3 === 0 ? 2.4 : 1.15; let b = vue; e.cible = null; for (const v of G.ents) { if (!v.agent) break; if (v.dead || v.off || Math.abs(v.y - e.y) > 1.3) continue; const d = Math.hypot(v.x - e.x, v.z - e.z); if (d < b) { b = d; e.cible = v; } }
    const p = e.px === undefined ? 9 : Math.hypot(e.x - e.px, e.z - e.pz); e.px = e.x; e.pz = e.z; e.blq = p < .12 && !e.mange ? (e.blq || 0) + 1 : Math.max(0, (e.blq || 0) - 1); if (e.blq > 3) { e.coin = .8 + R() * .7; e.dev = (R() < .5 ? -1 : 1) * (.7 + R() * .9); e.blq = 0; }
  }
  e.mange = false; const v = e.cible && !e.cible.dead && !e.cible.off ? e.cible : null, dO = Math.hypot(O.x - e.x, O.z - e.z), frappe = f => { halt(e); e.anim = 1; e.mange = true; if ((e.bec -= dt) <= 0) { e.bec = T.boss ? 1.5 : .85 + R() * .2; f(); } };
  const face = (x, z) => { e.yaw += clamp(ang(e.yaw, Math.atan2(x - e.x, z - e.z)), -9 * dt, 9 * dt); };
  if (v) { const d = Math.hypot(v.x - e.x, v.z - e.z); if (d < .42 + .3 * sc && Math.abs(v.y - e.y) < .5 + .5 * sc) { if (T.bombe) return exploser(e, e); face(v.x, v.z); return frappe(() => hurt(v, Math.round(Math.max(3, T.d * 1.1) * N.d), e, 0, 0)); } }
  if (dO < .85 + .34 * sc && e.y < 1.2) { if (T.bombe) return exploser(e, e); face(O.x, O.z); return frappe(() => entamer(T.d * N.d * Math.min(1, .45 + G.vague * .07), e)); }
  let mur = null; if (e.hitw || e.blq > 1) { let b = .75 + .3 * sc; for (const d of G.defs) if (d.on) { const q = Math.hypot(Math.max(d.col.x0 - e.x, 0, e.x - d.col.x1), Math.max(d.col.z0 - e.z, 0, e.z - d.col.z1)); if (q < b) { b = q; mur = d; } } }
  if (mur && b2(e, mur) < .3 + .2 * sc) { if (T.bombe) return exploser(e, e); face(mur.x, mur.z); return frappe(() => cogner(mur, T.d * 1.6 * N.d)); }
  const vol = e.mt === 3 && !W.map.laby && !W.map.dedans, lent = T.v * (.9 + (e.id % 5) * .05) * (1 + Math.min(.35, G.vague * .012)); let dx, dz;
  if (v) { dx = v.x - e.x; dz = v.z - e.z; } else if (vol) { dx = O.x - e.x; dz = O.z - e.z; e.st = 1; e.flap = dO > 2.4 && e.y < 2.3 + (e.id % 4) * .35 + (e.hitw ? 2 : 0); if (dO < 2.4) e.flap = false; }
  else { const p = pente(e); if (p) [dx, dz] = p; else { dx = O.x - e.x; dz = O.z - e.z; if (dO > 2) e.flap = e.st > .1; } }
  const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; let w = Math.sin(G.clk * 1.3 + e.id * 1.7) * (dO > 4 && !v ? .38 : .08); if (e.coin > 0) { e.coin -= dt; w += e.dev; if (!T.boss && !W.map.laby && e.st > .05) e.flap = true; } const c = Math.cos(w), s = Math.sin(w); e.wx = (dx * c - dz * s) * lent; e.wz = (dx * s + dz * c) * lent;
  if (e.ground && !e.flap && e.mt === 1 && R() < dt * 1.4) { e.vy = 2; e.ground = false; } if (e.glis) { e.wx += (e.wx - e.vx) * .8; e.wz += (e.wz - e.vz) * .8; }
}
const b2 = (e, d) => Math.hypot(Math.max(d.col.x0 - e.x, 0, e.x - d.col.x1), Math.max(d.col.z0 - e.z, 0, e.z - d.col.z1));
/* Elles ne se marchent pas dessus. */
function ecarter() { const l = G.ents.filter(e => e.mon && !e.dead); for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j], m = .2 * (a.sc + b.sc), dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(dx) > m || Math.abs(dz) > m || Math.abs(a.y - b.y) > .6) continue; const d = Math.hypot(dx, dz) || .01; if (d >= m) continue; const k = (m - d) * .28, u = dx / d * k, w = dz / d * k, q = a.sc / (a.sc + b.sc); a.x -= u * (1 - q) * 2; a.z -= w * (1 - q) * 2; b.x += u * q * 2; b.z += w * q * 2; } }
export function exploser(e, by) { if (e.boumT) return; e.boumT = 1; const x = e.x, y = e.y + .3, z = e.z, own = by; if (!e.dead) { e.hp = 0; e.dead = true; e.mortT = 0; e.anim = 6; e.wx = e.wz = 0; ev('kill', [e.id, by.id, 5, 0, 0]); } boom({ x, y, z, w: 5, own, mon: by === e ? 1 : 0 }); if (Math.hypot(x - G.oeuf.x, z - G.oeuf.z) < 2.2) entamer(50 * (NIV[G.diff] || NIV[1]).d, e); for (const d of G.defs) if (d.on && by === e && Math.hypot(d.x - x, d.z - z) < 2.4) cogner(d, 130); e.boumT = 0; }
function entamer(n, e) { const O = G.oeuf; if (G.phase !== 'play' || O.hp <= 0) return; O.hp = Math.max(0, O.hp - n); ev('oeuf', [Math.ceil(O.hp), e.id]); if (O.hp <= 0) fin(false); }
function cogner(d, n) { if (!d.on) return; d.hp -= n; ev('def', [d.id, Math.max(0, Math.round(d.hp))]); }
export function fin(gagne) { if (G.phase !== 'play') return; G.phase = 'end'; G.left = gagne ? 7 : 5.5; ev('end', [gagne ? 1 : 0, G.vague]); }

/* ---------- K.O. d'une assaillante : tout le monde est payé, celle qui l'a eue marque les points ---------- */
export function tombe(v, by, w, head) {
  const T = TYPES[v.mt]; v.dead = true; v.anim = 6; v.mortT = 0; v.hp = 0; v.wx = v.wz = 0; v.flap = false; if (by?.agent) { by.kills++; by.pts += T.pts + (head ? 2 : 0); if (head) by.heads++; if (by.pow?.vamp && !by.dead) by.hp = Math.min(by.pow.vie ? 150 : 100, by.hp + (T.boss ? 100 : 4)); }
  for (const a of G.ents) { if (!a.agent) break; if (!a.off) a.or += T.or; } ev('kill', [v.id, by ? by.id : v.id, w, head ? 1 : 0, 0]); if (T.bombe && by !== v) exploser(v, by || v);
}

/* ---------- Achats ---------- */
export const peutPoser = (t, x, z, yaw) => { const W = G.W, O = G.oeuf; if (!Number.isFinite(x + z) || Math.hypot(x - O.x, z - O.z) < 1.5 || G.defs.filter(d => d.on).length >= 40) return false; const c = colDe(t, x, z, yaw); if (W.sol && !W.sol(x, z)) return false; if (Math.abs(x) > W.bx - .5 || Math.abs(z) > W.bz - .5) return false; return !W.cols.some(q => !q.off && !q.soft && q.y0 < .7 && q.y1 > .1 && q.x0 < c.x1 && q.x1 > c.x0 && q.z0 < c.z1 && q.z1 > c.z0); };
const trav = yaw => Math.abs(Math.sin(yaw)) > .7071; // la barricade se met en travers du regard, le long d'un axe
const colDe = (t, x, z, yaw) => { const a = t === 'barr' ? .85 : .3, b = t === 'barr' ? .17 : .3, s = t === 'barr' && trav(yaw), w = s ? b : a, d = s ? a : b; return { x0: x - w, x1: x + w, y0: 0, y1: t === 'barr' ? .95 : 1, z0: z - d, z1: z + d, def: 1 }; };
export function acheter(e, a) {
  const k = a[0], q = ART[k]; if (!q || G.phase !== 'play') return; const p = prix(e, k); if (e.or < p || (e.dead && k !== 'rep') || (q.w && e.has[q.w]) || (q.max && (e.ach[k] || 0) >= q.max)) return; if (k === 'rep' && G.oeuf.hp >= G.oeuf.max) return; if (k === 'soin' && e.hp >= (e.pow?.vie ? 150 : 100)) return; if (q.pose && !peutPoser(k, +a[1], +a[2], +a[3] || 0)) return;
  e.or -= p; if (k === 'soin') e.hp = e.pow?.vie ? 150 : 100; if (k === 'rep') { G.oeuf.hp = Math.min(G.oeuf.max, G.oeuf.hp + 300); } ev('achat', [e.id, k, p, Math.round(e.or)]); if (q.pose) ev('pose', [++G.dId, k, r2(+a[1]), r2(+a[2]), r2(+a[3] || 0), q.hp, e.id, 1]); if (k === 'rep') ev('oeuf', [Math.ceil(G.oeuf.hp), -1]);
}
/* Appliqué chez tous. */
export function recu(e, k, or) { const q = ART[k]; e.or = or; e.ach[k] = (e.ach[k] || 0) + 1; if (q.w) { e.has[q.w] = 1; e.mag[q.w] = WP[q.w].mag || 0; } if (k === 'deg') e.deg = (e.deg || 0) + 1; if (k === 'air') e.air++; if (k === 'nuke') e.nuke++; }
export function ameliorer(e, id) { const d = G.defs.find(d => d.id === id && d.on); if (!d || e.dead) return; if (d.t !== 'barr' && d.lv < 3) { const p = prixNiv(d); if (e.or < p) return; e.or -= p; d.lv++; d.max = Math.round(d.max * 1.45); d.hp = d.max; ev('niv', [d.id, d.lv, d.max, e.id, Math.round(e.or)]); } else if (d.hp < d.max * .97) { const p = coutRep(d); if (e.or < p) return; e.or -= p; d.hp = d.max; ev('niv', [d.id, d.lv, d.max, e.id, Math.round(e.or)]); } }
export const coutRep = d => Math.max(10, Math.round((1 - d.hp / d.max) * (d.t === 'barr' ? 50 : 150 * d.lv) / 10) * 10);
export function poserDef(a) { const d = { id: a[0], t: a[1], x: a[2], z: a[3], yaw: a[4], hp: a[5], max: ART[a[1]].hp * Math.pow(1.45, a[7] - 1), own: a[6], lv: a[7] || 1, on: true, cd: .6, vis: a[4], kick: 0 }; d.col = colDe(d.t, d.x, d.z, d.yaw); G.defs.push(d); G.W.cols.push(d.col); G.W.one.push(d.col); if (G.champ) G.champT = 0; return d; }

/* ---------- Tourelles ---------- */
function defendre(dt) {
  for (const d of G.defs) {
    if (!d.on || d.t === 'barr') continue; const Q = DEFS[d.t], o = [d.x, 1.12, d.z]; d.cd -= dt; if ((d.sc = (d.sc || 0) - dt) <= 0) { d.sc = .22; let b = Q.r + d.lv, c = null; for (const v of G.ents) { if (!v.mon || v.dead) continue; const q = Math.hypot(v.x - d.x, v.z - d.z); if (q > b || (d.t === 'canon' && q < 1.8)) continue; const p = [v.x, v.y + .4 * v.sc, v.z], u = dirTo(o, p), L = Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]), f = [o[0] + u[0] * .55, o[1] + u[1] * .55, o[2] + u[2] * .55]; if (d.t === 'tour' && ray(f, u, L - .6, true).c) continue; b = q; c = v; } d.cib = c; }
    const v = d.cib; if (!v || v.dead) { d.cib = null; continue; } const own = G.ents[d.own] || v; d.vis = Math.atan2(v.x - d.x, v.z - d.z); if (d.cd > 0) continue; const s = Math.sin(d.vis), c = Math.cos(d.vis);
    if (d.t === 'tour') { d.cd = Q.rate * [1, .72, .5][d.lv - 1]; ev('tir', [d.id, r2(v.x), r2(v.y + .4 * v.sc), r2(v.z)]); hurt(v, Q.dmg * [1, 1.5, 2.2][d.lv - 1] * (1 + G.vague * .03), own, 11, 0); }
    else { d.cd = Q.rate * [1, .75, .55][d.lv - 1]; const W9 = WP[9], x = d.x + s * .75, z = d.z + c * .75, D = Math.hypot(v.x + v.vx * .4 - x, v.z + v.vz * .4 - z), sp = W9.speed * .72, T = D / sp, a = Math.atan2(v.x + v.vx * T - x, v.z + v.vz * T - z); ev('proj', [d.own, 9, r2(x), 1.25, r2(z), r2(Math.sin(a) * sp), r2((.25 - 1.25) / Math.max(.15, T) + poids() / 2 * T), r2(Math.cos(a) * sp), 1]); ev('tir', [d.id, r2(v.x), .3, r2(v.z)]); }
  }
}
/* ---------- Frappe aérienne et bombe ---------- */
export function frapper(e, a) { if (G.phase !== 'play' || !(e.air > 0) || e.dead) return; const x = clamp(+a[0] || 0, -G.W.bx, G.W.bx), z = clamp(+a[1] || 0, -G.W.bz, G.W.bz), y = +a[2] || 0; ev('avion', [e.id, r2(x), r2(z), r2(y)]); for (let i = -4; i <= 4; i++) G.bombes.push({ t: 2.05 + (i + 4) * .13, x: x + Math.sin(y) * i * 2.1 + (R() - .5) * 1.2, z: z + Math.cos(y) * i * 2.1 + (R() - .5) * 1.2, own: e }); }
export function atomiser(e) { if (G.phase !== 'play' || !(e.nuke > 0) || e.dead) return; ev('nuke', [e.id]); G.nukeT = 1.15; G.nukeE = e; }

/* ---------- Horloge du siège (hôte) ---------- */
export function siegeTick(dt) {
  G.clk = (G.clk || 0) + dt; if (G.phase !== 'play') return; const W = G.W;
  if ((G.champT = (G.champT || 0) - dt) <= 0) { G.champT = .9; let n = W.cols.length * 7 + G.defs.reduce((a, d) => a + (d.on ? d.id : 0), 0); for (const c of W.cols) if (c.off) n += 1013; if (n !== G.champN) { G.champN = n; champ(); } }
  for (const e of G.ents) if (e.agent && !e.off && e.dead && e.resp > 0 && (e.resp -= dt) <= 0) { const O = G.oeuf; let x = O.x, z = O.z; for (let i = 0; i < 60; i++) { const a = R() * 6.283, d = 1.3 + R() * 1.6 + i * .03; x = O.x + Math.sin(a) * d; z = O.z + Math.cos(a) * d; if (W.free(x, z, .25)) break; } ev('spawn', [e.id, r2(x), r2(z)]); }
  for (const b of G.bombes) if ((b.t -= dt) <= 0) { b.f = 1; ev('proj', [b.own.id, 7, r2(clamp(b.x, -W.bx, W.bx)), W.H ? W.H - .7 : 9, r2(clamp(b.z, -W.bz, W.bz)), 0, -21, .01, 1]); } if (G.bombes.length) G.bombes = G.bombes.filter(b => !b.f);
  if (G.nukeT > 0 && (G.nukeT -= dt) <= 0) for (const v of G.ents) if (v.mon && !v.dead) { if (v.mt === 5) hurt(v, v.hpM * .6, G.nukeE, 12, 0); else { v.boumT = 1; tombe(v, G.nukeE, 12, 0); v.boumT = 0; } }
  defendre(dt); bruler(dt); ecarter(); const viv = G.ents.reduce((a, e) => a + (e.mon && !e.dead ? 1 : 0), 0); G.vivantes = viv;
  if (G.calme > 0) { if ((G.calme -= dt) <= 0) { G.calme = .01; lancer(); } return; }
  G.tVague += dt; if (G.file.length && (G.sp -= dt) <= 0) { G.sp = Math.max(.16, 1.05 - G.vague * .055) * (.5 + R()); if (viv < 58 && naitre(G.file[0])) G.file.shift(); }
  if (!G.file.length && !viv && G.vague) { const b = 60 + G.vague * 30; for (const e of G.ents) if (e.agent && !e.off) { e.or += b; e.pts += 10 + G.vague * 5; if (!e.dead) e.hp = Math.min(e.pow?.vie ? 150 : 100, e.hp + 40); } if (G.but && G.vague >= G.but) return fin(true); if (G.oeuf.hp < G.oeuf.max) { G.oeuf.hp = Math.min(G.oeuf.max, G.oeuf.hp + 80); ev('oeuf', [Math.ceil(G.oeuf.hp), -1]); } G.calme = CALME; ev('calme', [G.vague, b]); }
}
export const monTick = (e, dt) => { assaut(e, dt); if (!e.dead) step(e, dt); };
/* Partout : les corps disparaissent au bout de quelques secondes. */
export function corps(dt, oter) { for (const e of G.ents) if (e.mon && e.dead && !e.off && (e.mortT += dt) > (e.mt === 5 ? 7 : 4)) { oter(e); e.off = true; } }
