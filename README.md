# Œufs contre tous

Ton œuf d'or est dans la grange, au milieu des champs de maïs, et toutes les poules du comté le veulent. Achète des armes, renforce les murs, pose des tourelles et tiens vague après vague, seul ou jusqu'à 8 entre amis.

![Au soleil couchant, une poule coiffée d'une casserole garde l'œuf d'or, minigun à l'aile, un colosse dans le dos](images/affiche.jpg)

## Installer

1. Télécharge **[Oeufs-contre-tous-Windows.zip](https://github.com/Kyraxas/-ufs-contre-tous/raw/main/Oeufs-contre-tous-Windows.zip)**.
2. Fais un clic droit dessus, puis « Extraire tout ».
3. Lance `Oeufs contre tous.exe` et clique sur « Jouer ».

Tu ne télécharges le jeu qu'une fois. À chaque démarrage, il cherche les nouveautés ici, sur GitHub, et met à jour le jeu **et le lanceur lui-même**. Tout s'installe dès l'ouverture : si le lanceur change, il redémarre tout seul. Il fonctionne aussi sans Internet.

> **Tu as la version 1.0 ?** Son lanceur ne sait pas encore se remplacer : télécharge le nouveau une dernière fois. Tes points sont gardés.

Il faut Windows 10 ou 11 (64 bits) et de préférence une vraie carte graphique. Si Windows affiche « Windows a protégé votre ordinateur », c'est parce que le jeu n'est pas signé : clique sur « Informations complémentaires », puis « Exécuter quand même ».

## Le jeu

- **Six sortes de poules :** la poule, le poussin rapide, le coq costaud, la poule volante, la poule-bombe et le colosse, toutes les 5 vagues.
- **Neuf armes :** la fourche du départ, puis revolver, fusil de chasse, mitraillette, œufs explosifs, carabine à lunette, lance-grenades, lance-épis et minigun.
- **Des défenses à poser :** barricades, tourelles et canons à grenades, avec trois niveaux.
- **Des munitions spéciales :** balles pénétrantes, enflammées et explosives, trois niveaux chacune, et tout se cumule.
- **Les grands moyens :** frappe aérienne et bombe atomique.
- **Quatre fermes faites pour le siège :** la grande ferme, la ferme de nuit avec ses projecteurs, la ferme sous l'orage et la moisson.
- **Une grange à tenir :** ses murs et ses deux grandes portes cèdent sous les coups de bec. Tu les renforces en pierre, puis en métal, et tu les répares.
- **Du maïs vivant :** les poules s'y cachent des tourelles, les explosions le couchent, les balles enflammées y mettent le feu, et de nouveaux chemins s'y ouvrent au fil des vagues.
- **Des hauteurs :** le grenier et les miradors pour tirer par-dessus le maïs. Les poules volantes, elles, entrent par la trappe du grenier.
- **10, 20, 30 vagues ou sans fin**, en trois niveaux de difficulté.

![La grande ferme vue du ciel : la grange, la cour, les miradors et le maïs tout autour](images/ferme.jpg)

![Une poule-bombe explose dans les barricades, les autres sortent du maïs](images/combat.jpg)

## Commandes

| Touche | Action |
| --- | --- |
| ZQSD, Maj, Espace | bouger, courir, voleter |
| Clic gauche, clic droit, R | tirer, viser, recharger |
| 1 à 9 ou molette | changer d'arme |
| B, P | armurerie, lancer la vague |
| E | ouvrir une porte, renforcer un mur, améliorer ou réparer une défense, picorer |
| G, H | frappe aérienne, bombe atomique |
| C, N | première personne, vision nocturne (ferme de nuit) |

Toutes les touches se changent dans les options.

## Jouer à plusieurs

Menu « Jouer entre amis » : une personne crée un salon et donne le code de 5 caractères. Vous défendez le même œuf. Tout le monde doit avoir la même version. Les PC se parlent directement, donc chaque joueur du salon peut techniquement voir l'adresse IP des autres : ne joue qu'avec des gens que tu connais.

## Pour modifier le jeu

- `jeu/` : le jeu, en JavaScript. Les règles du siège sont dans `siege.js` (vagues, ennemis, prix).
- `lanceur.go` et `fenetre_windows.go` : le lanceur Windows, ses mises à jour et sa fenêtre.
- `python3 outils/publier.py 1.1 "Nouveauté"` : prépare une version. Il faut Go. Une fois les fichiers envoyés sur `main`, tous les joueurs reçoivent la mise à jour. Le programme Windows n'est refait que si le lanceur a changé, et les lanceurs déjà installés se remplacent tout seuls.

Jeu créé avec Claude, sur le moteur de [Chicken Espion HD](https://github.com/Kyraxas/Chicken-Espion-HD). Les licences des composants libres (three.js, Rapier, PeerJS, go-webview2, polices, sons) sont dans `LICENCES.txt`.
