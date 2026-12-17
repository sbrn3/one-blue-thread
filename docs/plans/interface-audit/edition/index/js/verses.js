// verses — mockup.html main script lines 195-200
function verses(r,s,selecting=false){
 return `<div class="verses" style="--type:${db.type}">${rows(r.b,r.c).map(({v,t})=>{
 const chosen=selecting&&v>=s.r.a&&v<=s.r.z, mark=db.bookmarks.some(b=>b.b===r.b&&b.c===r.c&&v>=b.a&&v<=b.z)
 return el((selecting?'select:':'verse:')+v,`<span class="n">${v}</span><span class="words">${letterpress&&!selecting&&v===1&&/^[A-Za-z]/.test(t)?'<span class="initial">'+esc(t[0])+'</span>'+esc(t.slice(1)):esc(t)}</span>`,`verse${mark?' marked':''}${chosen?' chosen':''}`,selecting?`aria-pressed="${chosen}"`:mark?'aria-description="Saved"':'')
 }).join('')}</div>`
}
