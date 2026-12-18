'use strict';
// Only display items reported by the active bottle's scan. Nested Steam
// folders are already included in the corresponding Windows drive.
const components = {
  drive:['Windows drive','All installed apps, Steam games, local saves and settings inside this bottle will move together. The bottle name and shortcuts stay in Drift. Back up important data first.','DRIVE'],
  steam32:['Steam (x86 folder)','This moves the entire Steam folder, including its installed games and local user data. Back up your saves first. Other libraries stay in place. Registry entries may remain.','STEAM'],
  steam64:['Steam (64-bit folder)','This moves the entire Steam folder, including its installed games and local user data. Back up your saves first. Other libraries stay in place. Registry entries may remain.','STEAM'],
  'wine-arm':['Wine · ARM64','This shared engine runs apps in multiple bottles. Affected apps need Wine reinstalled to launch. All Windows drives stay in place.','WINE'],
  'wine-intel':['Wine · x86_64','This shared engine runs apps in multiple bottles. Affected apps need Wine reinstalled to launch. All Windows drives stay in place.','WINE'],
  'partial-arm':['Partial Wine download · ARM64','The next installation will download this archive again.'],
  'partial-intel':['Partial Wine download · x86_64','The next installation will download this archive again.'],
  log:['Bottle log','This moves the current diagnostic log for this bottle.'],
  'old-log':['Previous bottle log','This moves the older diagnostic log for this bottle.'],
  'download-log':['Wine download log','This moves the shared Wine installation log.']
};
let disk=null, cleanup=null, scanning=0;
const driveScans=new Map();
function measureStorage(id) {
  if(!driveScans.has(id)) {
    const request=run('storage').finally(()=>driveScans.delete(id));
    driveScans.set(id,request);
  }
  return driveScans.get(id);
}
function formatKB(kb) {
  if(kb===null) return 'Size unavailable';
  if(kb<1024) return kb+' KiB';
  if(kb<1048576) return (kb/1024).toFixed(1)+' MiB';
  return (kb/1048576).toFixed(2)+' GiB';
}
async function scanStorage(seq,id) {
  disk=null;
  scanning=seq;
  render();
  try {
    const raw=await measureStorage(id);
    if(seq!==sequence||id!==db.active) return;
    const rows=[];
    for(const line of raw.split('\n')) {
      const [kind,kb,key]=line.split('\t');
      const value=/^\d+$/.test(kb)?Number(kb):null;
      if(kind==='free') {
        info.free=value===null?null:value*1024;
      } else if(kind==='program'&&value!==null&&key) {
        rows.push({kind,kb:value,label:key});
      } else if(Object.hasOwn(components,kind)||/^other-[a-z0-9-]{1,50}$/.test(kind)) {
        rows.push({kind,kb:value,key});
      }
    }
    disk=rows;
  } catch(error) {
    if(seq===sequence&&id===db.active) showError(error);
  } finally {
    if(scanning===seq) scanning=0;
    if(seq===sequence&&id===db.active) render();
  }
}
function storagePage() {
  const name=bottle().name;
  const header=`<div class="sectionTitle"><h2>${esc(name)}</h2>${btn('folder','Drift data','folder')}</div>`;
  if(!disk) return header+(scanning?
    '<p class="scanning" role="status">Measuring Windows drives, Wine and logs…</p>':
    '<p>The scan did not finish. Refresh to try again.</p>');
  const groups=[
    ['Drives',/^(drive|other-)/,'#ffa476'],
    ['Wine',/^wine-/,'#9d9bff'],
    ['Downloads & logs',/^(partial-|.*log$)/,'#5ecbb9']
  ].map(([label,re,color])=>({label,color,kb:disk.reduce((sum,r)=>sum+(re.test(r.kind)?r.kb||0:0),0)}));
  const total=groups.reduce((sum,g)=>sum+g.kb,0);
  let offset=0;
  const bar=groups.map(g=>{
    const w=total?1000*g.kb/total:0;
    const rect=`<rect x="${offset}" y="0" width="${w}" height="16" fill="${g.color}"/>`;
    offset+=w;
    return rect;
  }).join('');
  const legend=groups.map(g=>`<span><svg viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="5" fill="${g.color}"/></svg>${g.label} <b>${formatKB(g.kb)}</b></span>`).join('');
  const overview=`<section class="panel meter">
    <div class="sectionTitle"><h2>${formatKB(total)} measured</h2><span>${info.free===null?'Space unavailable':formatKB(info.free/1024)+' free'}</span></div>
    <svg class="diskBar" viewBox="0 0 1000 16" preserveAspectRatio="none" aria-hidden="true">${bar}</svg>
    <div class="legend">${legend}</div>
    <p>Estimated disk usage. Steam is included in its drive. External files and unlisted data are excluded.${disk.some(r=>r.kb===null)?' Linked or unreadable items are excluded.':''}</p></section>`;
  const rows=(re,empty)=>disk.filter(r=>re.test(r.kind)).map(r=>{
    const {kind,kb,key}=r;
    if(kind.startsWith('other-')) {
      const id=kind.slice(6), b=db.bottles.find(item=>item.id===id);
      return setting(b?b.name:id,formatKB(kb),b?`<button class="btn" data-act="inspectBottle" data-id="${id}">Manage</button>`:btn('folder','Show data'));
    }
    const scope=kind.startsWith('steam')?' · Included in Windows drive':kind==='drive'?' · Entire bottle on disk':'';
    const action=kb!==null&&/^\d+:\d+$/.test(key)?
      `<button class="btn red" data-act="confirmTrash" data-kind="${kind}">Review removal</button>`:'<small>Read only</small>';
    return setting(components[kind][0],formatKB(kb)+scope,action);
  }).join('')||(empty?`<p class="emptyRow">${empty}</p>`:'');
  const programs=disk.filter(r=>r.kind==='program').map(r=>setting(
    r.label.split('/').pop(),r.label.split('/')[0],`<b>${formatKB(r.kb)}</b>`)).join('');
  const other=rows(/^other-/);
  const empty=!disk.some(r=>r.kind==='drive');
  const windows=rows(/^(drive|steam)/,'No Windows drive here yet.');
  const ext=info.runtime&&!info.runtime.startsWith(info.folder.split('/Bottles/')[0]+'/Engines/');
  return header+overview+`<h2>Apps & games</h2><section class="panel">
    ${info.ready?setting('Installed programs','Remove individual programs with Wine’s Windows uninstaller.',btn('uninstall','Uninstall apps')):''}
    ${info.client?setting('Steam games','Open Steam, then choose Settings → Storage to manage individual games.',btn('steam','Open Steam')):''}
    ${windows}</section>
    ${programs?'<details class="panel breakdown"><summary>Largest program folders · included in this drive</summary>'+programs+'</details>':''}
    ${other?'<h2>Other bottles</h2><section class="panel">'+other+'</section>':''}
    <h2>Shared Wine engines</h2><section class="panel">
    ${rows(/^wine-/,ext?'':'No Wine engines installed by Drift.')}
    ${ext?setting('External Wine',info.runtime,'<small>Managed outside Drift</small>'):''}</section>
    <h2>Downloads & logs</h2><section class="panel">${rows(/^(partial-|.*log$)/,'No downloads or logs to remove.')}</section>
    ${empty&&db.active!=='main'?'<section class="panel">'+setting('Remove empty bottle','Forget its name, settings and shortcuts. Existing files and logs stay on disk.',btn('forget','Remove bottle','','btn red'))+'</section>':''}
    <p>Files stay in macOS Trash until you empty it. Restore them in Finder before launching or reinstalling the same software.</p>`;
}
function confirmRemoval(kind) {
  const row=disk?.find(r=>r.kind===kind);
  if(!row||!Object.hasOwn(components,kind)||!(/^\d+:\d+$/).test(row.key)) return;
  cleanup={...row,id:db.active};
  const [title,impact,word]=components[kind];
  const scope=/^(wine-|partial-|download-log)/.test(kind)?'Shared across bottles':bottle().name;
  modal('Move '+title+' to Trash?',`<p><b>${esc(scope)} · ${formatKB(row.kb)}</b></p><p>${esc(impact)}</p>
    <p>Quit all Wine apps and Steam first. Restore from Finder’s Trash before opening a replacement.</p>
    ${word?`<label>Type ${word} to confirm<input id="confirmWord" autocomplete="off" spellcheck="false"></label>`:''}`,
    btn('close','Cancel')+btn('commitTrash','Move to Trash','','btn red'));
  if(word) {
    const input=$('#confirmWord'), submit=$('[data-act="commitTrash"]');
    submit.disabled=true;
    input.oninput=()=>submit.disabled=input.value!==word;
  }
}
async function moveToTrash() {
  if(!cleanup||cleanup.id!==db.active||page!=='storage') return;
  const {kind,key}=cleanup;
  const word=components[kind][2];
  if(word&&$('#confirmWord')?.value!==word) return;
  cleanup=null;
  dialog.close();
  controlsBusy(true);
  notify('Moving to Trash…');
  try {
    const message=await run('trash',kind+':'+key);
    disk=null;
    await refresh();
    notify(message.trim()||'Moved to Trash.');
  } finally {
    controlsBusy(false);
  }
}
