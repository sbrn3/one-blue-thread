// jacket — mockup.html main script lines 95-105
function jacket(book){
 const color=bindings[book][0]
 const rim=path('M-58-85H58V85H-58ZM-55-82H55V82H-55Z','stroke-width=".65"')+join(4,i=>group(path('M-46-82q1 10-9 10M-55-63q19-1 19-19M-55-69q13 0 13-13')+star(-45,-72,2.7),`transform="scale(${i%2?-1:1} ${i>1?-1:1})"`))
 const field=star(-38,-46,2.8)+star(38,46,2.8)+star(33,-51,1.9)+star(-33,51,1.9)
 const emblem=emblemFor(book)
 const stamp=group(rim+field+emblem+star(0,68,2.7)+path('M-18 68h12m12 0h12'),'transform="translate(83 100)" stroke="currentColor" fill="none" stroke-width="1.02" stroke-linejoin="round"')
 return `<div class="jacket" style="--dye:${color}">${svg('0 0 156 200',path('M0 0h10v200H0z','fill="#000" opacity=".16"')+path('M3 0v200M12 0v200','stroke="#fff" opacity=".28"')+path('M10 0v200','stroke="#000" stroke-width="2" opacity=".32"')+stamp)}</div>`
}


let web,resources,lexicon,db,panes,scene=0,solo=0,focusMode=false,hot=1
