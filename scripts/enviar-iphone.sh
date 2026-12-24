#!/usr/bin/env bash
# Compila, firma y sube la app de iPhone a TestFlight desde la Mac, sin usar las Mac de GitHub.
# Desde la carpeta del repo:  APPLE_TEAM_ID=XXXXXXXXXX bash scripts/enviar-iphone.sh [número de build]
# Firma con la cuenta de Apple abierta en Xcode (Settings, Accounts): la clave de la API con rol App Manager no puede firmar para la tienda.
# Necesita Xcode y Node 24, y la Mac desbloqueada. Usa un número de build mayor en cada envío (por defecto, la fecha y la hora).
set -euo pipefail
cd "$(dirname "$0")/.."
BUILD="${1:-$(date -u +%Y%m%d%H%M)}"
TEAM_ID="${APPLE_TEAM_ID:-}"; [ -n "$TEAM_ID" ] || read -rp "Team ID: " TEAM_ID
[ "$(node -p 'process.versions.node.split(".")[0]')" -ge 24 ] || { echo "Hace falta Node 24 o más nuevo."; exit 1; }

(cd apps/app && npm ci && npm run build && npx cap sync ios)
VERSION=$(node -p "require('./apps/app/package.json').version")
OUT=$(mktemp -d)
AUTH=(-allowProvisioningUpdates)

xcodebuild archive -project apps/ios/App/App.xcodeproj -scheme App -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$OUT/App.xcarchive" "${AUTH[@]}" \
  DEVELOPMENT_TEAM="$TEAM_ID" CODE_SIGN_STYLE=Automatic MARKETING_VERSION="$VERSION" CURRENT_PROJECT_VERSION="$BUILD"

cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>destination</key><string>upload</string>
  <key>teamID</key><string>${TEAM_ID}</string>
  <key>signingStyle</key><string>automatic</string>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$OUT/App.xcarchive" -exportOptionsPlist "$OUT/ExportOptions.plist" \
  -exportPath "$OUT/export" "${AUTH[@]}"
echo "Listo: versión $VERSION, build $BUILD. Aparece en TestFlight en unos minutos."
