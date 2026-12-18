// boot — mockup.html main script lines 1402-1431
async function boot(){
 try{
 const data=q('#packed').textContent
 const bytes=Uint8Array.from(atob(data),c=>c.charCodeAt(0))
 const json=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json()
 ;[web,resources,lexicon]=json
 q('#packed').remove()
 try{db=JSON.parse(sessionStorage.getItem(key))}catch{}
 if(!db)db=fresh()
 refresh();selectScene(location.hash==='#artwork'?5:0);render()
 setInterval(()=>{
 if(refresh()){capture();render()}
 const c=waiting()
 if(c)qa('.clock').forEach(el=>el.textContent=duration(c.due-now()))
 },1000)
 }catch(error){
 stage.innerHTML=`<p>Couldn’t load the offline edition. Open this file in a recent browser and reload.</p>`+el('reload','Try again','plain')
 q('[data-do=reload]').onclick=()=>location.reload()
 console.error(error)
 }
}
window.addEventListener('hashchange',()=>{
 if(!panes)return
 selectScene(location.hash==='#artwork'?5:0)
 render()
})
launch()
document.addEventListener('DOMContentLoaded',boot)


