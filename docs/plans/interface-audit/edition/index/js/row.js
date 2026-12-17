// row — mockup.html main script lines 182-182
const row=(a,s,t='',ico='',cls='')=>el(a,(ico?icon(ico,21):'')+`<span class="copy"><b>${s}</b>${t?`<small>${t}</small>`:''}</span>`+icon('next',17),'row '+cls)
