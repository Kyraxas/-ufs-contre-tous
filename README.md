# Œufs contre tous

Toutes les poules du comté veulent ton œuf d'or. Achète des armes, pose des tourelles et tiens vague après vague, seul ou jusqu'à 8 entre amis.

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
- **Vingt cartes** où presque tout se casse pièce par pièce, dont quatre de nuit noire.
- **10, 20, 30 vagues ou sans fin**, en trois niveaux de difficulté.

![Une vague avec un colosse dans le verger](images/combat.jpg)

## Commandes

| Touche | Action |
| --- | --- |
| ZQSD, Maj, Espace | bouger, courir, voleter |
| Clic gauche, clic droit, R | tirer, viser, recharger |
| 1 à 9 ou molette | changer d'arme |
| B, P | armurerie, lancer la vague |
| E | picorer, améliorer ou réparer une défense |
| G, H | frappe aérienne, bombe atomique |
| C, N | première personne, vision nocturne |

Toutes les touches se changent dans les options.

## Jouer à plusieurs

Menu « Jouer entre amis » : une personne crée un salon et donne le code de 5 caractères. Vous défendez le même œuf. Tout le monde doit avoir la même version. Les PC se parlent directement, donc chaque joueur du salon peut techniquement voir l'adresse IP des autres : ne joue qu'avec des gens que tu connais.

## Pour modifier le jeu

- `jeu/` : le jeu, en JavaScript. Les règles du siège sont dans `siege.js` (vagues, ennemis, prix).
- `lanceur.go` et `fenetre_windows.go` : le lanceur Windows, ses mises à jour et sa fenêtre.
- `python3 outils/publier.py 1.1 "Nouveauté"` : prépare une version. Il faut Go. Une fois les fichiers envoyés sur `main`, tous les joueurs reçoivent la mise à jour. Le programme Windows n'est refait que si le lanceur a changé, et les lanceurs déjà installés se remplacent tout seuls.

Jeu créé avec Claude, sur le moteur de [Chicken Espion HD](https://github.com/Kyraxas/Chicken-Espion-HD). Les licences des composants libres (three.js, Rapier, PeerJS, go-webview2, polices, sons) sont dans `LICENCES.txt`.
