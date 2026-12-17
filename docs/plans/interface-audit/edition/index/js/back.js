// back — mockup.html main script lines 166-170
function back(p){
 if(p.sheet)dismiss(p)
 else if(p.trail.length>1)p.trail.pop()
 else home(p,'memory')
}
