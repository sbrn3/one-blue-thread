// sheetContent — mockup.html main script lines 734-744
function sheetContent(p){
 const s=p.sheet,r=s.r,c=active()
 const head=t=>`<div class="spread"><h2>${t}</h2>${ib('dismiss','close','Close')}</div>`
 if(s.key==='light')return lightingOptions(s)
 if(s.key==='verse')return head(label(r))+`<p class="quotation">${esc(passage(r))}</p>${credit}`+btn('create',existing(r)?'View memory card':'Add to Memory','','memory')+row('changerange','Select a passage','','range')+row('study','Study notes','','read')+row('note','Write a headnote','','pen')+row('bookmark',bookmarked(r)?'Remove bookmark':'Save bookmark','','save')
 if(s.key==='appearance')return head('Reading appearance')+section('Text size')+tabs(['Aa','Aa','Aa','Aa'].map((t,i)=>`<span style="font:500 ${18+3*i}px var(--serif)">${t}</span>`),[.88,1,1.15,1.35].indexOf(db.type),'size','cap')+`<p class="quotation" style="font-size:${22*db.type}px">${esc(passage(ref('psalms',23,1)))}</p>${credit}`+check('art','Chapter artwork','Show illustrated chapters and cloth.')+section('Reading light')+lightButtons()+btn('dismiss','Done')
 if(s.key==='version')return head('Bible translation')+row('dismiss','World English Bible','WEB · Available offline','check')+note('This edition includes the public domain WEB text.')+btn('sources','Sources and licences','outline')
 if(s.key==='more'&&c)return head('Review options')+row('bury','Bury until tomorrow','Skip this card for today','time')+row('pause','Pause card','Resume it in Browse cards','pause')+row('edit','Edit card','Passage and recall style','pen')+row('guide','Review shortcuts','','info')
 if(s.key==='confirm')return head(s.title)+note(s.desc)+btn(s.act,s.cta,'danger')+btn('dismiss','Cancel','quiet')
 return head('No card due')+btn('dismiss','Done')
}
