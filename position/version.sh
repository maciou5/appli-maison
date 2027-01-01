#!/bin/sh
# À lancer avant chaque mise en ligne : ./version.sh 11  (change le numéro partout, pour que le téléphone ne garde pas un ancien fichier)
cd "$(dirname "$0")" && sed -i -E "s/\?v=[0-9]+/?v=$1/g; s/Version [0-9]+</Version $1</" index.html app.js && sed -i -E "s/position-v[0-9]+/position-v$1/" sw.js
