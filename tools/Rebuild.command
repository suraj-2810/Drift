#!/bin/zsh -f
# Optional local build from the Objective-C source and packaged web resources.
set -eu
cd "${0:A:h}"
if [[ $(uname -m) != arm64 ]]; then
  print -u2 "Run this build on an Apple silicon Mac in a native Terminal."
  exit 1
fi
if ! xcrun --find clang >/dev/null 2>&1; then
  print -u2 "Install Apple's Command Line Tools with xcode-select --install, then rerun this script."
  exit 1
fi
output=$(mktemp -d "$PWD/Local-build.XXXXXXXX")
bundle="$output/Drift.app"
mkdir -p "$bundle/Contents/MacOS"
cp Drift.app/Contents/Info.plist "$bundle/Contents/"
ditto Drift.app/Contents/Resources "$bundle/Contents/Resources"
xcrun clang -arch arm64 -mmacosx-version-min=15.0 -fobjc-arc -fblocks -O2 \
    -framework Cocoa -framework WebKit Source/Drift.m -o "$bundle/Contents/MacOS/Drift"
codesign --force --sign - "$bundle"
codesign --verify --strict "$bundle"
print "Built $bundle"
open -R "$bundle"
