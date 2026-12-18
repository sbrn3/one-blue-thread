// icon — mockup.html main script lines 40-42
function icon(name,size=22,solid=false){
 return svg('0 0 24 24',path(glyphs[name]),'',`width="${size}" height="${size}" stroke="currentColor" stroke-width="1.65" fill="${solid?'currentColor':'none'}" stroke-linecap="round" stroke-linejoin="round"`)
}
