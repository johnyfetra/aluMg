#!/usr/bin/env bash
# Mise à jour à chaud d'AluMg Devis (sans nouvel APK) : export statique zippé dans public/downloads/appli/, annoncé par latest.json.
# Les téléphones le téléchargent dès qu'ils ont du réseau (lib/update.ts) ; il suffit de déployer le site.
# MIN_NATIVE : plus ancienne coque (versionName de android/app/build.gradle) capable de faire tourner ce contenu.
# À relever quand le contenu a besoin d'un changement natif (MainActivity, nouveau plugin Capacitor) : il faut alors aussi un nouvel APK.
set -euo pipefail
cd "$(dirname "$0")"
MIN_NATIVE="1.12"
export NEXT_PUBLIC_BUNDLE="${NEXT_PUBLIC_BUNDLE:-$(date -u +%Y%m%d%H%M%S)}"
# fichiers du site dont l'app a besoin (décor de la vue 3D, fond des discussions) : l'export ne sert que appli/public
rm -rf public && mkdir -p public/brand && cp -R ../public/3d public/ && cp ../public/brand/chat-pattern-*.svg public/brand/ && cp -R ../public/ocr public/ # OCR des demandes importées, hors ligne
(cd .. && ./node_modules/.bin/next build appli)
dest=../public/downloads/appli
mkdir -p "$dest"
rm -f "$dest"/*.zip
zip_name="$NEXT_PUBLIC_BUNDLE.zip"
(cd out && zip -qr -X "../$dest/$zip_name" .)
sum=$(shasum -a 256 "$dest/$zip_name" | cut -d' ' -f1)
printf '{"version":"%s","url":"/downloads/appli/%s","checksum":"%s","minNative":"%s"}\n' "$NEXT_PUBLIC_BUNDLE" "$zip_name" "$sum" "$MIN_NATIVE" > "$dest/latest.json"
ls -l "$dest"; cat "$dest/latest.json"
