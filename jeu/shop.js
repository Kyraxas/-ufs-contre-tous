// Œufs contre tous : la cagnotte de points et ce qu'on peut débloquer avec.
export const HATS = [['Borsalino', 0], ['Casquette', 300], ['Béret', 400], ['Chapeau de paille', 500], ['Chapeau de fête', 600], ['Toque de chef', 900], ['Stetson', 1200], ['Haut-de-forme', 1800], ['Couronne', 4000], ['Bonnet à pompon', 350], ['Casque de chantier', 450], ['Oreilles de lapin', 800], ['Chapeau de pirate', 1000], ['Casque de pilote', 1100], ['Chapeau de sorcière', 1200], ['Casque viking', 1400], ['Auréole', 2500], ['Casserole de combat', 0]];
export const SPECS = [['Espionne', 0], ['Rondes', 300], ['Cœurs', 600], ['Étoiles', 800], ['Monocle', 1200], ['Bandeau', 1500], ['Lunettes 3D', 500], ['Pilote dorées', 700], ['Masque de ski', 900], ['Visière cyber', 1800], ['Peinture de guerre', 0]];
export const GUNS = [['D\'origine', 0], ['Laquées rouge', 1000], ['En or', 2500], ['Camouflage', 800], ['Zébrées', 1200], ['Givrées', 1500], ['Arc-en-ciel', 3500]];
export const COU = [['Rien', 0], ['Nœud papillon', 300], ['Cravate', 400], ['Écharpe', 500], ['Collier de fleurs', 600], ['Médaille', 800], ['Cape', 1500], ['Cartouchière de maïs', 0]];
/* Dernier nombre : durée en parties. Ceux qui durent une partie sont les « spéciaux ». */
export const PERKS = [
  ['tire', 'Tirelire', 'Tu commences avec 250 pièces de plus.', 300, 1],
  ['kev', 'Kevlar', 'Un gilet qui encaisse 50 points de dégâts à ta place.', 250, 1],
  ['vie', 'Plus de vie', 'Tu as 150 points de vie au lieu de 100.', 500, 1],
  ['vite', 'Super vitesse', 'Tu cours et tu voles 40 % plus vite.', 400, 1],
  ['sou', 'Plus de souffle', 'Ton souffle dure 2,5 fois plus longtemps et revient 2 fois plus vite.', 250, 1],
  ['soin', 'Régénération', 'Après 4 secondes sans être touchée, ta vie remonte toute seule.', 450, 1],
  ['vamp', 'Vampire', 'Chaque poule mise K.O. te rend 4 points de vie.', 400, 1],
  ['main', 'Recharge éclair', 'Tu recharges tes armes 2 fois plus vite.', 400, 1],
  ['deg', 'Grain de poivre', 'Tes armes font 25 % de dégâts en plus.', 600, 1],
  ['vie2', 'Deuxième vie', 'Ton premier K.O. ne compte pas : tu te relèves avec 50 points de vie.', 350, 1],
  ['box', 'Colis surprise', 'Tu commences avec une arme au hasard.', 500, 1],
];
export const POW = PERKS.filter(p => p[0] !== 'box').map(p => p[0]);
/* Les spéciaux annoncés par un autre joueur : on ne garde que ceux qui existent. */
export const cleanPow = l => Object.fromEntries((Array.isArray(l) ? l.slice(0, 40) : []).filter(k => POW.includes(k)).map(k => [k, 1]));
export const KINDS = [HATS, SPECS, GUNS, COU];
/* La tenue de départ : casserole, peinture de guerre et cartouchière. */
export const TENUE = [17, 10, 0, 7];
const int = (v, a, b) => Number.isFinite(+v) ? Math.min(b, Math.max(a, Math.floor(+v))) : a;
export const fmt = n => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, '\u00a0'), pts = n => fmt(n) + (n > 1 ? ' points' : ' point');
/* Une tenue venue d'un autre joueur ou du disque n'est jamais crue sur parole. */
export const cleanFit = f => KINDS.map((k, i) => { const v = Array.isArray(f) ? f[i] | 0 : 0; return v > 0 && v < k.length ? v : 0; });
/* La tenue d'un agent IA, tirée au hasard pour la manche : la même chez tous les joueurs. */
export function hasard(seed, id) { let g = Math.imul(seed ^ (id + 1) * 0x9e3779b1, 0x85ebca6b) ^ seed >>> 7; return KINDS.map(l => { g = Math.imul(g ^ g >>> 15, 0x2c1b3c6d) + 0x6d2b79f5 | 0; return ((g ^ g >>> 13) >>> 0) % l.length; }); }
export function cleanSave(O) {
  O.pts = int(O.pts, 0, 1e9); O.own = KINDS.map((k, i) => [...new Set([...k.map((q, j) => q[1] ? -1 : j).filter(j => j >= 0), ...(Array.isArray(O.own?.[i]) ? O.own[i] : []).filter(v => Number.isInteger(v) && v > 0 && v < k.length)])]);
  if (!O.look) { O.look = 1; O.fit = cleanFit(O.fit).map((v, i) => v || TENUE[i]); }
  O.fit = cleanFit(O.fit).map((v, i) => O.own[i].includes(v) ? v : 0); O.perk = Object.fromEntries(PERKS.map(([id]) => [id, int(O.perk?.[id], 0, 99)]));
  const b = O.bag; O.bag = b && Array.isArray(b.has) && Array.isArray(b.mag) ? { has: Array.from({ length: 11 }, (_, i) => i === 2 || (i > 2 && b.has[i]) ? 1 : 0), mag: Array.from({ length: 11 }, (_, i) => int(b.mag[i], 0, 30)), grain: int(b.grain, 0, 99) } : null;
}
/* Copie de secours dans une base du navigateur, écrite tout de suite sur le disque : les points survivent même si le jeu est fermé d'un coup. */
let db = null, tm = 0;
const open = () => db || (db = new Promise((ok, no) => { const q = indexedDB.open('oeufs-contre-tous', 1); q.onupgradeneeded = () => q.result.createObjectStore('s'); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }));
export const load2 = () => Promise.race([open().then(d => new Promise(ok => { const q = d.transaction('s').objectStore('s').get('o'); q.onsuccess = () => ok(q.result || null); q.onerror = () => ok(null); })), new Promise(r => setTimeout(r, 1500, null))]).catch(() => null);
export function save2(o) { clearTimeout(tm); tm = setTimeout(() => open().then(d => { d.transaction('s', 'readwrite', { durability: 'strict' }).objectStore('s').put(o, 'o'); }).catch(() => { }), 60); }
