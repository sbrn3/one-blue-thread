// placeName — mockup.html main script lines 1074-1078
function placeName(){
 const v=storedPlace()?.v
 return label(db.reading)+(v?':'+v:'')
}
let saveScroll
