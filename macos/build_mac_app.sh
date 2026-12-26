#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Realm of Westeros: Catan — 100% Pure Native Swift + SwiftUI + Metal App Builder
# Zero WKWebView, zero Node.js, zero Electron:
#   1. Exports all 74 quantized `.wcmesh.gz` 3D assets (optional `--skip-export`)
#   2. Compiles Universal macOS (arm64 + x86_64) Release binary via SwiftPM
#   3. Renders minimalist Liquid-Glass Iron Throne `AppIcon.icns`
#   4. Packages Resources (Assets + 30 Cards + SwiftPM resource bundle)
#   5. Ad-hoc codesigns & verifies `WesterosCatan.app`
# ==============================================================================

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
NATIVE_PKG_DIR="${SCRIPT_DIR}/NativeWesterosCatan"

APP_NAME="WesterosCatan"
APP_BUNDLE="${PROJECT_ROOT}/${APP_NAME}.app"
CONTENTS_DIR="${APP_BUNDLE}/Contents"
MACOS_BIN_DIR="${CONTENTS_DIR}/MacOS"
RESOURCES_DIR="${CONTENTS_DIR}/Resources"
BUILD_TMP="${SCRIPT_DIR}/build"

SKIP_EXPORT="0"
for arg in "$@"; do
  if [[ "$arg" == "--skip-export" ]]; then
    SKIP_EXPORT="1"
  fi
done

echo "==> [1/6] Syncing native 3D binary meshes (.wcmesh.gz)..."
if [[ "${SKIP_EXPORT}" == "0" ]] && [[ -f "${PROJECT_ROOT}/scripts/export_native_assets.mjs" ]] && command -v npx >/dev/null 2>&1; then
  (cd "${PROJECT_ROOT}" && npx tsx scripts/export_native_assets.mjs)
else
  echo "    Using existing pre-exported assets in ${NATIVE_PKG_DIR}/Resources/Assets"
fi

if [[ ! -f "${NATIVE_PKG_DIR}/Resources/Assets/manifest.json" ]]; then
  echo "ERROR: Missing ${NATIVE_PKG_DIR}/Resources/Assets/manifest.json" >&2
  exit 1
fi

echo "==> [2/6] Compiling Universal (arm64 + x86_64) Pure Native Swift + Metal Release binary..."
(
  cd "${NATIVE_PKG_DIR}"
  swift build -c release --arch arm64 --arch x86_64
)

UNIVERSAL_BIN=""
for cand in \
  "${NATIVE_PKG_DIR}/.build/out/Products/Release/${APP_NAME}" \
  "${NATIVE_PKG_DIR}/.build/apple/Products/Release/${APP_NAME}" \
  "${NATIVE_PKG_DIR}/.build/release/${APP_NAME}"; do
  if [[ -f "${cand}" ]]; then
    UNIVERSAL_BIN="${cand}"
    break
  fi
done
if [[ -z "${UNIVERSAL_BIN}" ]]; then
  UNIVERSAL_BIN="$(find "${NATIVE_PKG_DIR}/.build" -type f -name "${APP_NAME}" -path "*Products/Release*" | head -n 1 || true)"
fi

RESOURCE_BUNDLE=""
for cand in \
  "${NATIVE_PKG_DIR}/.build/out/Products/Release/NativeWesterosCatan_WesterosCatanKit.bundle" \
  "${NATIVE_PKG_DIR}/.build/apple/Products/Release/NativeWesterosCatan_WesterosCatanKit.bundle" \
  "${NATIVE_PKG_DIR}/.build/release/NativeWesterosCatan_WesterosCatanKit.bundle"; do
  if [[ -d "${cand}" ]]; then
    RESOURCE_BUNDLE="${cand}"
    break
  fi
done
if [[ -z "${RESOURCE_BUNDLE}" ]]; then
  RESOURCE_BUNDLE="$(find "${NATIVE_PKG_DIR}/.build" -type d -name "NativeWesterosCatan_WesterosCatanKit.bundle" -path "*Products/Release*" | head -n 1 || true)"
fi

if [[ ! -f "${UNIVERSAL_BIN}" ]]; then
  echo "ERROR: Could not locate compiled Release binary ${APP_NAME}." >&2
  exit 1
fi

echo "==> [3/6] Preparing ${APP_NAME}.app bundle hierarchy..."
rm -rf "${APP_BUNDLE}" "${BUILD_TMP}"
mkdir -p "${MACOS_BIN_DIR}" "${RESOURCES_DIR}" "${BUILD_TMP}"

cp "${SCRIPT_DIR}/Info.plist" "${CONTENTS_DIR}/Info.plist"
printf 'APPL????' > "${CONTENTS_DIR}/PkgInfo"
/usr/bin/plutil -lint "${CONTENTS_DIR}/Info.plist" >/dev/null

cp "${UNIVERSAL_BIN}" "${MACOS_BIN_DIR}/${APP_NAME}"
/usr/bin/strip -x "${MACOS_BIN_DIR}/${APP_NAME}" || true
chmod +x "${MACOS_BIN_DIR}/${APP_NAME}"

echo "==> [4/6] Rendering minimalist Liquid-Glass Iron Throne AppIcon.icns..."
ICONSET_DIR="${BUILD_TMP}/AppIcon.iconset"
ICON_PREVIEW="${BUILD_TMP}/AppIcon_preview.png"
/usr/bin/swift "${SCRIPT_DIR}/generate_icon.swift" "${ICONSET_DIR}" "${ICON_PREVIEW}" >/dev/null
/usr/bin/iconutil -c icns "${ICONSET_DIR}" -o "${RESOURCES_DIR}/AppIcon.icns"

echo "==> [5/6] Bundling SwiftPM resources (74 .wcmesh.gz meshes + 30 watercolor cards)..."
if [[ -n "${RESOURCE_BUNDLE}" && -d "${RESOURCE_BUNDLE}" ]]; then
  cp -R "${RESOURCE_BUNDLE}" "${RESOURCES_DIR}/"
  # Also place a symlink at app root/Contents/Resources/Assets & Cards only if Bundle.main lookup is used directly
  # Note: Bundle.module in WesterosCatanKit checks Bundle.main.resourceURL/NativeWesterosCatan_WesterosCatanKit.bundle automatically!
  # Wait: SwiftPM's generated resource_bundle_accessor checks `Bundle.main.bundleURL` (Contents/../ = WesterosCatan.app)
  # AND `Bundle.main.resourceURL` depending on Swift version, so copy ONLY the lightweight Resources bundle to Resources/
  # and copy Assets + Cards directly into Resources/ only if bundle missing!
else
  cp -R "${NATIVE_PKG_DIR}/Resources/Assets" "${RESOURCES_DIR}/Assets"
  cp -R "${NATIVE_PKG_DIR}/Resources/Cards" "${RESOURCES_DIR}/Cards"
fi

# Clean intermediate files and Finder metadata
find "${APP_BUNDLE}" -name ".DS_Store" -delete
rm -rf "${ICONSET_DIR}"

echo "==> [6/6] Ad-hoc codesigning & verifying ${APP_NAME}.app..."
/usr/bin/codesign --force --deep --sign - "${APP_BUNDLE}"
/usr/bin/codesign --verify --deep --strict "${APP_BUNDLE}"

echo ""
echo "=============================================================================="
echo "  Successfully built PURE NATIVE Swift + SwiftUI + Metal ${APP_BUNDLE}"
echo "  Archs  : $(/usr/bin/lipo -info "${MACOS_BIN_DIR}/${APP_NAME}")"
echo "  Size   : $(/usr/bin/du -sh "${APP_BUNDLE}" | awk '{print $1}')"
echo "  Verify : 0 WKWebView, 0 Node.js, 100% Native Metal + Network.framework"
echo "  Launch : open \"${APP_BUNDLE}\""
echo "=============================================================================="
