// sail — mockup.html main script lines 335-339
function sail(){
 return stroke('M-50 0Q-8 7 53 -4L39 11Q8 20 -34 12ZM-43 5Q-6 11 45 1M0 3V-72L21 -65 0 -60M-4 -54Q-18 -20 -41 -4L-4 -1ZM5 -51Q45 -31 44 -9L5 -4Z',1.8,1,paper)+join(11,i=>stroke(`M${8+i*3} ${-45+i*2.8}q5 11 2 ${36-i*3.1}M-7 ${-44+i*3.7}l${-25+i*2.4} ${39-i*3.6}`,.84,.88))+stroke('M-2 -72V2M-35 11l64 -3',1.4)
}


