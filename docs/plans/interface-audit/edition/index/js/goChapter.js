// goChapter — mockup.html main script lines 807-811
function goChapter(p,b,c,v,why){
 const r=ref(b,c,v||undefined)
 if(why==='card')push(p,'range',{r,for:'card',open:!!v,jump:v})
 else push(p,'chapter',{r,jump:v})
}
