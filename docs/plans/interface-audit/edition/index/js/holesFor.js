// holesFor — mockup.html main script lines 224-228
function holesFor(r){
 const words=tokens(passage(r)).filter((w,i)=>i%2&&w.length>=4)
 const n=Math.min(5,Math.max(1,Math.round(words.length*.25)))
 return [...new Set(words.filter((w,i)=>i%Math.ceil(words.length/n)===0).slice(0,n))]
}
