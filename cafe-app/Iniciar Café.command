#!/bin/bash
# Doble clic para abrir Café · Gestión. Deja esta ventana abierta mientras usas la app.
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  for p in /opt/homebrew/bin /usr/local/bin; do [ -x "$p/node" ] && export PATH="$p:$PATH"; done
fi
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo "  Falta instalar Node.js (es gratis y se instala una sola vez)."
  echo "  Se abrirá la página de descarga: elige la versión LTS, instálala y vuelve a abrir este archivo."
  echo ""
  open "https://nodejs.org/es/download"
  read -n 1 -s -r -p "  Presiona cualquier tecla para cerrar..."
  exit 1
fi
exec node --no-warnings server/server.js --abrir
