// Run with Node 24. An isolated local headless browser renders the study, never the app.
// Output is a comparison set, separate from the design references in plates/.
import {spawn} from 'node:child_process';
import {existsSync, mkdtempSync, rmSync, mkdirSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
const dir=fileURLToPath(new URL('.',import.meta.url));
const out=resolve(dir, process.argv[2] || '../../../.device/peter-study');
const browser=[process.env.CHROME_PATH,'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe','/usr/bin/chromium','/usr/bin/google-chrome'].find(f=>f&&existsSync(f));
if (!browser) throw Error('Set CHROME_PATH to a Chromium browser.');
mkdirSync(out,{recursive:true});
const profile=mkdtempSync(join(tmpdir(),'peter-study-'));
const chrome=spawn(browser,['--headless=new','--disable-gpu','--hide-scrollbars','--disable-extensions','--no-first-run','--no-default-browser-check','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:['ignore','ignore','pipe']});
const finished=new Promise(resolve=>chrome.once('exit',resolve));
const endpoint=await new Promise((resolve,reject)=>{
  chrome.once('error',reject);
  chrome.once('exit',()=>reject(Error('Browser exited before start')));
  chrome.stderr.on('data',buf=>{const m=String(buf).match(/DevTools listening on (ws:\/\/\S+)/);if(m)resolve(m[1])});
});
let id=0,session;
const socket=new WebSocket(endpoint);
const pending=new Map(), errors=[];
socket.onmessage=event=>{
  const m=JSON.parse(event.data);
  if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description);
  if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')errors.push(m.params.args.map(a=>a.value).join(' '));
  if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}
};
await new Promise(resolve=>socket.onopen=resolve);
function call(method,params={},sessionId=session){
  return new Promise((resolve,reject)=>{
    const n=++id;
    const timer=setTimeout(()=>reject(Error('Timeout in '+method)),30000);
    pending.set(n,m=>{clearTimeout(timer); if(m.error)reject(Error(m.error.message));else resolve(m.result)});
    socket.send(JSON.stringify({id:n,method,params,sessionId}));
  });
}
async function run(expression){
  const m=await call('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(m.exceptionDetails)throw Error(m.exceptionDetails.exception?.description||m.exceptionDetails.text);
  return m.result.value;
}
async function size(width){
  await call('Emulation.setDeviceMetricsOverride',{width,height:1000,deviceScaleFactor:1,mobile:false});
  await run('new Promise(resolve=>requestAnimationFrame(()=>resolve(true)))');
}
async function open(page) {
  const event=new Promise(resolve=>socket.addEventListener('message',function onmessage(ev){
    if(JSON.parse(ev.data).method==='Page.loadEventFired'){socket.removeEventListener('message',onmessage);resolve()}
  }));
  await call('Page.navigate',{url:pathToFileURL(join(dir,page)).href});
  await event;
  await run('document.fonts.ready.then(()=>true)');
}
async function shot(name,selector='body'){
  const clip=await run(`(()=>{const b=document.querySelector('${selector}').getBoundingClientRect();return {x:0,y:Math.max(0,b.top-12),width:innerWidth,height:Math.ceil(b.height+24),scale:1}})()`);
  const {data}=await call('Page.captureScreenshot',{clip,format:'png',captureBeyondViewport:true});
  writeFileSync(join(out,name+'.png'),Buffer.from(data,'base64'));
  console.log(name,clip.width,clip.height);
}
const click=selector=>run('document.querySelector('+JSON.stringify(selector)+').click()');
async function fits(){
  const w=await run('[innerWidth,document.documentElement.scrollWidth]');
  assert(w[0]>=w[1],'Overflow '+w.join(' vs '));
}
try{
  const {targetInfos}=await call('Target.getTargets');
  const targetId=targetInfos.find(t=>t.type==='page').targetId;
  session=(await call('Target.attachToTarget',{targetId,flatten:true})).sessionId;
  await call('Runtime.enable');await call('Page.enable');
  await call('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});
  await size(1290);await open('mockup.html');
  assert.equal(await run('document.body.dataset.ready'),'yes',errors.join('\n'));
  await fits();await shot('pair','main section:first-child');
  await shot('bindings','#bindings');await shot('ink-day','#read');await shot('details','#details');
  for(const light of ['dawn','dusk','night','mixed','day']){
    await click('#lights [data-key="'+light+'"]');
    if(light!=='mixed')await click('#inks [data-key="'+light+'"]');
    if(light==='night')await shot('ink-night','#read');
    if(light!=='day')await shot(light,'main section:first-child');
  }
  for(const k of ['details','sites'])await run(`document.querySelectorAll('[data-id=${k}]').forEach(n=>n.click())`);
  await shot('placement','main section:first-child');
  for(const k of ['sites','gap'])await run(`document.querySelectorAll('[data-id=${k}]').forEach(n=>n.click())`);
  await run("document.querySelectorAll('.steps [data-key=\"2\"]').forEach(n=>n.click())");
  await shot('partial','main section:first-child');
  await click('#size');await shot('shelf','#bindings');
  assert.equal(await run('document.querySelector(".mark button").offsetWidth'),112);
  const suite=await run(`(()=>{
    const test=(ok,msg)=>{if(!ok)throw Error(msg)};
    const hist=[];
    for(const [i,row] of [...document.querySelectorAll('.edition')].entries()){
      for(const button of row.querySelectorAll('.steps button')){
        button.click();const n=+button.dataset.key;
        test(state[i].count===n,'count');
        hist.push(row.querySelector('canvas').toDataURL().length);
      }
    }
    for(const img of document.querySelectorAll('.enlarge')){
      img.click();test(document.querySelector('dialog').open,'zoom');document.querySelector('dialog form button').click();test(!document.querySelector('dialog').open,'close')
    }
    for(const book of books){
      const cv=document.createElement('canvas');const frames=new Set();
      for(const light of ['day','dawn','dusk','night','mixed']){
        Study.cloth(cv,book,{light});const before=cv.toDataURL();frames.add(before);
        Study.cloth(cv,book,{light});test(cv.toDataURL()===before,'determinism');
        Study.cloth(cv,book,{light,details:false});test(cv.toDataURL()!==before,'details');
      }
      test(frames.size===5,'light variants');
      for(const [x,y,w] of book.views)test(x>=0&&x+w<=760&&y>=41&&y+w*292/760<=420,'crop');
    }
    return [new Set(hist).size,document.querySelectorAll('.enlarge').length,document.querySelectorAll('#ink-grid canvas').length]
  })()`);
  assert.deepEqual(suite,[10,19,8]);console.log('Chapter states, zooms, engravings',suite);
  await run("document.querySelectorAll('[data-id=details],[data-id=gap]').forEach(n=>n.click())");
  for(const width of [320,390,768,820,1024,1440]){
    await size(width);await fits();
    if(width===390)await shot('phone','main section:first-child');
  }
  if(existsSync(join(dir,'checks.json'))){
    await size(1080);await open('plan.html');await shot('overview');
    for(const width of [320,390,768,1024]){
      await size(width);
      for(const tab of ['overview','how','why','check']){
        await click('[data-tab="'+tab+'"]');await fits();
        assert.equal(await run('document.querySelector(".panel.active").id'),tab);
      }
    }
    await click('#theme-toggle');
    assert.equal(await run('document.querySelectorAll(".stage-card").length'),4);
  }
  assert.deepEqual(errors,[]);console.log('All browser checks passed.');
}finally{
  await call('Browser.close').catch(()=>{});socket.close();await finished;
  rmSync(profile,{recursive:true,force:true,maxRetries:4,retryDelay:350});
}
