// Œufs contre tous : le décor de l'accueil. Un champ ravagé au soleil couchant, qui n'existe dans aucune partie.
import { MAPS, P } from './world.js';
export const ACCUEIL = {
  ...MAPS[0], id: 0, graine: 77, name: 'Le dernier nid', sub: '', bx: 17, bz: 20, nu: true, wild: true, sky: ['#1c1a52', '#ff7f38'], cloud: .4, fog: '#b85f44', fogD: [16, 120], sun: '#ff9a52', sunI: 5.4, sunP: [5.2, 4.1, -20], env: 2.1, exp: 1.12, rays: .8, ambiant: ['#8f8ad0', '#ffc9a0'],
  soil: '#6b4a38', turf: '#c9a878', grass: ['#a08a3c', '#8c7434', '#b59a4a', '#77682e'], far: ['#8a5f34', '#a8743a', '#74532f', '#94643a', '#b07f42'], dust: '#b98660', gcol: '#6a4630', tufts: 70, ring: 520, pud: 2, gn: .35, star: [-.95, .55, 0], tr: [[0, 0], [0, 0], [0, 0], [0, 0]], champs: null, paths: [], gl: 0,
  C: { barn: '#4a3442', trim: '#d8b48c', roof: '#3a2c38', coop: '#5a4456', fence: '#6a4c38', leaf: ['#7a5a26', '#8c6a2a', '#5f4a24'] },
  build(w, C) {
    for (const [x, z, a] of [[-6.4, -5.2, .12], [-8.5, -5.6, -.1], [5.9, -4.9, -.16], [8, -5.1, .1], [10.1, -4.4, .5], [-10.6, -4.6, -.5]]) P.fence(w, x, z, a, C);
    P.scarecrow(w, -6.6, -8.6, .3); P.cart(w, 7.6, -8.4, 1.1); P.round(w, -8.6, -9.6, .7); P.round(w, 9.8, -11.4, -.4); P.bale(w, 4.7, -2.7, .5); P.bale(w, -4.9, -2.1, -.4); P.bale(w, -4.85, -2.15, .1, .7);
    P.crates(w, 3.8, .2, .4); P.barrel(w, 4.5, .9); P.barrel(w, -3.6, -.9); P.tree(w, -12.4, -13, 1.25, C); P.tree(w, 12.6, -15.4, 1.1, C); P.tree(w, -14.6, -3, 1.1, C); P.boulder?.(w, 11.6, -7.4, .9, '#7a5a4a');
  },
};
