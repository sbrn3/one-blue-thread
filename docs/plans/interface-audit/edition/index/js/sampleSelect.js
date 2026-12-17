// sampleSelect — mockup.html main script lines 572-574
function sampleSelect(){
 return `<select aria-label="Preview a passage" data-input="sample">${samples.map((r,i)=>`<option value="${i}" ${swatch===i?'selected':''}>${label(r)}</option>`).join('')}</select>`
}
