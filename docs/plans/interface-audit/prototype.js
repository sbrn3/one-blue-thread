'use strict';
// Synthetic, session-local interaction model. No app databases, APIs, or telemetry.
const $ = q => document.querySelector(q);
const esc = v => String(v ?? '').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const verses = [
  'Yahweh is my shepherd: I shall lack nothing.',
  'He makes me lie down in green pastures. He leads me beside still waters.',
  'He restores my soul. He guides me in the paths of righteousness for his name’s sake.'
];
const cards = [
  {id:1,ref:'Psalm 23:1',text:verses[0],front:'Yahweh is my shepherd: I shall <span class="blank">_____</span> nothing.',kind:'Review'},
  {id:2,ref:'Psalm 119:105',text:'Your word is a lamp to my feet, and a light for my path.',front:'Your word is a <span class="blank">____</span> to my feet, and a light for my path.',kind:'Review'},
  {id:3,ref:'Philippians 4:4',text:'Rejoice in the Lord always! Again I will say, “Rejoice!”',front:'Say this passage from memory.',kind:'New'},
  {id:4,ref:'Psalm 23:1–3',text:verses.join(' '),front:'Say this passage from memory.',kind:'New'}
];
const defaults = () => ({direction:'b',screen:'read',stack:[],scenario:'normal',sealed:false,note:'',noteDraft:'',
  queue:[1,2,3],waiting:[],completed:[],started:false,revealed:false,history:[],clock:0,buried:[],suspended:[],
  selected:[],saved:[],added:false,pickerBook:'Psalms',pickerChapter:'23',toast:'',previewAnswer:false,
  anchor:'my morning coffee',place:'at the table',reminder:'08:00',notifications:false,partner:'',
  translation:'WEB',providerDraft:'WEB',apiKey:'',keyVerified:false,encryption:false,passphrase:'',
  experiments:false,freeze:false,hold:false,noteRange:'Psalm 23:1–3',search:'',newLimit:'5',reviewLimit:'All due',
  restorePassphrase:'',restoreError:false,dirty:false,discardTarget:null,scroll:{},bookFinished:false,
  activeIds:[1,2,3],cardEdits:{},learningIds:[]});
let state = defaults();
try {const saved=sessionStorage.getItem('thread-interface-study');if(saved)state={...defaults(),...JSON.parse(saved),toast:''};} catch {}
function persist(){try{sessionStorage.setItem('thread-interface-study',JSON.stringify({...state,apiKey:'',passphrase:'',restorePassphrase:''}));}catch{}}
const screens = {
  today:'Today',read:'Read',complete:'Reading complete',bookend:'Book finished',study:'Verse study',article:'Dictionary article',range:'Select verses',addconfirm:'Add or save passage',headnote:'Write a headnote',discard:'Unsaved changes',
  memory:'Memory overview',browse:'Browse memory',saved:'Saved passages',cardinfo:'Card information',review:'Review cards',reviewdone:'Review complete / waiting',card:'Memory card',cardmenu:'Review actions',preview:'Unscheduled preview',resetcard:'Reset card',deletecard:'Delete card',add:'Choose a passage',chapters:'Choose a chapter',deletenote:'Delete headnote',
  library:'Library',history:'Reading history',contents:'Book contents',past:'Past reading',dictionary:'Dictionary search',intro:'Book introduction',sources:'Sources and licences',
  settings:'Settings',routine:'Reading routine',reminders:'Reminders',translation:'Translation',translationconfirm:'Confirm translation change',memoryoptions:'Memory options',readingoptions:'Reading preferences',partner:'Reading partner',message:'Message preview',
  backup:'Backup and recovery',export:'Export backup',restore:'Restore backup',restoreconfirm:'Confirm restore',erase:'Erase app data',eraseconfirm:'Confirm erasure',
  experiments:'Experiments',probe:'Optional reading probe',report:'Experiment report',updates:'What’s new',support:'Support',about:'About',welcome:'Welcome',setup:'Choose starting book',permission:'Notification permission',loading:'Loading',error:'Reading error'
};
const notes = {
  read:'Reading opens directly. Memory remains one tap away. Verse taps open context; selecting a range and adding to memory are explicit steps. Reading position is restored after returning.',
  memory:'A primary practice, not a settings subsection. Start or resume one review queue. New-card introduction limits are separate from due reviews.',
  review:'One question at a time. Show answer before ratings. Again enters a waiting learning queue; the external clock control makes its return testable. Exit/resume and Undo use synthetic state.',
  reviewdone:'A waiting learning card is not “all done”. Advance the prototype clock from the inspector to make it ready. Real scheduling and intervals need a separate design.',
  study:'Short contextual task. A dictionary article has Back to study, rather than replacing the reading context with no return path.',
  headnote:'Personal words use the app typeface. Changing the selected verses keeps the draft. Back/Close protects unsaved changes.',
  complete:'Completion is stable immediately. A headnote and memory review are optional; neither gates the reading.',
  bookend:'Finished-book contents and next book are available after completion. Choosing a next book is a separate, optional action.',
  translation:'All keys in this prototype are fake and remain in this browser tab. The verify button simulates a result; it does not contact a publisher. The restart consequence is confirmed separately.',
  backup:'On-phone recovery and an outside-phone backup have different purposes. Export and restore are simulations; no actual files or app records are read or written.',
  experiments:'Proposed opt-in area reconciles the existing experiments plan. Turning this prototype switch on does not change reading, scheduling or notifications.',
  permission:'This is a drawn permission-result simulation. No browser or operating-system permission is requested.',
  about:'The actual About surface must retain the full Numbers 15:37–41 passage, translation notice and context. The full text is shown here, using the existing brand origin source.',
  default:'Tap the controls inside the phone. Use the surface selector for rare states. This is a proposed interaction contract, not a claim that these behaviors already exist in the native app.'
};
const act = (label,action,kind='',extra='') => `<button class="btn ${kind}" data-act="${esc(action)}" ${extra}>${label}</button>`;
const row = (title,detail,action,value='') => `<button class="list-row" data-act="${esc(action)}"><span><strong>${esc(title)}</strong>${detail?`<small>${esc(detail)}</small>`:''}</span><span class="${value?'value':'arrow'}">${esc(value||'›')}</span></button>`;
const title = (heading,label='',lead='') => `${label?`<p class="page-label">${esc(label)}</p>`:''}<h1 class="page-title" tabindex="-1">${esc(heading)}</h1>${lead?`<p class="lead">${esc(lead)}</p>`:''}`;
const field = (label,key,type='text',hint='') => `<div class="form-field"><label for="f-${key}">${esc(label)}</label><input id="f-${key}" data-key="${key}" type="${type}" value="${esc(state[key])}" ${type==='password'?'autocomplete="off"':''}>${hint?`<p class="hint">${esc(hint)}</p>`:''}</div>`;
const toggle = (label,key,hint='') => `<label class="toggle-row"><span>${esc(label)}${hint?`<small class="hint"><br>${esc(hint)}</small>`:''}</span><input type="checkbox" data-key="${key}" ${state[key]?'checked':''}></label>`;
const getCard = id => {
 const c={...(cards.find(c=>c.id===id)||cards[0]),...(state.cardEdits[id]||{})};
 if(state.learningIds.includes(id))c.kind='Learning';
 else if(state.completed.some(x=>x.id===id))c.kind='Review';
 return c;
};
const scripture = (selectable=false) => `<div class="scripture">${verses.map((v,i)=>`<button class="verse ${state.selected.includes(i+1)?'selected':''}" data-act="${selectable?'select:':'verse:'}${i+1}" ${selectable?`aria-pressed="${state.selected.includes(i+1)}"`:''}><sup>${i+1}</sup>${esc(v)}</button>`).join('')}</div><p class="attribution">World English Bible (WEB) · Public domain</p>`;
const weave = () => `<svg class="weave" viewBox="0 0 280 120" role="img" aria-label="Synthetic book cloth: woven days and two visible gaps"><g stroke="#8F8779" stroke-width="1">${Array.from({length:20},(_,i)=>`<path d="M${i*14+6} 4V116"/>`).join('')}</g><g stroke="currentColor" stroke-width="3">${Array.from({length:13},(_,i)=>[3,8].includes(i)?'':`<path d="M6 ${i*8+10}H272"/>`).join('')}</g><g stroke="#F4F1E9" stroke-width="1.5">${Array.from({length:20},(_,i)=>Array.from({length:6},(_,j)=>`<path d="M${i*14+6} ${j*16+(i%2?6:14)}v6"/>`).join('')).join('')}</g></svg>`;
function rememberScroll(){const c=$('.content');if(c)state.scroll[state.screen]=c.scrollTop;}
function go(screen,replace=false){
  rememberScroll(); if(!replace && screen!==state.screen)state.stack.push(state.screen);
  state.screen=screen;state.toast='';persist();render(true);
}
function root(screen){rememberScroll();state.stack=[];state.screen=screen;state.toast='';persist();render(true);}
function back(){
  if(state.screen==='headnote'&&state.noteDraft!==state.note){state.discardTarget='back';go('discard');return;}
  const dest=state.stack.pop()||(state.direction==='c'?'today':'read');state.screen=dest;state.toast='';persist();render(true);
}
function message(text){state.toast=text;persist();render(false);}
function releaseLearning(){const due=state.waiting.filter(c=>c.at<=state.clock);state.queue.push(...due.map(c=>c.id));state.waiting=state.waiting.filter(c=>c.at>state.clock);}
function startReview(){releaseLearning();state.started=true;state.revealed=false;go('review');}
function grade(rating){
  if(!state.revealed||!state.queue.length)return;
  state.history.push(JSON.parse(JSON.stringify({queue:state.queue,waiting:state.waiting,completed:state.completed,revealed:state.revealed,clock:state.clock,learningIds:state.learningIds})));
  const id=state.queue.shift();
  const learning=getCard(id).kind!=='Review';
  if(rating==='again'||(rating==='hard'&&learning)){
   if(!state.learningIds.includes(id))state.learningIds.push(id);
   state.waiting.push({id,at:state.clock+(rating==='again'?60:360)});
  }else{
   state.completed.push({id,rating});state.learningIds=state.learningIds.filter(x=>x!==id);
  }
  state.revealed=false;state.scroll.review=0;releaseLearning();state.toast=`${rating==='again'?'Again · this passage returns in 1 minute':`${rating[0].toUpperCase()+rating.slice(1)} · review saved`}`;
  persist();render(false);
}
function undo(){const last=state.history.pop();if(!last)return;Object.assign(state,last);state.screen='review';state.toast='Previous answer restored.';persist();render(true);}
function reviewContent(){
  releaseLearning();
  if(state.scenario==='review-error')return `${title('Couldn’t load this answer.','Memory review','Your card has not been graded.')}<div class="notice error">Try again, or return to Memory. Your queue is kept.</div>${act('Retry loading answer','retryanswer')}${act('Return to Memory','exitreview','secondary')}`;
  if(!state.queue.length)return reviewEnd();
  const card=getCard(state.queue[0]);
  const long=state.scenario==='long';
  return `<div class="review-card">${title(card.ref,`${card.kind} · WEB`)}<p class="subtle">${state.revealed?'Compare with what you recalled.':'Recall the missing words before revealing.'}</p><div class="review-prompt">${state.revealed?esc(card.text):card.front}${long?`<p>${state.revealed?esc(verses.join(' ')):'<span class="blank">Continue the passage from memory…</span>'}</p><p>${state.revealed?esc(verses.join(' ')):'Keep recalling, then show the answer.'}</p>`:''}</div><p class="attribution">World English Bible (WEB) · Public domain</p></div>`;
}
function reviewEnd(){
  if(state.waiting.length){const wait=Math.max(1,Math.ceil((Math.min(...state.waiting.map(c=>c.at))-state.clock)/60));return `${title('A learning step is coming up.','Memory',`${state.waiting.length} passage${state.waiting.length===1?'':'s'} will be ready in ${wait} minute${wait===1?'':'s'}.`)}<div class="completion-mark"></div><p class="lead">Your progress is saved. You can leave and return when it is ready.</p>${act('Back to Memory','root:memory','secondary')}${act('Read while you wait','root:read','quiet')}`;}
  return `${title('Reviews complete.','Memory',`${state.completed.length} review${state.completed.length===1?'':'s'} saved this session.`)}<div class="completion-mark"></div><p class="lead">You can stop here.</p>${act('Back to Memory','root:memory')}${act('Read today’s passage','root:read','secondary')}`;
}
function reviewFooter(){if(!state.queue.length||state.scenario==='review-error')return '';const learning=getCard(state.queue[0]).kind!=='Review';const times=learning?[['again','1m'],['hard','6m'],['good','1d'],['easy','4d']]:[['again','1m'],['hard','1d'],['good','3d'],['easy','7d']];return `<div class="review-footer"><div class="review-meta"><span>${state.queue.length} ready · ${state.waiting.length} learning</span><span>${state.completed.length} reviewed</span></div>${!state.revealed?act('Show answer','reveal'):`<div class="grade-bar">${times.map(([r,t])=>`<button class="grade ${r}" data-act="grade:${r}"><small>${t}</small>${r[0].toUpperCase()+r.slice(1)}</button>`).join('')}</div>`}</div>`;}
function body(screen){
 switch(screen){
 case 'today':return `${title('A little, held well.','Thursday · 17 December','Two practices, at your pace.')}<section class="hub-choice"><h2>Read</h2><p class="subtle">Psalm 23 · verses 1–3</p>${act(state.sealed?'Return to today’s reading':'Open today’s reading','go:read')}</section><section class="hub-choice"><h2>Memory</h2><p class="subtle">${state.queue.length} ready · ${state.waiting.length} learning</p>${act(state.started?'Resume reviews':'Review memory','start','secondary')}</section>${row('Your library','Reading history, headnotes and study','go:library')}`;
 case 'read':return `${state.scenario==='offline'?'<div class="notice">Offline · showing the bundled World English Bible. Your preferred translation is still saved.</div>':''}${state.scenario==='returning'?'<div class="notice">Continue where you left off. There is no reading to catch up.</div>':''}${title('Psalm 23','Thursday, 17 December','Today’s reading · verses 1–3')}${scripture()}<div class="hairline"></div>${act(state.sealed?'View today’s completion':'Mark reading complete',state.sealed?'go:complete':'seal')}<p class="hint">${state.sealed?'You can reread this passage any time.':'A deliberate finish. Your place is kept for tomorrow.'}</p>${row('Memory',`${state.queue.length} ready to review`,'root:memory')}${state.scenario==='returning'?act('Change my routine','go:routine','quiet'):''}`;
 case 'complete':return `${title('Today is woven in.','Reading complete','Psalm 23 · verses 1–3')}<div class="completion-mark"></div>${weave()}<p class="lead">Your reading is kept. You can stop here.</p>${state.note?`<div class="quote-note">${esc(state.note)}</div>`:''}${act(state.note?'Edit your headnote':'Write a headnote','editnote','secondary')}${act('Review memory','root:memory','secondary')}${act('Return to the passage','root:read','quiet')}`;
 case 'bookend':return `${title('You finished Psalms.','A book, read over time','Synthetic finished-book example')}${weave()}${row('Your contents','The lines you kept along the way','go:contents')}${row('Learn what you saved','Choose passages whenever you are ready','root:memory')}${act('Choose the next book','go:setup')}${act('I’ll choose later','root:read','quiet')}`;
 case 'study':return `${title(`Psalm 23:${state.studyVerse||1}`,'Verse study')}<p class="scripture">${esc(verses[(state.studyVerse||1)-1])}</p><p class="attribution">WEB · Public domain</p>${act('Add to memory','go:addconfirm')}${act('Select more verses','selectrange','secondary')}${act('Save for later','savepassage','quiet')}<h2 class="section-title">Study notes</h2><p class="lead">Study material linked to this verse appears here, with its source and licence.</p><p class="hint">This is synthetic explanatory copy, not a generated or quoted commentary.</p>${row('Shepherd','Dictionary · sample entry','go:article')}${row('About Psalms','Book introduction and overview','go:intro')}`;
 case 'article':return `${title('Shepherd','Bible dictionary')}<p class="lead">An attributed dictionary article appears here. Linked terms open within this study task; Back restores the previous context.</p><p class="hint">Synthetic content stand-in. Production displays the bundled Tyndale article.</p>${row('Source and licence','Tyndale Open Resources','go:sources')}${act('Back to study','go:study','secondary')}`;
 case 'range':return `${title('Choose your passage','Psalms · chapter 23','Tap the first verse, then the last. A single verse is also fine.')}${scripture(true)}<div class="notice">${state.selected.length?`Selected: Psalm 23:${Math.min(...state.selected)}${state.selected.length>1?'–'+Math.max(...state.selected):''}`:'No verses selected yet.'}</div>${act('Use this passage',state.rangeFor==='note'?'noterange':state.rangeFor==='edit'?'saveeditrange':'go:addconfirm','',state.selected.length?'':'disabled')}${act('Cancel','back','quiet')}`;
 case 'addconfirm':return `${title('Keep this passage','Psalm 23 · '+rangeLabel())}<p class="scripture">${esc(selectedText())}</p><p class="attribution">WEB · Public domain</p>${state.added?'<div class="notice">This passage is already in Memory. Its existing schedule is kept.</div>':''}${act(state.added?'Open in Memory':'Start learning',state.added?'root:memory':'addmemory')}${act('Save for later','savepassage','secondary')}<p class="hint">Start learning adds a card to your review queue. Saving for later keeps a reference without scheduling it.</p>`;
 case 'headnote':return `${title('A line of your own','Headnote','Optional. Your words, attached to the passage you read.')}<div class="form-field"><label for="note">Your headnote</label><textarea id="note" data-key="noteDraft" maxlength="280" placeholder="What would you like to keep?">${esc(state.noteDraft)}</textarea></div>${row('About this passage',state.noteRange,'notepick')}${act('Save headnote','savenote')}${act('Cancel','back','quiet')}${state.note?act('Delete headnote','go:deletenote','danger'):''}`;
 case 'discard':return `${title('Keep editing?','Unsaved changes','Your draft has not been saved.')}<p class="quote-note">${esc(state.noteDraft||'An empty draft')}</p>${act('Keep editing','keepediting')}${act('Discard changes','discard','danger')}`;
 case 'memory':{
  const empty=state.scenario==='empty',none=state.scenario==='none-due';
  return `${title('Memory','Your passages','Bring Scripture to mind, one card at a time.')}${empty?`<div class="notice">No passages yet. Choose a passage here, or add one while reading.</div>${act('Add your first passage','go:add')}`:`<div class="counts"><div><strong>${none?0:state.queue.map(getCard).filter(c=>c.kind==='New').length}</strong><span>New</span></div><div><strong>${state.waiting.length+state.queue.map(getCard).filter(c=>c.kind==='Learning').length}</strong><span>Learning</span></div><div><strong>${none?0:state.scenario==='overdue'?24:state.queue.length}</strong><span>Ready</span></div></div>${none?'<p class="lead">Nothing due right now. Your next review is tomorrow.</p>':act(state.started?'Resume review':'Review now','start')}${state.scenario==='overdue'?'<p class="hint">24 due in this backlog scenario; the interactive queue uses three sample cards. New introductions can wait.</p>':''}${act('Add a passage','go:add','secondary')}${row('Browse passages','Learning, saved, suspended and buried','go:browse')}${row('Review options','New passages and review preferences','go:memoryoptions')}${state.waiting.length?'<p class="hint">Learning steps are waiting. Your session is saved.</p>':''}${state.completed.length&&!state.queue.length&&!state.waiting.length?'<p class="hint">Reviews complete for this sample session.</p>':''}`}${row('Saved for later',`${state.saved.length} saved · not scheduled`,'go:saved')}`;}
 case 'review':return reviewContent();
 case 'reviewdone':return reviewEnd();
 case 'browse':return `${title('Your passages','Memory')}<input class="search" type="search" placeholder="Search by reference" aria-label="Search memory passages" data-filter="memory">${state.activeIds.map(getCard).map(c=>row(c.ref,state.suspended.includes(c.id)?'Suspended':state.buried.includes(c.id)?'Buried until tomorrow':c.kind,`card:${c.id}`)).join('')}${act('Add a passage','go:add','secondary')}`;
 case 'saved':return `${title('Saved for later','Memory','Saved references do not create reviews.')}${state.saved.length?state.saved.map(r=>row(r,'Ready whenever you want to learn it','go:addconfirm')).join(''):'<p class="lead">Nothing saved yet. You can save a passage from any verse.</p>'}${act('Choose a passage','go:add','secondary')}`;
 case 'card':{const c=getCard(state.cardId||1);return `${title(c.ref,'Memory passage')}<p class="scripture">${esc(c.text)}</p><p class="attribution">WEB · Public domain</p><p class="hint">Sample schedule · next due tomorrow</p>${row('Preview without rescheduling','Reveal and practise; no grade is saved','preview')}${row('Edit passage','Adjust the selected verses','editrange')}${row(state.suspended.includes(c.id)?'Resume reviews':'Suspend reviews','Keep the card; stop showing it until resumed','suspend')}${row('Card information','Scheduling and review history','go:cardinfo')}${act('Reset schedule','go:resetcard','secondary')}${act('Delete passage','go:deletecard','danger')}`;}
 case 'cardinfo':return `${title('Card information','Memory')}<p class="lead">Psalm 23:1 · WEB</p>${row('State','Review','noop','Review')}${row('Next review','Tomorrow','noop','1 day')}<p class="hint">Synthetic facts. Production reads the scheduler’s actual review history and computed due time.</p>${act('Back','back','secondary')}`;
 case 'cardmenu':return `${title('This card','Review actions')}${row('Undo last answer','Restore its schedule and place in the queue','undo')}${row('Edit passage','The current review pauses safely','editrange')}${row('Bury until tomorrow','Temporarily remove this card from today’s queue','bury')}${row('Suspend','Remove from review until you resume it','suspendcurrent')}${act('Return to review','back','secondary')}`;
 case 'preview':return `${title(getCard(state.cardId||1).ref,'Preview · no scheduling')}<p class="review-prompt">${state.previewAnswer?esc(getCard(state.cardId||1).text):'Say this passage from memory.'}</p>${act(state.previewAnswer?'Hide answer':'Show answer','previewtoggle')}${act('Back to card','back','secondary')}<p class="hint">Preview never changes the next review date.</p>`;
 case 'resetcard':return `${title('Reset this schedule?','Memory','The passage stays in your library. Its learning schedule starts again.')}<p class="lead">Reading history and other cards are unaffected.</p>${act('Reset schedule','resetcard','danger')}${act('Cancel','back','secondary')}`;
 case 'deletecard':return `${title('Delete this passage?','Memory','Its active card will be removed. Historical review records remain.')}<p class="lead">This differs from suspending or resetting its schedule.</p>${act('Delete passage','deletecard','danger')}${act('Keep passage','back','secondary')}`;
 case 'add':return `${title('Choose a passage','Memory','Find a book, then choose its chapter and verses.')}<input class="search" type="search" aria-label="Search books" placeholder="Search books" data-filter="books">${['Psalms','John','Philippians','Romans','Genesis','Mark'].map(b=>row(b,'Choose a chapter',`book:${b}`)).join('')}<p class="hint">This study includes a small sample book list. The app keeps its full 66-book picker.</p>`;
 case 'chapters':return `${title(state.pickerBook,'Choose a chapter')}<div class="chapter-grid">${Array.from({length:state.pickerBook==='Psalms'?24:4},(_,i)=>`<button data-act="chapter:${i+1}">${i+1}</button>`).join('')}</div><p class="hint">Selecting a chapter opens the sample Psalm 23 range. Full chapter content is outside this prototype.</p>`;
 case 'library':return `${title('Your library','Read, remember, return','A place for what you have read and kept.')}${row('Reading history','Your readings, by book and day','go:history')}${row('Headnotes','Your own words, gathered as contents','go:contents')}${row('Dictionary','Search the bundled study library','go:dictionary')}${row('About this book','Introduction and external video overview','go:intro')}<div class="hairline"></div>${weave()}<p class="subtle">A book becomes cloth, a day at a time.</p>`;
 case 'history':return `${title('Reading history','Your library')}<input class="search" type="search" aria-label="Search reading history" placeholder="Search by book" data-filter="history">${row('Psalms','17 Dec · Psalm 23:1–3','go:past')}${row('Psalms','16 Dec · Psalm 22:1–8','go:past')}${row('Mark','Finished reading · synthetic history','go:contents')}${act('Show earlier readings','earlier','secondary')}`;
 case 'contents':return `${title('Psalms','Your contents','A synthetic reading · your words stay your own.')}${row('23 · A line you kept','Psalm 23:1–3 · 17 December','go:past')}${row('22 · No headnote','16 December','go:past')}${row('21 · No headnote','15 December','go:past')}${act('Read the book introduction','go:intro','secondary')}`;
 case 'past':return `${title('Psalm 23','17 December · recorded reading','Browsing this reading does not change today’s progress.')}${state.note?`<div class="quote-note">${esc(state.note)}</div>${act('Edit headnote','editnote','quiet')}`:''}${scripture()}${act('Back to history','go:history','secondary')}`;
 case 'dictionary':return `${title('Dictionary','Offline study')}<input class="search" type="search" aria-label="Search dictionary" placeholder="Search dictionary" data-filter="dictionary">${['Shepherd','Covenant','Psalms','Temple'].map(t=>row(t,'Sample result · Tyndale Bible Dictionary','go:article')).join('')}<p class="hint">The app searches its full bundled corpus. These are synthetic navigation examples.</p>${act('Sources and licences','go:sources','quiet')}`;
 case 'intro':return `${title('Psalms','Book introduction')}<p class="lead">The bundled introduction is displayed here, separately from the Scripture text and with its source named.</p><p class="hint">Synthetic content stand-in, not generated biblical commentary.</p>${act('Open BibleProject overview ↗','external:overview','secondary')}${act('Source and licence','go:sources','quiet')}`;
 case 'sources':return `${title('Sources and licences','Study library')}<div class="sources"><p>Scripture in this prototype: World English Bible, public domain.</p><p>Production study resources: Tyndale Open Resources. Copyright © 2022–2023 Tyndale House Publishers. Licensed under Creative Commons Attribution-ShareAlike 4.0. Converted from XML; search keys and references normalized; maps, pictures, charts and supplemental textboxes omitted.</p><p>Prototype dictionary and study descriptions are synthetic stand-ins, not quotations of Tyndale articles.</p></div>${act('Open original resources ↗','external:resources','secondary')}${act('Read CC BY-SA 4.0 ↗','external:licence','quiet')}`;
 case 'settings':return `${title('Settings','One Blue Thread')}${row('Reading routine','Cue, place and reminders','go:routine')}${row('Translation',state.translation,'go:translation')}${row('Reading preferences','Completion gesture','go:readingoptions')}${row('Memory options','Review preferences','go:memoryoptions')}${row('Reading partner','An optional, deliberate hand-off','go:partner')}${row('Backup and recovery','On this phone and outside it','go:backup')}${row('Experiments',state.experiments?'On':'Off','go:experiments')}${row('What’s new','Release notes live here','go:updates')}${row('Support','A problem report and local details','go:support')}${row('About','The name, the text and the source','go:about')}${act('Erase app data','go:erase','danger')}`;
 case 'routine':return `${title('Your reading routine','Settings','A cue can help. You can read without one.')}${field('After…','anchor')}${field('I read…','place')}${row('Reminder',state.notifications?state.reminder:'Off','go:reminders')}${act('Save routine','saveroutine')}${act('Pause reminders','pausereminders','quiet')}`;
 case 'reminders':return `${title('A reminder, if you want one','Reading routine')}${toggle('Remind me if I have not read','notifications')}${field('Reminder time','reminder','time')}<p class="hint">Completing your reading cancels the day’s reading reminder. Memory reviews remain a separate practice.</p>${act('Save reminder','saveReminder')}${act('No reminder','noReminder','quiet')}`;
 case 'permission':return `${title('Allow reminders?','System permission example','The app asks only after you choose a reminder.')}<div class="notice">Permission is controlled by your phone. This screen simulates its result.</div>${act('Simulate Allow','allowPermission')}${act('Simulate Don’t allow','denyPermission','secondary')}${act('Cancel','back','quiet')}`;
 case 'translation':return `${title('Reading translation','Settings','WEB is bundled and always available offline.')}<div class="form-field"><label for="provider">Translation</label><select id="provider" data-key="providerDraft">${['WEB','NIV','ESV'].map(p=>`<option ${state.providerDraft===p?'selected':''}>${p}</option>`).join('')}</select></div>${state.providerDraft!=='WEB'?`${field('Publisher API key','apiKey','password','Use a fake value in this prototype. “demo” simulates success; other values simulate verification failure.')}<p class="hint">Licensed translations require your own publisher key. It stays on your device. Verify before switching.</p>${act('How to get a key ↗','external:key','quiet')}`:''}${act(state.providerDraft==='WEB'?'Use WEB':'Verify key and continue','verifytranslation')}${state.translationError?'<div class="notice error">Could not verify that key. Your current translation is unchanged. Try again or use WEB.</div>':''}`;
 case 'translationconfirm':return `${title('Change translation?','Settings',`Switch from ${state.translation} to ${state.providerDraft}.`)}<div class="notice">The current app restarts today’s reading at its first sitting when switching. This proposed confirmation makes that consequence visible.</div>${act('Confirm translation change','confirmtranslation')}${act('Keep current translation','back','secondary')}`;
 case 'memoryoptions':return `${title('Memory options','Settings')}<div class="form-field"><label for="newLimit">New passages per day</label><input id="newLimit" data-key="newLimit" type="number" min="0" max="50" value="${esc(state.newLimit)}"></div><p class="hint">This limits introductions. Due reviews remain visible; you can stop a session whenever you need.</p><div class="notice">Proposed learning steps: short steps before graduating to day-based reviews. Exact algorithm and timings remain a separate product decision.</div>${act('Save options','saveoptions')}${act('Try a preview card','preview','secondary')}`;
 case 'readingoptions':return `${title('Reading preferences','Settings')}${toggle('Use a press-and-hold to finish','hold','A clear tap alternative remains available.')}<p class="hint">The completion gesture never affects memory grades. Reduce motion leaves a static thread.</p>${act('Save preferences','savepreferences')}`;
 case 'partner':return `${title('Someone alongside','Reading partner','The app never contacts anyone automatically.')}${field('Their name (optional)','partner')}${act('Save partner','savepartner')}${act('Preview a message','go:message','secondary')}`;
 case 'message':return `${title('A message you choose','Reading partner')}<div class="quote-note">I’m reading Psalms. Would you like to read alongside me, at your own pace?</div><p class="hint">Opening your messaging app does not send this. You choose the person and send it yourself.</p>${act('Open messages ↗','external:message')}${act('Cancel','back','secondary')}`;
 case 'backup':return `${title('Backup and recovery','Settings')}<h2 class="section-title">Recovery on this phone</h2><p class="lead">A local recovery snapshot helps with a problem on this device. It cannot protect against losing the phone.</p>${act('Create recovery snapshot','snapshot','secondary')}${act('Restore a recovery snapshot','go:restore','quiet')}<h2 class="section-title">Backup outside this phone</h2><p class="lead">Export a copy and save it somewhere you can reach without this phone.</p>${toggle('Encrypt exported backups','encryption')}${state.encryption?field('Backup passphrase','passphrase','password','No recovery if this is lost. Use a fake passphrase here.'):''}${act('Export backup','go:export')}${act('Restore from file','go:restore','secondary')}`;
 case 'export':return `${title('Save a backup','System share example')}<div class="notice">The native app opens your phone’s save/share dialog. This prototype simulates the outcome without creating a file.</div>${act('Simulate saved outside phone','exported')}${act('Simulate cancelled','cancelExport','secondary')}${act('Simulate export failure','exportfail','quiet')}${state.exportError?'<div class="notice error">Could not export. Your data is unchanged. Retry or return to Backup.</div>':''}`;
 case 'restore':return `${title('Restore a backup','Backup and recovery','Choose a file or a recovery snapshot.')}<div class="notice">Synthetic backup · 16 Dec 2026 · encrypted. No actual app data is read.</div>${field('Passphrase for sample backup','restorePassphrase','password','Use “demo” to simulate a valid passphrase.')}<p class="hint">The next step explains the replacement before you confirm.</p>${state.restoreError?'<div class="notice error">Could not open this backup. Check the passphrase. Nothing has changed.</div>':''}${act('Check backup','checkrestore')}${act('Cancel file selection','back','secondary')}`;
 case 'restoreconfirm':return `${title('Replace local data?','Restore backup','Restoring replaces the app data on this phone with the selected backup.')}<p class="lead">Export a current backup first if you might need it. No replacement starts until you confirm.</p>${act('Restore this backup','restored','danger')}${act('Cancel','back','secondary')}`;
 case 'erase':return `${title('Erase app data','Settings','This removes reading records, memory passages, notes and settings from this phone.')}<p class="lead">Export a backup first if you might want them again.</p>${act('Export a backup first','go:export','secondary')}${act('Continue to erase','go:eraseconfirm','danger')}${act('Keep my data','back','quiet')}`;
 case 'eraseconfirm':return `${title('Start from the beginning?','Erase app data','Your local data will be removed. A saved outside backup is the only way to restore it.')}<div class="notice error">This prototype resets only its own synthetic session. The native app must keep its deliberate, accessible hold-to-erase protection.</div>${act('Erase synthetic session','eraseDemo','danger')}${act('Cancel','back','secondary')}`;
 case 'experiments':return `${title('Experiments','Optional')}${toggle('Enable experiments','experiments','Off by default. An explicit choice, separate from reading and memory.')}<p class="lead">The exact research scope, effects on reminders and reading length, data kept, and how to stop must be explained before enabling.</p>${state.experiments?`${toggle('Freeze current settings','freeze')}${row('Yesterday’s reading probe','Research task, separate from memory','go:probe')}${row('Experiment report','Read before applying any recommendation','go:report')}`:'<p class="hint">Reading and memory are available with experiments off.</p>'}<div class="notice">This is proposed behavior. Reconcile with the saved experiments opt-in plan before implementation.</div>`;
 case 'probe':return `${title('Yesterday’s reading','Optional experiment','This is a research probe, not one of your chosen memory cards.')}<p class="lead">Bring yesterday’s short passage to mind.</p>${state.probeRevealed?`<p class="scripture">${esc(verses[0])}</p>${act('Record research response','probegraded')}`:act('Show passage','revealprobe')}${act('Skip research task','back','secondary')}`;
 case 'report':return `${title('A report to review','Experiments')}<p class="lead">A factual report of the experiment’s recorded outcomes appears here. The source data and limitations belong beside any recommendation.</p>${act('Keep current settings','keepreport')}${act('Review proposed change','reviewreport','secondary')}${state.reportReview?'<div class="notice">No synthetic result supports a real recommendation. Applying any production change requires its exact effect to be shown here.</div>':''}`;
 case 'updates':return `${title('What’s new','Settings')}<h2 class="section-title">Interface study</h2><p class="lead">Reading and memory have distinct entrances. Review follows a reveal-and-grade loop. Notes and study share a library.</p><p class="hint">Design proposal only; this is not a shipped release announcement.</p>`;
 case 'support':return `${title('Something not working?','Support','Report the problem in your own words. Technical details are optional.')}${act('Copy technical details','copydetails','secondary')}${act('Open problem report ↗','external:report','secondary')}${state.diagnostics?'<div class="notice">Synthetic diagnostic summary copied in the prototype UI. Production must exclude notes, keys, contact names and personal history.</div>':''}${row('Retry reading','Return to a fresh reading load','retry')}`;
 case 'about':return `${title('One Blue Thread','A quiet place to read Scripture.')}<p class="lead">A place to read, remember, and return. No account, feed or telemetry.</p><h2 class="section-title">The name</h2><p class="hint">Numbers 15:37–41 · WEB · Public domain. The full origin passage and its context are retained from the existing brand surface.</p><div id="origin-passage"></div><p class="hint">This command was given to the Israelites; the blue cord is part of Jewish biblical practice. The app’s name takes inspiration from remembering and doing, without presenting the app as that practice.</p>${act('Sources and licences','go:sources','secondary')}`;
 case 'welcome':return `${title('Read. Remember. Return.','One Blue Thread','A quiet place for Scripture, with memory practice when you choose.')}<div class="completion-mark"></div><p class="lead">One passage at a time.</p><p class="lead">Everything stays on your device. The bundled World English Bible works offline.</p>${act('Choose where to begin','go:setup')}${act('Restore a backup','go:restore','secondary')}`;
 case 'setup':return `${title('Where would you like to start?','Begin reading','A book and a translation. The rest can wait.')}${['Psalms','Mark','John','Philippians'].map(b=>row(b,state.pickerBook===b?'Selected':'Choose this book',`setupbook:${b}`,state.pickerBook===b?'✓':'' )).join('')}<div class="notice">World English Bible · bundled offline. Licensed translations can be added later in Settings.</div>${act('Start reading','finishsetup')}${act('Set a reading cue first','go:routine','quiet')}`;
 case 'loading':return `${title('Opening your reading…','One Blue Thread')}<div class="completion-mark"></div><p class="lead">Your passage will appear here.</p>${act('Simulate loaded','loaded','secondary')}${act('Simulate slow-load failure','go:error','quiet')}`;
 case 'error':return `${title('Couldn’t open this reading.','One Blue Thread','Your place and saved passages are kept.')}<div class="notice error">Try again. If a licensed translation is unavailable, use the bundled WEB.</div>${act('Retry','retry')}${act('Use WEB offline','offline')}${act('Open support','go:support','quiet')}`;
 default:return `${title(screens[screen]||'This surface','Design study')}<p class="lead">This interaction is covered in the audit; return to the main practices.</p>${act('Back','back','secondary')}`;
 }
}
function rangeLabel(){return state.selected.length?`verses ${Math.min(...state.selected)}${state.selected.length>1?'–'+Math.max(...state.selected):''}`:`verse ${state.studyVerse||1}`;}
function selectedText(){return state.selected.length?verses.filter((_,i)=>state.selected.includes(i+1)).join(' '):verses[(state.studyVerse||1)-1];}
function category(){if(['memory','review','reviewdone','card','browse','saved','cardmenu','preview','cardinfo','resetcard','deletecard','add','chapters','addconfirm'].includes(state.screen))return 'memory';if(['library','history','contents','past','dictionary','article','sources','intro'].includes(state.screen))return 'library';return 'read';}
function nav(position){const items=state.direction==='a'?[['read','Read'],['memory','Memory']]:[['read','Read'],['memory','Memory'],['library','Library']];return `<nav class="nav ${position}" aria-label="Main practices">${items.map(([key,label])=>`<button data-act="root:${key}" ${category()===key?'aria-current="page"':''}>${label}</button>`).join('')}</nav>`;}
function render(moveFocus=false){
  const inReview=state.screen==='review', current=screens[state.screen]||state.screen;
  $('#direction-name').textContent={a:'A · Two practices',b:'B · A place for each task',c:'C · A daily sitting'}[state.direction];
  document.querySelectorAll('[data-direction]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.direction===state.direction)));
  const left=inReview?'Exit':state.stack.length?'Back':state.direction==='c'&&state.screen!=='today'?'Today':!['today','read','memory','library','settings'].includes(state.screen)?'Back':'';
  const header=`<header class="app-header"><button data-act="${inReview?'exitreview':left==='Today'?'root:today':'back'}" ${left?'':'disabled'}>${left||' '}</button><strong>${esc(inReview?'Memory review':state.screen==='read'?'One Blue Thread':current)}</strong><button data-act="${inReview?'go:cardmenu':state.direction==='a'?'go:utility':'go:settings'}" aria-label="${inReview?'Review actions':state.direction==='a'?'Open menu':'Open settings'}">${inReview?'More':'☰'}</button></header>`;
  let html=body(state.screen);
  if(state.screen==='utility')html=`${title('Your places','One Blue Thread')}${row('Read','Today’s passage','root:read')}${row('Memory','Review and browse passages','root:memory')}${row('Library','History, notes and study','go:library')}${row('Settings','Routine, backups and preferences','go:settings')}`;
  if(state.screen==='deletenote')html=`${title('Delete this headnote?','Your words','This removes the note, not the recorded reading.')}${act('Delete headnote','deletenote','danger')}${act('Keep it','back','secondary')}`;
  const showNav=!inReview&&state.direction!=='c';
  const feedback=state.toast?`<div class="toast" role="status">${esc(state.toast)}${inReview&&state.history.length?'<button data-act="undo">Undo</button>':''}<button data-act="dismissToast" aria-label="Dismiss message">×</button></div>`:'';
  $('#app').innerHTML=header+feedback+(showNav&&state.direction==='a'?nav('top'):'')+`<main class="content" tabindex="-1">${html}<p class="sr-only filter-empty" hidden>No results. Try another search.</p></main>`+(inReview?reviewFooter():'')+(showNav&&state.direction==='b'?nav(''):'');
  const c=$('.content');c.scrollTop=state.scroll[state.screen]||0;
  if(moveFocus){const heading=$('.content h1');if(heading)heading.focus({preventScroll:true});}
  $('#behavior-note').textContent=notes[state.screen]||notes.default;
  $('#jump').value=state.screen;
  $('#scenario').value=state.scenario;
  if(state.screen==='about')$('#origin-passage').innerHTML=originMarkup;
  persist();
}
function handle(action){
  if(action.startsWith('go:'))return go(action.slice(3));
  if(action.startsWith('root:'))return root(action.slice(5));
  if(action.startsWith('grade:'))return grade(action.slice(6));
  if(action.startsWith('verse:')){state.studyVerse=Number(action.slice(6));return go('study');}
  if(action.startsWith('card:')){state.cardId=Number(action.slice(5));return go('card');}
  if(action.startsWith('select:')){const n=Number(action.slice(7));if(state.selected.length===0)state.selected=[n];else if(state.selected.length===1){const a=state.selected[0];state.selected=Array.from({length:Math.abs(a-n)+1},(_,i)=>Math.min(a,n)+i);}else state.selected=[n];rememberScroll();return render(false);}
  if(action.startsWith('book:')){state.pickerBook=action.slice(5);return go('chapters');}
  if(action.startsWith('chapter:')){state.pickerChapter=action.slice(8);state.selected=[];state.rangeFor='memory';return go('range');}
  if(action.startsWith('setupbook:')){state.pickerBook=action.slice(10);return render(false);}
  if(action.startsWith('external:'))return message('External hand-off simulated. No browser, message or request was opened.');
  switch(action){
  case 'back':return back();
  case 'seal':if(state.hold&&!state.holdConfirmed){state.holdConfirmed=true;return message('Tap again to confirm, or use a hold in the native app.');}state.sealed=true;return go('complete');
  case 'editnote':state.noteDraft=state.note;return go('headnote');
  case 'savenote':if(!state.noteDraft.trim())return message('Write a line first, or cancel.');state.note=state.noteDraft.trim();state.dirty=false;root('complete');return message('Headnote saved.');
  case 'notepick':state.rangeFor='note';state.selected=[1,2,3];return go('range');
  case 'noterange':state.noteRange='Psalm 23 · '+rangeLabel();return back();
  case 'keepediting':state.stack.pop();state.screen='headnote';return render(true);
  case 'discard':state.noteDraft=state.note;state.dirty=false;state.stack.pop();state.screen=state.stack.pop()||'complete';return render(true);
  case 'deletenote':state.note='';state.noteDraft='';root('complete');return message('Headnote deleted. Reading kept.');
  case 'selectrange':state.selected=[];state.rangeFor='memory';return go('range');
  case 'savepassage':{const ref='Psalm 23 · '+rangeLabel();if(!state.saved.includes(ref))state.saved.push(ref);back();return message('Saved for later. No review card was scheduled.');}
  case 'addmemory':{const single=(state.selected.length===0&&(state.studyVerse||1)===1)||(state.selected.length===1&&state.selected[0]===1);if(single&&state.activeIds.includes(1)){state.cardId=1;go('card');return message('You are already learning this verse. Its schedule is kept.');}if(!state.added){state.added=true;state.activeIds.push(4);state.cardEdits[4]={ref:'Psalm 23 · '+rangeLabel(),text:selectedText(),front:'Say this passage from memory.'};state.queue.push(4);}root('memory');return message('Passage added to Memory. Its queue is ready.');}
  case 'start':return startReview();
  case 'reveal':if(state.scenario==='review-error')return;if(state.queue.length){state.revealed=true;state.scroll.review=0;}return render(false);
  case 'retryanswer':state.scenario='normal';state.revealed=false;return render(false);
  case 'undo':return undo();
  case 'exitreview':state.stack=[];return root('memory');
  case 'preview':state.previewAnswer=false;return go('preview');
  case 'previewtoggle':state.previewAnswer=!state.previewAnswer;return render(false);
  case 'editrange':state.editingFromReview=state.screen==='cardmenu';if(state.editingFromReview)state.cardId=state.queue[0];state.rangeFor='edit';state.selected=[1];return go('range');
  case 'saveeditrange':state.cardEdits[state.cardId||1]={ref:'Psalm 23 · '+rangeLabel(),text:selectedText(),front:'Say this passage from memory.'};state.revealed=false;go(state.editingFromReview?'review':'card',true);return message('Passage edited. The sample schedule is kept.');
  case 'bury':{const id=state.queue.shift();if(id)state.buried.push(id);state.revealed=false;state.screen='review';state.stack=[];return render(true);}
  case 'suspendcurrent':{const id=state.queue.shift();if(id)state.suspended.push(id);state.revealed=false;state.screen='review';state.stack=[];return render(true);}
  case 'suspend':{const id=state.cardId||1;const i=state.suspended.indexOf(id);if(i<0){state.suspended.push(id);state.queue=state.queue.filter(n=>n!==id);state.waiting=state.waiting.filter(n=>n.id!==id);}else{state.suspended.splice(i,1);if(!state.queue.includes(id))state.queue.push(id);}return message(i<0?'Suspended. The passage is kept.':'Reviews resumed.');}
  case 'resetcard':state.queue=state.queue.filter(n=>n!==(state.cardId||1));state.queue.unshift(state.cardId||1);state.waiting=state.waiting.filter(n=>n.id!==(state.cardId||1));state.revealed=false;root('memory');return message('Sample schedule reset. Other passages kept.');
  case 'deletecard':state.queue=state.queue.filter(n=>n!==(state.cardId||1));state.waiting=state.waiting.filter(n=>n.id!==(state.cardId||1));state.activeIds=state.activeIds.filter(n=>n!==(state.cardId||1));root('memory');return message('Active sample card removed. Historical reviews are retained.');
  case 'earlier':return message('Earlier synthetic readings are not included in this sample. Search and current context stay in place.');
  case 'saveroutine':state.dirty=false;back();return message('Reading routine saved.');
  case 'pausereminders':state.notifications=false;return message('Reading reminders paused. Your place is kept.');
  case 'saveReminder':return state.notifications?go('permission'):message('No reminder set.');
  case 'noReminder':state.notifications=false;back();return message('Reminder off.');
  case 'allowPermission':state.notifications=true;root('settings');return message('Permission allowed in this simulation. Reminder saved.');
  case 'denyPermission':state.notifications=false;root('settings');return message('Permission declined. You can still read and review.');
  case 'verifytranslation':state.translationError=false;if(state.providerDraft!=='WEB'&&state.apiKey!=='demo'){state.translationError=true;return render(false);}return state.providerDraft===state.translation?message('Already using this translation.'):go('translationconfirm');
  case 'confirmtranslation':state.translation=state.providerDraft;state.translationError=false;state.apiKey='';root('read');return message('Translation preference changed in the prototype. Sample text remains attributed WEB.');
  case 'saveoptions':if(Number(state.newLimit)<0||Number(state.newLimit)>50)return message('Choose a number from 0 to 50.');back();return message('Memory options saved.');
  case 'savepreferences':back();return message('Reading preferences saved.');
  case 'savepartner':back();return message('Partner preference saved. No message sent.');
  case 'snapshot':return message('Synthetic recovery snapshot created on this phone.');
  case 'exported':state.exportError=false;root('backup');return message('Simulated outside backup confirmed saved.');
  case 'cancelExport':root('backup');return message('Export cancelled. No backup was marked saved.');
  case 'exportfail':state.exportError=true;return render(false);
  case 'checkrestore':state.restoreError=state.restorePassphrase!=='demo';return state.restoreError?render(false):go('restoreconfirm');
  case 'restored':state.restorePassphrase='';root('welcome');return message('Simulated restore complete. Reopen the native app after a real restore.');
  case 'eraseDemo':state=defaults();state.screen='welcome';persist();return render(true);
  case 'revealprobe':state.probeRevealed=true;return render(false);
  case 'probegraded':root('experiments');return message('Synthetic research response saved separately from Memory.');
  case 'keepreport':root('experiments');return message('Current settings kept.');
  case 'reviewreport':state.reportReview=true;return render(false);
  case 'copydetails':state.diagnostics=true;return render(false);
  case 'finishsetup':state.scenario='normal';state.sealed=false;root('read');return message('Setup complete. Psalm 23 is the prototype’s sample reading.');
  case 'retry':state.scenario='loading';return go('loading');
  case 'loaded':state.scenario='normal';return root('read');
  case 'offline':state.scenario='offline';return root('read');
  case 'dismissToast':state.toast='';return render(false);
  case 'noop':return message('Illustrative scheduler value. See the design note outside the phone.');
  }
}
// Full origin passage is populated from the existing app source during artifact generation.
let originMarkup = '<div class="scripture"><p><sup>37</sup> Yahweh spoke to Moses, saying,</p><p><sup>38</sup> “Speak to the children of Israel, and tell them that they should make themselves fringes on the borders of their garments throughout their generations, and that they put on the fringe of each border a cord of blue.</p><p><sup>39</sup> It shall be to you for a fringe, that you may see it, and remember all Yahweh’s commandments, and do them; and that you don’t follow your own heart and your own eyes, after which you used to play the prostitute;</p><p><sup>40</sup> so that you may remember and do all my commandments, and be holy to your God.</p><p><sup>41</sup> I am Yahweh your God, who brought you out of the land of Egypt, to be your God: I am Yahweh your God.”</p></div><p class="attribution">World English Bible (WEB) · Public domain</p>';
document.addEventListener('click',e=>{const b=e.target.closest('[data-act]');if(b&&!b.disabled){rememberScroll();handle(b.dataset.act);persist();}});
document.querySelectorAll('[data-direction]').forEach(b=>b.addEventListener('click',()=>{state.direction=b.dataset.direction;root(state.direction==='c'?'today':'read');}));
$('#jump').innerHTML=Object.entries({...screens,browse:'Browse memory',saved:'Saved passages',cardinfo:'Card information',deletenote:'Delete headnote'}).map(([key,label])=>`<option value="${key}">${label}</option>`).join('');
$('#jump').addEventListener('change',e=>{state.stack=[];go(e.target.value,true);});
$('#scenario').addEventListener('change',e=>{
 state.scenario=e.target.value;state.toast='';state.stack=[];
 if(state.scenario==='complete'){state.sealed=true;state.screen='complete';}
 else if(state.scenario==='book-end')state.screen='bookend';
 else if(['empty','none-due','overdue'].includes(state.scenario))state.screen='memory';
 else if(['long','review-error'].includes(state.scenario)){state.queue=[1];state.waiting=[];state.revealed=false;state.screen='review';}
 else if(['loading','error'].includes(state.scenario))state.screen=state.scenario;
 else state.screen='read';
 render(true);
});
$('#large-text').addEventListener('change',e=>document.body.classList.toggle('large',e.target.checked));
$('#reduced-motion').addEventListener('change',e=>document.body.classList.toggle('reduce-motion',e.target.checked));
$('#advance-time').addEventListener('click',()=>{state.clock+=60;releaseLearning();state.toast='Prototype clock advanced one minute.';render(false);});
$('#reset-demo').addEventListener('click',()=>{state=defaults();document.body.classList.remove('large','reduce-motion');$('#large-text').checked=false;$('#reduced-motion').checked=false;persist();render(true);});
document.addEventListener('input',e=>{
 if(e.target.dataset.key){const key=e.target.dataset.key;state[key]=e.target.type==='checkbox'?e.target.checked:e.target.value;if(key==='noteDraft')state.dirty=state.noteDraft!==state.note;persist();}
 if(e.target.dataset.filter){const q=e.target.value.toLowerCase();let visible=0;document.querySelectorAll('.content .list-row').forEach(r=>{r.hidden=!r.textContent.toLowerCase().includes(q);r.style.display=r.hidden?'none':'';if(!r.hidden)visible++;});const empty=$('.filter-empty');empty.hidden=visible>0;empty.classList.toggle('sr-only',visible>0);}
});
document.addEventListener('change',e=>{if(['providerDraft','encryption','experiments'].includes(e.target.dataset.key)){rememberScroll();render(false);}});
document.addEventListener('keydown',e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)||state.screen!=='review')return;if(e.code==='Space'){e.preventDefault();return state.revealed?grade('good'):handle('reveal');}if(state.revealed&&['1','2','3','4'].includes(e.key)){e.preventDefault();grade(['again','hard','good','easy'][Number(e.key)-1]);}});
window.prototypeStudy={getState:()=>JSON.parse(JSON.stringify(state)),go,handle,render,screens};
render();
