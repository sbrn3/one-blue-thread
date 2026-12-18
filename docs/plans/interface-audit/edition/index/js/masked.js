// masked — mockup.html main script lines 229-233
function masked(c,show){
 const words=passage(c.r)
 if(c.whole||!c.holes.length)return show?esc(words):'<em>Recite the passage.</em>'
 return tokens(words).map((w,i)=>i%2&&c.holes.includes(w)?`<span class="gapword${show?'':' hide'}" ${show?'':'role="img" aria-label="blank"'}><span ${show?'':'aria-hidden="true"'}>${esc(w)}</span>${svg('0 0 100 5',path('M0 2.5Q33 4 56 2.5T100 2.5','pathLength="1" stroke="currentColor" stroke-width="1.6" fill="none"'),'answer-strand','preserveAspectRatio="none"')}</span>`:esc(w)).join('')
}
