// releaseHold — mockup.html main script lines 1170-1235
function releaseHold(commit){
 if(!hold)return
 const {target,action,active,progress,index,lightValue}=hold
 hold=null
 target.classList.remove('touching','moving')
 target.style.removeProperty('--travel')
 target.style.removeProperty('--portion')
 if(!active)return
 if(target.matches('.light-window')){
 visibleLight(light())
 if(commit&&target.isConnected){
 capture();db.light=lightValue;render()
 }
 }else if(commit&&target.isConnected&&progress>=.28){
 hot=index
 press(panes[index],action)
 }
}
document.addEventListener('pointerdown',e=>{
 swallowClick=false
 if(hold)releaseHold(false)
 if(!letterpress||!e.isPrimary||e.button!==0)return
 const target=e.target.closest('.light-window,.open-cover,button.volume,.reveal-now')
 if(!target)return
 hold={target,x:e.clientX,y:e.clientY,id:e.pointerId,index:Number(target.closest('.panel').dataset.index),active:false,progress:0,action:target.dataset.do}
 target.classList.add('touching')
})
document.addEventListener('pointermove',e=>{
 if(!hold||e.pointerId!==hold.id)return
 const h=hold,t=h.target,dx=e.clientX-h.x,dy=e.clientY-h.y
 if(!t.isConnected){releaseHold(false);return}
 if(!h.active){
 if(Math.abs(dx)<9&&Math.abs(dy)<9)return
 if(Math.abs(dy)>=Math.abs(dx)*.85){releaseHold(false);return}
 h.active=true;t.setPointerCapture(h.id);t.classList.add('moving')
 }
 if(e.cancelable)e.preventDefault()
 const box=t.getBoundingClientRect()
 if(t.matches('.light-window')){
 const v=Math.max(1,Math.min(4,1+Math.floor(4*(e.clientX-box.left)/box.width)))
 if(h.lightValue!==v){
 h.lightValue=v;visibleLight(v)
 q('.drag-label',t).textContent=lightNames[v]
 }
 }else{
 const shelf=t.matches('button.volume,.open-cover')
 h.progress=Math.min(1,(shelf?Math.abs(dx):Math.max(dx,0))/box.width)
 t.style.setProperty('--travel',`${(shelf?Math.sign(dx):1)*Math.min(1,h.progress/.28)*(shelf?11:13)}px`)
 t.style.setProperty('--portion',Math.min(1,h.progress/.28))
 }
},{passive:false})
document.addEventListener('pointerup',e=>{
 if(hold&&hold.id===e.pointerId){
 swallowClick=hold.active
 setTimeout(()=>{swallowClick=false},350)
 releaseHold(true)
 }
})
document.addEventListener('pointercancel',()=>releaseHold(false))
window.addEventListener('blur',()=>releaseHold(false))
document.addEventListener('click',e=>{
 if(swallowClick&&e.detail>0){swallowClick=false;e.stopImmediatePropagation();e.preventDefault()}
},true)
window.addEventListener('pagehide',()=>{if(db)save()})


