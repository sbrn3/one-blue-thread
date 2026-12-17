// range — mockup.html main script lines 211-214
function range(s){
 const desc=s.r.a?label(s.r):label(ref(s.r.b,s.r.c))
 return bar('Select passage')+`<div style="padding:5px 24px 9px"><h3>${desc}</h3>${small(s.open?'Choose the last verse, or use this verse alone.':'Tap the first verse, then the last.')}</div>`+scroll(verses(s.r,s,true),'reading')+foot(btn('use',s.for==='card'?'Continue to card':s.for==='note'?'Attach passage':'Use passage','','check',s.r.a?'':'disabled'))
}
