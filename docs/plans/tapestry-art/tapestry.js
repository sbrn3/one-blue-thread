// Edition preview only. All times, seals and verse selections are illustrative.
(() => {
  'use strict';
  const edition={render,controls,handle,library,finish,sheetContent,reading,plate,visibleLight,view,pressNav};
  // Mirror the current app ribbon. Pray is only an empty synthetic destination
  // for checking navigation back to the reader. No personal data is loaded.
  pressNav=root=>{
    if(!inPreview())return edition.pressNav(root);
    return '<nav class="nav edition-nav tp-ribbon" aria-label="Primary">'+['read','memory','pray','library'].map((key,i)=>
      el('go:'+key,'<span>'+['Read','Memory','Pray','Library'][i]+'</span>'+
        (key==='memory'&&db.queue.length?'<sup aria-label="'+db.queue.length+' cards due">'+db.queue.length+'</sup>':''),
      '',key===root?'aria-current="page"':'')).join('')+'</nav>'
  };
  view=(p,s)=>s.key==='pray'&&inPreview()?title('Pray',settings())+scroll('<div class="detail">'+note('Nothing on the list today.')+'</div>')+pressNav('pray'):edition.view(p,s);
  const books=['james','ecclesiastes'];
  // One optional picture per seal. The short lines are excerpts from the
  // edition's own text, verified against the passage before being displayed.
  const choices={
    james:[
      [[6,'waves','like a wave of the sea, driven by the wind and tossed'],
       [11,'flowers','the flower in it falls'],
       [12,'crown','he will receive the crown of life']],
      [[2,'ring','a man with a gold ring, in fine clothing'],
       [15,'wheat','And if a brother or sister is naked and in lack of daily food']],
      [[4,'boat','the ships also, though they are so big and are driven by fierce winds'],
       [5,'fire','See how a small fire can spread to a large forest!'],
       [7,'songbird','every kind of animal, bird, creeping thing, and sea creature'],
       [12,'olive','Can a fig tree, my brothers, yield olives, or a vine figs?']],
      [[13,'village','Today or tomorrow let’s go into this city'],
       [14,'mist','For you are a vapor that appears for a little time, and then vanishes away.']],
      [[2,'moths','Your riches are corrupted and your garments are moth-eaten.'],
       [7,'wheat','Behold, the farmer waits for the precious fruit of the earth'],
       [9,'door','Behold, the judge stands at the door.'],
       [14,'flask','anointing him with oil in the name of the Lord'],
       [18,'rain','He prayed again, and the sky gave rain, and the earth produced its fruit.']]
    ],
    ecclesiastes:[
      [[5,'gleam','The sun also rises, and the sun goes down'],
       [7,'current','All the rivers run into the sea, yet the sea is not full.']],
      [[4,'grapes','I planted myself vineyards.'],
       [5,'flowers','I made myself gardens and parks']],
      [[1,'autumn','For everything there is a season'],
       [5,'stones','a time to gather stones together']],
      [[6,'wind','Better is a handful, with quietness, than two handfuls with labor and chasing after wind.'],
       [12,'cord','a threefold cord is not quickly broken.']],
      [[2,'stars','for God is in heaven, and you on earth. Therefore let your words be few.'],
       [9,'wheat','The king profits from the field.']],
      [[9,'mist','This also is vanity and a chasing after wind.'],
       [12,'shadow','all the days of his vain life which he spends like a shadow']],
      [[6,'fire','For as the crackling of thorns under a pot, so is the laughter of the fool.'],
       [19,'village','Wisdom is a strength to the wise man more than ten rulers who are in a city.']],
      [[1,'light','A man’s wisdom makes his face shine'],
       [16,'stars','even though eyes see no sleep day or night']],
      [[7,'grapes','eat your bread with joy, and drink your wine with a merry heart'],
       [11,'rays','I returned and saw under the sun that the race is not to the swift'],
       [12,'fish','As the fish that are taken in an evil net']],
      [[9,'stones','Whoever carves out stones may be injured by them.'],
       [20,'birds','a bird of the sky may carry your voice']],
      [[1,'waves','Cast your bread on the waters'],
       [3,'rain','If the clouds are full of rain, they empty themselves on the earth'],
       [6,'wheat','In the morning sow your seed'],
       [7,'rays','Truly the light is sweet, and it is a pleasant thing for the eyes to see the sun.']],
      [[2,'stars','Before the sun, the light, the moon, and the stars are darkened'],
       [4,'songbird','one shall rise up at the voice of a bird'],
       [5,'almond','the almond tree shall blossom'],
       [6,'silver','before the silver cord is severed']]
    ]
  };
  const choice=(b,ch,v)=>choices[b][ch-1].find(item=>item[0]===v);
  function excerpt(b,ch,v){
    const line=passage(ref(b,ch,v)),part=choice(b,ch,v)?.[2];
    return part&&line.includes(part)?part:line
  }
  const symbols=(b,ch,v)=>tapestryLoom.detail(choice(b,ch,v)[1],b,ch);
  function wovenVerses(b,picks,sealed){
    return Object.entries(picks).filter(([i])=>i<=sealed)
      .map(([i,v])=>i+'/'+choice(b,i,v)[1]).join(',')
  }
  const sample=b=>({
    book:b,n:choices[b].length,ch:choices[b].length,sealed:true,
    hour:b==='james'?'dawn':'night',days:b==='james'?3:1,
    back:b==='james'?3:7,reread:false,
    picks:b==='james'?{5:18}:{12:5}
  });
  const repairs={
    gold:{label:'Gold stitch',title:'Gold running stitch',action:'Stitching in gold…'},
    linen:{label:'Undyed linen',title:'Undyed linen',action:'Weaving in linen…'},
    flowers:{label:'Wildflowers',title:'Embroidered wildflowers',action:'Stitching wildflowers…'}
  };
  const defaultMend='linen';
  let treatment=defaultMend;
  const repairName=m=>m.sealed<m.back?'Open threads':repairs[m.treatment].title;
  const journal=Object.fromEntries(books.map(b=>[b,sample(b)]));
  let currentBook='james',ready=false,playing=false,inspect=false,animation=0,returning=false;
  const activeBook=()=>journal[currentBook];
  const reduced=()=>db.reduced||matchMedia('(prefers-reduced-motion: reduce)').matches;
  const times={dawn:384,dusk:1066,night:1214};
  const clock=new Intl.DateTimeFormat('en-AU',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:'UTC'});
  const lightInks={dawn:'#ffce7d',dusk:'#ff6947',night:'#3130aa'};
  const dateLabel=(m,short=false)=>new Intl.DateTimeFormat('en-AU',{weekday:short?'short':'long',timeZone:'UTC'}).format(m.date)+(short?', ':' · ')+formatter.format(m.date);
  const formatter=new Intl.DateTimeFormat('en-AU',{day:'numeric',month:'long',timeZone:'UTC'});
  const day=86400000;
  function model(b){
    const s=journal[b],{ch,back,n,days,picks,hour}=s;
    // A time preset supplies a series of individual seals in one light.
    const minutes=Array.from({length:n},(_,i)=>times[hour]+(i===n-1?0:Math.round(Math.sin(i*7.7+n)*28)));
    const time=clock.format(minutes[ch-1]*60000);
    const sealed=s.sealed?ch:ch-1;
    const selected=picks[ch];
    const verseList=wovenVerses(b,picks,sealed);
    const inks=minutes.map(t=>({color:lightInks[hour],opacity:.065+.058*Math.sin(t*.21)}));
    const end=Date.UTC(2026,11,17);
    const returned=end-day*(n-back);
    const date=end-day*(n-ch)-(ch<back?days*day:0);
    const from=new Date(returned-day*days),to=returned-day;
    const dates=days===1?formatter.format(to):from.getUTCDate()+'–'+formatter.format(to);
    return {...s,time,date,sealed,treatment,verse:verseList,selected,inks,dates,
      hasGap:days>0&&ch>=back,gap:days+(days===1?' day away':' days away')}
  }
  const select=(key,options,selected,name)=>'<label class="tp-select"><span>'+name+'</span><select aria-label="'+name+'" data-setting="'+key+'">'+options.map(([value,text])=>'<option value="'+value+'"'+(value===selected?' selected':'')+'>'+text+'</option>').join('')+'</select></label>';
  const control=(key,name,active=false,extra='')=>'<button type="button" data-preview="'+key+'" aria-pressed="'+active+'" '+extra+'>'+name+'</button>';
  const inPreview=()=>scene===0;
  function sync(){
    const m=model(currentBook);
    db.reading=ref(currentBook,m.ch);db.sealed=!!journal[currentBook].sealed;db.place=null;
    for(const b of books)db.history[b]=model(b).sealed;
  }
  function resetPanes(){
    sync();
    const read=pane('read'),finish=pane('read'),lib=pane('library',{tab:3});
    push(finish,'finish',{r:db.reading});
    panes=[read,finish,lib];solo=1;hot=1;scene=0
  }
  function setSample(b,keepRead=false){
    const onRead=keepRead&&single()&&solo===0;
    currentBook=b;inspect=false;resetPanes();
    if(onRead){solo=0;hot=0}
  }
  const artText=m=>names[m.book]+', '+(m.book==='james'?'an olive tree above the sea and fields of wheat':'a river winding through the hills between almond branches')+'. '+m.sealed+' of '+m.n+' chapters woven.'+(m.selected?' '+symbols(m.book,m.ch,m.selected)[0]+' from '+label(ref(m.book,m.ch,m.selected))+'.':'')+(m.hasGap?' '+m.gap+', '+m.dates+'. '+repairName(m)+'.':'');
  function cloth(m,thumb=false){
    const name=m.book;
    const image='<canvas data-weave="'+name+'" role="img" aria-label="'+esc(artText(m))+'" width="1520" height="1008"></canvas>';
    if(thumb)return image;
    let patch='';
    if(m.hasGap){
      const g=tapestryLoom.gapFor(m);
      const width=g.span*g.days+18;
      const style='left:'+g.x/7.6+'%;top:'+g.ridge(g.x)/5.04+'%;width:'+width/7.6+'%';
      patch=el('tpGap', '', 'tp-gap','style="'+style+'" aria-pressed="'+inspect+'" aria-label="'+m.gap+', '+m.dates+'. Inspect the '+repairName(m).toLowerCase()+'"')
    }
    return '<div class="tp-piece">'+el('tpLarge',image,'tp-art','aria-label="Enlarge '+names[name]+' tapestry"')+patch+'</div>'
  }
  function verseLine(b,ch,v){
    return '<span class="tp-verse">“'+esc(excerpt(b,ch,v))+'”</span><span class="tp-ref">'+label(ref(b,ch,v))+' · '+symbols(b,ch,v)[0]+icon('down',13)+'</span>'
  }
  function caption(m){
    const b=m.book;
    if(inspect&&m.hasGap){
      return el('tpGap','<span class="tp-verse">'+m.gap+' · '+m.dates+'</span><span class="tp-ref">'+repairName(m)+'</span>','tp-quote','aria-label="Close reading dates"')
    }
    if(!journal[b].sealed)return '';
    if(!m.selected)return el('tpVerse',icon('plus',17)+'Weave a verse in?','tp-invite');
    return el('tpVerse',verseLine(b,m.ch,m.selected),'tp-quote','aria-label="Change woven verse, '+label(ref(b,m.ch,m.selected))+'"')
  }
  function journalView(m){
    const done=journal[m.book].sealed;
    const reading=ref(m.book,m.ch);
    const replay=el('tpReplay',icon(playing?'pause':'reset',19),'ico','aria-label="'+(playing?'Stop replay':'Replay the weaving')+'"');
    const top=bar('Reading journal',replay);
    const metadata='<div class="tp-meta"><div class="eyebrow">'+dateLabel(m)+'</div><span>'+icon('sky'+({dawn:1,dusk:3,night:4})[m.hour],16)+m.time+'</span></div>';
    const heading='<div class="tp-heading"><h2>'+label(reading)+'</h2></div>';
    const state='<div class="tp-state" aria-live="polite">'+(done?icon('check',16)+'Reading sealed':'Ready to seal')+'<span>'+m.sealed+' of '+m.n+' chapters woven</span></div>';
    const action=done?row('tpLibrary','My tapestries','','grid'):btn('tpSeal','Seal '+label(reading),'','check');
    const finishNote=done&&m.sealed===m.n?'<p class="tp-finished">You finished '+names[m.book]+'.</p>':'';
    const links=row('note','Write a headnote','A thought to return to','pen')+row('addhere','Learn a passage','Choose the verses to remember','memory')+row('openread','Read again',label(reading),'read')+
      (done?btn('go:memory','Go to Memory','quiet','arrow'):'');
    return top+scroll('<div class="detail tp-journal">'+metadata+heading+cloth(m)+state+caption(m)+finishNote+action+links+'</div>','tp-scroll')+pressNav('read')
  }
  // Use the edition's existing sky-light button and drag gesture. Only the
  // panoramas for these two books use a chapter window on the woven scene.
  plate=(r,cls='panorama')=>{
    if(!inPreview()||cls!=='panorama'||!books.includes(r.b))return edition.plate(r,cls);
    const sceneName=r.b==='james'?'The coast, cottage and olive grove':'The river valley and almond trees';
    return '<canvas class="panorama tp-engraving" width="1520" height="584" data-engraving="'+r.b+
      '" data-chapter="'+r.c+'" role="img" aria-label="'+esc(label(ref(r.b,r.c))+' engraving. '+sceneName)+'"></canvas>'
  };
  function impress(){
    for(const canvas of qa('canvas[data-engraving]',stage)){
      tapestryLoom.engrave(canvas,canvas.dataset.engraving,+canvas.dataset.chapter)
    }
  }
  visibleLight=value=>{edition.visibleLight(value);impress()};
  reading=s=>inPreview()&&books.includes(db.reading.b)?
    edition.reading(s).replace('Thu, 17 December',dateLabel(model(db.reading.b),true)):edition.reading(s);
  finish=s=>{
    const r=s.r||db.reading;
    return inPreview()&&books.includes(r.b)?journalView(model(r.b)):edition.finish(s)
  };
  library=s=>{
    if(!inPreview())return edition.library(s);
    const t=s.tab||0;
    const options=tabs(['Books','Headnotes','Saved','Tapestries'],t,'tab','tabs tp-tabs');
    if(t!==3)return edition.library(s).replace(tabs(['Books','Headnotes','Saved'],t),options);
    const pieces=books.map(b=>{
      const m=model(b);
      return el('tpBook:'+b,cloth(m,true)+'<span class="tp-detail"><b>'+names[b]+'</b><span>'+(m.sealed===m.n?icon('check',15):'')+m.sealed+' of '+m.n+' chapters</span></span>','tp-thumbnail')
    }).join('');
    return title('Library',settings())+options+scroll('<div class="tp-gallery" aria-label="My tapestries">'+pieces+'</div>')
  };
  sheetContent=p=>{
    if(p.sheet.key!=='tapestryVerse')return edition.sheetContent(p);
    const m=model(p.sheet.r.b),b=m.book;
    const lines=choices[b][m.ch-1].map(([v])=>{
      const selected=m.selected===v;
      const preview='<canvas data-swatch="'+v+'" data-book="'+b+'" width="216" height="156" aria-hidden="true"></canvas>';
      const text='<span class="tp-option"><span class="tp-stitch">'+symbols(b,m.ch,v)[0]+(selected?icon('check',15):'')+'</span>'+
        '<span class="tp-verse">“'+esc(excerpt(b,m.ch,v))+'”</span><span class="tp-source">'+label(ref(b,m.ch,v))+'</span></span>';
      return el('tpChoose:'+v,preview+text,'tp-quote','aria-pressed="'+selected+'"')
    }).join('');
    return '<div class="tp-choices"><div class="tp-choice-heading"><h3>Weave a verse in?</h3>'+
      el('tpChoose:0',m.selected?'Remove':'Skip','link','aria-label="'+(m.selected?'Leave the verse out':'Skip verse selection')+'"')+
      '</div>'+lines+'</div>'
  };
  function showChoices(){
    const m=model(currentBook);
    sheet(panes[1],'tapestryVerse',{r:ref(m.book,m.ch),opener:'tpVerse'})
  }
  window.addEventListener('resize',()=>{
    if(ready&&inPreview()){
      if(playing)impress();else paint()
    }
  });
  function paint(){
    impress();
    for(const canvas of qa('canvas[data-weave]',stage)){
      const m=model(canvas.dataset.weave);
      tapestryLoom.draw(canvas,m)
    }
    for(const canvas of qa('canvas[data-swatch]',stage)){
      const b=canvas.dataset.book,m=model(b),v=+canvas.dataset.swatch;
      const verse=wovenVerses(b,{...m.picks,[m.ch]:v},m.sealed);
      tapestryLoom.draw(canvas,{...m,verse},m.sealed,symbols(b,m.ch,v))
    }
  }
  function stop(){
    cancelAnimationFrame(animation);playing=false
  }
  function animate(mode){
    const m=model(currentBook);
    const targets=qa('canvas[data-weave="'+currentBook+'"]',stage);
    if(!targets.length||!m.sealed)return stop();
    const begin=mode==='seal'?m.sealed-1:0;
    const pauseAt=m.hasGap&&m.back-1>=begin?m.back-1:-1;
    const delay=pauseAt>=0?(mode==='seal'?240:1550):0;
    const interval=mode==='seal'?1650:Math.max(490,4500/m.n);
    const start=performance.now();
    const msg=q('.tp-state',stage);
    const replay=q('[data-do="tpReplay"]',stage);
    if(replay){replay.innerHTML=icon('pause',18);replay.setAttribute('aria-label','Stop replay')}
    playing=true;
    let previous=-1;
    function tick(now){
      const t=now-start,elapsed=t-(pauseAt<0?0:Math.min(delay,Math.max(0,t-(pauseAt-begin)*interval)));
      const value=begin+elapsed/interval;
      if(value>=m.sealed){
        stop();
        if(mode==='seal')showChoices();
        render();return
      }
      const count=reduced()?Math.floor(value):value;
      if(count!==previous){
        const verse=m.verse.split(',').filter(item=>parseInt(item,10)<=Math.ceil(count)).join(',');
        for(const canvas of targets)tapestryLoom.draw(canvas,{...m,verse},count);
        previous=count
      }
      if(msg){
        const gap=count===pauseAt;
        const text=gap?m.gap+' · '+m.dates:count>=m.back-1&&count<m.back&&m.hasGap?repairs[m.treatment].action:'Weaving '+label(ref(currentBook,Math.floor(count)+1))+'…';
        if(msg.textContent!==text)msg.textContent=text
      }
      animation=requestAnimationFrame(tick)
    }
    tick(start)
  }
  function openLarge(m){
    const popup=document.createElement('dialog');
    popup.className='tp-zoom';popup.setAttribute('aria-label',names[m.book]+' tapestry');
    popup.innerHTML='<div><h2>'+names[m.book]+'</h2><button type="button" aria-label="Close" autofocus>'+icon('close',23)+'</button></div>'+cloth(m,true)+'<p>'+(m.hasGap?m.gap+' · '+m.dates+' · '+repairName(m):m.sealed+' of '+m.n+' chapters woven')+'</p>';
    document.body.append(popup);
    popup.onkeydown=e=>e.stopPropagation();
    tapestryLoom.draw(q('canvas',popup),m);
    q('button',popup).onclick=()=>popup.close();
    popup.onclick=e=>{if(e.target===popup)popup.close()};
    popup.onclose=()=>popup.remove();popup.showModal()
  }
  const sampleAction=(b,m)=>!b.sealed?'Seal '+names[currentBook]+' '+m.ch:
    returning&&b.ch<b.n?'Next chapter':m.hasGap?'Show open threads':'Before sealing';
  let queued='';
  function sealBook(b,ch){
    const s=journal[b];
    const changed=ch!==s.ch||!s.sealed;
    s.ch=ch;s.sealed=true;
    setSample(b);
    if(changed&&!reduced())queued='seal';
    else showChoices()
  }
  handle=(p,a)=>{
    if(!inPreview())return edition.handle(p,a);
    const [action,value]=a.split(':');
    const s=cur(p),r=s.r||db.reading;
    if(action!=='tpGap')inspect=false;
    if(action==='tpBook'){returning=false;setSample(value);return}
    if(action==='tpLibrary'){
      home(panes[2],'library',{tab:3});solo=2;hot=2;
      requestAnimationFrame(()=>q('[data-do="tpBook:'+currentBook+'"]')?.focus({preventScroll:true}));
      return
    }
    if(action==='tpLarge'){openLarge(model(currentBook));return}
    if(action==='tpReplay'){if(!playing)queued='replay';return}
    if(action==='tpGap'){inspect=!inspect;return}
    if(action==='tpVerse'){sheet(p,'tapestryVerse',{r});return}
    if(action==='tpChoose'){
      const b=journal[r.b];
      if(+value)b.picks[b.ch]=+value;else delete b.picks[b.ch];
      dismiss(p);return
    }
    if((action==='seal'||action==='tpSeal')&&books.includes(r.b)){sealBook(r.b,r.c);return}
    if(action==='tryart'){dismiss(p);setSample(currentBook);return}
    if(action==='back'&&s.key==='finish'&&!p.sheet&&!single()){
      solo=0;hot=0;focusMode=true;home(panes[0],'read');return
    }
    return edition.handle(p,a)
  };
  const historyChoices=[[0,'Every day'],[1,'One day away'],[3,'Three days away'],[7,'A week away'],['again','Second reading']];
  controls=()=>{
    if(!inPreview())return edition.controls();
    const b=activeBook(),m=model(currentBook);
    q('#brand').innerHTML=logo(32)+'<span>One <i>Blue</i> Thread</span>';
    q('.views').innerHTML=books.map(name=>control('book:'+name,names[name],currentBook===name)).join('');
    q('.tools').innerHTML=control('theme',icon(db.light===4?'sky2':'sky4',21),false,'aria-label="Switch to '+(db.light===4?'day':'night')+' mode"')+control('reset',icon('reset',19),false,'aria-label="Reset preview"')+
      (innerWidth>=910?control('size',icon(single()?'grid':'phone',19),false,'aria-label="'+(single()?'Show all screens':'Focus on the journal')+'"'):'');
    q('.bottom').className='bottom tp-tools';
    const panesNav=single()?'<div class="tp-views">'+['Read','Journal','Library'].map((v,i)=>control('screen:'+i,v,i===solo)).join('')+'</div>':'';
    q('.bottom').innerHTML=panesNav+'<div class="tp-samples">'+
      select('history',b.ch===1?[historyChoices[0],historyChoices.at(-1)]:historyChoices,b.reread?'again':b.ch===1?0:b.days,'History')+
      select('hour',[['dawn','Mornings'],['dusk','Evenings'],['night','Nights']],m.hour,'Readings')+
      select('ch',Array.from({length:b.n},(_,i)=>[i+1,i+1+' of '+b.n]),b.ch,'Chapter')+
      select('treatment',Object.entries(repairs).map(([key,r])=>[key,r.label]),treatment,'Mend')+
      control('before',sampleAction(b,m),false,'class="tp-return"')+'</div>';
    layout()
  };
  render=()=>{
    stop();
    if(!ready){
      ready=true;db.art=true;db.light=4;db.big=false;db.reduced=false;resetPanes()
    }
    edition.render();
    if(!inPreview())return;
    paint();
    if(queued){const mode=queued;queued='';animate(mode)}
  };
  document.addEventListener('click',e=>{
    const target=e.target.closest('[data-preview]');
    if(!target)return;
    capture();inspect=false;
    const [action,value]=target.dataset.preview.split(':');
    const b=activeBook();
    if(action==='book'){returning=false;setSample(value,true)}
    if(action==='theme')db.light=db.light===4?2:4;
    if(action==='size'){focusMode=!focusMode;resetPanes()}
    if(action==='reset'){
      for(const name of books)journal[name]=sample(name);
      db.light=4;focusMode=false;returning=false;treatment=defaultMend;setSample('james')
    }
    if(action==='screen'){
      solo=+value;hot=solo;
      if(!solo)home(panes[0],'read');
      else if(solo===1){home(panes[1],'read');push(panes[1],'finish',{r:ref(currentBook,b.ch)})}
      else home(panes[2],'library',{tab:3})
    }
    if(action==='before'){
      if(!b.sealed)sealBook(currentBook,b.ch);
      else if(returning&&b.ch<b.n)sealBook(currentBook,b.ch+1);
      else{
        returning=model(currentBook).hasGap;
        if(returning)b.ch=b.back;
        b.sealed=false;delete b.picks[b.ch];setSample(currentBook)
      }
    }
    render();
    if(e.detail===0)q('[data-preview="'+target.dataset.preview+'"]')?.focus({preventScroll:true})
  });
  document.addEventListener('change',e=>{
    const key=e.target.dataset.setting;
    if(!key)return;
    capture();inspect=false;
    const value=e.target.value,b=activeBook();
    if(key==='treatment'&&Object.hasOwn(repairs,value)){
      treatment=value;
      render();q('[data-setting="treatment"]').focus({preventScroll:true});return
    }
    if(key==='history'){
      returning=false;
      b.reread=value==='again';b.days=b.reread?0:Number(value);
      if(b.days)b.back=Math.min(b.ch,b.book==='james'?3:7)
    }
    if(key==='hour')b.hour=value;
    if(key==='ch'){
      returning=false;b.ch=Number(value);b.sealed=true;
      if(b.ch>=2)b.back=Math.min(b.ch,b.book==='james'?3:7)
    }
    setSample(currentBook,true);render();q('[data-setting="'+key+'"]').focus({preventScroll:true})
  });
})();
