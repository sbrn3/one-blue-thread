// exitStudio — mockup.html main script lines 594-596
function exitStudio(){
 if(location.hash==='#artwork')try{history.replaceState(null,'',location.href.split('#')[0])}catch{}
}
