// studyControls — mockup.html main script lines 575-579
function studyControls(){
 const swap=single()?ib('prev','back','Previous screen',18)+`<span>${solo+1} / 3</span>`+ib('nextPane','next','Next screen',18):''
 const systemStill=matchMedia('(prefers-reduced-motion: reduce)').matches
 return `<div class="testbar">${swap}${sampleSelect()}${lightButtons()}${el('replay',icon('reset',18)+'Replay','replay','aria-label="Replay" title="Replay artwork"')}${el('still',icon(db.reduced||systemStill?'play':'pause',17)+(systemStill?'Reduced motion':db.reduced?'Motion off':'Motion on'),'motionToggle',`aria-label="Motion" title="${systemStill?'Reduced motion set on this device':'Toggle motion'}" aria-pressed="${!db.reduced&&!systemStill}" ${systemStill?'disabled':''}`)}${innerWidth<=600?ib('quit','close','Leave art preview',18):''}</div>`
}
