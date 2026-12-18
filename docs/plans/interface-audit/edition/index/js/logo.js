// logo — mockup.html main script lines 43-43
const logo=(sz=30)=>svg('0 0 40 40',join(4,i=>group(path('M7 20Q-2 10 7 5Q12 2 17 7L33 23M9 22Q3 15 7 11Q10 7 15 12L27 24'),`transform="rotate(${i*90} 20 20)"`)),'',`width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round"`)
