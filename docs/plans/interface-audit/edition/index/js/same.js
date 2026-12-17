// same — mockup.html main script lines 155-155
const same=(a,b)=>tag(a)===tag(b),bookmarked=r=>db.bookmarks.some(x=>same(r,x)),existing=r=>db.cards.find(x=>same(x.r,r))
