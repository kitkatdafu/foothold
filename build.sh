#!/bin/sh
# Builds Foothold.app into ./build and opens it, which registers the extension with Safari.
set -e
cd "$(dirname "$0")"
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -quiet -project Foothold/Foothold.xcodeproj -scheme Foothold -configuration Release \
  -derivedDataPath build/derived CODE_SIGN_IDENTITY=- CODE_SIGN_STYLE=Manual DEVELOPMENT_TEAM= build
rm -rf build/Foothold.app
cp -R build/derived/Build/Products/Release/Foothold.app build/
echo "Built build/Foothold.app"
[ "$1" = "--no-open" ] || open build/Foothold.app
