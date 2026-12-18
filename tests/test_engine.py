# Linux fixture only. All installed apps, paths and network responses are simulated.
from pathlib import Path
import json, os, subprocess, sys, tempfile, time

if sys.platform != 'linux':
    raise SystemExit('Run this fixture under Linux or use the repository CI checks.')
fixture=tempfile.TemporaryDirectory(prefix="drift-", dir="/tmp")
root=Path(fixture.name)
prefix=root/'Library/Application Support/Drift'
tools=root/'test-tools'
tools.mkdir()
script=(Path('App')/'engine.zsh').read_text()
release=json.load(open('tests/wine16.json'))
for arch in ['arm64','x86_64']:
    asset=next(a for a in release['assets'] if a['name']==f'MetalSharp-Wine-16.0-{arch}.zip')
    assert asset['browser_download_url'].replace(arch+'.zip','$build.zip') in script
    assert 'digest='+asset['digest'].split(':')[-1] in script
    assert 'bytes='+str(asset['size']) in script
print('Both Wine 16.0 release URLs, SHA256 pins and sizes match upstream metadata.')
script=script.replace('$HOME',str(root)).replace('PATH=/usr/bin',f'PATH="{tools}":/usr/bin').replace('LC_ALL=en_US.UTF-8','LC_ALL=C.UTF-8')
script=script.replace('"/Applications/$package"','"/dev/null/$package"')
(root/'engine.zsh').write_text(script)
(root/'storage.zsh').write_text(Path('App/storage.zsh').read_text().replace('/../MacOS/Drift','/MacOS/Drift'))
def tool(p,msg):
    path=tools/p
    path.parent.mkdir(parents=True,exist_ok=True)
    path.write_text('#!/bin/sh\n'+msg+'\n')
    path.chmod(0o755)
def run(verb,arg='',id='main',graphics='dxmt',ok=True,extra=()):
    p=subprocess.run(['zsh','-f',str(root/'engine.zsh'),verb,id,graphics,arg,*extra],capture_output=True,text=True,timeout=8)
    assert ok==(p.returncode==0),(verb,arg,p.returncode,p.stdout,p.stderr)
    if ok: assert not p.stderr,(verb,p.stderr)
    result=p.stdout if ok else p.stderr
    print(verb,repr(result[:125]))
    return result
tool('df','echo "volume 120000000 20000000 100000000 17% home"')
tool('sw_vers','echo 27.0.1')
tool('sysctl','if [ "$2" = hw.memsize ]; then echo 17179869184; else echo Apple M4; fi')
tool('stat','if [ "$2" = "%d:%i" ]; then exec /usr/bin/stat -c %d:%i "$3"; fi; exec /usr/bin/stat -c %s "$3"')
tool('open','echo "open $*"')
tool('arch','exit 0')
tool('codesign','exit 0')
tool('curl','''while [ $# -gt 0 ]; do
  if [ "$1" = --output ]; then echo archive > "$2"; exit; fi
  shift
done''')
tool('ditto','''folder="$4/MetalSharp-Wine.app/Contents/MacOS"
mkdir -p "$folder"
touch "$folder/wine"
chmod +x "$folder/wine"''')
assert "No arm64 runtime" in run('checkup')
assert not prefix.exists()
initial=run('inspect').splitlines()
assert initial[2:5]==['arm64','','1591293597'] and initial[6:8]==['0','0']
assert 'Install MetalSharp' in run('init',ok=False)
assert 'Invalid bottle' in run('inspect',id='../abc',ok=False)
assert 'graphics' in run('inspect',graphics='other',ok=False)
assert 'frame limit' in run('play','1',extra=['999','hud'],ok=False)
assert 'display' in run('file',extra=['30','bad'],ok=False)
assert 'checksum' in run('install',ok=False).lower()
assert not (prefix/'Engines/arm64-16.0.zip.part').exists()
normal=(tools/'curl').read_text()
tool('curl','''while [ $# -gt 0 ]; do
 if [ "$1" = --output ]; then echo pending > "$2"; exec sleep 10; fi
 shift
done''')
downloading=subprocess.Popen(['zsh','-f',str(root/'engine.zsh'),'install','main','dxmt',''],stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
for tick in range(60):
    if (prefix/'Engines/arm64-16.0.zip.part').exists(): break
    time.sleep(.05)
assert run('progress').strip()=='download\n8'
assert 'already running' in run('install',ok=False)
run('cancel')
_,issue=downloading.communicate(timeout=3)
assert downloading.returncode!=0 and 'paused' in issue
assert (prefix/'Engines/arm64-16.0.zip.part').exists()
tool('curl','printf 503; exit 22')
assert 'interrupted' in run('install',ok=False)
assert (prefix/'Engines/arm64-16.0.zip.part').read_text()=='pending\n'
tool('curl','printf 416; exit 22')
assert 'resume' in run('install',ok=False)
assert not (prefix/'Engines/arm64-16.0.zip.part').exists()
(tools/'curl').write_text(normal)
tool('shasum','echo df8a2f93ec853f5a87065ced30041900238e8be8a7bac155476d0621c8bd9dc1')
tool('codesign','exit 1')
assert 'signature' in run('install',ok=False)
assert not (prefix/'Engines/MetalSharp-Wine.app').exists()
assert not list((prefix/'Engines').glob('.unpack.*'))
tool('codesign','exit 0')
run('install')
runtime=prefix/'Engines/MetalSharp-Wine.app/Contents'
assert (runtime/'MacOS/wine').exists()
assert not list((prefix/'Engines').glob('.unpack.*'))
fakewine='''
printf "%s|%s|%s|%s|%s|%s|%s|%s|%s|%s|%s\\n" "$WINEPREFIX" "$GRAPHICS_BACKEND" "$PWD" "$1" "$2" "$3" "$MULLION_CONFIG" "$MTL_HUD_ENABLED" "$DXVK_CONFIG" "$VKD3D_FRAME_RATE" "$WINEMSYNC" >> "TRACE"
if [ "$1" = wineboot ]; then
  mkdir -p "$WINEPREFIX/drive_c"
  touch "$WINEPREFIX/system.reg"
fi
if [ "$1" = winecfg ]; then exit 65; fi
'''.replace("TRACE",str(root/'trace'))
tool(runtime/'MacOS/wine',fakewine)
tool(runtime/'MacOS/wineserver',fakewine)
tool(runtime/'share/metalsharp/steam/SteamSetup.exe','exit 0')
run('steamSetup')
run('init')
assert run('inspect').splitlines()[6:8]==['1','0']
assert 'default folder' in run('steam',ok=False)
steam=prefix/'Bottles/main/drive_c/Program Files (x86)/Steam'
(steam/'steamapps').mkdir(parents=True)
(steam/'steam.exe').touch()
for app_id,flags in [(2995920,'4'),(1426210,'1'),(999,'6')]:
    (steam/f'steamapps/appmanifest_{app_id}.acf').write_text(f'"AppState"\n{{\n "appid"  "{app_id}"\n "name" "Some Game"\n "StateFlags" "{flags}"\n}}\n')
snapshot=run('inspect').splitlines()
assert snapshot[7]=='1'
assert set(snapshot[9:])=={'2995920\tSome Game','999\tSome Game'},snapshot
report=run('checkup')
assert '16 GiB memory' in report and 'empty or unreadable' in report and '2 of 2 game folders missing' in report
(steam/'steam.exe').write_bytes(b'MZsteam')
for app_id in [2995920,1426210,999,228980]:
    (steam/f'steamapps/appmanifest_{app_id}.acf').write_text(f'"AppState"\n{{\n "appid"  "{app_id}"\n "StateFlags" "4"\n "name" "Game {app_id}"\n "installdir" "Folder name {app_id}"\n}}\n')
    (steam/f'steamapps/common/Folder name {app_id}').mkdir(parents=True)
def stamp():
    return {p:(p.stat().st_size,p.stat().st_mtime_ns) for p in prefix.rglob('*')}
time.sleep(.1)
before=stamp()
check=run('checkup')
assert '3 installed game entries' in check and 'Full game' in check and 'Friend’s Pass' in check and 'warn\t' not in check,check
unreadable=steam/'steamapps/appmanifest_999.acf'
unreadable.chmod(0)
try:
    if not os.access(unreadable,os.R_OK):
        assert 'warn\tDefault library' in run('checkup')
        assert '999\tGame 999' not in run('inspect')
finally:
    unreadable.chmod(0o644)
assert '228980' not in run('inspect')
assert len(run('checkup','summary').splitlines())==4
assert before==stamp()
tool('codesign','exit 1')
assert 'signature check failed' in run('checkup')
tool('codesign','exit 0')
tool('df','echo "volume 1000 999 1 99% home"')
assert 'warn\tStorage' in run('checkup')
tool('df','echo "volume 120000000 20000000 100000000 17% home"')
run('play','2995920')
run('store','1426210')
run('steam')
run('play','1426210',extra=['60','both'])
run('steam',graphics='dxvk',extra=['30','hud'])
run('steam',graphics='vkd3d',extra=['120','both'])
run('steam',graphics='d3dmetal',extra=['120','scale'])
run('steam',graphics='wine',extra=['60','both'])
run('cfg',graphics='vkd3d')
run('stop')
run('reveal')
run('logs')
run('folder')
run('help')
assert 'numeric' in run('play','1;\nfoo',ok=False)
assert 'missing' in run('file','/missing.exe',ok=False)
assert 'Unknown' in run('xyz',ok=False)
for suffix in ('EXE','msi'):
    selected=root/f"Sample's & game {suffix}.{suffix}"
    selected.touch()
    run('file',str(selected),id='b-2222',graphics='dxvk')
tool('sw_vers','echo 15.7')
runtimeB=root/'Applications/MetalSharp-Wine-x86_64.app/Contents'
tool(runtimeB/'MacOS/wine',fakewine)
assert run('inspect').splitlines()[2]=='x86_64'
tool('arch','exit 1')
assert 'warn\tRosetta' in run('checkup')
assert 'Install Rosetta' in run('steam',ok=False)
tool('arch','exit 0')
run('steam',extra=['30','both'])
run('steam',graphics='vkd3d',extra=['60','hud'])
run('init',id='b-alternate')
time.sleep(.3)
trace=(root/'trace').read_text()
print(trace[-800:])
assert trace.count('wineboot')==3 and 'steam://run/2995920' in trace and 'steam://store/1426210' in trace
assert 'msiexec|/i|' in trace and "Sample's & game EXE.EXE" in trace and 'mullion.shaderMetalVersion=320' in trace
assert 'steam://run/2995920||||||' in trace
assert 'd3d11.preferredMaxFrameRate=60;d3d12.preferredMaxFrameRate=60;d3d11.metalSpatialUpscale=True;d3d11.metalSpatialUpscaleFactor=1.5|1|||' in trace
assert 'mullion.shaderMetalVersion=320;d3d11.preferredMaxFrameRate=30;' in trace
assert 'd3d9.shaderModel = 3; dxvk.maxFrameRate = 60|60|1' in trace
assert '|1|dxvk.maxFrameRate = 30||' in trace and '|1|dxvk.maxFrameRate = 120|120|' in trace
assert any('|d3dmetal|' in l and l.endswith('steam.exe|||||||') for l in trace.splitlines())
assert any('|wine|' in l and l.endswith('steam.exe||||1|||') for l in trace.splitlines())
assert '65' in run('activity')
assert 'MetalFX 1.5x' in run('activity')

# Storage runs against only these fake bottles and an isolated stand-in
# for the signed helper. Never send a fixture to the real system Trash.
import fcntl
drive=prefix/'Bottles/main'
program=drive/'drive_c/Program Files/Acme/bin/Draw & Edit.EXE'
program.parent.mkdir(parents=True)
program.write_bytes(b'MZ')
(program.parent/'Uninstall.exe').touch()
(program.parent/'other.exe').symlink_to(program)
(program.parent.parent/'alias').symlink_to(program.parent)
assert run('programs').splitlines()==[str(program)]
assert run('shortcuts',str(program)+'\n/missing/file.exe').strip()=='1'
tool('ps','echo Finder')
def inventory():
    return {k:fields for k,*fields in [r.split('\t') for r in run('storage').splitlines()]}
items=inventory()
assert items['program'][1]=='Program Files/Acme'
run('verifyEmpty',id='b-missing')
assert 'present' in run('verifyEmpty',id='main',ok=False)
assert 'present' in run('verifyEmpty',id='b-alternate',ok=False)
assert 'other-b-alternate' in items and 'wine-intel' not in items
assert int(items['drive'][0])>=int(items['steam32'][0])>0
assert 'Invalid' in run('trash','../../',ok=False)
assert 'Unknown' in run('trash','outside:10:20',ok=False)
assert 'changed' in run('trash','drive:0:0',ok=False)
req='steam32:'+items['steam32'][1]
tool('ps','echo "/A Folder/Contents/MacOS/wineserver"')
assert 'Quit' in run('trash',req,ok=False)
tool('ps','echo "steam.exe"')
assert 'Quit' in run('trash',req,ok=False)
tool('ps','exit 1')
assert 'Cannot check' in run('trash',req,ok=False)
tool('ps','echo Finder')
for lock in ['Engines/install.lock','Bottles/main.lock']:
    with (prefix/lock).open('a') as stream:
        fcntl.lockf(stream,fcntl.LOCK_EX,0,0,os.SEEK_SET)
        assert 'already running' in run('trash',req,ok=False)
assert 'missing' in run('trash',req,ok=False)
assert steam.is_dir()
linked=drive/'drive_c/Program Files/Steam'
linked.symlink_to(steam)
assert inventory()['steam64']==['unknown','none']
assert 'changed' in run('trash','steam64:'+items['steam32'][1],ok=False)
linked.unlink()
tool(root/'MacOS/Drift','exit 1')
assert 'could not move' in run('trash',req,ok=False)
assert steam.exists()
# Accept only the exact argument vector and item identity expected here.
def simulated_move(kind,item):
    key=inventory()[kind][1]
    dest=root/('mock-trash-'+kind)
    tool(root/'MacOS/Drift',f"""[ "$#" -eq 4 ] && [ "$1" = --trash-drift-item ] && [ "$2" = {kind} ] && [ "$3" = main ] && [ "$4" = "{key}" ] || exit 2
mv "{item}" "{dest}" """)
    assert 'Moved' in run('trash',kind+':'+key)
    assert not item.exists() and dest.exists()
    assert 'changed' in run('trash',kind+':'+key,ok=False)
simulated_move('steam32',steam)
assert program.exists() and runtime.exists()
simulated_move('wine-arm',runtime.parent)
assert program.exists() and runtimeB.exists()
tool('sw_vers','echo 27.0')
assert not run('inspect').splitlines()[3]
simulated_move('log',prefix/'Logs/main.log')
part=prefix/'Engines/arm64-16.0.zip.part'
part.write_bytes(b'partial')
simulated_move('partial-arm',part)
simulated_move('drive',drive)
assert (prefix/'Bottles/b-alternate').exists() and runtimeB.exists()
print('Storage, cleanup, discovery, local shortcuts and engine checks passed.')
