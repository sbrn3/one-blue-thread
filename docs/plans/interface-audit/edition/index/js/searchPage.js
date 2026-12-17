// searchPage — mockup.html main script lines 680-685
function searchPage(s){
 const dict=s.key==='dict',all=s.key==='search'
 return bar(dict?'Bible dictionary':all?'Search library':s.for==='card'?'Add passage':s.for==='first'?'Choose a book':'Find a passage')+
 `<div style="padding:6px 24px 10px"><label><span class="small">${dict?'Dictionary entry':all?'Book, phrase or reference':'Book or reference'}</span><input type="search" data-input="query" placeholder="${dict?'Try shepherd':'Try Mark 4:39'}" value="${esc(s.query)}"></label></div>`+
 scroll((s.for==='first'&&!s.query?note('Choose where to start. You can change books at any time.'):'')+(all?row('dict','Bible dictionary','Tyndale Open Bible Dictionary','read'):'')+`<div class="results">${findResults(s)}</div>`+(dict?source:''))
}
