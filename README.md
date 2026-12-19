# Applis maison

Écrans (applis installables sur téléphone) des petites applis de la maison.
Aucun secret ici : chaque appli parle à un script Google Apps Script privé qui garde les identifiants,
et n'obéit qu'avec une clé saisie une fois sur le téléphone.

- `poele/` : poêle RIKA de Vauxrenard (script « Poêle Vauxrenard »).

Ajouter une appli : un sous-dossier avec `index.html`, `manifest.json` (display standalone, icônes 192/512), `sw.js`.
Clé en `localStorage` sous un nom propre à l'appli (ex. `poele.cle`).
