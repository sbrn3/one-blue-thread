// studySlip — mockup.html main script lines 1050-1053
function studySlip(c){
 const r=c.r
 return el('detail:'+c.id,`<span class="slipref"><span>${label(r)}</span><small>${stateText(c)}</small></span>`+flowArrow(),'slip')
}
