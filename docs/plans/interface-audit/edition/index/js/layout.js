// layout — mockup.html main script lines 1253-1258
function layout(){
 let gap=Math.min(60,Math.max(24,innerWidth*.034)),n=single()?1:3
 let z=Math.min(1.24,(stage.clientHeight-50)/812,(stage.clientWidth-gap*(n-1)-64)/(394*n))
 stage.style.setProperty('--z',Math.max(.27,z))
 stage.style.setProperty('--gap',gap+'px')
}
