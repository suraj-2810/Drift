# Loaded by engine.zsh only for on-demand scans and confirmed cleanup.
# Keys are also independently resolved by the native Trash helper.
typeset -A targets
targets=(
  wine-arm "$engines/MetalSharp-Wine.app"
  wine-intel "$engines/MetalSharp-Wine-x86_64.app"
  partial-arm "$engines/arm64-16.0.zip.part"
  partial-intel "$engines/x86_64-16.0.zip.part"
  download-log "$logs/download.log"
  log "$log"
  old-log "$log.previous"
  drive "$prefix"
  steam32 "$prefix/drive_c/Program Files (x86)/Steam"
  steam64 "$prefix/drive_c/Program Files/Steam"
)
safe_item() {
  local item=$1
  [[ -e "$item" && -O "$item" && ! -L "$item" && "$item" == "${item:A}" ]]
}
identity_of() {
  stat -f '%d:%i' "$1" 2>/dev/null
}
measure() {
  local kind=$1 item=$2 usage amount key
  [[ -e "$item" || -L "$item" ]] || return 0
  # Never follow links into external libraries. Unknown sizes are read-only.
  amount=unknown
  key=none
  if safe_item "$item" && usage=$(du -skx "$item" 2>/dev/null); then
    amount=${usage%%[[:space:]]*}
    if [[ "$amount" == <-> ]]; then
      key=$(identity_of "$item") || key=none
    fi
  fi
  print -r -- "$kind"$'\t'"$amount"$'\t'"$key"
}
# One walk covers the active drive, Steam and the largest Program Files
# folders. Folder breakdowns are informational and cannot be trash targets.
measure_drive() {
  local detail line amount dir leaf kind item key
  local -A sizes
  local -a breakdown
  [[ -e "$prefix" || -L "$prefix" ]] || return 0
  if safe_item "$prefix" && [[ -d "$prefix" ]] &&
      detail=$(du -kx -d 3 "$prefix" 2>/dev/null); then
    for line in "${(@f)detail}"; do
      amount=${line%%[[:space:]]*}
      dir=${line#*$'\t'}
      [[ "$amount" == <-> && "$dir" != *[[:cntrl:]]* ]] || continue
      case "$dir" in
        "$prefix") sizes[drive]=$amount ;;
        "$targets[steam32]") sizes[steam32]=$amount ;;
        "$targets[steam64]") sizes[steam64]=$amount ;;
        "$prefix/drive_c/Program Files/"*|"$prefix/drive_c/Program Files (x86)/"*)
          leaf=${dir:t}
          [[ "$dir" == */"Program Files/$leaf" || "$dir" == */"Program Files (x86)/$leaf" ]] || continue
          breakdown+=("$amount"$'\t'"${dir#"$prefix/drive_c/"}") ;;
      esac
    done
  fi
  for kind in drive steam32 steam64; do
    item=$targets[$kind]
    [[ -e "$item" || -L "$item" ]] || continue
    key=none
    amount=unknown
    if [[ -d "$item" && "$sizes[$kind]" == <-> ]] && safe_item "$item"; then
      amount=$sizes[$kind]
      key=$(identity_of "$item") || key=none
    fi
    print -r -- "$kind"$'\t'"$amount"$'\t'"$key"
  done
  if (( ${#breakdown} )); then
    print -rl -- "${breakdown[@]}" | LC_ALL=C sort -rn |
      awk 'NR<=8 {print "program\t" $0}'
  fi
}
if [[ "$action" == storage ]]; then
  print -r -- free$'\t'"$(free_kb)"
  measure_drive
  for kind in wine-arm wine-intel partial-arm partial-intel log old-log download-log; do
    measure "$kind" "$targets[$kind]"
  done
  for item in "$base"/Bottles/*(N/); do
    other=${item:t}
    [[ "$other" != "$bottle" && "$other" =~ '^[a-z0-9-]{1,50}$' ]] || continue
    measure "other-$other" "$item"
  done
  exit 0
fi

[[ "$action" == trash && "$argument" =~ '^[a-z0-9-]+:[0-9]+:[0-9]+$' ]] || fail "Invalid cleanup request."
kind=${argument%%:*}
key=${argument#*:}
item=$targets[$kind]
[[ -n "$item" ]] || fail "Unknown component. Refresh Storage."
for parent in "$base" "$engines" "$base/Bottles" "$logs"; do
  safe_item "$parent" || fail "The data folder is linked or unavailable. Check it in Finder."
done
take_lock "$engines/install.lock"
take_lock "$base/Bottles/$bottle.lock"
if [[ "$kind" == wine-* ]]; then
  for guard in "$base"/Bottles/*.lock(N.); do
    [[ "$guard" == "$base/Bottles/$bottle.lock" ]] || take_lock "$guard"
  done
fi
safe_item "$item" && [[ "$(identity_of "$item")" == "$key" ]] ||
  fail "This item changed or moved. Refresh Storage and check it again."
processes=$(ps -axo comm= 2>/dev/null) || fail "Cannot check running apps. No files moved."
[[ -n "$processes" ]] || fail "Cannot check running apps. No files moved."
if [[ "${(L)processes}" =~ '(^|/|[[:space:]])(wineserver|wine(64)?(-preloader)?|steam\.exe)([[:space:]]|$)' ]]; then
  fail "Quit Steam and all Wine apps first. Wait a few seconds for Wine to exit and try again."
fi
host="${0:A:h}/../MacOS/Drift"
[[ -x "$host" ]] || fail "The Drift Trash helper is missing. Reopen the packaged app."
"$host" --trash-drift-item "$kind" "$bottle" "$key" ||
  fail "macOS could not move this item to Trash. Check access and refresh Storage."
print -r -- "Moved to Trash. Restore in Finder before creating a replacement."
exit 0
