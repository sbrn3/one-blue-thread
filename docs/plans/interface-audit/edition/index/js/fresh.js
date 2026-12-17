// fresh — mockup.html main script lines 112-121
const fresh=()=>({
 cards:[
  {id:1,r:ref('psalms',119,105),holes:['lamp','light'],kind:'Review',due:0},
  {id:2,r:ref('philippians',4,4),holes:['always'],kind:'Learning',due:0},
  {id:3,r:ref('john',1,1),holes:['beginning','Word'],kind:'New',due:0}
 ],
 serial:3,queue:[1,2,3],answer:false,undo:null,started:false,start:Date.now(),offset:0,done:0,
 notes:[{r:ref('psalms',22,1,2),text:'Read this alongside Matthew 27.'},{r:ref('mark',4,35,41),text:'The crossing of the lake.'}],
 bookmarks:[ref('mark',4,39),ref('psalms',19,14)],later:[],sealed:false,type:1,big:false,reduced:false,art:true,whole:false,reading:current,history:{psalms:22,mark:16,ruth:4,philippians:4,john:21,genesis:50}
})
