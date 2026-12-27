#!/bin/sh
# Pobiera Litestream (ciągła kopia SQLite) do bin/; suma kontrolna chroni przed podmianą pliku
set -eu
f=$(mktemp)
curl -sSfL --retry 3 -o "$f" https://github.com/benbjohnson/litestream/releases/download/v0.3.13/litestream-v0.3.13-linux-amd64.tar.gz
echo "eb75a3de5cab03875cdae9f5f539e6aedadd66607003d9b1e7a9077948818ba0  $f" | sha256sum -c -
mkdir -p bin && tar xzf "$f" -C bin litestream && rm "$f"
