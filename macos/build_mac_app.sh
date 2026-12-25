#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Realm of Westeros: Catan — Native macOS App Bundle Builder
# Compiles AppKit + WKWebView Swift binary, generates Apple squircle AppIcon.icns,
# embeds production web assets + multiplayer WebSocket server, and ad-hoc signs
# WesterosCatan.app for standalone macOS execution.
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"

APP_NAME="WesterosCatan"
APP_BUNDLE="${PROJECT_ROOT}/${APP_NAME}.app"
CONTENTS_DIR="${APP_BUNDLE}/Contents"
MACOS_BIN_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"
EMBEDDED_APP_DIR="${RESOURCES_DIR}/app"
BUILD_TMP="${SCRIPT_DIR}/build"

echo "==> [1/6] Checking production client & server builds..."
if [[ "${1:-}" == "--rebuild" ]] || [[ ! -f "${PROJECT_ROOT}/dist/index.html" ]] || [[ ! -f "${PROJECT_ROOT}/dist-server/server/index.js" ]]; then
  echo "    Running 'npm run build' in ${PROJECT_ROOT}..."
  (cd "${PROJECT_ROOT}" && npm run build)
fi

if [[ ! -f "${PROJECT_ROOT}/dist/index.html" ]]; then
  echo "ERROR: Missing ${PROJECT_ROOT}/dist/index.html after build." >&2
  exit 1
fi
if [[ ! -f "${PROJECT_ROOT}/dist-server/server/index.js" ]]; then
  echo "ERROR: Missing ${PROJECT_ROOT}/dist-server/server/index.js after build." >&2
  exit 1
fi

echo "==> [2/6] Preparing ${APP_NAME}.app bundle hierarchy..."
rm -rf "${APP_BUNDLE}" "${BUILD_TMP}"
mkdir -p "${MACOS_BIN_DIR}" "${EMBEDDED_APP_DIR}/node_modules" "${BUILD_TMP}"

cp "${SCRIPT_DIR}/Info.plist" "${CONTENTS_DIR}/Info.plist"
printf 'APPL????' > "${CONTENTS_DIR}/PkgInfo"
/usr/bin/plutil -lint "${CONTENTS_DIR}/Info.plist" >/dev/null

echo "==> [3/6] Rendering minimalist Liquid-Glass Iron Throne AppIcon.icns..."
ICONSET_DIR="${BUILD_TMP}/AppIcon.iconset"
ICON_PREVIEW="${BUILD_TMP}/AppIcon_preview.png"
/usr/bin/swift "${SCRIPT_DIR}/generate_icon.swift" "${ICONSET_DIR}" "${ICON_PREVIEW}" >/dev/null
/usr/bin/iconutil -c icns "${ICONSET_DIR}" -o "${RESOURCES_DIR}/AppIcon.icns"

echo "==> [4/6] Compiling native Swift AppKit + WebKit binary..."
ARM64_BIN="${BUILD_TMP}/${APP_NAME}_arm64"
X86_64_BIN="${BUILD_TMP}/${APP_NAME}_x86_64"
FINAL_BIN="${MACOS_BIN_DIR}/${APP_NAME}"

if /usr/bin/swiftc -O -target arm64-apple-macos13.0 -framework Cocoa -framework WebKit "${SCRIPT_DIR}/WesterosCatanApp.swift" -o "${ARM64_BIN}" 2>/dev/null \
   && /usr/bin/swiftc -O -target x86_64-apple-macos13.0 -framework Cocoa -framework WebKit "${SCRIPT_DIR}/WesterosCatanApp.swift" -o "${X86_64_BIN}" 2>/dev/null; then
  /usr/bin/lipo -create -output "${FINAL_BIN}" "${ARM64_BIN}" "${X86_64_BIN}"
  echo "    Built Universal macOS binary (arm64 + x86_64)."
else
  /usr/bin/swiftc -O -framework Cocoa -framework WebKit "${SCRIPT_DIR}/WesterosCatanApp.swift" -o "${FINAL_BIN}"
  echo "    Built native host architecture macOS binary ($(uname -m))."
fi
chmod +x "${FINAL_BIN}"

echo "==> [5/6] Bundling self-contained frontend, WebSocket server & runtime modules..."
cp -R "${PROJECT_ROOT}/dist" "${EMBEDDED_APP_DIR}/dist"
cp -R "${PROJECT_ROOT}/dist-server" "${EMBEDDED_APP_DIR}/dist-server"
cp "${PROJECT_ROOT}/package.json" "${EMBEDDED_APP_DIR}/package.json"

if [[ -d "${PROJECT_ROOT}/node_modules/ws" ]]; then
  cp -R "${PROJECT_ROOT}/node_modules/ws" "${EMBEDDED_APP_DIR}/node_modules/ws"
else
  echo "ERROR: Missing ${PROJECT_ROOT}/node_modules/ws (run npm install first)." >&2
  exit 1
fi

# Strip any Finder metadata files before signing & clean intermediate build files (keeping gitignored AppIcon_preview.png)
find "${APP_BUNDLE}" -name ".DS_Store" -delete
rm -rf "${ICONSET_DIR}" "${ARM64_BIN}" "${X86_64_BIN}"

echo "==> [6/6] Ad-hoc codesigning & verifying ${APP_NAME}.app..."
/usr/bin/codesign --force --deep --sign - "${APP_BUNDLE}"
/usr/bin/codesign --verify --deep --strict "${APP_BUNDLE}"

echo ""
echo "=============================================================================="
echo "  Successfully built ${APP_BUNDLE}"
echo "  Binary : $(/usr/bin/file -b "${FINAL_BIN}")"
echo "  Size   : $(/usr/bin/du -sh "${APP_BUNDLE}" | awk '{print $1}')"
echo "  Launch : open \"${APP_BUNDLE}\""
echo "=============================================================================="
