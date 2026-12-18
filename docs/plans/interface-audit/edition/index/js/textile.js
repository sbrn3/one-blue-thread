// textile — mockup.html main script lines 497-502
function textile(w,h){
 const warp=join(Math.ceil(w/1.84),i=>`M${rnd(.6+i*1.84)} 0v${h}`)
 const weft=join(Math.floor(h/1.85),i=>`M0 ${rnd(i*1.85)}h${w}`)
 return stroke(warp,.9,.22,'none','#080d33')+stroke(weft,.88,.15,'none','#f1e4cf')+
 path(warp,'stroke="#f1e4cf" stroke-width=".86" fill="none" stroke-dasharray="1.85 3.7" opacity=".2"')
}
