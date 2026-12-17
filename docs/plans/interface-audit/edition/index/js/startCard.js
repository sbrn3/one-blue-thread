// startCard — mockup.html main script lines 802-806
function startCard(p,r,c){
 if(existing(r)&&!c){push(p,'detail',{id:existing(r).id});return}
 let holes=c?c.holes:holesFor(r)
 push(p,'create',{r,id:c?.id,holes,whole:c?!!c.whole:db.whole||!holes.length})
}
