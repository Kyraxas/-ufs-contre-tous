#!/usr/bin/env python3
"""Change l'icône du lanceur : python3 outils/icone.py icone256.png icone64.png icone48.png icone32.png icone16.png
Relit icone_windows_amd64.syso, garde le reste (manifeste, version) et remplace les images. Ensuite : publier avec --lanceur."""
import struct, sys, pathlib
F = pathlib.Path(__file__).resolve().parent.parent / 'icone_windows_amd64.syso'; d = F.read_bytes()
mach, ns, ts, psym, nsym, opt, car = struct.unpack_from('<HHIIIHH', d, 0); sec = list(struct.unpack_from('<8sIIIIIIHHI', d, 20)); raw = d[sec[4]:sec[4] + sec[3]]
def lire(o, n=0):
    a, b = struct.unpack_from('<HH', raw, o + 12); r = {}
    for i in range(a + b):
        k, p = struct.unpack_from('<II', raw, o + 16 + i * 8)
        if k >> 31: q = k & 0x7fffffff; l, = struct.unpack_from('<H', raw, q); k = raw[q + 2:q + 2 + l * 2].decode('utf-16le')
        if p >> 31: r[k] = lire(p & 0x7fffffff, n + 1)
        else: q, l, cp, _ = struct.unpack_from('<IIII', raw, p); r[k] = raw[q:q + l]
    return r
R = lire(0)
if len(sys.argv) < 2: print({t: {n: {l: len(v) for l, v in x.items()} for n, x in y.items()} for t, y in R.items()}); sys.exit()
im = [pathlib.Path(p).read_bytes() for p in sys.argv[1:]]; la = next(iter(next(iter(R[3].values())))); R[3] = {i + 1: {la: b} for i, b in enumerate(im)}; g = struct.pack('<HHH', 0, 1, len(im))
for i, b in enumerate(im): w, h = struct.unpack('>II', b[16:24]); g += struct.pack('<BBBBHHIH', w % 256, h % 256, 0, 0, 1, 32, len(b), i + 1)
for n in R[14]:
    for l in R[14][n]: R[14][n][l] = g
# Écriture : dossiers, puis noms, puis fiches, puis données
dirs, noms, leaf = [], {}, []
def compte(t): return 16 + 8 * len(t) + sum(compte(v) for v in t.values() if isinstance(v, dict))
def feuilles(t): return sum(feuilles(v) if isinstance(v, dict) else 1 for v in t.values())
def cles(t): return {k for k in t if isinstance(k, str)} | {k for v in t.values() if isinstance(v, dict) for k in cles(v)}
D, L = compte(R), feuilles(R); po = D + L * 16; nb = b''
for k in sorted(cles(R)): noms[k] = po + len(nb); nb += struct.pack('<H', len(k)) + k.encode('utf-16le')
base = (po + len(nb) + 7) & ~7; out = bytearray(base); out[po:po + len(nb)] = nb; rel = []; lib = [0]; nf = [0]
def ecrire(t):
    o = lib[0]; lib[0] += 16 + 8 * len(t); ks = sorted((k for k in t if isinstance(k, str))) + sorted(k for k in t if not isinstance(k, str)); s = sum(isinstance(k, str) for k in ks); struct.pack_into('<IIHHHH', out, o, 0, 0, 0, 0, s, len(ks) - s)
    for i, k in enumerate(ks):
        v = t[k]
        if isinstance(v, dict): p = ecrire(v) | 0x80000000
        else:
            p = D + nf[0] * 16; nf[0] += 1
            while len(out) % 8: out.append(0)
            struct.pack_into('<IIII', out, p, len(out), len(v), 0, 0); rel.append(p); out.extend(v)
        struct.pack_into('<II', out, o + 16 + i * 8, noms[k] | 0x80000000 if isinstance(k, str) else k, p)
    return o
ecrire(R)
while len(out) % 8: out.append(0)
typ = struct.unpack_from('<IIH', d, sec[5])[2]; r0 = 60 + len(out); s0 = r0 + 10 * len(rel); sec[3], sec[4], sec[5], sec[7] = len(out), 60, r0, len(rel)
sym = d[psym:psym + 18 * nsym]; reste = d[psym + 18 * nsym:]
F.write_bytes(struct.pack('<HHIIIHH', mach, ns, ts, s0, nsym, opt, car) + struct.pack('<8sIIIIIIHHI', *sec) + bytes(out) + b''.join(struct.pack('<IIH', p, 0, typ) for p in rel) + sym + reste); print('Icône refaite,', len(im), 'tailles')
