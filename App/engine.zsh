#!/bin/zsh -f
# Drift's local command dispatcher. Arguments arrive as a native argv array.
emulate -R zsh
setopt PIPE_FAIL
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=en_US.UTF-8
unset CDPATH WINEPREFIX WINEARCH WINEDLLOVERRIDES WINESERVER WINELOADER

fail() { print -ru2 -- "$1"; exit 1; }
action=$1
bottle=$2
graphics=$3
argument=$4
fps=${5:-0}
effects=${6:-off}
[[ "$bottle" =~ '^[a-z0-9-]{1,50}$' ]] || fail "Invalid bottle."
case "$graphics" in
  dxmt|dxvk|vkd3d|wine|d3dmetal) ;;
  *) fail "Choose a graphics backend in Bottle settings." ;;
esac
case "$fps" in
  0|30|60|120) ;;
  *) fail "Choose an available frame limit." ;;
esac
case "$effects" in
  off|hud|scale|both) ;;
  *) fail "Choose an available display setting." ;;
esac

base="$HOME/Library/Application Support/Drift"
engines="$base/Engines"
prefix="$base/Bottles/$bottle"
logs="$base/Logs"
log="$logs/$bottle.log"
# The install lock permits a single download. Read only its local marker
# and archive length on each tick, without spawning system utilities.
archive_size() {
  local -A entry
  if [[ ! -f "$archive" ]]; then
    print 0
  elif zmodload -F zsh/stat b:zstat 2>/dev/null && zstat -H entry "$archive" 2>/dev/null; then
    print -r -- "$entry[size]"
  else
    stat -f %z "$archive" 2>/dev/null || print 0
  fi
}
if [[ "$action" == progress || "$action" == cancel ]]; then
  build=""
  [[ -r "$engines/active-build" ]] && build=$(<"$engines/active-build")
  if [[ "$build" != arm64 && "$build" != x86_64 ]]; then
    if [[ "$action" == cancel ]]; then fail "Download is starting. Try Pause again."; fi
    print -rl -- download 0
    exit 0
  fi
  if [[ "$action" == cancel ]]; then
    : > "$engines/$build.cancel" || fail "Could not pause the download."
  else
    archive="$engines/$build-16.0.zip.part"
    phase="$engines/$build.phase"
    stage=download
    [[ -r "$phase" ]] && stage=$(<"$phase")
    print -r -- "$stage"
    archive_size
  fi
  exit 0
fi
if [[ "$action" == activity ]]; then
  [[ -r "$log" ]] && tail -n 250 "$log" | awk '/^\[Drift\]/' | tail -n 10
  exit 0
fi
steamDir="$prefix/drive_c/Program Files (x86)/Steam"
[[ -f "$steamDir/steam.exe" || ! -f "$prefix/drive_c/Program Files/Steam/steam.exe" ]] ||
  steamDir="$prefix/drive_c/Program Files/Steam"
if [[ "$action" != checkup && ( ! -d "$engines" || ! -d "$base/Bottles" || ! -d "$logs" ) ]]; then
  mkdir -p "$engines" "$base/Bottles" "$logs" || fail "Cannot create the Drift data folders."
fi
os=$(sw_vers -productVersion) || fail "Cannot read the macOS version."
major=${os%%.*}
[[ $major == <-> && $major -ge 15 ]] || fail "This release needs macOS 15 or newer."
free_kb() {
  local target="$base"
  [[ -d "$target" ]] || target="$HOME"
  df -Pk "$target" 2>/dev/null | awk 'END {if ($4 ~ /^[0-9]+$/) print $4}'
}

# Release hashes are pinned to the publisher's v16.0 SHA256SUMS.
if (( major >= 27 )); then
  build=arm64
  package=MetalSharp-Wine.app
  bytes=1591293597
  digest=df8a2f93ec853f5a87065ced30041900238e8be8a7bac155476d0621c8bd9dc1
else
  build=x86_64
  package=MetalSharp-Wine-x86_64.app
  bytes=1612130335
  digest=9f7ab576b7c0deaaedf8cb7e9ebcd0301836b38683ec9fd7eed6255f30778e63
fi
url="https://github.com/metalsharp/MetalSharp-Wine/releases/download/v16.0/MetalSharp-Wine-16.0-$build.zip"
archive="$engines/$build-16.0.zip.part"
phase="$engines/$build.phase"
cancel="$engines/$build.cancel"
destination="$engines/$package"
runtime=""
for candidate in "$destination" "$HOME/Applications/$package" "/Applications/$package"; do
  if [[ -x "$candidate/Contents/MacOS/wine" ]]; then
    runtime="$candidate"
    break
  fi
done

if [[ "$action" == inspect || "$action" == checkup ]]; then
  chip=$(sysctl -n machdep.cpu.brand_string 2>/dev/null) || chip="Apple silicon"
  ready=0
  steam=0
  [[ -f "$prefix/system.reg" && -d "$prefix/drive_c" ]] && ready=1
  [[ -f "$steamDir/steam.exe" ]] && steam=1
  free=$(free_kb)
  if [[ "$action" == inspect ]]; then
    print -rl -- "$os" "$chip" "$build" "$runtime" "$bytes" "$free" "$ready" "$steam" "$prefix"
  fi
  # Read names only from manifests in this bottle. Manifests are data, never code.
  manifests=("$steamDir"/steamapps/appmanifest_<->.acf(N.))
  unreadable=0
  readable=()
  for manifest in "${manifests[@]}"; do
    if [[ -r "$manifest" ]]; then
      readable+=("$manifest")
    else
      (( ++unreadable ))
    fi
  done
fi
scan_games() {
  (( ${#readable} )) || return 0
  LC_ALL=C awk -F'"' -v details="$1" '
      function emit() {
        if (id !~ /^[1-9][0-9]*$/ || length(id)>10 || id=="228980" || flags<4 || !(int(flags/4)%2)) return
        gsub(/[[:cntrl:]]/, " ", name)
        gsub(/[[:cntrl:]]/, " ", folder)
        if (details) print id "\t" folder
        else if (name!="") print id "\t" name
      }
      FNR == 1 { emit(); id=""; name=""; flags=0; folder="" }
      tolower($2) == "appid" { id=$4 }
      tolower($2) == "name" { name=$4 }
      tolower($2) == "stateflags" { flags=$4+0 }
      tolower($2) == "installdir" { folder=$4 }
      END { emit() }' "${readable[@]}"
}
if [[ "$action" == inspect ]]; then
  scan_games 0 2>/dev/null
  exit 0
fi

# Discover local executables on request. Avoid deep walks, link targets,
# Steam game trees and known maintenance tools. This never launches a file.
if [[ "$action" == programs ]]; then
  count=0
  for root in "$prefix/drive_c/Program Files" "$prefix/drive_c/Program Files (x86)"; do
    [[ -d "$root" && "${root:A}" == "$root" ]] || continue
    for dir in "$root" "$root"/*(N/); do
      case "${dir:t:l}" in
        steam|"common files"|"windows nt"|"internet explorer"|"windows media player") continue ;;
      esac
      dirs=("$dir")
      [[ "$dir" == "$root" ]] || dirs+=("$dir"/*(N/))
      for sub in "${dirs[@]}"; do
        for exe in "$sub"/*.[eE][xX][eE](N.); do
          [[ -r "$exe" && "$exe" != *[[:cntrl:]]* ]] || continue
          case "${exe:t:l}" in
            unins*|*uninstall*|*setup*|*crash*|*updater*|*helper*|*redist*) continue ;;
          esac
          print -r -- "$exe"
          (( ++count >= 200 )) && exit 0
        done
      done
    done
  done
  exit 0
fi
if [[ "$action" == shortcuts ]]; then
  # Only return indexes of missing EXEs, never the contents of a file.
  index=0
  for exe in "${(@f)argument}"; do
    [[ -f "$exe" && -r "$exe" ]] || print -r -- "$index"
    (( ++index ))
  done
  exit 0
fi

# On demand only. No network calls, launches, registry changes or game writes.
if [[ "$action" == checkup ]]; then
  report() {
    if [[ "$argument" != summary ]]; then
      print -r -- "$1"$'\t'"$2"$'\t'"$3"
    fi
  }
  memory=$(sysctl -n hw.memsize 2>/dev/null)
  machine="$chip · macOS $os"
  [[ "$memory" == <-> ]] && machine+=" · $(( memory / 1073741824 )) GiB memory"
  report info "Mac" "$machine"
  disk="Free space unknown"
  if [[ "$free" == <-> ]]; then
    disk="$(( free / 1048576 )) GiB free"
    if (( free < 8388608 )); then
      report warn "Storage" "$disk on the Drift volume. Leave room for Steam updates and setup."
    else
      report info "Storage" "$disk on the Drift volume. Check Steam’s Storage page for other drives."
    fi
  else
    report warn "Storage" "Check free space in Finder."
  fi
  translation="FEX build"
  if [[ "$build" == x86_64 ]]; then
    if arch -x86_64 /usr/bin/true 2>/dev/null; then
      translation="Rosetta ready"
      report ok "Rosetta" "An Intel test process completed."
    else
      translation="Check Rosetta"
      report warn "Rosetta" "macOS could not run an Intel process. Install Rosetta when prompted."
    fi
  fi
  wineState="Wine missing"
  if [[ -z "$runtime" ]]; then
    report warn "MetalSharp Wine" "No $build runtime found. Choose Install Wine in Library."
  elif ! codesign --verify "$runtime" >/dev/null 2>&1; then
    wineState="Check Wine signature"
    report warn "MetalSharp Wine" "The macOS signature check failed. Check the runtime before launching."
  elif [[ ! -x "$runtime/Contents/MacOS/wineserver" ]]; then
    wineState="Check Wine server"
    report warn "MetalSharp Wine" "Wine is present, but its wineserver executable is missing."
  else
    wineState="Wine verified"
    origin="Applications"
    [[ "$runtime" == "$destination" ]] && origin="Drift data"
    report ok "MetalSharp Wine" "$build · $origin · Wine and wineserver found. The bundle signature passed."
  fi
  driveState="Bottle pending"
  if (( ! ready )); then
    report info "Windows drive" "Prepare this bottle or launch a Windows app to create its drive."
  elif [[ ! -w "$prefix/drive_c" || ! -w "$prefix/system.reg" ]]; then
    driveState="Check drive access"
    report warn "Windows drive" "The Windows drive or registry file is read-only."
  else
    driveState="Drive ready"
    report ok "Windows drive" "The registry and C: drive are present and writable."
  fi
  steamState="Steam missing"
  apps="$steamDir/steamapps"
  if (( ! steam )); then
    report info "Windows Steam" "Steam is missing from the default installation folders."
  elif [[ ! -s "$steamDir/steam.exe" || ! -r "$steamDir/steam.exe" ]]; then
    steamState="Check Steam files"
    report warn "Windows Steam" "Steam.exe is empty or unreadable. Check the Steam installation."
  elif [[ ! -w "$steamDir" || ( -d "$apps" && ! -w "$apps" ) ]]; then
    steamState="Check Steam access"
    report warn "Windows Steam" "The Steam folder or library is read-only. Downloads may fail."
  else
    steamState="Steam found"
    report ok "Windows Steam" "Steam.exe is readable and its installation folder is writable."
  fi
  count=0
  missing=0
  editions=()
  scan=ok
  installed=$(scan_games 1 2>/dev/null) || scan=failed
  for line in "${(@f)installed}"; do
    id=${line%%$'\t'*}
    dir=${line#*$'\t'}
    [[ "$id" == <-> ]] || continue
    (( ++count ))
    if [[ -z "$dir" || "$dir" == */* || "$dir" == . || "$dir" == .. || ! -d "$apps/common/$dir" || ! -r "$apps/common/$dir" ]]; then
      (( ++missing ))
      continue
    fi
    case "$id" in
      1426210) editions+=("Full game") ;;
      2995920) editions+=("Friend’s Pass") ;;
    esac
  done
  if [[ "$scan" != ok || "$unreadable" != 0 || ( -d "$apps" && ! -r "$apps" ) ]]; then
    report warn "Default library" "Some Steam manifests could not be read. Refresh after downloads finish."
    games="Check library access"
  elif (( missing )); then
    games="$missing of $count game folders missing"
    report warn "Default library" "$games or unreadable. Check Steam → Properties → Installed Files."
  else
    games="$count game folders"
    report info "Default library" "$count installed game entries matched to folders. Other drives are excluded."
  fi
  edition="No local match"
  if (( ${#editions} )); then
    edition=${(j: + :)editions}
    report ok "It Takes Two" "$edition · Installation folder found in the default library."
  fi
  if [[ "$argument" == summary ]]; then
    print -rl -- "$machine" "$disk · $wineState · $translation" "$driveState · $steamState · $games"
    (( ${#editions} )) && print -r -- "It Takes Two · $edition"
  fi
  exit 0
fi

if [[ "$action" == help ]]; then
  open "https://github.com/metalsharp/MetalSharp-Wine/releases/tag/v16.0"
  exit $?
fi
if [[ "$action" == folder ]]; then
  open "$base"
  exit $?
fi
if [[ "$action" == logs ]]; then
  touch "$log" && open -a TextEdit "$log"
  exit $?
fi
if [[ "$action" == reveal ]]; then
  [[ -d "$prefix/drive_c" ]] || fail "Set up this bottle first."
  open "$prefix/drive_c"
  exit $?
fi

zmodload zsh/system || fail "The macOS file locking module is unavailable."
take_lock() {
  touch "$1" || fail "Cannot write the lock file."
  zsystem flock -t 0 -f lock_fd "$1" 2>/dev/null || fail "A setup task is already running. Try again when it finishes."
}
if [[ "$action" == verifyEmpty ]]; then
  take_lock "$base/Bottles/$bottle.lock"
  [[ "$bottle" != main && ! -e "$prefix" && ! -L "$prefix" && -r "$base/Bottles" ]] ||
    fail "This drive is present or unavailable. Refresh Storage first."
  exit 0
fi
if [[ "$action" == storage || "$action" == trash ]]; then
  source "${0:A:h}/storage.zsh" || fail "Cannot open the Storage module."
  exit 0
fi
check_cancel() {
  [[ ! -e "$cancel" ]] || fail "Download paused. Choose Install Wine to resume."
}

install_engine() {
  take_lock "$engines/install.lock"
  [[ -z "$runtime" ]] || return 0
  [[ ! -e "$destination" ]] || fail "An incomplete engine exists. Check the Engines folder in Drift data."
  local available=$(free_kb)
  [[ "$available" == <-> ]] && (( available >= 8388608 )) || fail "Check available space. Allow at least 8 GiB for the download and unpacking."
  rm -f "$cancel"
  print download > "$phase" || fail "Cannot write download status."
  print -r -- "$build" > "$engines/active-build" || fail "Cannot write download status."
  local downloaded=$(archive_size)
  if (( downloaded < bytes )); then
    curl --fail --location --silent --show-error --proto '=https' --proto-redir '=https' \
      --connect-timeout 30 --retry 3 --speed-time 90 --speed-limit 512 \
      --continue-at - --output "$archive" --write-out '%{response_code}' "$url" \
      </dev/null >"$engines/http-status" 2>>"$logs/download.log" &
    local transfer=$!
    while kill -0 "$transfer" 2>/dev/null; do
      if [[ -f "$cancel" ]]; then
        kill "$transfer" 2>/dev/null
        wait "$transfer" 2>/dev/null
        check_cancel
      fi
      sleep 1
    done
    wait "$transfer"
    local code=$?
    local http=$(<"$engines/http-status")
    rm -f "$engines/http-status"
    if (( code != 0 )); then
      if (( code == 33 || code == 36 )) || [[ "$http" == 416 && "$downloaded" != 0 ]]; then
        rm -f "$archive"
        fail "The server could not resume the download. Retry to start a new copy."
      fi
      fail "Wine download interrupted (curl $code). Check the connection and retry, or install from the release page."
    fi
  fi
  check_cancel
  print verify > "$phase"
  local actual=$(shasum -a 256 "$archive" | awk '{print $1}')
  if [[ "$actual" != "$digest" ]]; then
    rm -f "$archive"
    fail "Wine did not match the published SHA-256 checksum. The download was rejected. Retry or use the release page."
  fi
  check_cancel
  print extract > "$phase"
  staging=$(mktemp -d "$engines/.unpack.XXXXXXXX") || fail "Cannot make a staging folder."
  trap '[[ -z "$staging" ]] || rm -rf -- "$staging"' EXIT
  ditto -x -k "$archive" "$staging" || fail "Cannot unpack Wine. Check disk space and retry."
  local unpacked="$staging/$package"
  if [[ ! -x "$unpacked/Contents/MacOS/wine" ]]; then
    local -a matches
    matches=("$staging"/*/"$package"(N/))
    (( ${#matches} == 1 )) || fail "The archive did not contain the expected Wine app."
    unpacked=$matches[1]
  fi
  [[ -x "$unpacked/Contents/MacOS/wine" ]] || fail "The Wine executable is missing."
  codesign --verify "$unpacked" 2>>"$logs/download.log" || fail "The Wine app failed the macOS signature check."
  check_cancel
  mv "$unpacked" "$destination" || fail "Could not place Wine in the Engines folder."
  rm -f "$archive" "$phase" "$engines/active-build"
  print "Wine installed."
}
if [[ "$action" == install ]]; then
  install_engine
  exit $?
fi

[[ -n "$runtime" ]] || fail "Install MetalSharp Wine first."
wine="$runtime/Contents/MacOS/wine"
export WINEPREFIX="$prefix" GRAPHICS_BACKEND="$graphics"
if [[ "$build" == x86_64 ]]; then
  arch -x86_64 /usr/bin/true 2>/dev/null || fail "Install Rosetta using the macOS prompt or run softwareupdate --install-rosetta in Terminal."
  export WINEMSYNC=1
  export D3DMETAL_RUNTIME_DIR="$runtime/Contents/share/metalsharp/runtime/d3dmetal-gptk3"
  export MULLION_CONFIG="mullion.shaderMetalVersion=320"
  export DXVK_CONFIG="d3d9.shaderModel = 3"
fi
take_lock "$base/Bottles/$bottle.lock"
if [[ -f "$log" ]] && (( $(stat -f %z "$log") > 5242880 )); then
  mv -f "$log" "$log.previous"
fi
note() { print -r -- "[Drift] $(date '+%Y-%m-%d %H:%M:%S')  $*" >> "$log"; }
if [[ "$action" == stop ]]; then
  [[ -f "$prefix/system.reg" ]] || fail "This bottle has not started yet."
  "$runtime/Contents/MacOS/wineserver" -k >>"$log" 2>&1 || fail "No active Wine server found for this bottle."
  note "Stop requested for this bottle."
  exit 0
fi
case "$action" in
  init|cfg|uninstall|steamSetup|steam|store|play|file) ;;
  *) fail "Unknown request." ;;
esac
if [[ "$action" == play || "$action" == store ]]; then
  [[ "$argument" =~ '^[1-9][0-9]{0,9}$' ]] || fail "Use a numeric Steam app ID."
fi
if [[ "$action" == file ]]; then
  [[ "$argument" == /* && -f "$argument" ]] || fail "File missing. Add the shortcut again from its current location."
  [[ "${argument:e:l}" == exe || "${argument:e:l}" == msi ]] || fail "Choose an EXE or MSI file."
fi

if [[ ! -f "$prefix/.drift-ready" || ! -f "$prefix/system.reg" || ! -d "$prefix/drive_c" ]]; then
  mkdir -p "$prefix" || fail "Cannot create the bottle."
  note "Preparing the Windows drive."
  (cd "$prefix" && "$wine" wineboot -i) >>"$log" 2>&1 || fail "Wine could not start this bottle. See the bottle log in Activity."
  # The Wine server can flush its registry after wineboot returns.
  for attempt in {1..12}; do
    [[ -d "$prefix/drive_c" && -f "$prefix/system.reg" ]] && break
    sleep 1
  done
  [[ -d "$prefix/drive_c" && -f "$prefix/system.reg" ]] || fail "Wine setup is incomplete. Retry or check the bottle log."
  touch "$prefix/.drift-ready" || fail "Could not save the bottle state."
  note "Windows drive ready."
fi
if [[ "$action" == init ]]; then
  print "Bottle ready."
  exit 0
fi

# Close the lock before starting long-lived Windows processes. Redirect all file
# descriptors so that the UI never waits on a game or on Steam's background client.
start_windows() {
  local dir=$1 description=$2
  shift 2
  cd "$dir" || fail "Cannot open the working folder."
  note "Starting $description with $graphics$profile."
  zsystem flock -u "$lock_fd"
  (
    "$wine" "$@"
    result=$?
    if (( result != 0 )); then
      note "$description exited with code $result."
    fi
  ) </dev/null >>"$log" 2>&1 &!
  print -r -- "Launch requested for $description."
}
# Steam passes its launch environment to the games it starts. Keep tuning
# out of wineboot, the uninstaller, configuration tools and Steam setup.
profile=""
if [[ "$action" == (play|store|steam) || ( "$action" == file && "${argument:e:l}" == exe ) ]]; then
  if [[ "$effects" == (hud|both) ]]; then
    export MTL_HUD_ENABLED=1
    profile+=" · Metal HUD"
  fi
  if [[ "$graphics" == dxmt ]]; then
    if [[ "$fps" != 0 ]]; then
      profile+=" · $fps FPS cap"
      export MULLION_CONFIG="${MULLION_CONFIG:+$MULLION_CONFIG;}d3d11.preferredMaxFrameRate=$fps;d3d12.preferredMaxFrameRate=$fps"
    fi
    if [[ "$effects" == (scale|both) ]]; then
      profile+=" · MetalFX 1.5x"
      export MULLION_CONFIG="${MULLION_CONFIG:+$MULLION_CONFIG;}d3d11.metalSpatialUpscale=True;d3d11.metalSpatialUpscaleFactor=1.5"
    fi
  elif [[ "$fps" != 0 && "$graphics" == (dxvk|vkd3d) ]]; then
    profile+=" · $fps FPS cap"
    export DXVK_CONFIG="${DXVK_CONFIG:+$DXVK_CONFIG; }dxvk.maxFrameRate = $fps"
    [[ "$graphics" == vkd3d ]] && export VKD3D_FRAME_RATE="$fps"
  fi
fi
case "$action" in
  cfg) start_windows "$prefix" "Wine settings" winecfg ;;
  uninstall) start_windows "$prefix" "Wine uninstaller" uninstaller ;;
  steamSetup)
    installer="$runtime/Contents/share/metalsharp/steam/SteamSetup.exe"
    [[ -f "$installer" ]] || fail "This Wine build lacks SteamSetup.exe. Add Valve’s Windows Steam installer using Run EXE or MSI."
    start_windows "${installer:h}" "Steam installer" "$installer" ;;
  steam|store|play)
    [[ -f "$steamDir/steam.exe" ]] || fail "Install Windows Steam in its default folder first."
    case "$action" in
      steam) start_windows "$steamDir" Steam steam.exe ;;
      store) start_windows "$steamDir" "Steam store $argument" steam.exe "steam://store/$argument" ;;
      play) start_windows "$steamDir" "Steam game $argument" steam.exe "steam://run/$argument" ;;
    esac ;;
  file)
    if [[ "${argument:e:l}" == msi ]]; then
      start_windows "${argument:h}" "MSI installer" msiexec /i "$argument"
    else
      start_windows "${argument:h}" "${argument:t}" "$argument"
    fi ;;
esac
