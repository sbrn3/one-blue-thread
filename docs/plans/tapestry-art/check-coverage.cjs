const path=require('path'), fs=require('fs');
// Planning probe only. Read bundled WEB and the frozen design files.
const folder=__dirname+path.sep;
const words=JSON.parse(fs.readFileSync(folder+'word-map.json'));
const atlas=JSON.parse(fs.readFileSync(folder+'atlas.json'));
const {books}=require('../../../assets/bible/web.json');
const entries=words.flatMap(({detail,phrases})=>phrases.map(w=>({w,detail}))).sort((a,b)=>b.w.length-a.w.length);
const regex=new RegExp('\\b('+entries.map(x=>x.w).join('|')+')\\b','gi');
let scope=0,covered=0,count=0,n=0,mapped=0;
const emptyBooks=[],first=[],seen=new Set();
for(const [book,chapters] of Object.entries(books)){
 let matches=0;
 for(let i=0;i<chapters.length;i++){
 n++;const known=atlas.find(e=>e.book===book&&e.ch===i+1);
 if(known){for(const v of known.verses){if(!chapters[i].find(t=>t.v===v.verse)?.t.includes(v.excerpt))throw Error(v.key)} continue;}
 const found=new Set();scope++;
 for(const v of chapters[i]){
 const hits=new Set(v.t.toLowerCase().match(regex)||[]);
 const e=entries.find(({w})=>hits.has(w));if(e)found.add(e.detail);
 if(found.size===5)break;
 }
 if(found.size){covered++;matches++;count+=found.size;found.forEach(s=>seen.add(s))}else if(first.length<4)first.push(book+' '+(i+1))
 }
 if(!['james','ecclesiastes'].includes(book)){if(!matches)emptyBooks.push(book);else mapped++}
}
console.table({
  'Bundled books': Object.keys(books).length, 'Chapters': n,
  'Curated chapters': atlas.length, 'Verified curated verses': atlas.flatMap(x=>x.verses).length,
  'Other books with a candidate': mapped, 'Other books without a candidate': emptyBooks.length,
  'Other chapters checked': scope, 'Chapters with a word match': covered,
  'Chapters without a word match': scope-covered, 'Word candidates, capped at five': count,
  'Distinct shared symbols used':seen.size
});
console.log('First unmatched chapters',first.join(', '));
if(emptyBooks.length)console.warn('Books without matches',emptyBooks);
