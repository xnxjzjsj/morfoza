#!/bin/sh
# Buduje postać od zera w pustym katalogu roboczym (ok. minuty). Python potrzebuje numpy, scipy, pillow i bpy.
# MAKEHUMAN=katalog MakeHuman BP3D=katalog z danymi BodyParts3D PY=python figura/wszystko.sh KATALOG
set -e
G=$(cd "$(dirname "$0")" && pwd); mkdir -p "$1"; cd "$1"
for s in body wczytaj powloka skora rejestr mapa; do "${PY:-python3}" -B "$G/$s.py"; done
"${PY:-python3}" -B "$G/build.py" .42
cp body.bin body.webp zones.png bones.js "$G/../src/figures/"
