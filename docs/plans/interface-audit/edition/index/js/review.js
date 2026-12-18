// review — mockup.html main script lines 240-248
function review(){
 const c=active(),ans=db.answer
 let top=bar('Memory review',`<div class="both">${ib('undo','undo','Undo last action',21,!db.undo)}${c?more():''}</div>`,ib('back','close','Exit review',23))
 if(!c)return top+scroll(`<div class="recall">${lace()}${pending()}</div>`,'review')+`<div class="revBottom">${btn('back','Back to Memory')}</div>`
 let long=passage(c.r).length>120
 const body=letterpress?recallPrint(c,ans,long):`<div class="recall${long?' long':''}">${lace()}<p class="ref">${label(c.r)}</p><blockquote aria-live="polite">${masked(c,ans)}</blockquote><p class="credit">World English Bible</p></div>`
 let actions=ans?`<div class="grades">${waits(c).map((t,i)=>el('rate:'+i,`<small>${duration(t)}</small>${grades[i]}`,'',`title="${i+1} · ${grades[i]}"`)).join('')}</div>`:letterpress?el('show','<span>Show answer</span>'+flowArrow(),'btn reveal-now'):btn('show','Show answer')
 return top+scroll(body,'review')+`<div class="revBottom">${counts(c.kind)}${actions}</div>`
}
