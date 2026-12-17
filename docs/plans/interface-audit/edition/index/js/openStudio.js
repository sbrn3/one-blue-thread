// openStudio — mockup.html main script lines 590-593
function openStudio(){
 selectScene(5)
 if(location.hash!=='#artwork')try{history.replaceState(null,'','#artwork')}catch{}
}
