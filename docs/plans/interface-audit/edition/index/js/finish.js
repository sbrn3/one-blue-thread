// finish — mockup.html main script lines 215-219
function finish(s){
 const r=s.r||db.reading
 return bar('Reading journal')+scroll(`<div class="detail"><div class="eyebrow">${s.proof?'Sample reading · 17 December':s.sample?'Sample entry · 16 December':'Thursday · 17 December'}</div><h2>${label(r)}</h2>${db.art?bookCloth(r):ornament()}<h3>${s.sample?'A day in the cloth':'Reading sealed'}</h3>${note(s.sample?'Return to this chapter or choose a passage to remember.':'One more row in your cloth. You can come back to this passage at any time.')}</div>`+
 row('note','Write a headnote','A thought to return to','pen')+row('addhere','Learn a passage','Choose the verses to remember','memory')+row('openread','Read again',label(r),'read')+btn('go:memory','Go to Memory','quiet','arrow'))
}
