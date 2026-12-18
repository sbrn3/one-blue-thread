// braid — mockup.html main script lines 492-496
function braid(width,pitch,y,foil='currentColor'){
 const n=Math.round(width/pitch),w=width/n
 const d=join(n,i=>`M${rnd(i*w)} 0l${rnd(w/2)} ${rnd(-w*.4)} ${rnd(w/2)} ${rnd(w*.4)} ${rnd(-w/2)} ${rnd(w*.4)}zM${rnd((i+.3)*w)} 0h${rnd(w*.4)}`)
 return group(stroke(d,1.05,1,'none',foil),`transform="translate(0 ${y})"`)
}
