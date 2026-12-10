#!/bin/bash
set -euo pipefail

cd "$(dirname "$0")"

# nvm è una funzione di shell: in uno script va caricata esplicitamente
export NVM_DIR="$HOME/.nvm"
. "$NVM_DIR/nvm.sh"
nvm use 22

# node-gyp deve usare il Python di sistema, non quello di un eventuale virtualenv
export npm_config_python=/usr/bin/python3

rm -rf node_modules
npm install
npm run desktop:install
