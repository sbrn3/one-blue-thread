// _prelude — mockup.html main script lines 1-39

'use strict';
const q=(s,root=document)=>root.querySelector(s), qa=(s,root=document)=>Array.from(root.querySelectorAll(s));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const join=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('');
const svg=(box,body,cls='',attrs='')=>'<svg aria-hidden="true" class="'+cls+'" viewBox="'+box+'" '+attrs+' xmlns="http://www.w3.org/2000/svg">'+body+'</svg>';
const path=(d,attr='')=>'<path d="'+d+'" '+attr+'/>';
const circ=(x,y,r,a='')=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" '+a+'/>';
const group=(inner,attr)=>'<g '+attr+'>'+inner+'</g>';
const line=(x,y,u,v)=>'M'+x+' '+y+'L'+u+' '+v;


const glyphs={
 read:'M12 6C8.8 3.8 5.4 3.7 2 4.7v14C5.6 17.8 8.8 18 12 20c3.3-2.1 6.7-2.2 10-1.3v-14C18.7 3.7 15.2 3.8 12 6Zm0 0v14',
 memory:'M5 6.5h13.5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-10a2 2 0 0 1 2-2ZM6 3.3h11.5M12 10.2c.4 2.3 1 3 3.4 3.4-2.4.4-3 1-3.4 3.4-.4-2.4-1-3-3.4-3.4 2.4-.4 3-1.1 3.4-3.4Z',
 library:'M3 3h4v18H3zM11 4v17M15 5l3.7-1L23 20l-3.8 1zM3 7h4M3 17h4',
 sliders:'M3 6h7m4 0h7M3 12h12m4 0h2M3 18h3m4 0h11M14 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM19 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM10 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
 gear:'M9.9 2.25h4.2l.57 2.14 1.72.81 2.05-.95 2.93 3.09-1.08 2.13.54 1.46 1.92 1.08-.57 4.12-2.17.39-1.13 1.48.42 2.19-3.69 1.83-1.65-1.69-1.96.08-1.51 1.66-3.88-1.77.46-2.28-1.27-1.49-2.18-.32-.55-4.16 1.94-1.13.52-1.54-1-2.01 2.95-3.02 2.01.92 1.64-.84zM15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
 search:'M18.4 10.5a7.9 7.9 0 1 1-15.8 0 7.9 7.9 0 1 1 15.8 0ZM16.2 16.2l5.2 5.2',
 more:'M4 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M11 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0M18 12a1 1 0 1 0 2 0 1 1 0 1 0-2 0',
 undo:'M8 4 2.5 9.5 8 15M3 9.5h11a7 7 0 0 1 7 7v2',
 close:'M5 5l14 14M19 5 5 19',next:'m9 5 7 7-7 7',down:'m6 9 6 6 6-6',back:'m15 5-7 7 7 7',
 plus:'M12 4v16M4 12h16',arrow:'M3 12h18m-7-7 7 7-7 7',check:'m4 12 5 5L20 6',
 save:'M6 3.5Q6 2 7.5 2h9Q18 2 18 3.5V22l-6-4.8L6 22z',
 pen:'M4.1 15 17 2.2l4.8 4.7L8.9 19.6 2 22Zm10-10 4.8 4.6M3.6 15.6l4.8 4.1',
 time:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 6v6l4 2.4',
 pause:'M9 5v14M15 5v14',play:'M7 4v16l13-8Z',
 trash:'M3 6h18M9 6V3h6v3M5 6l1.5 15h11L19 6m-9 4v7m4-7v7',
 reset:'M3 4v6h6M3 10a9 9 0 1 1 1 7',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 list:'M8 5h13M8 12h13M8 19h13M3 5h.8M3 12h.8M3 19h.8',
 phone:'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 19h4',
 info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M12 11v6M12 7v.6',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.6 1.6M17.4 17.4 19 19M5 19l1.6-1.6M17.4 6.6 19 5',
 calendar:'M3 5h18v16H3ZM7 3v4m10-4v4M3 10h18M8 14h2m4 0h2m-8 3h2',
 expand:'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5',
 eye:'M2 12q10-16 20 0-10 16-20 0ZM15.2 12a3.2 3.2 0 1 1-6.4 0 3.2 3.2 0 1 1 6.4 0',
 range:'M8 3H4v18h4M16 3h4v18h-4M8 12h8',
}
