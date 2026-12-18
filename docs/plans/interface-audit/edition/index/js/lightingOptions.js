// lightingOptions — mockup.html main script lines 586-589
function lightingOptions(s){
 const r=s.r||db.reading
 return `<div class="spread"><h2>Reading light</h2>${ib('dismiss','close','Close')}</div>`+plate(r,'inset-art')+lightButtons()+note(db.light?'This light stays until you change it.':'Auto uses the local time when the preview opens.')+btn('dismiss','Done')+row('tryart','Art & motion','Try other passages and replay the weave.','play')
}
