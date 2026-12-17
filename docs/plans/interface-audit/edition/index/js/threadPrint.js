// threadPrint — mockup.html main script lines 1058-1072
function threadPrint(){
 let art=''
 const draw=(d,w=.8,a=1,c='currentColor')=>path(d,`stroke="${c}" stroke-width="${w}" stroke-opacity="${a}" stroke-linecap="round" fill="none"`)
 const set=(n,fn,w=.75,o=.84)=>draw(join(n,i=>fn(i/(n-1),i)),w,o)
 art+=set(13,t=>`M-4 ${71+58*t}C63 ${99+t*58} 123 ${2+68*t} 198 ${71+t*20}S304 ${164-t*54} 389 ${70-t*45}`,.8)
 art+=set(13,t=>`M-3 ${73-t*19}C72 ${-18+76*t} 163 ${202-t*68} 227 ${85-t*14}S287 ${48+38*t} 389 ${102+17*t}`,.82)
 const round=rotated(24,i=>draw('M0 17C5 35 23 53 0 71C-23 53 -5 35 0 17ZM0 27Q19 48 0 65Q-19 48 0 27',.75)+circ(0,74,1,'fill="currentColor"'))
 art+=details(circ(0,0,78,'fill="var(--review-ground,#162e76)"')+round+circ(0,0,12,'fill="none" stroke="currentColor"')+star(0,0,6.5),249,83,.85)
 art+=star(41,115,3.3)+star(151,42,2.5)+star(357,149,2.1)
 return svg('0 0 384 170',art,'threadprint')
}


// Keep a verse and the fraction of it already above the window. This survives
// a different type size or illustration height without scrolling the verse away.
