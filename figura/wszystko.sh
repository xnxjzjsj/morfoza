#!/bin/sh
# Buduje postać od zera w pustym katalogu roboczym (kilka minut). Python potrzebuje numpy, scipy, pillow i bpy.
# MAKEHUMAN=katalog MakeHuman BP3D=katalog z danymi BodyParts3D MHR=katalog z rig.npz i lod1.npz PY=python figura/wszystko.sh KATALOG
set -e
G=$(cd "$(dirname "$0")" && pwd); O="$G/../src/figures"; mkdir -p "$1"; cd "$1"; run() { f=$1; shift; "${PY:-python3}" -B "$G/$f.py" "$@"; }
# Kształt ciała, mięśnie i obrazki
for s in body wczytaj powloka skora rejestr mapa; do run $s; done
run build .42
cp body.webp zones.png "$O/"
# Szkielet, wagi i kształt w ruchu. Poprawki liczą się na pozach z moves.js, więc po większej zmianie póz wystarczy powtórzyć od pozy.mjs
run dopasuj; run kosci; run zapisz "$O"
node "$G/pozy.mjs"; run popr; run pakuj "$O" .03; run zapisz "$O"
