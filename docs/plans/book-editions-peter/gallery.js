const byId = id => document.getElementById(id);
const books = window.letters;
const state = books.map(book => ({light:'day',count:book.views.length,details:true,gap:false,sites:false}));
const inks = Object.keys(Study.prints);

function selectButtons(node, labels, value, onChange) {
  const group = labels.map(key => {
    const button=document.createElement('button');
    button.textContent=String(key).replace(/^./,s=>s.toUpperCase());
    button.dataset.key=key;
    button.setAttribute('aria-pressed',key===value);
    button.onclick=()=>{
      for(const other of group)other.setAttribute('aria-pressed',other===button);
      onChange(key);
    };
    node.append(button);
    return button;
  });
}
function drawCloth(i) {
  const book=books[i],s=state[i],row=byId(book.id);
  Study.cloth(row.querySelector('canvas'),book,s);
  row.querySelector('output').textContent=s.count+' of '+book.views.length+' woven';
  const gap=row.querySelector('[data-id=gap]');
  gap.disabled=s.count<2;
  gap.closest('label').style.opacity=gap.disabled?'.5':'1';
  row.querySelector('.enlarge').ariaLabel='Enlarge '+book.name+' · '+s.light+' · '+s.count+' of '+book.views.length+' chapters';
  byId('guide').hidden=!state.some(s=>s.sites);
}
selectButtons(byId('lights'),[...inks,'mixed'],'day',light=>{
  state.forEach((s,i)=>{s.light=light;drawCloth(i)});
  byId('mix').hidden=light!=='mixed';
});
for(const [i,b] of books.entries()){
  const article=document.createElement('article');
  article.className='edition';article.id=b.id;
  article.innerHTML=`<div class="title"><h2>${b.name}</h2><span></span><i>${b.title}</i></div>
    <button class="art enlarge" data-title="${b.name} · ${b.title}"><canvas role="img" aria-label="${b.alt}"></canvas></button>
    <p class="desc">${b.description}</p>
    <div class="steps"><output aria-live="polite"></output><div role="group" aria-label="${b.name} chapters woven"></div></div>
    <div class="control">
      <label><input data-id="details" type="checkbox" checked>Verse details</label>
      <label><input data-id="gap" type="checkbox">Missed days</label>
      <label><input data-id="sites" type="checkbox">Placement guide</label>
    </div>`;
  byId('gallery').append(article);
  const n=b.views.length;
  selectButtons(article.querySelector('.steps div'),Array.from({length:n+1},(_,j)=>j),n,count=>{
    state[i].count=count;drawCloth(i);
  });
  article.querySelectorAll('input').forEach(input=>{
    input.onchange=()=>{state[i][input.dataset.id]=input.checked;drawCloth(i)};
  });
  drawCloth(i);
  const binding=document.createElement('article');
  binding.className='binding';
  binding.innerHTML=`<div class="mark">
    <button class="enlarge" aria-label="Enlarge ${b.name} cover" data-title="${b.name} · Cover">${Loom.coverSVG(b.dye,b.emblem)}</button>
    <button class="enlarge" aria-label="Enlarge ${b.name} bookmark" data-title="${b.name} · Bookmark">${Loom.bookmarkSVG(b.dye,b.emblem)}</button>
    </div><h3>${b.name} · ${b.seal}</h3>
    <p class="small"><span class="swatch" style="background:${b.dye}"></span> ${b.material} · ${b.dye}</p>`;
  byId('shelf').append(binding);
  b.frames.forEach((label,j)=>{
    const item=document.createElement('figure');
    const title=b.name+' '+(j+1)+' · '+label;
    item.innerHTML=`<button class="enlarge" aria-label="Enlarge ${title}" data-title="${title}"><canvas></canvas></button>
      <figcaption><small>${b.name} ${b.refs[j]}</small>${label}</figcaption>`;
    byId('ink-grid').append(item);
  });
  b.picks.forEach(pick=>{
    const item=document.createElement('figure');
    const title=b.name+' '+pick.verse+' · '+pick.label;
    item.innerHTML=`<button class="enlarge" aria-label="Enlarge ${title}" data-title="${title}"><canvas></canvas></button>
      <figcaption><small>${b.name} ${pick.verse} · “${pick.phrase}”</small>${pick.label}</figcaption>`;
    if(pick.key==='stars')item.innerHTML+='<p>The small stars need woven sky. They can appear on a reread.</p>';
    byId('details-grid').append(item);
    Study.detail(item.querySelector('canvas'),b,pick);
  });
}
function drawInk(light) {
  const canvases=byId('ink-grid').querySelectorAll('canvas');
  let k=0;
  books.forEach(b=>b.frames.forEach((_,j)=>Study.engraving(canvases[k++],b,j,light)));
}
selectButtons(byId('inks'),inks,'day',drawInk);drawInk('day');
byId('size').onclick=e=>{
  const small=e.target.getAttribute('aria-pressed')==='false';
  e.target.setAttribute('aria-pressed',small);
  e.target.textContent=small?'Show larger bindings':'Show at shelf size';
  document.querySelectorAll('.mark').forEach(el=>{
    el.children[0].style.maxWidth=small?'112px':'';
    el.children[1].style.maxWidth=small?'85px':'';
  });
};
const zoom=byId('zoom');
document.querySelectorAll('.enlarge').forEach(btn=>{
  btn.onclick=()=>{
    const src=btn.firstElementChild,copy=src.cloneNode(true);
    if(src.tagName==='CANVAS')copy.getContext('2d').drawImage(src,0,0);
    byId('zoom-title').textContent=btn.dataset.title;
    byId('big').replaceChildren(copy);
    zoom.showModal();
  };
});
zoom.onclick=e=>{if(e.target===zoom)zoom.close()};
document.body.dataset.ready='yes';
