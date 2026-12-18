#!/bin/zsh -f
# Package the signed native build without repacking its resources.
set -eu
cd "${0:A:h:h}"
version=$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' App/Info.plist)
bundle=(Local-build.*/Drift.app(N/))
(( ${#bundle} == 1 )) || { print -u2 "Expected one native build."; exit 1; }
out="Drift-$version"
zipfile="Drift-Mac-$version.zip"
mkdir -p dist
[[ ! -e "dist/$zipfile" ]] || { print -u2 "Archive already exists."; exit 1; }
mkdir "dist/$out" "dist/$out/Source"
ditto "$bundle[1]" "dist/$out/Drift.app"
cp Source/Drift.m Source/Trash.h "dist/$out/Source/"
cp docs/Start-Here.txt docs/Checkup.txt "dist/$out/"
cp tools/Rebuild.command "dist/$out/Build.command"
chmod +x "dist/$out/Build.command"
cd dist
codesign --verify --strict "$out/Drift.app"
zip -qry "$zipfile" "$out"
unzip -tq "$zipfile"
mkdir verification
unzip -q "$zipfile" -d verification
codesign --verify --strict "verification/$out/Drift.app"
[[ -x "verification/$out/Drift.app/Contents/MacOS/Drift" && -x "verification/$out/Build.command" ]] || exit 1
shasum -a 256 "$zipfile"
