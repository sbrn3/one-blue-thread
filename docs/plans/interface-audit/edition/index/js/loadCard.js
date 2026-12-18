// loadCard — mockup.html main script lines 123-123
const loadCard=id=>db.cards.find(x=>x.id===Number(id)),active=()=>loadCard(db.queue[0])
