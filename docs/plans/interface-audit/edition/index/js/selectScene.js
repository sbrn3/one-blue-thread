// selectScene — mockup.html main script lines 767-801
function selectScene(n){
 scene=n;solo=0
 const read=pane('read',{restoreSpot:true}),review=pane('memory'),lib=pane('library'),mem=pane('memory'),r=ref('psalms',23,2)
 push(review,'review')
 if(n===0)panes=[read,review,lib]
 if(n===1){
 const study=pane('read',{r:current}),dictionary=pane('library')
 cur(read).r=current
 sheet(read,'verse',{r})
 push(study,'study',{r});push(dictionary,'dict',{query:'Shepherd'})
 const i=lexicon.findIndex(x=>x.title.toLowerCase()==='shepherd')
 if(i>=0)push(dictionary,'article',{i})
 panes=[read,study,dictionary]
 }
 if(n===2){
 const browse=pane('memory');push(browse,'browse')
 panes=[mem,review,browse]
 }
 if(n===3){
 push(read,'finish',{sample:true,r:ref('psalms',22)})
 cur(lib).tab=1
 const contents=pane('library')
 push(contents,'book',{b:'psalms'})
 panes=[read,lib,contents]
 }
 if(n===4){
 const welcome=pane('welcome'),pick=pane('welcome'),finish=pane('welcome')
 for(const p of [pick,finish])push(p,'pick',{for:'first'})
 push(finish,'first',{b:'psalms',c:1})
 panes=[welcome,pick,finish]
 }
 if(n===5)panes=studio()
 else exitStudio()
 hot=n===0||n===2?1:0
}
