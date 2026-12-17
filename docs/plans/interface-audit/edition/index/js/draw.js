// draw — mockup.html main script lines 1268-1275
function draw(p,i){
 let s=cur(p),blue=s.key==='review',root=p.trail[0].key
 const n=['read','memory','library','chapter'].includes(s.key)&&['read','memory','library'].includes(root)
 const overlay=p.sheet?`<div class="over ${p.animate?'pop':''}">${el('dismiss','','backdrop','aria-hidden="true" tabindex="-1"')}<div class="sheet" tabindex="-1" role="dialog" aria-label="Options">${sheetContent(p)}</div></div>`:''
 let body=view(p,s)
 const toast=p.notice?`<div role="status" class="notice">${esc(p.notice.msg)}${p.notice.act?el(p.notice.act,p.notice.cta,'plain'):ib('notice','close','Dismiss message',16)}</div>`:''
 return `<div class="socket"><div class="phone"><section data-index="${i}" aria-label="Screen ${i+1}" data-view="${s.key}" class="panel${blue?' blue':''}${s.key==='welcome'||s.key==='open'?' bound':''} light-${light()}${db.big?' big':''}" style="--scale:${db.big?1.33:1};--nav-height:${n?78:0}px">${status}<div class="page" ${overlay?'inert':''}>${body}${n?nav(root):''}</div>${overlay}${toast}</section></div></div>`
}
