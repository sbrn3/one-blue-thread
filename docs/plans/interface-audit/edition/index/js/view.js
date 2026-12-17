// view — mockup.html main script lines 745-766
function view(p,s){
 switch(s.key){
 case 'open':return opening(s)
 case 'welcome':case 'first':return firstUse(s)
 case 'read':case 'chapter':return reading(s)
 case 'range':return range(s)
 case 'finish':return finish(s)
 case 'memory':return memory()
 case 'review':return review()
 case 'library':return library(s)
 case 'book':return book(s)
 case 'search':case 'pick':case 'dict':return searchPage(s)
 case 'study':return study(s)
 case 'article':return bar('Bible dictionary',ib('dict','search','Search dictionary'))+scroll(`<div class="detail"><h2>${esc(lexicon[s.i].title)}</h2></div>`+articleText(lexicon[s.i])+source)
 case 'note':case 'readnote':return notePage(s)
 case 'create':return createCard(s)
 case 'browse':case 'detail':case 'later':return cards(s)
 case 'settings':case 'sources':return preferences(s)
 }
}


