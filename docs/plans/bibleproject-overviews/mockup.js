// #108 · Local design study. No player, network access, storage or generated commentary.
(() => {
  const root = document.documentElement;
  const pick = id => document.getElementById(id);
  const designs = [
    ['a','The book cover','The Library cover identifies the book. Purpose comes first, followed by the details behind it.'],
    ['b','The landscape','The chapter’s opening scene travels with you. It gives the page more character and uses more space.'],
    ['c','The reference page','Four facts share one ruled list. The video and the longer reading sit just below it.']
  ];
  const paths = {
    ...glyphs,
    play:'M22 12A10 10 0 1 1 2 12a10 10 0 0 1 20 0Z',
    tick:'m4 12 5 5L20 6', video:'M2 4h20v16H2zM9 8l6 4-6 4z'
  };
  const icon = name => '<svg aria-hidden="true" class="ic" viewBox="0 0 24 24"><path d="'+paths[name]+'"/>'+
    (name==='play'?'<path d="M9.5 7.5 17 12l-7.5 4.5Z" stroke="none" fill="currentColor"/>':'')+'</svg>';
  const tail = '<svg class="tail" aria-hidden="true" viewBox="30 0 180 28" stroke="currentColor" fill="none"><path d="M40 15H200" opacity=".4"/><path d="M70 15C96 15 108 8 120 8C132 8 134 20 120 20C108 20 110 11 128 11C146 11 152 15 170 15"/></svg>';
  const sky = book => '<div class="panorama">'+svg('0 0 390 134',landscape({b:book.id,c:1}))+'</div>';
  const control = (act,mark,title,detail='') => '<button class="action" data-act="'+act+'">'+icon(mark)+
    '<span class="main">'+title+(detail?'<small>'+detail+'</small>':'')+'</span>'+icon('next')+'</button>';
  const oldTestament = 'Old Testament';
  for (const book of Object.values(books)) bindings[book.id]=book.binding;
  const source = '<p class="source">Tyndale Open Study Notes</p>';
  const mediaTitle = book => book.video[0].covers||book.title;
  const chapters = ['1–11','12–50']; // Genesis is the only two-part sample.

  function cover(book) {
    return '<div class="hero">'+jacket(book.id)+'<div><h3 class="name">'+book.title+
      '</h3><p class="meta">'+oldTestament+' · '+book.n+' chapters</p></div></div>';
  }

  function panel({book:b, style}) {
    const lines = Object.entries(b.facts).map(([k,v])=>'<div class="line"><dt>'+k+'</dt><dd>'+v+'</dd></div>');
    const purpose='<p class="purpose" aria-label="Purpose. '+b.facts.Purpose+'">'+b.facts.Purpose+'</p>';
    const facts='<dl class="facts">'+lines.slice(1).join('')+'</dl>';
    if(style==='a') return cover(b)+'<div class="block"><h3>At a glance</h3>'+purpose+facts+'</div>'+source;
    if(style==='b') return '<div class="hero"><div class="cap">'+b.n+' chapters</div><h3 class="name">'+b.title+
      '</h3></div>'+sky(b)+'<h3>At a glance</h3>'+purpose+facts+source;
    return '<div class="hero headmark"><div><h3 class="name">'+b.title+'</h3><p class="meta">'+oldTestament+' · '+b.n+
      ' chapters</p></div><span class="index" aria-label="Book '+b.no+'">'+String(b.no).padStart(2,'0')+'</span></div>'+
      '<div class="block"><h3 class="cap">At a glance</h3></div><dl class="facts">'+lines.join('')+'</dl>'+source;
  }

  function watch(s) {
    const b=s.book, name=mediaTitle(b), split=b.video.length===2;
    const buttons=b.video.map((v,i)=>{
      const selected=s.mode!=='idle'&&s.part===i;
      const label=split?'Part '+v.part+'<small>Chapters '+chapters[i]+'</small>':'Watch overview';
      return '<button data-act="watch" data-index="'+i+'" aria-pressed="'+selected+'" aria-label="Load BibleProject’s video for '+name+
        (split?', part '+v.part+', chapters '+chapters[i]:'')+'">'+icon('play')+'<span>'+label+'</span></button>';
    }).join('');
    const chosen=name+(split?' · Part '+(s.part+1):'');
    let open='';
    if(s.mode==='video') open='<div class="player" tabindex="-1" role="status"><span class="cap">Player preview</span>'+
      icon('video')+'<strong>'+chosen+'</strong><span class="small">The official player loads here.<br>This mockup stays offline.</span></div>'+
      '<div class="row"><button data-act="close">Close video</button><button data-act="fail">Simulate failure</button></div>';
    if(s.mode==='error') open='<div class="error" tabindex="-1" role="alert"><strong>Couldn’t load '+chosen+'.</strong>'+
      'Check your connection or open the video on BibleProject.'+
      '<div class="row"><button data-act="retry">Try again</button><button data-act="open">Open in browser ↗</button></div></div>';
    return '<section class="watch-title"><h3>Video overview</h3><span class="small">BibleProject · Online</span></section>'+
      (name!==b.title?'<p class="copy">'+name+'</p>':'')+'<div class="opts">'+buttons+'</div>'+open+
      '<button class="credit" data-act="credit" aria-label="Visit BibleProject, author and owner of the video">Created and owned by <span>BibleProject ↗</span></button>';
  }

  function about(s){
    return panel(s)+'<div class="video">'+watch(s)+'</div>'+
      control('intro','read','Read full introduction','Tyndale Open Study Notes')+tail;
  }

  function introduction(b){
    return '<div class="reader"><h3>Introduction to '+b.title+'</h3><div class="cap">Tyndale Open Study Notes</div>'+
      b.intro.join('')+tail+'<p class="small">Adapted from Tyndale Open Study Notes. © 2022 Tyndale House Publishers. CC BY-SA 4.0. See Sources &amp; credits below.</p>'+
      control('back','back','Back to About '+b.title)+'</div>';
  }

  function origin(s){
    const b=s.book, title=b.title;
    const entry=control('about','read','About '+title,s.origin==='end'?'':'Introduction and video overview');
    if(s.origin==='library') return cover(b)+'<h3>Chapters</h3><div class="numbers">'+
      Array.from({length:b.n},(_,i)=>'<span>'+(i+1)+'</span>').join('')+'</div>'+entry+
      '<p class="status small">No headnotes in '+title+' yet.</p>';
    if(s.origin==='notes') return '<div class="excerpt"><div class="name">'+title+' 1:1</div>'+
      '<div class="verse">'+b.opening[0]+'</div><div class="cap">Study notes</div><p class="copy status">'+
      b.note+'</p>'+source+'<p class="follow">'+icon('search')+' Look up a word</p></div>'+entry;
    if(s.origin==='end') return '<div class="excerpt"><div class="status">'+icon('tick')+'Reading sealed</div>'+
      '<div class="name">You finished '+title+'.</div>'+tail+
      '<p class="portion">Next reading: '+(b.id==='genesis'?'Exodus':b.id==='ruth'?'1 Samuel':'1 Chronicles')+' 1, as you chose.</p></div>'+
      entry+'<div class="follow">'+icon('read')+'<div><strong>Read again</strong><br><span class="small">'+title+' '+b.n+'</span></div></div>';
    return '<div class="read"><div class="row status"><strong>'+icon('sun')+'Tue, 29 December</strong><span><i>Aa</i> &nbsp; '+icon('gear')+
      '</span></div><div class="chapter"><h3>'+title+' <span>1</span></h3><strong>WEB</strong></div>'+sky(b)+entry+
      '<div class="portion">verses 1–'+b.verses+' · day 1 in '+title+'</div>'+
      b.opening.map((verse,i)=>'<div class="verse"><span>'+(i+1)+'</span>'+esc(verse)+'</div>').join('')+'</div>';
  }

  function makePhone([style,name,note], book, view){
    const startsOutside=['read','library','end','notes'].includes(view);
    const s={style,book,origin:startsOutside?view:'read',page:startsOutside?'origin':view==='intro'?'intro':'about',
      mode:['video','error'].includes(view)?view:'idle',part:0};
    const item=document.createElement('section');
    item.className='design '+style;
    item.innerHTML='<h2><span class="badge">'+style.toUpperCase()+'</span>'+name+'</h2>'+
      '<div class="phone"><div class="bar"></div><div class="page" tabindex="-1"></div></div><p>'+note+'</p>';
    const bar=item.querySelector('.bar'), page=item.querySelector('.page');
    const positions={origin:0,about:0,intro:0};
    const originName={read:'Read',end:'Reading journal',notes:'Verse notes',library:'Library'}[s.origin];

    function draw(focus=false){
      const from=s.page==='origin', full=s.page==='intro';
      const title=from?originName:full?'Full introduction':'About the book';
      bar.innerHTML=(from?'<span></span>':'<button data-act="back" aria-label="Back to '+(full?'About '+book.title:originName)+'">'+icon('back')+'</button>')+
        '<span>'+title+'</span><span></span>';
      page.setAttribute('aria-label',name+' · '+title);
      page.innerHTML=from?origin(s):full?introduction(book):about(s);
      page.scrollTop=positions[s.page];
      if(focus) page.focus({preventScroll:true});
    }
    function navigate(dest,returnTo){
      positions[s.page]=page.scrollTop;
      s.page=dest;
      if(dest==='origin') s.mode='idle';
      if(dest==='intro') positions.intro=0;
      draw(true);
      if(returnTo) page.querySelector('[data-act="'+returnTo+'"]')?.focus({preventScroll:true});
    }
    function reveal(){
      const target=page.querySelector('.video')||page.querySelector('[data-act="about"]');
      if(!target)return;
      page.scrollTop+=target.getBoundingClientRect().top-page.getBoundingClientRect().top-12;
    }
    function player(mode){
      s.mode=mode;
      const box=page.querySelector('.video');
      box.innerHTML=watch(s);
      if(mode==='idle')box.querySelectorAll('[data-act="watch"]')[s.part].focus({preventScroll:true});
      else {
        reveal();
        box.querySelector('[tabindex]')?.focus({preventScroll:true});
      }
    }
    item.addEventListener('click',e=>{
      const btn=e.target.closest('button[data-act]');
      if(!btn)return;
      const action=btn.dataset.act;
      if(action==='about'){positions.about=0;navigate('about');}
      if(action==='back'){
        if(s.page==='intro') navigate('about','intro');
        else {
          const direct=s.page==='about'&&!startsOutside;
          navigate('origin','about');
          if(direct&&page.querySelector('[data-act="about"]').getBoundingClientRect().bottom>page.getBoundingClientRect().bottom) reveal();
        }
      }
      if(action==='intro')navigate('intro');
      if(action==='watch'){s.part=Number(btn.dataset.index);player('video');}
      if(action==='close')player('idle');
      if(action==='fail')player('error');
      if(action==='retry')player('video');
      if(action==='open'||action==='credit'){
        const dlg=pick('browser'),part=book.video[s.part],home=action==='credit';
        dlg.querySelector('code').textContent=home?'https://bibleproject.com/':part.url;
        dlg.querySelector('h2').textContent=home?'BibleProject':mediaTitle(book)+(part.part?' · Part '+part.part:'');
        dlg.showModal();
      }
    });
    draw();
    pick('designs').append(item);
    if(['video','error','library','notes'].includes(view)){
      requestAnimationFrame(reveal);
      document.fonts.ready.then(()=>{if(item.isConnected)reveal();});
    }
  }

  function render(){
    const layout=pick('layout').value;
    pick('designs').replaceChildren();
    pick('designs').classList.toggle('single',layout!=='all');
    designs.filter(d=>layout==='all'||d[0]===layout).forEach(d=>makePhone(d,books[pick('book').value],pick('scene').value));
  }
  function lighting(mode){
    root.classList.toggle('night',mode==='night');
    document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
  }
  function scale(on){
    root.classList.toggle('large',on);
    pick('scale').setAttribute('aria-pressed',String(on));
  }
  document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>lighting(b.dataset.mode));
  pick('scale').onclick=()=>scale(!root.classList.contains('large'));
  pick('reset').onclick=()=>{
    document.querySelectorAll('select').forEach(s=>s.selectedIndex=0);
    lighting('day');scale(false);render();
  };
  document.querySelectorAll('select').forEach(s=>s.onchange=render);
  const options=new URLSearchParams(location.search);
  for(const key of ['scene','layout','book']){
    const el=pick(key);
    if([...el.options].some(o=>o.value===options.get(key)))el.value=options.get(key);
  }
  lighting(options.get('light')==='night'?'night':'day');
  scale(options.get('size')==='large');
  render();
})();
