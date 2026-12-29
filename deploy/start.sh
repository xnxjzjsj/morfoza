#!/bin/sh
# Start na serwerze bez trwałego dysku: odtwórz bazę z magazynu, potem kopiuj do niego każdą zmianę.
# Każdy błąd przerywa start: lepiej nie działać, niż przyjmować dane, które znikną, albo nadpisać kopię pustą bazą.
set -eu
for v in DB_PATH REPLICA_ENDPOINT REPLICA_BUCKET REPLICA_KEY_ID REPLICA_KEY; do
  eval "x=\${$v:-}"
  [ -n "$x" ] || { echo "Brak zmiennej $v. Bez niej dane znikałyby po każdym uśpieniu serwera." >&2; exit 1; }
done
# Backblaze pokazuje adres bez https://
case "$REPLICA_ENDPOINT" in http://*|https://*) ;; *) export REPLICA_ENDPOINT="https://$REPLICA_ENDPOINT" ;; esac
# Region jest częścią adresu Backblaze: s3.<region>.backblazeb2.com
REPLICA_REGION=$(echo "$REPLICA_ENDPOINT" | sed -n 's#^https://s3\.\([a-z0-9-]*\)\.backblazeb2\.com/*$#\1#p')
export REPLICA_REGION="${REPLICA_REGION:-us-east-1}"
mkdir -p "$(dirname "$DB_PATH")"
node server/handoff.js || true
bin/litestream restore -config deploy/litestream.yml -if-db-not-exists -if-replica-exists "$DB_PATH"
exec bin/litestream replicate -config deploy/litestream.yml -exec "node server/index.js"
