// Original stamps. The same geometry is used at shelf and opening sizes.
window.emblemSVG = function emblemSVG(theme) {
  const repeat = (n, f) => Array.from({length:n}, (_,i) => f(i)).join('');
  const spray = '<path d="M-3 43Q-25 48-40 18M-14 43Q-24 41-23 33Q-15 35-14 43M-23 39Q-31 38-31 27Q-24 31-23 39M-16 43Q-21 51-30 45Q-23 41-16 43M-30 34Q-41 35-43 28Q-33 27-30 34M-35 27Q-44 21-41 13Q-34 16-35 27" fill="currentColor" stroke-width=".55"/>';
  if (theme==='peter-fold') {
    return `<g stroke-linejoin="round" stroke-linecap="round">
      <path d="M-30 22V-8a30 30 0 0 1 60 0v30h-10V-8a20 20 0 0 0-40 0v30Z" stroke-width="2"/>
      <path d="M-17 22V-8a17 17 0 0 1 34 0v30M-33 23h66m-61 4h56m-49 4h42M-33-8h15m36 0h15M-30 2h10M20 2h10M-30 12h10M20 12h10" stroke-width="1.6"/>
      ${repeat(10,i=>'<path transform="rotate('+(i*20)+' 0 -8)" d="M-30-8H-20" stroke-width="1.4"/>')}
      <path d="M-6-40H6L3-27h-6Z" fill="currentColor"/>
      <path d="M-5 21L-6-5C-7-16 8-17 8-7Q8-1 3 0" stroke-width="3.5"/>
      <path d="M-11 16Q-1 14 10 3M1 12Q5 11 10 12M-12 19Q-4 19 11 15" stroke-width="1.35"/>
      ${spray}<g transform="scale(-1 1)">${spray}</g><path d="M0 38l3 5-3 5-3-5Z" fill="currentColor"/>
      <path d="M0-46v-10M-8-44l-4-9m20 9 4-9M-17-41l-5-6m39 6 5-6" stroke-width="1.6"/>
    </g>`;
  }
  return `<g stroke-linejoin="round" stroke-linecap="round">
    <g transform="translate(5 -27)">
      ${repeat(8,i=>'<path transform="rotate('+(45*i)+')" d="M-2 0L0-'+(i%2?10:17)+' 2 0Z" fill="currentColor"/>')}
      ${repeat(16,i=>'<path transform="rotate('+(22.5*i)+')" d="M0-'+(i%2?12:19)+'v-'+(i%2?3:4)+'"/>')}
      <circle r="6" stroke-width=".8"/>
    </g>
    <path d="M-39 3Q-28 6-16 5Q1-1 23 5C33 8 30 26 12 30L-10 30Q-21 27-24 19Z" stroke-width="2.1"/>
    <path d="M24 6C37-12 48 8 35 17L26 22M27 9C39-4 40 12 29 15M-16 30q13 4 33 0l3 4Q1 37-18 34Z" stroke-width="1.9"/>
    <path d="M-32 7Q-3 16 25 8M-25 14Q2 20 28 13M-20 21Q6 26 25 20M-10 6Q1 1 14 6Q1 10-10 6Z" stroke-width="1.35"/>
    ${repeat(7,i=>'<path transform="translate('+(-18+i*6.3)+' '+(18.5-(i-3)**2*.16)+')" d="M-2 0L0-1.7 2 0 0 1.7Z" fill="currentColor"/>')}
    <path d="M-34 2C-46-7-29-16-32-28C-25-21-21-7-31 1Q-29-10-31-12Q-36-5-34 2Z" fill="currentColor"/>
    <path d="M-38-1l-5-3M-41-10h-6M-39-17l-5-3M-24-20l3-4M-22-14l6-2M-22-7h7M-18 43h11m14 0h11"/>
    <path d="M0 39l3 4-3 4-3-4Z" fill="currentColor"/>
  </g>`;
};
