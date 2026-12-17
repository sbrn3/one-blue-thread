// bookCloth — mockup.html main script lines 529-538
function bookCloth(r){
 // One printed scene, overlaid warp and weft, then one newly sealed row.
 const w=390,h=204,dye=bookDye(r)
 const bands=path('M0 0h390v204H0Z',`fill="${dye}"`)+path('M0 0h390v26H0ZM0 159h390v45H0Z','fill="#111b48"')
 const edge=group(braid(w,15,12)+braid(w,15,171)+stroke('M0 2h390M0 22h390M0 25h390M0 159h390M0 182h390M0 185h390',1,.92,'none','currentColor'),'color="#f2ce8d"')
 const display='<svg class="cloth-scene" x="0" y="25" width="390" height="134" viewBox="0 0 390 134" overflow="hidden">'+landscape(r)+'</svg>'
 const pass=group(stroke('M0 194H390',16,1,'none',dye)+braid(w,10,194)+textileEnd(),'class="closing-row"')
 function textileEnd(){return stroke(join(194,i=>`M${i*2+1} 186v16`),1,.24,'none','#ecd6a8')}
 return svg('-2 -2 394 230',fringe(w,h,22,true)+bands+display+edge+textile(w,h)+pass+path('M0 202h390','class="seal-strand" pathLength="1" stroke="currentColor" stroke-width="2"'),'cloth',`style="--ground:${dye};--etch:#f4dfb3;--horizon:#ffd088;color:#ffdb96"`)
}
