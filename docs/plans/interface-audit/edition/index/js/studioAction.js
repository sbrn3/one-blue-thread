// studioAction — mockup.html main script lines 597-603
function studioAction(a){
 if(a==='quit'){selectScene(0);return true}
 if(a==='replay'){panes=studio();return true}
 if(a==='still'){db.reduced=!db.reduced;return true}
 if(a.startsWith('light:')){db.light=+a.split(':')[1];return true}
 return false
}
