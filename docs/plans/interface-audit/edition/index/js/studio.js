// studio — mockup.html main script lines 580-585
function studio(){
 let r=samples[swatch]
 const a=pane('read',{r}),b=pane('read',{r}),c=pane('read',{r})
 push(a,'open',{r});push(c,'finish',{r,proof:true,animate:true})
 return [a,b,c]
}
