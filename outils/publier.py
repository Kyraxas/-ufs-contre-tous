#!/usr/bin/env python3
"""Prépare une nouvelle version : écrit version.json, puis fabrique l'exe et le zip.
Usage : python3 outils/publier.py 1.1 "Première nouveauté" "Deuxième nouveauté" """
import datetime, hashlib, json, os, pathlib, re, subprocess, sys, zipfile
R = pathlib.Path(__file__).resolve().parent.parent; J = R / 'jeu'; V = R / 'version.json'
nom, notes = sys.argv[1], sys.argv[2:]
net = J / 'net.js'; s = net.read_text('utf-8'); s = re.sub(r"VERSION = '[^']*'", f"VERSION = '{nom}'", s); net.write_text(s, 'utf-8')
avant = json.loads(V.read_text('utf-8')) if V.exists() else {}
web = [{'nom': p.relative_to(J).as_posix(), 'sha256': hashlib.sha256(p.read_bytes()).hexdigest(), 'taille': p.stat().st_size} for p in sorted(J.rglob('*')) if p.is_file()]
V.write_text(json.dumps({'numero': avant.get('numero', 0) + 1, 'version': nom, 'date': datetime.date.today().isoformat(), 'notes': notes or avant.get('notes', []), 'web': web}, ensure_ascii=False, indent=1) + '\n', 'utf-8')
T = R / 'construit'; T.mkdir(exist_ok=True); exe = T / 'Oeufs contre tous.exe'
subprocess.run(['go', 'build', '-trimpath', '-ldflags', '-s -w -H windowsgui', '-o', str(exe), '.'], cwd=R, check=True, env={**os.environ, 'GOOS': 'windows', 'GOARCH': 'amd64', 'CGO_ENABLED': '0'})
z = R / 'Oeufs-contre-tous-Windows.zip'
with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as q:
    q.write(exe, 'Oeufs contre tous/Oeufs contre tous.exe'); q.write(R / 'LISEZ-MOI.txt', 'Oeufs contre tous/LISEZ-MOI.txt'); q.write(R / 'LICENCES.txt', 'Oeufs contre tous/LICENCES.txt')
print(nom, len(web), 'fichiers', round(z.stat().st_size / 1e6, 1), 'Mo')
