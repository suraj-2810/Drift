'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const navItems = { library: 'Library', settings: 'Bottle settings', activity: 'Activity' };
const icons = {
  library:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  settings:'M4 6h7m4 0h5M4 17h4m4 0h8M15 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  activity:'M3 11a9 9 0 1 1 2 7 M3 5v6h6 M12 7v5l4 2',
  cube:'M12 2 3 7v10l9 5 9-5V7L12 2 M3 7l9 5 9-5M12 12v10 M7.5 4.5l9 5',
  chip:'M5 5h14v14H5z M9 9h6v6H9z M9 2v3m6-3v3m0 14v3m-6-3v3M2 9h3m-3 6h3m14 0h3m-3-6h3',
  add:'M12 4v16M4 12h16',
  close:'M5 5l14 14M19 5 5 19',
  download:'M12 3v12M7 10l5 5 5-5M4 15v5h16v-5',
  play:'M6 4v16l13-8z',
  refresh:'M20 10a8 8 0 1 0-1.7 7 M20 4v6h-6',
  right:'M5 12h14m-6-6 6 6-6 6',
  steam:'M3 9l2-5h14l2 5a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0 M5 12v8h14v-8M10 20v-5h4v5',
  pass:'M3 19v-2a4 4 0 0 1 4-4h2a4 4 0 0 1 4 4v2M15 13h2a4 4 0 0 1 4 4v2M11 7.5a3 3 0 1 1-6 0 3 3 0 1 1 6 0M15 4.5a3 3 0 1 1 0 6',
  game:'M7 6h10c2 0 3 2 3.5 5l1 6q-1 4-4 1l-3-3h-5l-3 3q-3 3-4-1l1-6C4 8 5 6 7 6M6 11h4m-2-2v4m7-1h.3m2-2h.3',
  folder:'M3 5h7l2 2h9v12H3z M3 10h18',
  more:'M5 12h.2 M12 12h.2 M19 12h.2',
  file:'M6 3h8l5 5v13H6z M13 3v6h6 M9 14h7 M9 17h4',
  link:'M13 4h7v7 M20 4 10 14 M10 5H4v15h15v-6',
  stop:'M5 5h14v14H5z'
};
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="${key==='more'?3:1.7}" stroke-linecap="round" stroke-linejoin="round"><path d="${icons[key]}"/></svg>`;
const esc = value => String(value).replace(/[&<>"']/g, ch => ({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
})[ch]);
const btn = (act, label, glyph='', style='btn') =>
  `<button class="${style}" data-act="${act}">${glyph?icon(glyph):''}${esc(label)}</button>`;
const closeButton = '<button class="icon" data-act="close" aria-label="Close">'+icon('close')+'</button>';
const call = (...argv) => window.webkit.messageHandlers.drift.postMessage(argv);
const steam = {type:'steam', name:'Steam', key:'steam'};
const firstGames = [
  {type:'id',name:'It Takes Two',id:'2995920',edition:'Friend’s Pass'},
  {type:'id',name:'It Takes Two',id:'1426210',edition:'Full game'}
];
const backends = {dxmt:'Mullion · DXMT',dxvk:'DXVK',vkd3d:'VKD3D + DXVK',d3dmetal:'D3DMetal',wine:'WineD3D'};
let db = {active:'main', bottles:[{id:'main',name:'Games',graphics:'dxmt',games:firstGames}]};
let page = 'library', info, task='', pending=false, selected, filePath, notifyTimer, pulse, sequence=0;
const bottle = () => db.bottles.find(item=>item.id===db.active);
const run = (command, arg='') => call(command,bottle().id,bottle().graphics,arg);
const save = () => call('save',JSON.stringify(db));
const size = bytes => (bytes/1e9).toFixed(bytes>=1e10?0:2)+' GB';
function notify(message) {
  $('#toast').textContent=message;
  $('#toast').hidden=false;
  clearTimeout(notifyTimer);
  notifyTimer=setTimeout(()=>$('#toast').hidden=true,4200);
}
function modal(title, text, actions='') {
  $('#content').innerHTML=`<div class="sectionTitle"><h2 id="modalTitle">${esc(title)}</h2>${closeButton}</div>${text}${actions?`<div class="row">${actions}</div>`:''}`;
  if(!dialog.open) dialog.showModal();
  const input = $('dialog input');
  if(input) input.focus();
}
function showError(error) {
  const message=String(error.message||error).trim();
  modal('Drift needs your attention', `<p>${esc(message)}</p>`,
    btn('logs','Open log')+btn('close','OK','','btn solid'));
}
function parseInfo(value) {
  const [os,chip,arch,runtime,total,free,ready,client,folder,...lines]=value.trimEnd().split('\n');
  if(!folder || !Number(total)) throw new Error('Could not read the Mac status. Try closing and reopening Drift.');
  const installed = new Map();
  for(const item of lines) {
    const [id,name] = item.split('\t');
    if(/^\d+$/.test(id)&&name) installed.set(id,name);
  }
  return {os,chip,arch,runtime,total:Number(total),free:Number(free)*1024,ready:ready==='1',client:client==='1',folder,installed};
}
async function refresh() {
  const seq=++sequence;
  const raw=await run('inspect');
  const activity=page==='activity'?await run('activity'):'';
  if(seq!==sequence) return;
  info=parseInfo(raw);
  info.activity=activity.split('\n').filter(Boolean).reverse().join('\n');
  render();
}
function cards() {
  const games = [steam,...bottle().games];
  for(const [id,name] of info.installed) {
    if(!games.some(g=>g.id===id)) games.push({type:'id',name,id,auto:true});
  }
  return games;
}
function tileType(g) {
  if(g.type==='steam') return 'steam';
  if(g.type==='exe') return 'exe';
  return g.id==='2995920'?'pass':g.id==='1426210'?'full':'';
}
function badge(g) {
  const kind=tileType(g);
  return `<span class="glyph ${kind}">${icon(kind==='steam'||kind==='pass'?kind:'game')}</span>`;
}
function tile(g,index) {
  const isClient=g.type==='steam', executable=g.type==='exe';
  const installed=isClient?info.client:info.installed.has(g.id);
  const detail=g.edition||(isClient?'Windows client':executable?'Windows executable':'Steam game');
  const taskName=installed||executable?(isClient?'Open':'Play'):isClient?'Set up':'View';
  const marker=installed?'Installed':executable?'Local file':isClient?'Store':'Steam';
  return `<article class="card">
    <div class="cardTop"><button aria-label="Details for ${esc(g.name)}" data-act="details" data-index="${index}" class="icon">${icon('more')}</button></div>
    <button class="cardMain" data-act="details" data-index="${index}">${badge(g)}
      <strong class="clip" title="${esc(g.name)}">${esc(g.name)}</strong><small class="clip">${esc(detail)}</small>
    </button>
    <div class="cardFoot"><small>${marker}</small>
      <button data-act="launch" data-index="${index}" class="text">${taskName}${icon(taskName==='Play'?'play':'right')}</button>
    </div></article>`;
}
function hero() {
  let title, tag, body, controls;
  if(task) {
    title=task;
    tag='In progress';
    body=task==='Installing Wine'?'Connecting to the release server…':'The first launch can take a couple of minutes.';
    controls=task==='Installing Wine'?'<progress id="progress"></progress>'+btn('pause','Pause','','text'):'';
  } else if(!info.runtime) {
    tag='First launch';
    title='Set up Wine';
    body='Install MetalSharp Wine to run Windows games on your Mac.';
    controls=btn('install','Install Wine · '+size(info.total),'download','btn primary')+btn('engineInfo','Details','','text');
  } else if(!info.client) {
    tag='Steam for Windows';
    title='Install Steam';
    body='Keep the default install folder, then sign in to Steam. You can also open a local Windows game.';
    controls=btn('steamSetup','Install Steam','download','btn primary')+btn('installer','Run installer','','text');
  } else {
    tag=info.ready?'Windows client installed':'Steam for Windows';
    title='Open Steam';
    body='Launch your library or pick a game below. Sign in through Steam to install new games.';
    controls=btn('steam','Open Steam','play','btn primary')+btn('installer','Run installer','','text');
  }
  return `<section class="hero"><div class="copy"><span class="kicker">${esc(tag)}</span><h2>${esc(title)}</h2>
    <p id="step">${esc(body)}</p><div class="row">${controls}</div></div></section>`;
}
function setting(title,detail,control) {
  return `<div class="setting"><div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>${control}</div>`;
}
function option(act,title,detail,glyph) {
  return `<button class="option" data-act="${act}">${icon(glyph)}<div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>${icon('right')}</button>`;
}
function settings() {
  const b=bottle();
  const select=`<select aria-label="Graphics backend" id="graphics">${Object.entries(backends).map(([id,label])=>
    `<option value="${id}" ${id===b.graphics?'selected':''}>${label}</option>`).join('')}</select>`;
  return `<h2>${esc(b.name)}</h2><section class="panel">
    ${setting('Bottle name','Each bottle keeps its own Windows drive and game settings.',btn('rename','Rename'))}
    ${setting('Graphics','Quit Steam and your games before switching. Start with DXMT for It Takes Two.',select)}
    ${setting('Windows drive',info.ready?info.folder+'/drive_c':'Created automatically the first time you run an app.',info.ready?btn('reveal','Open C: drive','folder'):btn('init','Prepare bottle','cube'))}
    ${setting('Wine tools','Set the Windows version or manage installed software.',`<span class="group">${btn('cfg','Wine settings')}${btn('uninstall','Uninstaller')}</span>`)}
    ${setting('Running apps','Force quit all Windows apps in this bottle.',btn('confirmStop','Stop apps','stop','btn red'))}
  </section><h2>This Mac</h2><section class="panel">
    ${setting('MetalSharp Wine',info.runtime||'Install Wine to start using Windows apps.',btn('engineInfo','Details'))}
    ${setting('Storage',size(info.free)+' free on your home volume. Use Steam’s Storage settings for games on external drives.',btn('folder','Drift data','folder'))}
    ${setting('Drift 1.0','Apple silicon · macOS '+info.os,btn('guide','Quick guide'))}
  </section>`;
}
function render() {
  $('#nav').innerHTML=Object.entries(navItems).map(([key,name])=>btn(key,name,key,page===key?'here':'')).join('');
  $('#bottles').innerHTML=db.bottles.map(b=>
    `<button class="${b.id===db.active?'active':''}" data-act="switch" data-id="${b.id}" title="${esc(b.name)}"><span class="cube">${icon('cube')}</span><span class="clip">${esc(b.name)}</span></button>`).join('');
  $('#system').innerHTML=`<strong>${icon('chip')}${esc(info.chip)}</strong><div>macOS ${esc(info.os)}</div><div>${size(info.free)} free</div>`;
  $('#top').innerHTML=`<h1>${navItems[page]}</h1><div class="group">
    <button class="icon" data-act="refresh" aria-label="Refresh" title="Check for installed games">${icon('refresh')}</button>
    ${page==='library'?btn('add','Add game','add','btn solid'):btn('library','Back to library')}</div>`;
  if(page==='settings') $('#view').innerHTML=settings();
  if(page==='activity') $('#view').innerHTML=`<h2>${esc(bottle().name)}</h2>
    <section class="panel">${setting('Bottle log','Recent launch requests and exit codes. The complete log includes Wine output.',btn('logs','Open log','file'))}</section>
    <pre class="code">${esc(info.activity||'No launch requests in this bottle yet.')}</pre>`;
  if(page==='library') $('#view').innerHTML=hero()+`
    <div class="sectionTitle"><h2>Shortcuts</h2><span class="clip">${esc(bottle().name)} · ${esc(backends[bottle().graphics])}</span></div>
    <div class="cards">${cards().map(tile).join('')}</div>
    <div class="actions">${btn('installer','Run installer','file','tool')}${btn('reveal','Open C: drive','folder','tool')}${btn('settings','Bottle settings','settings','tool')}${btn('guide','Quick guide','library','tool')}</div>`;
  for(const control of document.querySelectorAll('aside button,main button,main select')){
    control.disabled=Boolean(task)&&control.dataset.act!=='pause';
  }
}
function engineInfo() {
  const detail=info.arch==='arm64'?'This Mac uses the ARM64 build with FEX.':'This Mac uses the x86_64 build. If asked by macOS, install Rosetta.';
  const body=info.runtime?`<p>Using this installation</p><div class="code">${esc(info.runtime)}</div>`:
    `<p>Drift downloads MetalSharp Wine 16.0 (${size(info.total)}) from GitHub and verifies its SHA-256 checksum before installing. Allow 8 GiB of free space during setup.</p>
    <p>Already have the ${info.arch} app? Move it to Applications, then click Refresh.</p>`;
  modal('MetalSharp Wine',body+`<p>${detail}</p>`,btn('help','Release page','link')+(info.runtime?btn('close','Done','','btn solid'):btn('install','Install Wine','download','btn primary')));
}
function guide() {
  modal('Quick guide',`<p><b>Steam games</b></p><p>Install Wine and Windows Steam from Library. Keep Steam’s default folder and sign in through its own window. Click Refresh after installation.</p>
    <p><b>It Takes Two</b></p><p>Choose Friend’s Pass for a free first chapter or to join a friend who owns the game. Both editions list 50 GB. Open the store page, install, then play through Steam.</p>
    <p><b>Local games</b></p><p>Use Run installer for a setup file. After installing, use Add game to save a shortcut to the game’s EXE. Bottles keep separate settings, but Wine programs can still access your files.</p>
    <p><b>External storage</b></p><p>In Windows Steam, open Settings → Storage and add a folder under Z:\\Volumes\\YourDrive.</p>`,btn('close','Got it','','btn solid'));
}
function details(g) {
  selected=g;
  let text,actions;
  if(g.type==='steam') {
    text=info.client?'Start the Windows Steam client in this bottle.':'Install the Windows client in its default folder. Sign in in the Steam window after the update.';
    actions=btn(info.client?'steam':'steamSetup',info.client?'Open Steam':'Set up Steam','steam','btn primary');
  } else if(g.type==='id') {
    text=(g.edition?g.edition+' · 50 GB on Steam. ':'')+(g.id==='2995920'?'Try the first chapter free or join a friend who owns It Takes Two. ':g.id==='1426210'?'The full game requires ownership on Steam. ':'')+'Steam app ID '+g.id+'.';
    actions=btn('store','Steam store','link')+btn('play',info.installed.has(g.id)?'Play':'Launch in Steam','play','btn primary');
  } else {
    text=g.path;
    actions=btn('file','Play','play','btn primary');
  }
  const remove=g.type!=='steam'&&!g.auto?btn('remove','Unpin','','text'):'';
  modal(g.name, badge(g)+`<p>${esc(text)}</p>`,remove+actions);
}

async function progress() {
  const [stage,current]= (await run('progress')).trim().split('\n');
  if(!$('#progress')) return;
  const bar=$('#progress');
  const ratio=Math.min(1, Number(current||0)/info.total);
  const label={verify:'Verifying the download…',extract:'Unpacking Wine and checking its signature…'};
  $('#step').textContent=label[stage]||`${Math.floor(ratio*100)}% downloaded · ${size(info.total)} total`;
  if(label[stage]) bar.removeAttribute('value');
  else bar.value=ratio;
  $('[data-act="pause"]').hidden=Boolean(label[stage]);
}
async function work(label,command,arg='') {
  if(task) return;
  dialog.close();
  if(command==='install'||command==='steamSetup') page='library';
  task=label;
  render();
  if(command==='install') pulse=setInterval(()=>progress().catch(()=>{}),1000);
  let result;
  try {
    result=await run(command,arg);
  } finally {
    clearInterval(pulse);
    task='';
    await refresh();
  }
  if(command==='steamSetup') {
    modal('Finish setup in Steam',`<p>Follow the Windows installer and keep the default folder. Let Steam update, then sign in through its window.</p>
      <p>Return here and refresh to open your game shortcuts. If the installer never appears, check Activity.</p>`,btn('refresh','Refresh','refresh','btn solid'));
  } else notify(result.trim()||'Done');
}
function needEngine() {
  if(info.runtime) return false;
  engineInfo();
  return true;
}
function addGame(){
  modal('Add a game',`<p>Save a shortcut in ${esc(bottle().name)}.</p><div class="panel">
    ${option('chooseExe','Windows game','Choose a game’s .exe file.','game')}
    ${option('addId','Steam game','Enter its store URL or app ID.','steam')}
    ${option('installer','Run installer','Open a setup .exe or .msi once.','file')}</div>`);
}
function nameDialog(title,act,placeholder,value='') {
  modal(title,`<label>Name<input id="name" maxlength="64" placeholder="${esc(placeholder)}" value="${esc(value)}"></label>`,
    btn('close','Cancel')+btn(act,'Save','','btn primary'));
}
async function updateLibrary(modify) {
  const original=JSON.stringify(db);
  try {
    modify();
    await save();
  } catch(error) {
    db=JSON.parse(original);
    throw error;
  }
  dialog.close();
  await refresh();
}
async function chooseFile(install) {
  if(install&&needEngine()) return;
  dialog.close();
  const item=await call('choose');
  if(!item) return;
  if(!/\.(exe|msi)$/i.test(item)||(!install&&!/\.exe$/i.test(item))) {
    throw new Error(install?'Choose an EXE or MSI installer.':'Choose a game EXE. For an MSI, choose Run installer.');
  }
  if(install) {
    await work('Starting installer','file',item);
  } else {
    filePath=item;
    nameDialog('Pin Windows game','pinExe','Game name',item.split('/').pop().slice(0,-4));
  }
}
function pin(item) {
  const duplicate=bottle().games.some(g=>item.type==='id'?g.id===item.id:g.path===item.path);
  if(duplicate) throw new Error('This game already has a shortcut in the selected bottle.');
  return updateLibrary(()=>bottle().games.push(item));
}
async function dispatch(act,button) {
  if(act==='pause'){
    button.disabled=true;
    await run('cancel');
    return;
  }
  if(task) return;
  if(act==='close') return dialog.close();
  if(act in navItems) {
    page=act;
    dialog.close();
    return refresh();
  }
  if(act==='refresh') {
    dialog.close();
    await refresh();
    return notify('Library refreshed');
  }
  if(act==='engineInfo') return engineInfo();
  if(act==='guide') return guide();
  if(act==='add') return addGame();
  if(act==='new') return nameDialog('New bottle','create','e.g. Co-op games');
  if(act==='rename') return nameDialog('Rename bottle','changeName','Bottle name',bottle().name);
  if(act==='switch') {
    page='library';
    return updateLibrary(()=>db.active=button.dataset.id);
  }
  if(act==='create'||act==='changeName') {
    const name=$('#name').value.trim();
    if(!name) return $('#name').focus();
    if(db.bottles.some(b=>b.name.toLowerCase()===name.toLowerCase()&&(act==='create'||b.id!==db.active))) {
      throw new Error('Pick a different name. A bottle with this name already exists.');
    }
    return updateLibrary(()=>{
      if(act==='changeName') bottle().name=name;
      else {
        const id='b-'+crypto.randomUUID();
        db.bottles.push({id,name,graphics:'dxmt',games:[]});
        db.active=id;
        page='library';
      }
    });
  }
  if(act==='chooseExe'||act==='installer') return chooseFile(act==='installer');
  if(act==='addId') return modal('Pin a Steam game',
    '<label>Steam URL or app ID<input id="appid" placeholder="1426210" maxlength="500"></label><label>Name<input id="name" placeholder="Game title" maxlength="64"></label>',
    btn('close','Cancel')+btn('pinId','Add game','add','btn primary'));
  if(act==='pinId'||act==='pinExe') {
    const name=$('#name').value.trim();
    if(!name) return $('#name').focus();
    if(act==='pinExe') return pin({type:'exe',name,path:filePath});
    const match=$('#appid').value.trim().match(/^(?:(?:https?:\/\/)?store\.steampowered\.com\/app\/)?([1-9][0-9]{0,9})(?:[/?#].*)?$/i);
    if(!match) {
      $('#appid').setCustomValidity('Use a number or a Steam store game URL.');
      $('#appid').reportValidity();
      $('#appid').oninput=e=>e.target.setCustomValidity('');
      return;
    }
    return pin({type:'id',name,id:match[1]});
  }
  if(act==='remove') {
    await updateLibrary(()=>bottle().games=bottle().games.filter(item=>item!==selected));
    return notify('Shortcut unpinned. Installed Steam games still appear automatically.');
  }
  if(act==='details'||act==='launch') {
    selected=cards()[Number(button.dataset.index)];
    if(act==='details') return details(selected);
    if(selected.type==='steam') act=info.client?'steam':'steamSetup';
    else if(selected.type==='exe') act='file';
    else act=info.installed.has(selected.id)?'play':'store';
  }
  if(act==='install') return work('Installing Wine','install');
  if(['help','folder','logs'].includes(act)) return run(act);
  if(needEngine()) return;
  if(['play','store'].includes(act)&&!info.client) return details(steam);
  if(act==='confirmStop') {
    return modal('Stop Windows apps?',`<p>All Windows apps in ${esc(bottle().name)} will close immediately. Save your progress first.</p>`,
      btn('close','Cancel')+btn('stop','Stop apps','stop','btn red'));
  }
  if(act==='reveal'){
    if(!info.ready) await work('Preparing bottle','init');
    return run('reveal');
  }
  const names={init:'Preparing bottle',cfg:'Opening settings',uninstall:'Opening uninstaller',steamSetup:'Starting Steam setup',
               steam:'Starting Steam',store:'Opening Steam store',play:'Starting game',file:'Starting game',stop:'Stopping apps'};
  if(names[act]) {
    const value=act==='file'?selected.path:['play','store'].includes(act)?selected.id:'';
    return work(names[act],act,value);
  }
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-act]');
  if(!button||button.disabled||pending&&button.dataset.act!=='pause') return;
  const pause=button.dataset.act==='pause';
  if(!pause) pending=true;
  try { await dispatch(button.dataset.act,button); }
  catch(error) { showError(error); }
  finally { if(!pause) pending=false; }
});
document.addEventListener('change',event=>{
  if(event.target.id!=='graphics') return;
  const value=event.target.value;
  updateLibrary(()=>bottle().graphics=value).then(()=>notify('Restart Windows apps to apply the new graphics setting.')).catch(showError);
});
document.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&event.target.tagName==='INPUT'&&dialog.open) {
    event.preventDefault();
    $('dialog .primary')?.click();
  }
});
window.addEventListener('focus',()=>{
  if(info&&!dialog.open&&!pending&&!task) refresh().catch(showError);
});
async function start() {
  const saved=await call('load');
  if(saved) db=JSON.parse(saved);
  if(!bottle()) db.active=db.bottles[0].id;
  await refresh();
}
start().catch(error=>{
  $('#view').innerHTML='<p>Unable to start Drift. Reopen the Mac app to try again.</p>';
  showError(error);
});
