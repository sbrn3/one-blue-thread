// #108 · Revised landscape study. Scripture and Tyndale material are bundled.
// Each visible About preview has one official, paused player when served over HTTP.
(() => {
  const pick = id => document.getElementById(id);
  const root = document.documentElement;
  const videos = { genesis:['GQI72THyO5I','F4isSyennFo'], ruth:['0h1eoBeR4Jk'], '2kings':['bVFW3wbi9pk'] };
  const params = new URLSearchParams(location.search);
  const local = location.protocol === 'file:';
  const status = '<div class="st" aria-hidden="true"><span>8:42</span><svg viewBox="0 0 44 14"><path fill="currentColor" d="M0 4q7-6 14 0l-7 9zM18 13 29 2v11zM34 3h2V1h4v2h2v10h-8z"/></svg></div>';
  const paths = {...glyphs,moon:'M20.8 14.4A9.2 9.2 0 0 1 9.6 3.2 9 9 0 1 0 20.8 14.4Z',
    grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z'};
  const icon = name => '<svg aria-hidden="true" class="ic" viewBox="0 0 24 24"><path d="'+paths[name]+'"/></svg>';
  const tail = '<svg class="tail" aria-hidden="true" viewBox="30 0 180 28" stroke="currentColor" fill="none"><path d="M40 15H200" opacity=".4"/><path d="M70 15C96 15 108 8 120 8C132 8 134 20 120 20C108 20 110 11 128 11C146 11 152 15 170 15"/></svg>';
  const sky = book => '<div class="panorama">'+svg('0 0 390 134',landscape({b:book.id,c:1}))+'</div>';
  for (const b of Object.values(books)) bindings[b.id]=b.binding;
  const source = '<p class="source">Tyndale Open Study Notes</p>';
  const labels = {read:'First sitting', end:'Book finished', library:'Library', notes:'Verse notes'};
  const tabs = from => '<div class="tabs">'+['Read','Memory','Pray','Library'].map(t=>
    '<span class="'+(t===(from==='library'?'Library':'Read')?'s':'')+'">'+t+'</span>').join('')+'</div>';
  const row = (mark,title,detail='',open=false) => {
    const tag=open?'button':'div';
    return '<'+tag+' class="row"'+(open?' data-act="about"':'')+'>'+icon(mark)+'<span>'+title+
      (detail?'<small>'+detail+'</small>':'')+'</span>'+icon('next')+'</'+tag+'>';
  };
  const ib = name => '<span class="ib">'+icon(name)+'</span>';
  const offline = () => pick('player').value==='offline'||!navigator.onLine;
  const entry = (b,from) => row(from==='notes'?'library':'info','About '+b.title,
    ['library','notes'].includes(from)?'Introduction and video overview':'',true);

  function verse(b,v,i) {
    const number=i+1;
    let pos=i===0?1:0, body='';
    for(const cue of b.cues.filter(c=>c.verse===number)){
      if(cue.end<=pos) continue;
      body+=esc(v.slice(pos,Math.max(pos,cue.start)))+'<span class="term">'+esc(v.slice(Math.max(pos,cue.start),cue.end))+'</span>';
      pos=cue.end;
    }
    return '<div class="v'+(b.marks.includes(number)?' mk':'')+'"><div class="no"><span>'+number+'</span></div>'+
      (i===0?'<span class="ini">'+esc(v[0])+'</span>':'')+'<div class="wd">'+body+esc(v.slice(pos))+'</div></div>';
  }

  function read(b,notes=false) {
    const stacked=b.title.length>6;
    return '<div class="page" tabindex="0" aria-label="Chapter"><div class="zone"><div class="trow"><span class="date">'+
      '<span class="weather">'+icon(pick('light').value==='night'?'moon':'sun')+'</span>Tue, 29 December</span>'+
      '<span class="ib aa">Aa</span>'+ib('gear')+'</div>'+
      (stacked?'<div class="book-line">'+b.title+'</div>':'')+
      '<div class="tt"><h4><i>'+(stacked?'Chapter':b.title)+'</i> <b>1</b>'+icon('down')+'</h4><span class="tr">WEB '+icon('down')+'</span></div>'+
      sky(b)+(notes?'':entry(b,'read'))+'<div class="sub">verses 1–'+b.verses+' · day 1 in '+b.title+
      '</div></div><div class="vs">'+b.opening.map((v,i)=>verse(b,v,i)).join('')+'</div></div>'+tabs('read');
  }

  // The placement comparison changes just the Library entry. All three open the same article.
  const positions = {original:'Below chapters',title:'Beside the cover',row:'Above chapters'};
  function library(b,at) {
    const t=b.title, name='About '+t;
    const link='<button class="cover-about" data-act="about">'+icon('info')+'<span>'+name+'</span></button>';
    const chapters=join(b.n,i=>'<span>'+(i+1)+'</span>');
    return '<div class="bar">'+ib('back')+'<span>'+t+'</span></div>'+
      '<div class="page library" tabindex="0" aria-label="Book in the Library"><div class="cover">'+jacket(b.id)+
      '<div class="identity"><h3>'+t+'</h3><p>'+b.n+' chapters · WEB</p>'+(at==='title'?link:'')+'</div></div>'+
      '<div class="primary">Continue '+t+' 1</div><div class="link">Read another book</div>'+
      (at==='row'?entry(b,'library'):'')+
      '<h4>Chapters</h4><div class="numbers">'+chapters+'</div>'+
      (at==='original'?entry(b,'library'):'')+
      '<p class="explain">No headnotes in '+t+' yet.</p></div>'+tabs('library');
  }

  function origin(b,from,placement) {
    const title=b.title;
    if(from==='read') return read(b);
    if(from==='notes') return '<div inert>'+read(b,true)+'</div><div class="shade"></div><section class="sheet">'+
      '<div class="grip"><h3>'+title+' 1:1</h3>'+ib('back')+ib('next')+ib('close')+'</div>'+
      '<div class="page notes" tabindex="0" aria-label="Study notes"><p class="wd">'+b.opening[0]+'</p>'+
      '<p class="source">Study notes</p><p>'+b.note+'</p>'+b.cues.filter(c=>c.verse===1).map(c=>row('search',esc(c.title),'Bible dictionary')).join('')+
      row('search','Look up a word')+entry(b,from)+source+'</div></section>';
    if(from==='library') return library(b,placement);
    const next={genesis:'Exodus',ruth:'1 Samuel','2kings':'1 Chronicles'}[b.id];
    return '<div class="page journal" tabindex="0" aria-label="Journal"><h3>'+title+'</h3><div class="link">Contents of '+title+'</div>'+tail+
      row('pen','Write a headnote','A thought to return to')+row('grid','My tapestries')+
      '<div class="upcoming">Next reading: '+next+' 1, as you chose.<strong>Change</strong></div>'+
      entry(b,from)+row('read','Read again',title+' '+b.n)+'</div>'+tabs(from);
  }

  function media(b,part) {
    const id=videos[b.id][part], v=b.video[part];
    const name=(v.covers||b.title)+(v.part?' · Part '+v.part:'');
    const mode=pick('player').value;
    let player='';
    if(offline()) {
      player='<p class="notice">The video is available online. You can read the introduction below.</p>';
    } else if(mode==='error'||local) {
      player='<p class="notice">The video couldn’t load here. <a href="'+v.url+'" target="_blank" rel="noopener">Open on BibleProject ↗</a></p>';
    } else {
      player='<iframe title="BibleProject · '+esc(name)+'" src="https://www.youtube-nocookie.com/embed/'+id+
        '?playsinline=1&amp;autoplay=0" referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
    }
    const label=mode==='error'||local||offline()?'BibleProject':
      '<a href="'+v.url+'" aria-label="Open '+esc(name)+' on BibleProject" target="_blank" rel="noopener">BibleProject ↗</a>';
    return player+'<p class="credit">Created and owned by '+label+'</p>';
  }

  function article(b,from) {
    const facts=Object.entries(b.facts).slice(1).map(([k,v])=>'<div><dt>'+k+'</dt><dd>'+esc(v)+'</dd></div>').join('');
    const parts=b.video.length===1?'':'<div class="parts" role="group" aria-label="Video chapters"'+(offline()?' hidden':'')+'>'+
      ['1–11','12–50'].map((ch,i)=>'<button data-part="'+i+'" aria-pressed="'+(i===0)+'">Part '+(i+1)+' · Ch. '+ch+'</button>').join('')+'</div>';
    return '<div class="bar"><button data-act="back" aria-label="Back to '+labels[from]+'">'+icon('back')+'</button>'+
      '<span>About '+b.title+'</span>'+(from==='notes'?ib('search'):'')+'</div>'+
      '<div class="page about" tabindex="0" aria-label="About '+b.title+'">'+sky(b)+
      '<section class="summary"><h3>At a glance</h3><p>'+esc(b.facts.Purpose)+'</p><dl>'+facts+'</dl>'+source+'</section>'+
      '<section class="movie"><div class="media-head"><h3>Video overview</h3>'+
      (b.video[0].covers?'<span>'+esc(b.video[0].covers)+'</span>':'')+'</div>'+parts+
      '<div class="frame">'+media(b,0)+'</div></section>'+
      '<section class="reading"><h4>Introduction to '+b.title+'</h4>'+source+b.intro.join('')+tail+
      '<p class="credit">Adapted from Tyndale Open Study Notes. © 2022 Tyndale House Publishers. CC BY-SA 4.0. See Sources &amp; credits below.</p>'+
      '</section></div>'+(from==='notes'?'':tabs(from));
  }

  const page = phone => phone.querySelector('.sheet .page') || phone.querySelector('.page');
  function position(phone,view,restore) {
    const scroller=page(phone);
    const target=phone.querySelector(view==='video'?'.movie':view==='intro'?'.reading':'[data-act=about]');
    if (restore!==null) scroller.scrollTop=restore;
    else if (view==='about') scroller.scrollTop=0;
    else if (view!=='start') scroller.scrollTop=target.offsetTop-6;
    else if(pick('origin').value==='notes'&&target.offsetTop+target.offsetHeight>scroller.clientHeight) scroller.scrollTop=target.offsetTop-scroller.clientHeight/2;
  }
  function preview(view,num,placement='title') {
    const from=pick('origin').value,b=books[pick('book').value], el=document.createElement('section');
    const captions={
      start:pick('view').value==='placements'?positions[placement]:labels[from],
      about:'About '+b.title,
      video:pick('view').value==='flow'?'Same page, scrolled':'Video overview',
      intro:'Introduction'
    };
    el.className='design';
    el.innerHTML='<h2><span class="badge">0'+num+'</span><span></span></h2><div class="phone"></div>';
    const phone=el.querySelector('.phone');
    let restore=null;
    function show(next,focus=false){
      view=next;
      el.querySelector('h2 span:last-child').textContent=captions[view];
      phone.innerHTML=status+(view==='start'?origin(b,from,placement):article(b,from));
      if(focus) phone.querySelector('[data-act]').focus({preventScroll:true});
      document.fonts.ready.then(()=>position(phone,view,view==='start'?restore:null));
    }
    phone.addEventListener('click',e=>{
      const control=e.target.closest('button');
      if(!control) return;
      if(control.dataset.act==='about'){
        restore=page(phone).scrollTop;
        show('about',true);
      } else if(control.dataset.act==='back') show('start',true);
      else if(control.hasAttribute('data-part')&&control.getAttribute('aria-pressed')!=='true'){
        phone.querySelectorAll('[data-part]').forEach(btn=>btn.setAttribute('aria-pressed',String(btn===control)));
        phone.querySelector('.frame').innerHTML=media(b,Number(control.dataset.part));
      }
    });
    phone.addEventListener('keydown',e=>{ if(e.key==='Escape'&&view!=='start') show('start',true); });
    el.reposition=()=>position(phone,view,view==='start'?restore:null);
    pick('designs').append(el);
    show(view);
  }

  function refresh(){
    const view=pick('view').value, flow=view==='flow';
    const comparing=view==='placements';
    if(comparing) pick('origin').value='library';
    const state=pick('player').value;
    const board=pick('designs');
    board.replaceChildren();
    board.classList.toggle('single',!flow&&!comparing);
    document.querySelector('.file-hint').hidden=!(local&&state==='live');
    pick('hint').textContent=comparing?'The first phone keeps About below the chapter grid. Try the two placements near the top. All three open the same page.':flow?'Tap “About '+books[pick('book').value].title+'” or scroll a phone. The last two views show the same page at different points.':
      'Scroll inside the phone. Go back to return to the same place in '+labels[pick('origin').value]+'.';
    if(comparing) Object.keys(positions).forEach((placement,i)=>preview('start',i+1,placement));
    else (flow?['start','about','video']:[view]).forEach((v,i)=>preview(v,i+1));
    requestAnimationFrame(()=>document.fonts.ready.then(()=>[...board.children].forEach(el=>el.reposition())));
  }
  function light(){
    root.classList.remove('dawn','day','dusk','night');
    root.classList.add(pick('light').value);
    document.querySelectorAll('.weather').forEach(w=>w.innerHTML=icon(pick('light').value==='night'?'moon':'sun'));
  }
  function size(large){
    root.classList.toggle('large',large);
    pick('scale').setAttribute('aria-pressed',String(large));
    [...pick('designs').children].forEach(el=>el.reposition());
  }
  const options=['book','origin','view','light','player'];
  for (const key of options) {
    const field=pick(key);
    const value=params.get(key);
    if([...field.options].some(o=>o.value===value)) field.value=value;
    field.addEventListener('change',key==='light'?light:()=>{
      if(key==='origin'&&pick('view').value==='placements') pick('view').value='flow';
      refresh();
    });
  }
  if(!params.has('view')&&matchMedia('(max-width:725px)').matches) pick('view').value='about';
  pick('scale').onclick=()=>size(!root.classList.contains('large'));
  pick('reset').onclick=()=>{
    for(const [key,value] of Object.entries({book:'genesis',origin:'read',view:'flow',light:'day',player:'live'})) pick(key).value=value;
    light(); size(false); refresh();
  };
  for (const event of ['online','offline']) window.addEventListener(event,()=>{
    const b=books[pick('book').value];
    document.querySelectorAll('.movie').forEach(section=>{
      const parts=section.querySelector('.parts');
      if(parts) parts.hidden=offline();
      const selected=section.querySelector('[data-part][aria-pressed=true]');
      section.querySelector('.frame').innerHTML=media(b,Number(selected?.dataset.part||0));
    });
  });
  light(); size(params.has('large')); refresh();
})();
