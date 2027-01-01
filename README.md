# Applis maison

Écrans (applis installables sur téléphone) des petites applis de la maison.
Aucun secret ici : chaque appli parle à un script Google Apps Script privé qui garde les identifiants,
et n'obéit qu'avec une clé saisie une fois sur le téléphone.

- `poele/` : poêle RIKA de Vauxrenard (script « Poêle Vauxrenard »).
- `velo/` : entretien, réparations, position et home trainer du Graxx et du Trail. Données sur le téléphone (sauvegarde en fichier) ; copie Drive et km Intervals à venir via Apps Script.
- `elise/` : demandes de temps d'écran d'Élise, Microsoft Family Safety (script « Temps ecran Elise »). Clé `elise.cle`.
- `idees/` : boîte à idées de la famille pour Vauxrenard (script « Idées famille Vauxrenard », attaché au tableau du même nom). Clé `idees.cle`, reçue par le lien `#k=…`.
- `position/` : mesure la position sur le vélo avec la caméra (pli du genou, buste, coude, cadence). Les vidéos restent sur le téléphone. Mise à jour automatique prévue par le script « Position vélo » (clé `position.cle`, lien `#k=…`), inactive tant que `SCRIPT` est vide dans `app.js`. Avant chaque mise en ligne : `position/version.sh <numéro>`. Calculs testés par `node --experimental-default-type=module position/test/calc.test.mjs`. `ia/` = MediaPipe Pose Landmarker (Apache 2.0).

Ajouter une appli : un sous-dossier avec `index.html`, `manifest.json` (display standalone, icônes 192/512), `sw.js`.
Clé en `localStorage` sous un nom propre à l'appli (ex. `poele.cle`).
