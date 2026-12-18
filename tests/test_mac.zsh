#!/bin/zsh -f
# A hosted runner gets a throwaway, canonical home. The only positive Trash
# request moves the synthetic log created below. No existing bottle is used.
set -eu
[[ "${GITHUB_ACTIONS:-}" == true && "$(uname -s)" == Darwin ]] || exit 2
bundle=(Local-build.*/Drift.app/Contents(N/))
(( ${#bundle} == 1 )) || exit 1
resources="$PWD/$bundle[1]/Resources"
binary="$PWD/$bundle[1]/MacOS/Drift"
scratch=$(mktemp -d "${RUNNER_TEMP}/DriftFixture.XXXXXXXX")
export HOME="${scratch:A}"
base="$HOME/Library/Application Support/Drift"
id=drift-test-$$
log="$base/Logs/$id.log"
steam="$base/Bottles/$id/drive_c/Program Files (x86)/Steam"
mkdir -p "$steam" "$base/Logs"
print -r -- 'Synthetic log for native cleanup test' > "$log"
print -r -- 'Synthetic Steam file' > "$steam/steam.exe"
run_drift() { /bin/zsh -f "$resources/engine.zsh" "$1" "$id" dxmt "${2:-}" }
scan=$(run_drift storage)
print -r -- "$scan"
key=$(stat -f '%d:%i' "$log")
steam_key=$(stat -f '%d:%i' "$steam")
[[ "$scan" == *$'log\t'*"$key"* && "$scan" == *$'steam32\t'*"$steam_key"* ]] || exit 1
if "$binary" --trash-drift-item log "$id" 0:0; then exit 1; fi
if "$binary" --trash-drift-item bad "$id" "$key"; then exit 1; fi
[[ -f "$log" ]] || exit 1
run_drift trash "log:$key"
[[ ! -e "$log" && -f "$steam/steam.exe" ]] || exit 1
print 'Native storage and Trash smoke test passed.'
