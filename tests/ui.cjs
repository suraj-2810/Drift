const {chromium} = require("playwright")

const assert=require('assert').strict
const dir=process.cwd()+'/build/Resources'
const host=(sample)=>{
  let state=sample.state||''
  window.ops=[]
  window.webkit={messageHandlers:{drift:{async postMessage(args){
    window.ops.push(args)
    const [op,id,backend,argument]=args;
    if(op==='load')return state
    if(op==='save'){state=id;return ''}
    if(op==='inspect')return ['27.1','Apple M4','arm64',sample.runtime,'1591293597','71202492',sample.ready,sample.client,
      '/Users/Drift/Library/Application Support/Drift/Bottles/'+id,sample.games].join('\n')+'\n'
    if(op==='choose') return "/Volumes/RPG's/Game & II/game.exe"
    if(op==='install'){sample.runtime='/Applications/MetalSharp-Wine.app';await new Promise(r=>setTimeout(r,1200));return 'Wine installed.'}
    if(op==='progress')return 'download\n150604058\n'
    if(op==='steamSetup'){sample.client='1';sample.ready='1';sample.games='620\tPortal 2\n2995920\tIt Takes Two Friend’s Pass\n'}
    if(op==='activity')return '[Drift] House test'
    if(op==='checkup'){
      await new Promise(r=>setTimeout(r,100))
      if (window.failedCheck) throw Error('test check failure')
      return 'info\tMac\tApple M4 · macOS 27.1 · 16 GiB memory\ninfo\tStorage\t67 GiB free on the Drift volume. Check Steam’s Storage page for other drives.\nok\tMetalSharp Wine\tarm64 · Drift data · Wine and wineserver found. The bundle signature passed.\nok\tWindows drive\tThe registry and C: drive are present and writable.\nok\tWindows Steam\tSteam.exe is readable and its installation folder is writable.\ninfo\tDefault library\t2 installed game entries matched to folders. Other drives are excluded.\nok\tIt Takes Two\tFriend’s Pass · Installation folder found in the default library.\n'
    }
    return op+' done'
  }}}}
}
;(async()=>{
const webkit=require('playwright').webkit
const b=process.env.WEBKIT ? await webkit.launch({headless:true,executablePath:webkit.executablePath()}):await chromium.launch({executablePath:process.env.DRIFT_CHROMIUM || undefined,args:['--disable-gpu']})
try{
const p=await b.newPage({viewport:{width:1100,height:705}})
const errors=[]
p.on('pageerror',err=>errors.push(err.message))
p.on('console',msg=>{if(msg.type()==='error') errors.push(msg.text())})
p.setDefaultTimeout(12000)
await p.addInitScript(host,{runtime:'',ready:'0',client:'0',games:''})
const html=require('fs').readFileSync(dir+'/index.html','utf8')
await p.goto('about:blank')
await p.setContent(html)
await p.waitForFunction(()=>window.ops.some(a=>a[0]==='ready'))
assert.deepEqual(await p.evaluate(()=>window.ops.slice(0,3).map(a=>a[0])),['load','inspect','ready'])
assert.equal(await p.evaluate(()=>performance.getEntriesByType('resource').filter(a=>!a.name.startsWith('data:')).length),0)
assert.equal(await p.evaluate(()=>document.images[0].naturalWidth),128)
assert.equal(await p.evaluate(()=>getComputedStyle(document.querySelector('.hero'),'::before').backgroundImage.includes('data:image/png;base64,')),true)
const hit=async(a)=>p.locator('[data-act="'+a+'"]:visible').first().click()
// Playwright's screenshot helper attempts to inject a stylesheet on WebKit.
// Run the policy test on the original unmodified document.
const shot=async(a)=>process.env.WEBKIT?null:p.screenshot({path:'build/'+a+'.png'})
await shot('welcome')
await hit('install')
await p.waitForSelector('[data-act="steamSetup"]')
await hit('steamSetup')
await p.locator('dialog [data-act=refresh]').click()
await p.waitForSelector('[data-act="steam"]')
await shot('installed')
await p.locator('.card').nth(1).locator('button[data-act=launch]').click()
assert((await p.evaluate(()=>window.ops)).some(a=>a[0]==='play'&&a[3]==='2995920'))
await p.locator('.card').nth(2).locator('button[data-act=launch]').click()
assert((await p.evaluate(()=>window.ops)).some(a=>a[0]==='store'&&a[3]==='1426210'))
await hit('add');await hit('chooseExe')
await p.fill('#name', 'Title <example>')
await hit('pinExe')
await p.locator('.card').filter({hasText:'Title <example>'}).locator('[data-act=launch]').click()
assert((await p.evaluate(()=>window.ops)).some(a=>a[0]==='file'&&a[3].endsWith('/game.exe')))
await hit('add');await hit('addId')
await p.fill('#appid','https://store.steampowered.com/app/22380/Fallout/')
await p.fill('#name','Fallout')
await hit('pinId')
await p.locator('.card').filter({hasText:'Fallout'}).locator('.cardMain').click()
await hit('remove')
assert.equal(await p.locator('.card').filter({hasText:'Fallout'}).count(),0)
await hit('new')
await p.fill('#name', 'New <b>bottle</b>')
await hit('create')
await p.waitForSelector('#bottles .active:has-text("New")')
await hit('settings')
await p.selectOption('#graphics','dxvk')
await p.waitForTimeout(120)
await shot('settings')
await hit('confirmStop')
await hit('close')
await hit('activity')
await p.waitForSelector('.code:has-text("House test")')
await hit('switch')
await p.waitForSelector('h1:has-text("Library")')
await p.setViewportSize({width:890,height:572})
await shot('compact')
const steps=await p.evaluate(()=>window.ops.map(a=>a[0]))
console.log('Comparison sequence:',steps.length,'requests,',steps.filter(op=>op==='inspect').length,'library scans')
assert.equal(steps.filter(op=>op==='inspect').length,6)
await hit('checkup')
await p.waitForSelector('.results')
assert.equal(await p.locator('.results .ok').count(),4)
await shot('checkup')
await p.evaluate(()=>window.failedCheck=true)
await hit('refresh')
await p.waitForSelector('.results .warn')
await p.evaluate(()=>window.failedCheck=false)
await hit('refresh')
await hit('settings')
await p.waitForTimeout(155)
assert.equal(await p.textContent('h1'),'Bottle settings')
await p.selectOption('#fps','60')
await p.selectOption('#upscale','on')
await p.selectOption('#hud','on')
await hit('library')
await hit('steam')
assert.deepEqual(await p.evaluate(()=>window.ops.filter(a=>a[0]==='steam').at(-1)),['steam','main','dxmt','','60','both'])
await hit('settings')
await p.selectOption('#graphics','d3dmetal')
assert.equal(await p.locator('#fps,#upscale').count(),0)
await hit('library')
await hit('steam')
assert.deepEqual(await p.evaluate(()=>window.ops.filter(a=>a[0]==='steam').at(-1)),['steam','main','d3dmetal','','0','hud'])
await hit('settings')
await p.selectOption('#graphics','dxmt')
assert.equal(await p.inputValue('#fps'),'60')
assert.equal(await p.inputValue('#upscale'),'on')
await p.locator('#bottles button').nth(1).click()
await hit('settings')
assert.equal(await p.inputValue('#fps'),'0')
assert.equal(await p.inputValue('#hud'),'off')
assert.equal(await p.inputValue('#graphics'),'dxvk')
assert.equal(await p.evaluate(()=>document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth),0)
const oldDb={active:'main',bottles:[{id:'main',name:'Old Games',graphics:'dxmt',games:[{type:'id',name:'My Steam title',id:'123'}]}]}
const legacy=await b.newPage()
legacy.on('pageerror',err=>errors.push(err.message))
await legacy.evaluate(host,{state:JSON.stringify(oldDb),runtime:'/Applications/MetalSharp-Wine.app',ready:'1',client:'1',games:Array.from({length:1000},(_,n)=>(n+1)+'\tTitle '+String(n+1)).join('\n')})
await legacy.setContent(html)
await legacy.waitForFunction(()=>window.ops.some(a=>a[0]==='ready'))
assert.equal(await legacy.locator('.card').count(),1001)
assert.equal(await legacy.locator('.card').filter({hasText:'My Steam title'}).count(),1)
await legacy.locator('[data-act="steam"]').click()
assert.deepEqual(await legacy.evaluate(()=>window.ops.at(-1)),['steam','main','dxmt','','0','off'])
assert.equal(await legacy.evaluate(()=>window.ops.some(a=>a[0]==='save')),false)
await legacy.close()
assert.equal(await p.evaluate(()=>document.querySelector('main').scrollWidth-document.querySelector('main').clientWidth),0)
assert.deepEqual(errors,[])
const broken=await b.newPage()
await broken.evaluate(()=>{window.calls=[];window.webkit={messageHandlers:{drift:{async postMessage([op,detail]) {
window.calls.push([op,detail])
if(op==='inspect')throw Error('test missing helper')
return ''
}}}}})
await broken.setContent(html)
await broken.waitForFunction(()=>window.calls.some(a=>a[0]==='startupError'),null,{timeout:3000})
assert.deepEqual(await broken.evaluate(()=>window.calls.at(-1)),['startupError','test missing helper'])
assert.equal(await broken.evaluate(()=>window.calls.some(a=>a[0]==='ready')),false)
console.log('In-memory page renders with zero external resources, confirms readiness, and reports a failed helper.')
console.log('UI checks passed. Native requests:',(await p.evaluate(()=>window.ops)).length)
}finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
