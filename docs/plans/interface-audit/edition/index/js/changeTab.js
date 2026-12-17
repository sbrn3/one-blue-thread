// changeTab — mockup.html main script lines 172-178
function changeTab(p,key){
 const old=p.trail[0].key
 if(old===key){home(p,key);return}
 p.tabs[old]=p.trail;p.trail=p.tabs[key]||[frame(key)]
 if(key==='read'&&!p.tabs[key])cur(p).restoreSpot=true
 dismiss(p)
}
