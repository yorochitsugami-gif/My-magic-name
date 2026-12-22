// Bellwater's plan is shared by simulation, drawing, travel and cartography.
// Metres, +x east, +z south. No Three.js or DOM dependency for offline authoring and servers.
const query = new URLSearchParams(globalThis.location?.search ?? '');
export const SANDBOX = query.has('sandbox') && !['boss', 'versus', 'hands', 'royale', 'drill', 'arena'].some(k => query.has(k));
export const VALE = SANDBOX && query.get('map') !== 'meadow';
// The playable valley. Seeded passes that predate the expansion keep OLD_BOUNDS,
// so every existing tree and rock keeps its place and ID.
export const BOUNDS = { x0: -448, x1: 448, z0: -544, z1: 288 };
export const OLD_BOUNDS = { x0: -320, x1: 320, z0: -288, z1: 288 };
export const SITES = Object.fromEntries([
  ['bellbridge', 'Bellbridge', -13, -8, 48],
  ['copper', 'Copper Falls', -202, -156, 38],
  ['academy', 'The Academy', 189, -92, 45],
  ['cider', 'Cider Hill', -209, 50, 42],
  ['saltwind', 'Saltwind', 189, 148, 43],
  ['hushwood', 'Hushwood', -10, -179, 26],
  ['star', 'Star Orchard', 151, -214, 20],
  ['inn', 'Hollow Inn', -17, 86, 18],
].map(([id,name,x,z,r])=>[id,{id,name,x,z,r}]));
export const SOUTH = {
  road: {id:'road',name:'Orchard Road',x:-138,z:123},
  ford: {id:'ford',name:'Inn Crossing',x:-56,z:152},
  coast: {id:'coast',name:'Coast Path',x:37,z:181},
};
// Easy-to-edit centrelines. Mouths extend off shore; streams lie under their crossings.
export const RIVER = [
  [-173,-365],[-170,-297],[-167,-264],[-171,-236],[-190,-213],[-203,-188],[-203,-167],
  [-186,-151],[-165,-140],[-145,-134],[-132,-115],[-124,-86],[-107,-67],[-85,-56],
  [-54,-45],[-24,-36],[-5,-19],[4,-9],[7,6],[5,22],[11,39],[28,55],[53,68],
  [85,77],[115,86],[130,99],[138,120],[146,142],[147,170],[145,196],[136,241]
];
export const BROOK = [
  [-126,61],[-122,71],[-108,84],[-90,95],[-79,106],[-77,122],[-68,139],
  [-56,152],[-50,166],[-51,182],[-59,199],[-58,213],[-44,233],[-36,252],[-35,283],[-40,313]
];
// Clockwise outline from the north-east to west. Land is on the right as one follows this line.
export const COAST = [
  [440,-1],[337,24],[311,38],[291,48],[265,52],[246,59],[233,74],[228,96],[232,111],
  [247,129],[262,143],[272,161],[270,178],[260,195],[249,207],[228,211],[212,202],
  [197,187],[184,179],[164,174],[145,170],[124,173],[105,182],[94,198],[96,220],
  [99,237],[93,255],[78,272],[52,280],[22,274],[-4,265],[-35,258],[-70,256],[-103,261],
  [-136,262],[-171,252],[-199,241],[-219,222],[-231,210],[-248,204],[-273,205],[-315,211],[-410,209]
];
export const ROADS = [
  [[-202,-156],[-200.4,-140.1],[-186,-151],[-173,-161],[-143,-145],[-113,-147],[-68,-156],[-10,-179],[37,-171],[101,-161],[132,-144],[153,-121],[189,-92]],
  [[189,-92],[196,-62],[194,-40],[190,-15],[180,29],[162,59],[176,102],[189,148]],
  [[189,148],[179.5,141],[172.5,143.1],[163,141],[143,133],[122,125],[108,125],[78,143],[58,166],[37,181],[12,181],[-18,173],[-30,156],[-42,147],[-56,152],[-70,157],[-81,149],[-102,148],[-123,139],[-138,123],[-159,105],[-188,86],[-209,50]],
  [[-209,50],[-200,5],[-188,-48],[-190,-96],[-200.4,-140.1],[-202,-156]],
  [[-202,-156],[-200.4,-140.1],[-191,-121],[-167,-93],[-142,-86],[-124,-86],[-92,-86],[-65,-77],[-49,-62],[-54,-45],[-59,-28],[-44,-31],[-28,-25],[-20,-16],[-13,-8],[4,-9],[29,-13],[79,-51],[122,-56],[155,-72],[189,-92]],
  [[-209,50],[-167,22],[-134,13],[-102,9],[-69,7],[-42,1],[-13,-8],[-25,23],[-33,56],[-17,86],[-23,111],[-39,134],[-42,147]],
  [[-13,-8],[-15.75,-3],[-7,15],[6,18],[54,23],[97,30],[132,50],[162,59]],
  [[-10,-179],[14,-141],[23,-118],[11,-75],[-8,-22],[-16.25,-11.9],[-13,-8]],
  [[-10,-179],[42,-225],[98,-221],[151,-214],[170,-169],[189,-92]],
  [[-17,86],[13,99],[49,89],[51.2,85.3],[53,68],[54.8,50.7],[54,23]],
  [[-209,50],[-270,106],[-234,127],[-191,136],[-138,123]],
  [[-70,157],[-63,167],[-51,174],[-18,173]],
  [[-113,-147],[-108,-116],[-92,-86]],
];
// Unit directions lie along bridge decks, not along rivers. Pedestrian fords
// are navigable even after all the bridges have fallen.
export const CROSSINGS = [
  {id:'market',x:4,z:-9,dx:1,dz:-0.1}, {id:'sawmill',x:-124,z:-86,dx:1,dz:0},
  {id:'inn',x:-56,z:152,dx:1,dz:-0.357,brook:true},
  {id:'south',x:53,z:68,dx:0.104,dz:-1}, {id:'harbour',x:143,z:133,dx:1,dz:0.39},
  {id:'copper',x:-186,z:-151,dx:1,dz:-0.76}, {id:'moss',x:-54,z:-45,dx:-0.294,dz:1},
].map(c=>{const n=Math.hypot(c.dx,c.dz);return {...c,dx:c.dx/n,dz:c.dz/n}});
export const FORDS = [
  {x:-8,z:-22}, {x:6,z:18}, {x:-50.5,z:174,brook:true},
];
