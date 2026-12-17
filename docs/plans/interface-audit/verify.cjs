// Browser verification of the synthetic prototype; no native app claims.
// Uses the already-installed Codex runtime's Playwright. No dependencies installed.
const fs=require('node:fs');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const assert=require('node:assert/strict');
const {chromium}=require('C:/Users/sngug/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
async function main(){
 const base=path.join(process.env.LOCALAPPDATA,'ms-playwright');
 const executablePath=fs.readdirSync(base).filter(x=>/^chromium-/.test(x)).reverse().map(x=>path.join(base,x,'chrome-win64/chrome.exe')).find(fs.existsSync);
 const browser=await chromium.launch({executablePath,headless:true});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:1100},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const loads=[];page.on('requestfailed',r=>loads.push(r.url()));
  await page.goto(pathToFileURL(path.join(__dirname,'mockup.html')).href);
  await page.evaluate(()=>document.fonts.ready);
  const evaluate=fn=>page.evaluate(fn);
  const click=action=>page.locator(`#app [data-act="${action}"]`).first().click();
  await page.locator('#reset-demo').click();
  await click('root:memory');await click('start');
  assert.equal(await page.locator('.grade-bar').count(),0,'No ratings before answer');
  await click('reveal');assert.equal(await page.locator('.grade').count(),4);
  await click('grade:again');
  let s=await evaluate(()=>prototypeStudy.getState());assert.deepEqual(s.queue,[2,3]);assert.equal(s.waiting[0].id,1);
  await click('undo');s=await evaluate(()=>prototypeStudy.getState());assert.deepEqual(s.queue,[1,2,3]);assert.equal(s.revealed,true);assert.equal(s.waiting.length,0);
  await click('grade:again');await click('exitreview');await click('start');
  s=await evaluate(()=>prototypeStudy.getState());assert.equal(s.queue[0],2,'Exit/resume preserves remaining card');
  await click('reveal');await click('grade:good');await click('reveal');await click('grade:easy');
  assert.match(await page.locator('.content').innerText(),/learning step/);
  await page.locator('#advance-time').click();s=await evaluate(()=>prototypeStudy.getState());assert.deepEqual(s.queue,[1]);
  await click('reveal');await click('grade:good');assert.match(await page.locator('.content').innerText(),/Reviews complete/);
  // Persisted prototype queue survives a browser reload.
  await page.reload();s=await evaluate(()=>prototypeStudy.getState());assert.equal(s.completed.length,3);assert.equal(s.queue.length,0);
  await page.locator('#scenario').selectOption('review-error');assert.equal(await page.locator('.grade-bar').count(),0);assert.match(await page.locator('.content').innerText(),/has not been graded/);await click('retryanswer');assert.equal(await page.locator('.grade-bar').count(),0);
  await evaluate(()=>{prototypeStudy.go('complete',true);prototypeStudy.go('headnote');});await page.locator('#note').fill('A synthetic personal line.');
  await click('notepick');await click('select:2');await click('noterange');assert.equal(await page.locator('#note').inputValue(),'A synthetic personal line.');
  await click('back');assert.match(await page.locator('.content').innerText(),/Keep editing/);await click('keepediting');await click('savenote');
  assert.match(await page.locator('.content').innerText(),/A synthetic personal line/);
  await evaluate(()=>prototypeStudy.go('card',true));await click('editrange');await click('select:2');await click('saveeditrange');assert.match(await page.locator('.page-title').innerText(),/Psalm 23/);
  await click('go:deletecard');await click('deletecard');await evaluate(()=>prototypeStudy.go('browse',true));assert.equal(await page.locator('[data-act="card:1"]').count(),0,'Deleted card is removed from browse');
  await evaluate(()=>prototypeStudy.go('translation',true));await page.locator('#provider').selectOption('NIV');await page.locator('#f-apiKey').fill('invalid');await click('verifytranslation');assert.match(await page.locator('.content').innerText(),/Could not verify/);
  s=await evaluate(()=>prototypeStudy.getState());assert.equal(s.translation,'WEB');
  await page.locator('#f-apiKey').fill('demo');await click('verifytranslation');await click('confirmtranslation');
  assert.match(await page.locator('.attribution').first().innerText(),/WEB/,'Never mislabel sample fallback Scripture');
  await evaluate(()=>prototypeStudy.go('restore',true));await page.locator('#f-restorePassphrase').fill('wrong');await click('checkrestore');assert.match(await page.locator('.content').innerText(),/Nothing has changed/);
  await page.locator('#f-restorePassphrase').fill('demo');await click('checkrestore');assert.match(await page.locator('.content').innerText(),/Replace local data/);await click('back');
  await evaluate(()=>prototypeStudy.go('dictionary',true));await page.locator('[data-filter="dictionary"]').fill('zzzz');assert.match(await page.locator('.filter-empty').innerText(),/No results/);
  // Every inventoried route renders without JS errors at normal and large text.
  const routes=await evaluate(()=>Object.keys(prototypeStudy.screens));
  for(const large of [false,true]){
   await page.locator('#large-text').setChecked(large);
   for(const route of routes){
    await evaluate(()=>{});await page.evaluate(r=>prototypeStudy.go(r,true),route);
    assert.equal(await page.locator('.content h1').count(),1,`heading: ${route}`);
    const overflow=await page.locator('#app').evaluate(el=>el.scrollWidth>el.clientWidth+1);
    assert.equal(overflow,false,`app overflow: ${route}, large=${large}`);
   }
  }
  await page.locator('#large-text').uncheck();await page.locator('#reset-demo').click();
  fs.mkdirSync(path.join(__dirname,'../../..','.device'),{recursive:true});
  await page.screenshot({path:path.join(__dirname,'../../..','.device/interface-study-desktop.png'),fullPage:true});
  await click('root:memory');await click('start');await click('reveal');
  await page.locator('.phone').screenshot({path:path.join(__dirname,'../../..','.device/interface-study-review.png')});
  await page.setViewportSize({width:390,height:1000});await page.locator('#reset-demo').click();
  for(const d of ['a','b','c']){await page.locator(`[data-direction="${d}"]`).click();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false,`page overflow direction ${d}`);}
  await page.locator('[data-direction="b"]').click();
  await page.emulateMedia({reducedMotion:'reduce'});assert.equal(await page.evaluate(()=>matchMedia('(prefers-reduced-motion: reduce)').matches),true);
  await page.locator('.phone').screenshot({path:path.join(__dirname,'../../..','.device/interface-study-narrow.png')});
  assert.deepEqual(errors,[],'No browser script errors');assert.deepEqual(loads,[],'No failed local resources');
  console.log(JSON.stringify({status:'passed',routes:routes.length,checks:['front/reveal/grade','Again learning return','undo','exit/resume','reload persistence','review-load failure/retry','draft/range/back','edit/delete passage','translation failure/confirmation','restore failure/confirmation','empty search','all routes normal/large text','three structures narrow viewport','reduced-motion media','local fonts/resources'],screenshots:'.device/interface-study-*.png'},null,2));
 }finally{await browser.close();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
