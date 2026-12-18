// oilLamp — mockup.html main script lines 313-317
function oilLamp(){
 const body=stroke('M-42 -10Q-27 -8 -17 -4C19 -11 25 -4 25 6C26 26 -17 25 -25 10Q-33 -1 -42 -10ZM-17 18h31l4 5h-39ZM25 8Q45 -13 25 -17Q15 -18 15 -7L20 -5Q22 -17 29 -10Q33 -3 24 0Z',1.45,1,paper)
 const flame=stroke('M-39 -11C-51 -22 -38 -25 -42 -38C-27 -23 -32 -21 -39 -11ZM-38 -15q-5 -6 -2 -12',1.5,1,sunInk,sunInk)
 return body+flame+stroke('M-32 -3q33 10 57 2M-24 7q22 9 49 0M-25 3q21 9 49 1',1.2)+join(10,i=>stroke(`M${-20+i*4} 10l4 6`,.86,.85))+join(12,i=>group(stroke('M-40 -44v-8',.94,1,'none',sunInk),`transform="rotate(${i*22-121} -40 -23)"`))
}
