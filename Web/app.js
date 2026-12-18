'use strict';
const $ = selector => document.querySelector(selector);
const dialog = $('dialog');
const navItems = { library: 'Library', storage: 'Storage', settings: 'Bottle settings', checkup: 'Checkup', activity: 'Activity' };
const icons = {
  storage:'M3 13h18v7H3z M3 13l3-9h12l3 9 M7 16.5h.1 M11 16.5h.1',
  checkup:'M2 12h5l3-8 4 16 3-8h5',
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
const backends = {dxmt:'Mullion · DXMT',dxvk:'DXVK',vkd3d:'VKD3D + DXVK',d3dmetal:'D3DMetal',wine:'WineD3D'};
let db = {active:'main', bottles:[{id:'main',name:'Personal',graphics:'dxmt',games:[]}]};
let filter='all', query='', discovered=[];
const isGame=g=>g.type==='id'||g.type==='steam'||g.category==='game';
let page = 'library', info, task='', pending=false, selected, filePath, notifyTimer, pulse, sequence=0;
const bottle = () => db.bottles.find(item=>item.id===db.active);
let lastScan=0, lastRaw='', renderedPage='', pollToken=0;
const canLimit=b=>['dxmt','dxvk','vkd3d'].includes(b.graphics);
const limit=b=>canLimit(b)&&['30','60','120'].includes(b.fps)?b.fps:'0';
const scaling=b=>b.graphics==='dxmt'&&b.upscale===true;
function run(command,arg='') {
  const b=bottle();
  const args=[command,b.id,b.graphics,arg];
  if(['steam','play','store','file'].includes(command)) {
    args.push(limit(b),scaling(b)?(b.hud?'both':'scale'):(b.hud?'hud':'off'));
  }
  return call(...args);
}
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
  return {os,chip,arch,runtime,total:Number(total),free:free?Number(free)*1024:null,ready:ready==='1',client:client==='1',folder,installed};
}
const storage=()=>info.free===null?'Space unavailable':size(info.free)+' free';
async function refresh(scan=true,quiet=false) {
  const seq=++sequence;
  const id=db.active;
  if(page==='storage'&&info&&id===info.id&&!scan) return scanStorage(seq,id);
  if(page==='checkup'&&info&&id===info.id) {
    info.results=null;
    render();
    try {
      const files=bottle().games.filter(g=>g.type==='exe');
      const [report,missing]=await Promise.all([
        run('checkup'),files.length?run('shortcuts',files.map(g=>g.path).join('\n')):''
      ]);
      if(seq!==sequence || id!==db.active) return;
      info.results=report.trimEnd().split('\n').map(line=>line.split('\t'))
        .filter(([state,title,body])=>['ok','info','warn'].includes(state)&&title&&body);
      if(!info.results.length) throw new Error('The system check returned no details. Try again.');
      if(files.length) {
        const gone=missing.split('\n').filter(n=>/^\d+$/.test(n)&&files[n]).map(n=>files[n].name);
        info.results.splice(1,0,gone.length?['warn','Missing shortcuts','Check the file locations for '+gone.join(', ')+'.']:
          ['ok','Local shortcuts',files.length+' executable files found.']);
      }
    } catch(error) {
      if(seq!==sequence || id!==db.active) return;
      info.results=[['warn','Could not finish',String(error.message||error)]];
    }
  } else {
    const [raw,activity]=await Promise.all([
      scan||!info||info.id!==id?run('inspect'):null,
      page==='activity'?run('activity'):null
    ]);
    if(seq!==sequence || id!==db.active) return;
    if(raw!==null) {
      lastScan=Date.now();
      if(quiet && raw===lastRaw && activity===null) return;
      info={...parseInfo(raw),id};
      lastRaw=raw;
    }
    if(page==='storage') return scanStorage(seq,id);
    if(activity!==null) info.activity=activity.split('\n').filter(Boolean).reverse().join('\n');
  }
  render();
}
function cards() {
  const games = [...bottle().games,steam];
  const pinned=new Set(games.map(g=>g.id));
  for(const [id,name] of info.installed) {
    if(!pinned.has(id)) games.push({type:'id',name,id,auto:true});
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
  return `<span class="glyph ${kind}">${icon(kind==='steam'||kind==='pass'?kind:kind==='exe'&&!isGame(g)?'file':'game')}</span>`;
}
function tile(g,index) {
  const isClient=g.type==='steam', executable=g.type==='exe';
  const installed=isClient?info.client:info.installed.has(g.id);
  const detail=g.edition||(isClient?'Windows client':executable?(isGame(g)?'Local game':'Windows app'):'Steam game');
  const taskName=installed||executable?(isClient||!isGame(g)?'Open':'Play'):isClient?'Set up':'View';
  const marker=installed?'Installed':executable?'EXE':isClient?'Optional':'Steam';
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
    body='Run Windows apps and games on your Mac with MetalSharp Wine.';
    controls=btn('install','Install Wine · '+size(info.total),'download','btn primary')+btn('engineInfo','Details','','text');
  } else {
    tag=bottle().name+' · '+backends[bottle().graphics];
    title='Windows workspace';
    body=info.ready?'Run an installer or launch a Windows app. Save your favorites as shortcuts below.':'Choose an app, game or installer. Drift will prepare this Windows drive on first launch.';
    controls=btn('installer','Run EXE or MSI','play','btn primary')+btn('discover','Find apps','folder','text');
  }
  return `<section class="hero"><div class="copy"><span class="kicker">${esc(tag)}</span><h2>${esc(title)}</h2>
    <p id="step">${esc(body)}</p><div class="row">${controls}</div></div></section>`;
}
function filteredCards() {
  const search=query.trim().toLowerCase();
  const result=cards().map((entry,i)=>{
    if(filter!=='all'&&isGame(entry)!==(filter==='games')) return '';
    if(search&&!(entry.name+' '+(entry.edition||'')).toLowerCase().includes(search)) return '';
    return tile(entry,i);
  }).join('');
  return result||`<div class="empty"><h3>${search?'No matching shortcuts':'Add your first app'}</h3><p>${search?'Try another name or category.':'Choose an EXE or find software already installed in this bottle.'}</p>${search?'':btn('add','Add shortcut','add')}</div>`;
}
function libraryView() {
  return hero()+`<div class="sectionTitle browse"><div class="filters" aria-label="Filter library">${
    Object.entries({all:'All',apps:'Apps',games:'Games'}).map(([key,label])=>
      `<button data-act="filter" data-filter="${key}" aria-pressed="${key===filter}">${label}</button>`).join('')
  }</div><input type="search" aria-label="Search shortcuts" id="search" placeholder="Search shortcuts" value="${esc(query)}"></div>
    <div class="cards">${filteredCards()}</div>
    <div class="actions">${btn(info.client?'steam':'steamSetup',info.client?'Open Steam':'Install Steam','steam','tool')}${btn('reveal','Open C: drive','folder','tool')}${btn('uninstall','Uninstall apps','cube','tool')}${btn('guide','Quick guide','library','tool')}</div>`;
}
function pinDialog(path) {
  filePath=path;
  const value=path.split('/').pop().slice(0,-4);
  modal('Add shortcut',`<label>Name<input id="name" maxlength="64" value="${esc(value.slice(0,64))}"></label>
    <label>Category ${choice('category','Shortcut category',{app:'App',game:'Game'},filter==='games'?'game':'app')}</label>
    <p class="path">${esc(path)}</p>`,btn('close','Cancel')+btn('pinExe','Save shortcut','','btn primary'));
}
async function findPrograms() {
  const pinned=new Set(bottle().games.map(g=>g.path));
  discovered=(await run('programs')).split('\n').filter(p=>p&&p.startsWith(info.folder+'/drive_c/')&&!pinned.has(p));
  modal('Find apps',`<p>Available EXEs in the first two folder levels of Program Files. Select a file to pin it. Open only software you trust.</p>
    ${discovered.length?'<div class="panel found">'+discovered.map((p,i)=>`<button class="option" data-act="pickProgram" data-index="${i}">${icon('file')}<div><h3>${esc(p.split('/').pop())}</h3><p>${esc(p.split('/drive_c/').pop())}</p></div>${icon('add')}</button>`).join('')+'</div>':'<p>No new executables found. Install an app or select a file manually.</p>'}`,
    btn('chooseExe','Choose EXE','folder')+btn('installer','Run EXE or MSI','play','btn primary'));
}
function setting(title,detail,control) {
  return `<div class="setting"><div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>${control}</div>`;
}
function option(act,title,detail,glyph) {
  return `<button class="option" data-act="${act}">${icon(glyph)}<div><h3>${esc(title)}</h3><p>${esc(detail)}</p></div>${icon('right')}</button>`;
}
function choice(id,title,options,current) {
  return `<select aria-label="${esc(title)}" id="${id}">${Object.entries(options).map(([key,label])=>
    `<option value="${key}" ${key===current?'selected':''}>${esc(label)}</option>`).join('')}</select>`;
}
function checkup() {
  const title=`<div class="sectionTitle"><h2>${esc(bottle().name)}</h2>${info.results?btn('refresh','Run again','refresh'):''}</div>`;
  if(!info.results) return title+'<p class="scanning" role="status">Checking this Mac, Wine, local shortcuts and Steam…</p>';
  const warnings=info.results.filter(row=>row[0]==='warn').length;
  const text=warnings?(warnings===1?'1 item to review':warnings+' items to review'):'Local checks complete';
  const labels={ok:'Passed',warn:'Review',info:'Info'};
  return title+`<p role="status">${text} · ${esc(backends[bottle().graphics])} · ${new Date().toLocaleTimeString()}</p>
    <section class="panel results">${info.results.map(([state,label,detail])=>
      setting(label,detail,`<span class="result ${state}">${labels[state]}</span>`)).join('')}</section>
    <p>Checks run locally. Steam connectivity, game file integrity and frame rate require separate tests. To check game files, use Steam → Properties → Installed Files → Verify integrity.</p>
    <div class="actions">${btn('settings','Bottle settings','settings','tool')}${btn('activity','Activity','activity','tool')}</div>`;
}
function settings() {
  const b=bottle();
  const select=choice('graphics','Graphics backend',backends,b.graphics);
  return `<h2>${esc(b.name)}</h2><section class="panel">
    ${setting('Bottle name','Each bottle keeps its own Windows drive, shortcuts and display settings.',btn('rename','Rename'))}
    ${setting('Graphics','DXMT is the default. Restart affected apps and Steam after changing graphics.',select)}
    ${canLimit(b)?setting('Frame limit','A lower cap can reduce power use. Try 60 FPS first, or 30 for longer sessions.',choice('fps','Frame limit',{'0':'App default','30':'30 FPS','60':'60 FPS','120':'120 FPS'},limit(b))):''}
    ${b.graphics==='dxmt'?setting('MetalFX upscaling','Render at a lower resolution. Turn this off if menus or fine details look soft.',choice('upscale','MetalFX upscaling',{off:'Off',on:'1.5× spatial'},scaling(b)?'on':'off')):''}
    ${setting('Metal HUD','Show frame rate and GPU timing in supported games.',choice('hud','Metal HUD',{off:'Off',on:'On'},b.hud?'on':'off'))}
  </section><h2>Windows tools</h2><section class="panel">
    ${setting('Windows drive',info.ready?info.folder+'/drive_c':'Created automatically the first time you run an app.',info.ready?btn('reveal','Open C: drive','folder'):btn('init','Prepare bottle','cube'))}
    ${setting('Wine tools','Set the Windows version or manage installed software.',`<span class="group">${btn('cfg','Wine settings')}${btn('uninstall','Uninstaller')}</span>`)}
    ${setting('Running apps','Force quit all Windows apps in this bottle.',btn('confirmStop','Stop apps','stop','btn red'))}
  </section><h2>This Mac</h2><section class="panel">
    ${setting('MetalSharp Wine',info.runtime||'Install Wine to start using Windows apps.',btn('engineInfo','Details'))}
    ${setting('Storage',storage()+' on your Drift volume. Use Steam’s Storage settings for games on external drives.',btn('storage','Manage storage','storage'))}
    ${setting('Drift 1.3','Apple silicon · macOS '+info.os,btn('guide','Quick guide'))}
  </section>`;
}
function render() {
  const changed=renderedPage!==page;
  renderedPage=page;
  $('#nav').innerHTML=Object.entries(navItems).map(([key,name])=>btn(key,name,key,page===key?'here':'')).join('');
  $('#bottles').innerHTML=db.bottles.map(b=>
    `<button class="${b.id===db.active?'active':''}" data-act="switch" data-id="${b.id}" title="${esc(b.name)}"><span class="cube">${icon('cube')}</span><span class="clip">${esc(b.name)}</span></button>`).join('');
  $('#system').innerHTML=`<strong>${icon('chip')}${esc(info.chip)}</strong><div>macOS ${esc(info.os)}</div><div>${storage()}</div>`;
  $('#top').innerHTML=`<h1>${navItems[page]}</h1><div class="group">
    <button class="icon" data-act="refresh" aria-label="Refresh" title="Refresh this view">${icon('refresh')}</button>
    ${page==='library'?btn('add','Add shortcut','add','btn solid'):btn('library','Back to library')}</div>`;
  if(page==='settings') $('#view').innerHTML=settings();
  if(page==='checkup') $('#view').innerHTML=checkup();
  if(page==='activity') $('#view').innerHTML=`<h2>${esc(bottle().name)}</h2>
    <section class="panel">${setting('Bottle log','Recent launch requests and exit codes. The complete log includes Wine output.',btn('logs','Open log','file'))}</section>
    <pre class="code">${esc(info.activity||'No launch requests in this bottle yet.')}</pre>`;
  if(page==='library') $('#view').innerHTML=libraryView();
  if(page==='storage') $('#view').innerHTML=storagePage();
  if(changed) {
    $('main').scrollTop=0;
    $('#toast').hidden=true;
    clearTimeout(notifyTimer);
  }
  controlsBusy(Boolean(task));
}
function controlsBusy(busy) {
  for(const control of document.querySelectorAll('aside button,main button,main select,main input')){
    control.disabled=busy&&control.dataset.act!=='pause';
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
  modal('Quick guide',`<p><b>Windows apps</b></p><p>Install Wine, then choose Run EXE or MSI. Use Find apps after setup or Add shortcut to pin a program. Wine can access your Mac files. Use trusted software.</p>
    <p><b>Games</b></p><p>Choose Games for Steam and local games. Install Steam in its default folder, sign in and refresh. Add a game using its store link or Steam ID.</p>
    <p><b>Bottles</b></p><p>Use + for separate Windows drives. Each bottle has its own settings and shortcuts. Wine is shared.</p>
    <p><b>Cleanup</b></p><p>Unpin removes a shortcut. Manage installed apps, Steam folders, Wine and logs in Storage.</p>`,btn('close','Got it','','btn solid'));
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
    actions=btn('categoryToggle',isGame(g)?'Mark as app':'Mark as game')+btn('file',isGame(g)?'Play':'Open','play','btn primary');
  }
  const remove=g.type!=='steam'&&!g.auto?btn('remove','Unpin','','text'):'';
  modal(g.name, badge(g)+`<p>${esc(text)}</p>`,remove+actions);
}

async function progress(token) {
  const [stage,current]= (await run('progress')).trim().split('\n');
  if(token!==pollToken||!$('#progress')) return;
  const bar=$('#progress');
  const ratio=Math.min(1, Number(current||0)/info.total);
  const label={verify:'Verifying the download…',extract:'Unpacking Wine and checking its signature…'};
  $('#step').textContent=label[stage]||`${Math.floor(ratio*100)}% downloaded · ${size(info.total)} total`;
  if(label[stage]) bar.removeAttribute('value');
  else bar.value=ratio;
  $('[data-act="pause"]').hidden=Boolean(label[stage]);
  return label[stage]?1800:1000;
}
function scheduleProgress(token,delay=750) {
  pulse=setTimeout(async()=>{
    let next=1500;
    try { next=await progress(token); } catch { /* The install request reports errors. */ }
    if(token===pollToken && task) scheduleProgress(token,next);
  },delay);
}
async function work(label,command,arg='') {
  if(task) return;
  dialog.close();
  if(command==='install'||command==='steamSetup') page='library';
  task=label;
  ++sequence;
  const setup=['install','steamSetup','init'].includes(command)||!info.ready;
  if(setup) render();
  else {
    $('main').inert=true;
    $('aside').inert=true;
    notify(label+'…');
  }
  if(command==='install') scheduleProgress(++pollToken);
  let result;
  try {
    result=await run(command,arg);
  } finally {
    ++pollToken;
    clearTimeout(pulse);
    task='';
    $('main').inert=false;
    $('aside').inert=false;
    $('#toast').hidden=true;
    if(setup) {
      try { await refresh(); }
      catch(error) { render(); throw error; }
    }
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
function addShortcut(){
  modal('Add shortcut',`<p>Save a shortcut in ${esc(bottle().name)}.</p><div class="panel">
    ${option('chooseExe','Local app or game','Choose an .exe file and a category.','file')}
    ${option('discover','Find installed apps','Look in this bottle’s Program Files folders.','folder')}
    ${option('addId','Steam game','Enter its store URL or app ID.','steam')}
    ${option('installer','Run EXE or MSI','Open a setup .exe or .msi once.','file')}</div>`);
}
function nameDialog(title,act,placeholder,value='') {
  modal(title,`<label>Name<input id="name" maxlength="64" placeholder="${esc(placeholder)}" value="${esc(value)}"></label>`,
    btn('close','Cancel')+btn(act,'Save','','btn primary'));
}
async function updateLibrary(modify) {
  const original=JSON.stringify(db);
  ++sequence;
  try {
    modify();
    await save();
  } catch(error) {
    db=JSON.parse(original);
    render();
    throw error;
  }
  dialog.close();
  try { await refresh(false); }
  catch(error) {
    if(info.id!==db.active) {
      db=JSON.parse(original);
      await save();
      render();
    }
    throw error;
  }
}
async function chooseFile(install) {
  if(install&&needEngine()) return;
  dialog.close();
  const item=await call('choose');
  if(!item) return;
  if(!/\.(exe|msi)$/i.test(item)||(!install&&!/\.exe$/i.test(item))) {
    throw new Error(install?'Choose an EXE or MSI installer.':'Choose an EXE for your shortcut. For an MSI, use Run EXE or MSI.');
  }
  if(install) {
    await work('Opening Windows file','file',item);
  } else {
    pinDialog(item);
  }
}
function pin(item) {
  const duplicate=bottle().games.some(g=>item.type==='id'?g.id===item.id:g.path===item.path);
  if(duplicate) throw new Error('This shortcut already exists in the selected bottle.');
  filter='all'; query='';
  return updateLibrary(()=>bottle().games.push(item));
}
async function dispatch(act,button) {
  if(act==='pause'){
    button.disabled=true;
    try { await run('cancel'); }
    catch(error) { button.disabled=false; throw error; }
    return;
  }
  if(task) return;
  if(act==='close') return dialog.close();
  if(act in navItems) {
    if(act==='storage'&&page==='storage'&&scanning) return;
    page=act;
    dialog.close();
    if(act==='checkup'||act==='storage') {
      refresh(false).catch(showError);
      return;
    }
    return refresh(false);
  }
  if(act==='refresh') {
    dialog.close();
    if(page==='storage') {
      if(!scanning) refresh(true).catch(showError);
      return;
    }
    if(page==='checkup') {
      if(info.results) refresh(false).catch(showError);
      return;
    }
    await refresh();
    return notify('Library refreshed');
  }
  if(act==='engineInfo') return engineInfo();
  if(act==='guide') return guide();
  if(act==='add') return addShortcut();
  if(act==='filter') {
    filter=button.dataset.filter;
    document.querySelectorAll('[data-filter]').forEach(el=>el.setAttribute('aria-pressed',el===button));
    $('.cards').innerHTML=filteredCards();
    return;
  }
  if(act==='categoryToggle') {
    filter='all';
    return updateLibrary(()=>selected.category=isGame(selected)?'app':'game');
  }
  if(['forget','forgetConfirmed'].includes(act)) {
    if(page!=='storage'||db.active==='main'||!disk||disk.some(r=>r.kind==='drive')) return;
    if(act==='forget') return modal('Remove '+bottle().name+'?',`<p>This removes the bottle’s settings and ${bottle().games.length} saved shortcuts from Drift. Files and logs stay on disk. This change cannot be undone in Drift.</p>`,btn('close','Cancel')+btn('forgetConfirmed','Remove bottle','','btn red'));
    await run('verifyEmpty');
    page='library'; filter='all'; query='';
    return updateLibrary(()=>{
      db.bottles=db.bottles.filter(b=>b.id!==db.active);
      db.active=db.bottles[0].id;
    });
  }
  if(act==='confirmTrash') return confirmRemoval(button.dataset.kind);
  if(act==='commitTrash') return moveToTrash();
  if(act==='discover') return findPrograms();
  if(act==='pickProgram') return pinDialog(discovered[Number(button.dataset.index)]);
  if(act==='new') return nameDialog('New bottle','create','e.g. Office or Games');
  if(act==='rename') return nameDialog('Rename bottle','changeName','Bottle name',bottle().name);
  if(act==='switch'||act==='inspectBottle') {
    filter='all'; query='';
    page=act==='switch'?'library':'storage';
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
        const id='b-'+Array.from(crypto.getRandomValues(new Uint8Array(16)), byte=>byte.toString(16).padStart(2,'0')).join('');
        db.bottles.push({id,name,graphics:'dxmt',games:[]});
        filter='all'; query=''; db.active=id;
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
    if(act==='pinExe') return pin({type:'exe',name,path:filePath,category:$('#category').value});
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
    return notify('Shortcut removed. Installed files are unchanged.');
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
               steam:'Starting Steam',store:'Opening Steam store',play:'Starting game',file:'Starting app',stop:'Stopping apps'};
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
document.addEventListener('input',event=>{
  if(event.target.id==='search'&&page==='library') {
    query=event.target.value;
    $('.cards').innerHTML=filteredCards();
  }
});
document.addEventListener('change',async event=>{
  const {id,value}=event.target;
  if(!['graphics','fps','upscale','hud'].includes(id)||pending||task) return;
  pending=true;
  try {
    await updateLibrary(()=>bottle()[id]=['upscale','hud'].includes(id)?value==='on':value);
    notify('Restart affected apps and Steam to apply changes.');
  } catch(error) { showError(error); }
  finally { pending=false; }
});
document.addEventListener('keydown',event=>{
  if(event.key==='Enter'&&event.target.tagName==='INPUT'&&dialog.open) {
    event.preventDefault();
    $('dialog .primary')?.click();
  }
});
window.addEventListener('focus',()=>{
  if(info&&!dialog.open&&!pending&&!task&&page!=='checkup'&&page!=='storage'&&Date.now()-lastScan>4000)
    refresh(true,true).catch(showError);
});
async function start() {
  const saved=await call('load');
  if(saved) db=JSON.parse(saved);
  if(!bottle()) db.active=db.bottles[0].id;
  await refresh();
}

// Reveal the library only after the first native status check and render.
start().then(async () => {
  if (!$('#view .hero') || !$('#nav button') || getComputedStyle(document.body).display !== 'flex') {
    throw new Error('The library layout could not be loaded.');
  }
  await call('ready');
}).catch(error => {
  const reason = String(error.message || error);
  $('#view').textContent = reason;
  if (window.webkit?.messageHandlers?.drift) {
    call('startupError', reason).catch(() => {});
  }
});
