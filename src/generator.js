// 3008 map gen (2.75)
// generate(seed) gives you the full 51x51 map, generate(seed, 20, 20) for other sizes, add false at the end for no pillars
// plots start at 1, so x 3 z 19 is at 100, 900 in studs
//
// the game makes a new Random.new(seed) for basically every step, and always goes through x first then z
//
// pillars are a weighted pick, then a 1 in 6 roll for the kiosk being broken. snowy ones burn 12 rolls before that (snow piles). king has no kiosk
// cafeterias and shelves go down first, then every other plot rolls its room
// living rooms have a 1 in 13 gamecube, game areas always have one
// seals are 3 in 4 bunk bed rooms, bears are 1 in 13 tv bedrooms, and they share the same rolls
// play plots get 4 random toys plus toy hubert
// signs: roll above 44/51. then it starts over and does height, turn and ad for each one
// ceiling grids: math.noise(1 + 12514 * roll, x / 7, z / 7) below -0.25. this one took forever
// arrows: 1 to 360 for each normal plot, they sit on the far corner of it
(function (root) {
const PILLARS = [['snowy', 800], ['default', 1000], ['outlet', 1000], ['construction', 500], ['cracked', 200], ['house', 40], ['king', 1]];
const ADS = [[16737750000,50],[16737750234,50],[16737749301,50],[16737749433,50],[16737749539,50],[16737749696,50],[16737749863,50],[16737750116,10],[16737750286,5],[16737768789,1]];
// name, highest roll. under 83/6245 is a cafeteria or shelf
const ROOMS = [
  ["dining room",0.06132906324960048],
  ["couches",0.09335468374599759],
  ["fancy couches",0.11737389911829543],
  ["outdoors",0.14059247397818334],
  ["bathroom",0.18062449959867974],
  ["bedroom office",0.21265012009507686],
  ["shelves",0.2366693354673747],
  ["kitchen",0.2606885508396726],
  ["master bedroom",0.2959167333857094],
  ["greenhouse",0.3039231385098087],
  ["bed display",0.3359487590062058],
  ["bed display lamps",0.35196156925440436],
  ["living room",0.4160128102471986],
  ["medkits",0.4288230584457574],
  ["snack shop",0.44323458766913615],
  ["cozy area",0.4632506004793843],
  ["tv showcase",0.48326661328963255],
  ["play plot",0.49527622097578144],
  ["mini shelves",0.5080864691743403],
  ["tv bedroom",0.5281024819845885],
  ["backyard",0.5441152922327871],
  ["bar",0.5601281024809857],
  ["billiards display",0.5761409127291842],
  ["bunk bed showcase",0.5921537229773828],
  ["checkered kitchen",0.6081665332255813],
  ["child bedroom",0.6241793434737798],
  ["desk and chair unit",0.6401921537219784],
  ["family room",0.6562049639701769],
  ["game area",0.6565252201751409],
  ["green and blue couches",0.6725380304233395],
  ["green and purple room",0.688550840671538],
  ["information booth",0.6933546837459976],
  ["library",0.7157726180934756],
  ["living and dining room",0.7357886309037238],
  ["mannequin showcase",0.7389911929533635],
  ["mini classic kitchen",0.7485988791022826],
  ["mini shelf unit",0.755004003201562],
  ["modern living room",0.7710168134497606],
  ["modern mini kitchen",0.7838270616483195],
  ["office space",0.7950360288220585],
  ["outdoor fire",0.8046437149709776],
  ["outdoor gazebo",0.8190552441943563],
  ["patio",0.8302642113680953],
  ["rugs",0.8382706164921946],
  ["shelves and storage",0.8542834267403931],
  ["showroom",0.8718975180134115],
  ["tv bedroom",0.8927141713360697],
  ["warm living space",0.9087269815842682],
  ["teen room",0.9247397918324668],
  ["holiday dinner",0.9391513210558455],
  ["warm living area",0.9535628502792242],
  ["tv leisure",0.9695756605274227],
  ["study living room",0.9855884707756213],
  ["queen bedroom",0.999999999999]
];
const CAFETERIA = [[0,0],[0,1],[0,2],[1,1],[1,2]], CAFETERIA_MAX = 48 / 6245, BIG_MAX = 83 / 6245;
const onPillarSpot = (x, z) => x % 8 === 2 && z % 8 === 2;

// Random.new(seed). NextNumber uses 2 of these, the second one is the big half
function halves(seed, n) {
  const M = (1n << 64n) - 1n, out = new Array(n); let st = 0n;
  const next = () => { const a = st; st = (a * 6364136223846793005n + 105n) & M;
    const v = Number((((a >> 18n) ^ a) >> 27n) & 0xffffffffn), r = Number(a >> 59n);
    return ((v >>> r) | (v << (-r & 31))) >>> 0; };
  next(); st = (st + BigInt.asIntN(32, BigInt(seed))) & M; next();
  for (let i = 0; i < n; i++) out[i] = next() / 2 ** 32;
  return out;
}
function pick(list, roll) { // 1 + (total - 1) * roll, then go down the list
  let w = 1 + (list.reduce((a, e) => a + e[1], 0) - 1) * roll, i = 0;
  while (w > list[i][1]) w -= list[i++][1];
  return list[i][0];
}

function makeRooms(seed, X, Z, isPillar) {
  const d = halves(seed, 4 * X * Z + 200), covered = {}, removed = {}, rooms = [], walk = [];
  let j = 0, li = 0;
  const key = (x, z) => x + ',' + z;
  for (let x = 1; x <= X; x++) for (let z = 1; z <= Z; z++) {
    if (isPillar(x, z) || covered[key(x, z)]) continue;
    const v = d[1 + 2 * j++];
    if (v >= BIG_MAX) { walk.push([x, z]); continue; }
    let plots;
    if (v < CAFETERIA_MAX) {
      plots = CAFETERIA.map(([a, b]) => [x + a, z + b]);
      if (plots.some(([a, b]) => a > X || b > Z || covered[key(a, b)] || isPillar(a, b))) { walk.push([x, z]); continue; }
      rooms.push({ type: 'cafeteria', x, z, plots });
    } else {
      const length = 4 + Math.floor(d[li] * 10); let n = 0;
      while (n < length && x + n <= X && !covered[key(x + n, z)]) n++;
      const at = li; li += Math.max(1, 2 * n - 3);
      if (n < 2) { walk.push([x, z]); continue; } // no space for a shelf, gets a normal room
      plots = [];
      for (let i = 0; i < n; i++) { plots.push([x + i, z]); if (isPillar(x + i, z)) removed[key(x + i, z)] = true; } // a shelf deletes the pillar
      const pieces = plots.map((_, i) => i === 0 ? 'start' : i === n - 1 ? 'end' : d[at + 2 * i] > 0.9 ? 'empty' : 'full');
      rooms.push({ type: 'industrial shelf', x, z, plots, pieces });
    }
    for (const [a, b] of plots) covered[key(a, b)] = true;
  }
  let k = 2 * j + 1;
  for (const [x, z] of walk) {
    let v; do { v = d[k]; k += 2; } while (v < BIG_MAX);
    rooms.push({ type: ROOMS.find(r => v <= r[1])[0], x, z, plots: [[x, z]] });
  }
  return { rooms, removed };
}
function addGamecubes(seed, rooms) {
  const d = halves(seed, 2 * rooms.length); let k = 0;
  for (const r of rooms) {
    if (r.type === 'game area') r.gamecube = true; // uses no roll
    if (r.type === 'living room' && (r.gamecube = d[k++] < 1 / 13)) r.gamecubeTurn = (d[k++] * 360 + 75) % 360 - 180; // degrees
  }
}
const TOYS = ['Adavid210', 'JeffTheHolyMeme', 'Laughability', 'Krynex', 'Leo112t', 'MoralDistortion', 'PlagueDoctor_Dash', 'miiiiiilllk', 'Rubinaito', 'SComics', 'iIovemyfarts', 'yeuc_c', 'TheNoobShack6', 'Seula', 'darkreaper1331', 'dragonplatinum', 'Nullxiety', 'tony1boss16', 'uglyburger0', 'Fishcracks', 'yeast0', 'Go5i', 'CookieJane', 'builderman', 'Employee', 'TurboRBLX', 'ShiftSpammer_666', 'TerranAstrovian', 'Nicant02', 'I_thykingXx', 'PoopMan', 'Stalkalek', 'Noob'];
const CRATES = [[16.88, 6.5], [36.88, 11.2], [28.08, 11.2], [27.88, 6.5], [16.28, 11.2], [35.88, 6.5], [24.88, 11.2], [23.38, 6.5], [33.88, 11.2], [10.88, 6.5]]; // where they sit in the showroom
const PALLETS = { start: 5, full: 9, empty: 0, end: 4, 'mini shelf unit': 4, construction: 3, house: 4 };
function addItems(seed, rooms, pillars) {
  const plots = []; // shelves count once per piece
  for (const r of rooms) r.plots.forEach(([x, z], i) => plots.push({ x, z, r, kind: r.pieces ? r.pieces[i] : r.type }));
  for (const p of pillars) plots.push({ x: p.x, z: p.z, r: p, kind: p.type });
  plots.sort((a, b) => a.x - b.x || a.z - b.z);
  const d = halves(seed, 60 * plots.length); let plush = 0, toy = 0, crate = 0, pallet = 0;
  for (const { x, z, r, kind } of plots) {
    if (kind === 'bunk bed showcase') r.seal = d[plush++] > 1 / 4;
    if (kind === 'tv bedroom') r.bear = d[plush++] < 1 / 13;
    if (kind === 'play plot') r.toys = [0, 1, 2, 3].map(() => {
      const name = TOYS[Math.floor(d[toy++] * 33)];
      if (name === 'Employee') toy += 6; // skin color eats 6 more
      return name;
    });
    if (kind === 'showroom') r.crates = CRATES.map(([cx, cz]) => {
      const c = { studsX: (x - 1) * 50 + cx - 0.2 + 0.4 * d[crate + 3], studsZ: (z - 1) * 50 + cz - 0.3 + 0.6 * d[crate + 5], turn: -9 + 18 * d[crate + 1] };
      crate += 6; return c;
    });
    if (PALLETS[kind]) {
      const colours = Array.from({ length: PALLETS[kind] }, () => { const v = d[pallet++]; return v < 0.6 ? '#eab892' : v < 0.8 ? '#b89389' : '#eaa995'; });
      if (kind !== 'house') (r.pallets = r.pallets || []).push(...colours); // house uses 4 rolls too, never checked the colors
    }
  }
}
function makePillars(seed, X, Z, removed) {
  const spots = [], out = [];
  for (let x = 2; x <= X; x += 8) for (let z = 2; z <= Z; z += 8) spots.push([x, z]);
  const d = halves(seed, 15 * spots.length); let k = 2 * spots.length;
  spots.forEach(([x, z], n) => {
    const type = pick(PILLARS, d[1 + 2 * n]);
    if (removed[x + ',' + z]) return; // shelf ate it, no roll
    if (type === 'snowy') k += 12;
    out.push({ type, x, z, broken: type !== 'king' && d[k++] < 1 / 6 });
  });
  return out;
}
function makeSigns(seed, X, Z) {
  const d = halves(seed, 6 * X * Z + 6), out = [];
  for (let x = 1, i = 0; x <= X; x++) for (let z = 1; z <= Z; z++, i++) {
    if (d[1 + 2 * i] <= 44 / 51) continue;
    const s = n => d[1 + 2 * (out.length * 3 + n)];
    out.push({ x, z, y: 62 + 30 * s(0), rotation: (s(1) * 360 + 270) % 360 - 180, advert: pick(ADS, s(2)) });
  }
  return out;
}
const P = [151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180,151];
const G = [[1,1,0],[-1,1,0],[1,-1,0],[-1,-1,0],[1,0,1],[-1,0,1],[1,0,-1],[-1,0,-1],[0,1,1],[0,-1,1],[0,1,-1],[0,-1,-1],[1,1,0],[0,-1,1],[-1,1,0],[0,-1,-1]];
const F = Math.fround; // roblox noise is 32 bit, matters right at the cutoff
const fade = t => F(F(F(t * t) * t) * F(F(t * F(F(t * 6) - 15)) + 10));
const lerp = (t, a, b) => F(a + F(t * F(b - a)));
const grad = (h, x, y, z) => { const g = G[h & 15]; return F(F(F(g[0] * x) + F(g[1] * y)) + F(g[2] * z)); };
function noise(x, y, z) {
  x = F(x); y = F(y); z = F(z);
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), xi = X & 255, yi = Y & 255, zi = Z & 255;
  x = F(x - X); y = F(y - Y); z = F(z - Z);
  const u = fade(x), v = fade(y), w = fade(z), x1 = F(x - 1), y1 = F(y - 1), z1 = F(z - 1);
  const a = (P[xi] + yi) & 255, aa = (P[a] + zi) & 255, ab = (P[a + 1] + zi) & 255;
  const b = (P[xi + 1] + yi) & 255, ba = (P[b] + zi) & 255, bb = (P[b + 1] + zi) & 255;
  return lerp(w,
    lerp(v, lerp(u, grad(P[aa], x, y, z), grad(P[ba], x1, y, z)), lerp(u, grad(P[ab], x, y1, z), grad(P[bb], x1, y1, z))),
    lerp(v, lerp(u, grad(P[aa + 1], x, y, z1), grad(P[ba + 1], x1, y, z1)), lerp(u, grad(P[ab + 1], x, y1, z1), grad(P[bb + 1], x1, y1, z1))));
}
function makeGrids(seed, X, Z, removed, isPillar) {
  const d = halves(seed, 2 * X * Z), out = [];
  for (let x = 1, i = 0; x <= X; x++) for (let z = 1; z <= Z; z++, i += 2) {
    if (isPillar(x, z) && !removed[x + ',' + z]) continue;
    if (noise(1 + 12514 * (d[i + 1] + d[i] / 2 ** 32), x / 7, z / 7) < -0.25) out.push({ x, z });
  }
  return out;
}
function makeArrows(seed, X, Z, rooms) {
  const d = halves(seed, X * Z), ordinary = {}, out = [];
  for (const r of rooms) if (r.plots.length === 1) ordinary[r.x + ',' + r.z] = true;
  for (let x = 1; x < X; x++) for (let z = 1; z < Z; z++) {
    if (!ordinary[x + ',' + z]) continue;
    const turn = 1 + Math.floor(d[out.length] * 360);
    out.push({ x, z, studsX: x * 50 + 49.5, studsZ: z * 50 + 49.5, rotation: turn > 180 ? turn - 360 : turn });
  }
  return out;
}
function generate(seed, X = 51, Z = 51, withPillars = true) {
  const isPillar = withPillars ? onPillarSpot : () => false;
  const { rooms, removed } = makeRooms(seed, X, Z, isPillar);
  addGamecubes(seed, rooms);
  const pillars = withPillars ? makePillars(seed, X, Z, removed) : [];
  addItems(seed, rooms, pillars);
  return { pillars, rooms, signs: makeSigns(seed, X, Z), grids: makeGrids(seed, X, Z, removed, isPillar), arrows: makeArrows(seed, X, Z, rooms) };
}
root.Map3008 = { generate, noise, ROOMS: ROOMS.map(r => r[0]), TOYS };
if (typeof module !== 'undefined') module.exports = root.Map3008;
})(typeof window !== 'undefined' ? window : globalThis);
