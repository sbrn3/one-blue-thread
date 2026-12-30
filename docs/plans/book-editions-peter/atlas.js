// Coordinates in the app's 760 × 504 hanging. Shared by the gallery and the plate exporter.
// Each colour row is sky, air, horizon, sun, shadow, deep, middle, clay, gold.
window.letters = [
  {
    id:'1peter', name:'1 Peter', title:'Living stones', dye:'#8a382e', emblem:'peter-fold',
    description:'A path winds through a flock to an open stone doorway above the lake.',
    alt:'A low sun lights a lake and an ochre arch. Sheep gather beside a winding path through a green meadow.',
    seal:'A shepherd’s crook under a stone arch', material:'Red ochre',
    views:[[0,52,420],[450,111,310],[64,165,352],[357,219,403],[0,110,760]],
    frames:['The rising sun','Living stones','Across the water','An open door','The flock'],
    refs:['1:3','2:4–5','3:20','4:9','5:2'],
    lights:['dawn','day','dusk','night','night'],
    dyes:{
      dawn:['#497b8f','#efb187','#ffe0a5','#fb9c58','#202e41','#3f695e','#96ad77','#bb5531','#f8bc60'],
      day:['#267884','#8fc5b5','#fff0ac','#ffb437','#143735','#326754','#939c44','#ac4627','#efaa42'],
      dusk:['#6d4259','#db7053','#ffc062','#ffdb85','#29213b','#57404b','#a46445','#ae392c','#ee873b'],
      night:['#101640','#1d4166','#44918c','#bce2c9','#0b1731','#133e49','#477567','#994637','#ed9852']
    },
    // These are sample placements, never a proposed fixed map of the reader's picks.
    picks:[
      {key:'flowers', verse:'1:24', phrase:'flower', label:'Meadow flowers', center:[140,378], span:148, from:1},
      {key:'stones', verse:'2:5', phrase:'stones', label:'River stones', center:[380,319], span:150, from:2},
      {key:'boat', verse:'3:20', phrase:'ship', label:'Sailing ship', center:[300,230], span:165, from:3}
    ],
    areas:[['Sun',94,59,122,122],['Flock',225,333,204,67],['Doorway',503,137,194,181]],
    gap:[30,321,194,14]
  },
  {
    id:'2peter', name:'2 Peter', title:'The morning star', dye:'#392f69', emblem:'peter-lamp',
    description:'Light from a single lamp meets the morning star across a mountain pass.',
    alt:'A brilliant eight-pointed star above a violet mountain. Clouds curl over a river of reflected light. A clay lamp burns on a ledge.',
    seal:'A clay lamp and morning star', material:'Deep violet',
    views:[[321,223,439],[0,75,394],[0,78,760]],
    frames:['A lamp in the dark','Storm over the pass','New heavens and a new earth'],
    refs:['1:19','2:17','3:13'],
    lights:['dawn','dusk','night'],
    dyes:{
      dawn:['#34366b','#a373a4','#ffd8aa','#fff3cd','#181940','#374679','#8576a2','#eb724e','#ffbc76'],
      day:['#161953','#514690','#ffa982','#fffac0','#100f36','#26276c','#7776b8','#dc6041','#ffba53'],
      dusk:['#231245','#833261','#ff7048','#ffdda0','#180c31','#4a1d55','#a9527e','#cd3c37','#ff9a48'],
      night:['#070e31','#162357','#347d99','#d8f8ff','#050923','#121b4a','#466ca4','#cd573e','#ffae4b']
    },
    picks:[
      {key:'stars', verse:'1:19', phrase:'star', label:'Small stars', center:[140,94], span:176, from:3},
      {key:'village', verse:'2:6', phrase:'cities', label:'Hill town', center:[180,253], span:182, from:2}
    ],
    areas:[['Morning star',404,43,125,135],['Summit',215,102,99,103],['Lamp',509,242,162,127]],
    gap:[40,192,139,13]
  }
];
