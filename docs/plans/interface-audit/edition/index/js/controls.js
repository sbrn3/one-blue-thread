// controls — mockup.html main script lines 1259-1267
function controls(){
 q('#brand').innerHTML=logo(32)+(letterpress?'<span>One <i>Blue</i> Thread</span>':'<span>One Blue Thread</span>')
 q('.views').innerHTML=[0,5,1,2,3,4].map(i=>el('scene:'+i,scenes[i],'',`aria-pressed="${scene===i}"`)).join('')
 q('.tools').innerHTML=(innerWidth>=910?el('focus',icon(single()?'grid':'phone',17)+(single()?'All screens':'Single screen'),'toggle'):'')+ib('reset','reset','Reset preview',20)+ib('guide','info','How to use this preview',21)
 q('.bottom').classList.toggle('art-tools',scene===5)
 q('.bottom').innerHTML=scene===5?studyControls():single()?ib('prev','back','Previous screen',18)+`<span>Screen ${solo+1} of 3</span>`+ib('nextPane','next','Next screen',18):`<span>${['Select a verse, reveal a card or open a book.','Choose a passage to study or look up a word.','Press Space to reveal, then 1–4 to grade.','Open a headnote or revisit a chapter.','Choose a book and set your starting chapter.'][scene]}</span> `+el('guide','Controls & keys')
 if(scene!==5)q('.bottom').innerHTML+=comparison()
 layout()
}
