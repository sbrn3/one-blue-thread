// wheat — mockup.html main script lines 322-324
function wheat(){
 return stroke('M0 51Q2 31 0 -26M-1 50Q1 30 -1 -22',1.25,1,paper)+join(7,j=>group(stroke('M0 0Q-10 -2 -8 -13Q1 -7 0 0ZM-2 -2l-5 -8 -2 -12',1.25,1,paper),`transform="translate(0 ${16-6*j}) scale(${j%2?1:-1} 1)"`))+stroke('M0 -24q-5 -6 0-17 6 9 0 17V-53',1.25,1,paper)
}
