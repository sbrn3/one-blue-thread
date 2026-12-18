// tabs — mockup.html main script lines 186-186
const tabs=(arr,sel,action='tab',cls='tabs')=>`<div class="${cls}">${arr.map((s,i)=>el(action+':'+i,s,'',`aria-pressed="${i===sel}"`)).join('')}</div>`
