// stateText — mockup.html main script lines 719-721
function stateText(c){
 return c.paused?'Paused':c.buried?'Buried until tomorrow':c.kind+' · '+(c.due<=now()?'Due now':'Due in '+duration(c.due-now()))
}
