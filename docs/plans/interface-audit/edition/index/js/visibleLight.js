// visibleLight — mockup.html main script lines 1146-1150
function visibleLight(value){
 for(const node of qa('.panel')){
 for(let i=1;i<=4;i++)node.classList.toggle('light-'+i,i===value)
 }
}
