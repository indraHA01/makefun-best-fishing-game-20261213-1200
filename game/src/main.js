// LANTERN TIDE — the night-market fishing game.
// You fish from a lantern-strung pier in a little archipelago harbour while the
// evening market wakes up behind you. One day runs from golden dusk through
// lantern-lit night to the last ferry bell. Cast far, read the nibbles, strike
// on the bite, then land the fish by working the line: reel when it rests,
// ease off when it runs, never let the tension sing too high. Every catch is
// weighed, logged and priced; sell the basket at the market stall and spend
// the coins on a better rod, stronger line, brighter lantern and luckier lure
// before the next cast. Rare fish only rise after dark, under the lanterns.
// Everything is drawn in code and every sound is synthesized with WebAudio:
// no images, no fonts, no network. Keyboard and mouse both play the whole game.

const W = 1280, H = 720;
const WATER_Y = 452;            // the waterline across the harbour
const PIER_X = 118;             // where the fisher stands
const DAY_SECONDS = 240;        // one full evening, dusk to last bell
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
canvas.width = W; canvas.height = H;

// ---------- tiny deterministic random, so ?seed= and the shots are stable ----------
function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const params = new URLSearchParams(location.search);
const seed = Number.parseInt(params.get('seed') ?? '', 10);
const rng = mulberry(Number.isInteger(seed) ? seed : (Date.now() % 2147483647));
const rand = (lo, hi) => lo + rng() * (hi - lo);
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;

// ---------- the fish of the harbour ----------
// rarity 0 common .. 4 legendary. `dark` = how late in the evening it rises
// (0 = dusk, 1 = deep night). strength drives the fight, value is coins/kg.
const SPECIES = [
  { name: 'Glass Sardine',    rarity: 0, dark: 0.0, strength: 0.25, kg: [0.1, 0.4],  value: 14,  body: '#9fd8e8', fin: '#5aa7c4', stripe: '#e8fbff' },
  { name: 'Market Mackerel',  rarity: 0, dark: 0.0, strength: 0.4,  kg: [0.3, 0.9],  value: 20,  body: '#6fb7a5', fin: '#3d7d6c', stripe: '#173f36' },
  { name: 'Pier Perch',       rarity: 0, dark: 0.1, strength: 0.45, kg: [0.4, 1.2],  value: 24,  body: '#e8b25a', fin: '#b97e2e', stripe: '#7a4d14' },
  { name: 'Coral Snapper',    rarity: 1, dark: 0.15, strength: 0.6, kg: [0.8, 2.4],  value: 38,  body: '#f2785c', fin: '#c44a32', stripe: '#ffd9c9' },
  { name: 'Lantern Squid',    rarity: 1, dark: 0.45, strength: 0.55, kg: [0.5, 1.6], value: 46,  body: '#c9a7eb', fin: '#8f6fc9', stripe: '#ffe9a8', squid: true },
  { name: 'Brass Trevally',   rarity: 1, dark: 0.2, strength: 0.75, kg: [1.2, 3.4],  value: 44,  body: '#d9c26a', fin: '#a68d35', stripe: '#5e4d12' },
  { name: 'Moonfin Bream',    rarity: 2, dark: 0.55, strength: 0.8,  kg: [1.0, 3.0],  value: 72,  body: '#aebfff', fin: '#6d84e8', stripe: '#f4f7ff' },
  { name: 'Ember Koi',        rarity: 2, dark: 0.35, strength: 0.7,  kg: [0.9, 2.6],  value: 84,  body: '#ff9d5c', fin: '#e85d3d', stripe: '#fff3e0' },
  { name: 'Velvet Ray',       rarity: 2, dark: 0.6, strength: 0.95, kg: [2.0, 5.5],  value: 66,  body: '#7d6bb5', fin: '#54448a', stripe: '#d9ccff', ray: true },
  { name: 'Starlight Eel',    rarity: 3, dark: 0.75, strength: 1.05, kg: [1.4, 4.2],  value: 120, body: '#3d5a99', fin: '#24365e', stripe: '#ffe98a', eel: true },
  { name: 'Golden Arowana',   rarity: 3, dark: 0.5, strength: 1.15, kg: [1.8, 4.8],  value: 150, body: '#f2c94c', fin: '#c9962a', stripe: '#fff6d8' },
  { name: 'The Lantern Leviathan', rarity: 4, dark: 0.9, strength: 1.45, kg: [6.0, 11.0], value: 260, body: '#2e8f86', fin: '#1c5c56', stripe: '#ffd166' },
];
const RARITY = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary'];
const RARITY_COLOR = ['#cfd8dc', '#8fe3b0', '#7cc7ff', '#d9a7ff', '#ffd166'];

// ---------- market upgrades ----------
const UPGRADES = [
  { id: 'rod',     name: 'Bamboo Rod',      icon: 'rod',     max: 4, base: 60,  blurb: 'Cast farther, reel faster' },
  { id: 'line',    name: 'Silk Line',       icon: 'line',    max: 4, base: 55,  blurb: 'Tension forgives more' },
  { id: 'lantern', name: 'Paper Lantern',   icon: 'lantern', max: 4, base: 50,  blurb: 'Rare fish rise to the light' },
  { id: 'lure',    name: 'Firefly Lure',    icon: 'lure',    max: 4, base: 65,  blurb: 'Bites come sooner, strike window wider' },
];

// ---------- game state ----------
const S = {
  screen: 'title',          // title | play | shop | dayend
  phase: 'ready',           // ready | charging | flying | waiting | bite | fighting | caught | snapped
  t: 0, dayT: 0,            // clocks; dayT 0..1 across the evening
  coins: 40, basket: [], log: [], caught: 0, sold: 0, bestKg: 0,
  gear: { rod: 0, line: 0, lantern: 0, lure: 0 },
  aim: 0.62, power: 0, chargeDir: 1,
  bobber: null, fish: null, tension: 0, distance: 0, stamina: 1,
  biteIn: 0, biteWindow: 0, nibble: 0, message: '', messageT: 0,
  lastCatch: null, combo: 0, perfect: false, shopSel: 0, shake: 0,
  particles: [], ripples: [], gulls: [], stars: [], boats: [],
  muted: false, day: 1, totalEarned: 0,
};
for (let i = 0; i < 130; i++) S.stars.push({ x: rng() * W, y: rng() * 330, r: rand(0.6, 1.9), tw: rand(0, 6.28) });
for (let i = 0; i < 5; i++) S.gulls.push({ x: rng() * W, y: rand(70, 190), v: rand(14, 30), ph: rand(0, 6.28) });
S.boats = [
  { x: 880, s: 1.0, ph: 0.4, hull: '#7a4a3a', sail: '#f3e2c2' },
  { x: 1120, s: 0.72, ph: 2.1, hull: '#3f5a6b', sail: '#f7d9b0' },
  { x: 640, s: 0.55, ph: 4.0, hull: '#5c4a72', sail: '#e8d8ff' },
];
function say(msg) { S.message = msg; S.messageT = 3.2; statusEl.textContent = msg; }
function basketValue() { return S.basket.reduce((a, f) => a + f.price, 0); }

// ---------- synthesized sound: waves, plucks, splashes, market chimes ----------
let AC = null, master = null;
function audio() {
  if (AC || S.muted) return AC;
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.5; master.connect(AC.destination);
    // gentle harbour wash: filtered noise, breathing slowly
    const len = AC.sampleRate * 2, buf = AC.createBuffer(1, len, AC.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const src = AC.createBufferSource(); src.buffer = buf; src.loop = true;
    const filt = AC.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 420;
    const g = AC.createGain(); g.gain.value = 0.05;
    const lfo = AC.createOscillator(); lfo.frequency.value = 0.09;
    const lfoG = AC.createGain(); lfoG.gain.value = 0.025;
    lfo.connect(lfoG); lfoG.connect(g.gain);
    src.connect(filt); filt.connect(g); g.connect(master); src.start(); lfo.start();
  } catch { AC = null; }
  return AC;
}
function tone(freq, dur, type = 'sine', vol = 0.18, slideTo = null, delay = 0) {
  if (!audio()) return;
  const t0 = AC.currentTime + delay;
  const o = AC.createOscillator(), g = AC.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(master); o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, freq, vol) {
  if (!audio()) return;
  const len = Math.floor(AC.sampleRate * dur), buf = AC.createBuffer(1, len, AC.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = AC.createBufferSource(); src.buffer = buf;
  const f = AC.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = AC.createGain(); g.gain.value = vol;
  src.connect(f); f.connect(g); g.connect(master); src.start();
}
const sfx = {
  cast() { noiseBurst(0.35, 900, 0.10); tone(520, 0.3, 'sine', 0.05, 980); },
  splash() { noiseBurst(0.28, 700, 0.22); tone(300, 0.18, 'sine', 0.08, 140); },
  nibble() { tone(880, 0.07, 'triangle', 0.08); },
  bite() { tone(1320, 0.12, 'square', 0.10); tone(1760, 0.16, 'square', 0.08, null, 0.09); },
  reel() { tone(rand(1500, 1900), 0.03, 'square', 0.03); },
  strain() { tone(190, 0.14, 'sawtooth', 0.05, 150); },
  snap() { noiseBurst(0.12, 2600, 0.25); tone(900, 0.25, 'sawtooth', 0.08, 220); },
  catch(rarity) { [523, 659, 784, 1047].slice(0, 2 + rarity).forEach((f, i) => tone(f, 0.34, 'triangle', 0.16, null, i * 0.09)); },
  coin() { tone(1568, 0.1, 'square', 0.07); tone(2093, 0.22, 'square', 0.07, null, 0.07); },
  buy() { tone(784, 0.12, 'triangle', 0.14); tone(1175, 0.2, 'triangle', 0.14, null, 0.08); },
  bell() { tone(659, 1.4, 'sine', 0.16); tone(988, 1.1, 'sine', 0.07, null, 0.02); },
};

// ---------- input: mouse and keyboard play the whole game ----------
const keys = new Set();
let mouse = { x: 800, y: 300, down: false };
addEventListener('keydown', (e) => {
  if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys.add(e.code); audio();
  press(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse.x = (e.clientX - r.left) * W / r.width;
  mouse.y = (e.clientY - r.top) * H / r.height;
});
canvas.addEventListener('pointerdown', (e) => { audio(); mouse.down = true; press('Mouse'); });
addEventListener('pointerup', () => { if (mouse.down) { mouse.down = false; release(); } });
const held = () => mouse.down || keys.has('Space');

// ---------- the fishing itself ----------
function rodTip() {
  const bend = S.phase === 'fighting' ? S.tension * 46 : S.phase === 'charging' ? S.power * 26 : 6;
  return { x: PIER_X + 128 - bend * 0.35, y: 268 + bend };
}
function pickSpecies(castDist) {
  // Farther casts and later hours draw rarer fish; the lantern pulls them in.
  const far = clamp((castDist - 260) / 620, 0, 1);
  const pool = SPECIES.map((sp) => {
    const late = 1 - Math.abs(S.dayT - sp.dark) * 1.15;
    let w = Math.pow(0.42, sp.rarity) * Math.max(0.06, late);
    w *= 0.45 + far * (0.35 + sp.rarity * 0.55);
    w *= 1 + S.gear.lantern * 0.16 * sp.rarity;
    return { sp, w };
  });
  let total = pool.reduce((a, p) => a + p.w, 0), roll = rng() * total;
  for (const p of pool) { roll -= p.w; if (roll <= 0) return p.sp; }
  return SPECIES[0];
}
function startCharge() {
  if (S.phase !== 'ready') return;
  S.phase = 'charging'; S.power = 0; S.chargeDir = 1;
}
function doCast() {
  const reach = 300 + S.gear.rod * 55;
  const dist = 190 + S.power * reach + S.aim * 160;
  S.phase = 'flying';
  S.bobber = { x: rodTip().x, y: rodTip().y, vx: dist * 0.92, vy: -(330 + S.aim * 190), tx: PIER_X + dist };
  sfx.cast();
}
function landBobber() {
  S.phase = 'waiting';
  S.bobber.y = WATER_Y + 4; S.bobber.vx = 0; S.bobber.vy = 0;
  S.biteIn = rand(2.2, 6.5) / (1 + S.gear.lure * 0.22);
  S.nibble = 0;
  splash(S.bobber.x, WATER_Y, 16);
  sfx.splash();
  say('The firefly lure settles. Watch the bobber…');
}
function startBite() {
  S.phase = 'bite';
  S.biteWindow = 0.85 + S.gear.lure * 0.14;
  S.perfect = false;
  splash(S.bobber.x, WATER_Y, 10);
  sfx.bite();
  say('BITE! Strike now — click or press SPACE!');
}
function strike() {
  // Striking in the first slice of the window is a perfect hook: combo up,
  // and the fish starts the fight already tired.
  const total = 0.85 + S.gear.lure * 0.14;
  S.perfect = S.biteWindow > total * 0.72;
  S.combo = S.perfect ? S.combo + 1 : 0;
  const sp = pickSpecies(S.bobber.x - PIER_X);
  const kg = rand(sp.kg[0], sp.kg[1]) * (S.perfect ? 1.12 : 1);
  S.fish = { sp, kg, x: S.bobber.x, y: WATER_Y + 56, run: 0, runT: rand(0.6, 1.4), dir: -1, flash: 0 };
  S.phase = 'fighting';
  S.distance = S.bobber.x - PIER_X;
  S.tension = 0.32; S.stamina = S.perfect ? 0.78 : 1;
  splash(S.bobber.x, WATER_Y, 22);
  say(S.perfect ? 'PERFECT HOOK! Something is on the line…' : 'Hooked! Reel gently — ease off when it runs!');
}
function landFish() {
  const f = S.fish;
  const price = Math.round(f.kg * f.sp.value * (1 + S.combo * 0.08));
  const entry = { name: f.sp.name, rarity: f.sp.rarity, kg: f.kg, price, sp: f.sp, when: clockLabel() };
  S.basket.push(entry); S.log.unshift(entry); S.caught += 1;
  S.bestKg = Math.max(S.bestKg, f.kg);
  S.lastCatch = entry; S.phase = 'caught'; S.caughtT = 0;
  splash(PIER_X + 150, WATER_Y, 30);
  sfx.catch(f.sp.rarity);
  say(`Caught a ${f.sp.name} — ${f.kg.toFixed(1)} kg, worth ${price} coins!`);
}
function snapLine() {
  S.phase = 'snapped'; S.combo = 0; S.shake = 0.5;
  sfx.snap();
  say('The line sang too high and snapped! The fish keeps the lure…');
}
function resetCast() {
  S.phase = 'ready'; S.bobber = null; S.fish = null; S.tension = 0; S.power = 0;
}
function splash(x, y, n) {
  S.ripples.push({ x, y: y + 3, r: 4, a: 0.8 });
  for (let i = 0; i < n; i++) {
    S.particles.push({ x: x + rand(-6, 6), y, vx: rand(-70, 70), vy: rand(-190, -40), g: 520, life: rand(0.35, 0.8), r: rand(1.4, 3.4), c: '#cfeeff' });
  }
}
function sparks(x, y, n, color) {
  for (let i = 0; i < n; i++) {
    S.particles.push({ x, y, vx: rand(-120, 120), vy: rand(-160, 20), g: 300, life: rand(0.4, 1.0), r: rand(1.2, 3), c: color });
  }
}
function clockLabel() {
  const mins = 17 * 60 + 40 + S.dayT * 260;   // 17:40 dusk -> 22:00 last bell
  const h = Math.floor(mins / 60), m = Math.floor(mins % 60);
  return `${h}:${String(m).padStart(2, '0')}`;
}

function press(code) {
  if (code === 'KeyM') { S.muted = !S.muted; if (S.muted && AC) AC.suspend(); else if (AC) AC.resume(); return; }
  if (S.screen === 'title') {
    if (code === 'Space' || code === 'Enter' || code === 'Mouse') { S.screen = 'play'; say('Hold to charge your cast, release to throw. Aim with ↑ ↓ or the mouse.'); }
    return;
  }
  if (S.screen === 'dayend') {
    if (code === 'Space' || code === 'Enter' || code === 'Mouse') nextDay();
    return;
  }
  if (code === 'KeyB' || code === 'Tab') { S.screen = S.screen === 'shop' ? 'play' : 'shop'; if (S.screen === 'shop') sfx.coin(); return; }
  if (S.screen === 'shop') {
    if (code === 'ArrowUp' || code === 'KeyW') S.shopSel = (S.shopSel + UPGRADES.length) % (UPGRADES.length + 1);
    if (code === 'ArrowDown' || code === 'KeyS') S.shopSel = (S.shopSel + 1) % (UPGRADES.length + 1);
    if (code === 'Enter' || code === 'Space') buySelected();
    if (code === 'Mouse') shopClick();
    if (code === 'Escape') S.screen = 'play';
    return;
  }
  // play screen
  if (code === 'Space' || code === 'Mouse') {
    if (S.phase === 'ready') startCharge();
    else if (S.phase === 'bite') strike();
    else if (S.phase === 'waiting') { say('Too eager — you pulled the lure away.'); resetCast(); }
    else if (S.phase === 'caught' || S.phase === 'snapped') resetCast();
  }
  if (code === 'KeyL') S.screen = 'shop';       // the log lives at the stall
}
function release() {
  if (S.screen === 'play' && S.phase === 'charging') doCast();
}
addEventListener('keyup', (e) => { if (e.code === 'Space') release(); });

function upgradeCost(u) { return Math.round(u.base * Math.pow(1.75, S.gear[u.id])); }
function buySelected() {
  if (S.shopSel === 0) { sellBasket(); return; }
  const u = UPGRADES[S.shopSel - 1];
  if (S.gear[u.id] >= u.max) { say(`${u.name} is already the finest in the market.`); return; }
  const cost = upgradeCost(u);
  if (S.coins < cost) { say(`Not enough coins — the ${u.name} costs ${cost}. Sell your basket first!`); return; }
  S.coins -= cost; S.gear[u.id] += 1; sfx.buy();
  sparks(640, 300, 26, '#ffd166');
  say(`${u.name} upgraded to level ${S.gear[u.id] + 1}. The stallkeeper bows.`);
}
function sellBasket() {
  if (!S.basket.length) { say('Your basket is empty — catch something first!'); return; }
  const v = basketValue();
  S.coins += v; S.sold += S.basket.length; S.totalEarned += v; S.basket = [];
  sfx.coin(); sparks(640, 260, 34, '#ffe98a');
  say(`Sold the day's basket for ${v} coins. The market applauds.`);
}
function shopClick() {
  // Rows are laid out in drawShop; hit-test the same geometry.
  for (let i = 0; i <= UPGRADES.length; i++) {
    const y = 236 + i * 74;
    if (mouse.x > 330 && mouse.x < 950 && mouse.y > y && mouse.y < y + 62) {
      S.shopSel = i; buySelected(); return;
    }
  }
}
function endDay() {
  S.screen = 'dayend'; sfx.bell();
  say('The last ferry bell rings over the harbour.');
}
function nextDay() {
  S.day += 1; S.dayT = 0; S.screen = 'play'; resetCast();
  say(`Day ${S.day}. Dusk again — the lanterns are being lit.`);
}

function update(dt) {
  S.t += dt;
  if (S.messageT > 0) S.messageT -= dt;
  if (S.shake > 0) S.shake -= dt;
  for (const g of S.gulls) { g.x += g.v * dt; if (g.x > W + 40) { g.x = -40; g.y = rand(70, 190); } }
  for (const p of S.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += p.g * dt; p.life -= dt; }
  S.particles = S.particles.filter((p) => p.life > 0);
  for (const r of S.ripples) { r.r += 46 * dt; r.a -= dt * 0.55; }
  S.ripples = S.ripples.filter((r) => r.a > 0);
  if (S.screen !== 'play') return;

  S.dayT += dt / DAY_SECONDS;
  if (S.dayT >= 1) { S.dayT = 1; endDay(); return; }

  // aiming: arrows or mouse height
  if (keys.has('ArrowUp') || keys.has('KeyW')) S.aim = clamp(S.aim + dt * 0.9, 0.1, 1);
  if (keys.has('ArrowDown') || keys.has('KeyS')) S.aim = clamp(S.aim - dt * 0.9, 0.1, 1);
  if (S.phase === 'ready' && mouse.x > 300) S.aim = clamp(1 - (mouse.y - 120) / 420, 0.1, 1);

  if (S.phase === 'charging') {
    S.power += S.chargeDir * dt * 1.15;
    if (S.power >= 1) { S.power = 1; S.chargeDir = -1; }
    if (S.power <= 0) { S.power = 0; S.chargeDir = 1; }
  } else if (S.phase === 'flying' && S.bobber) {
    const b = S.bobber;
    b.vy += 640 * dt; b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.y >= WATER_Y + 4 && b.vy > 0) landBobber();
  } else if (S.phase === 'waiting' && S.bobber) {
    S.bobber.y = WATER_Y + 4 + Math.sin(S.t * 2.4) * 2.5;
    S.biteIn -= dt;
    // teasing nibbles before the real bite
    if (S.biteIn < 1.6 && rng() < dt * 1.4) {
      S.nibble = 0.35; S.ripples.push({ x: S.bobber.x, y: WATER_Y + 6, r: 3, a: 0.6 }); sfx.nibble();
    }
    if (S.nibble > 0) S.nibble -= dt;
    if (S.biteIn <= 0) startBite();
  } else if (S.phase === 'bite') {
    S.biteWindow -= dt;
    if (S.bobber) S.bobber.y = WATER_Y + 10 + Math.sin(S.t * 26) * 3;
    if (S.biteWindow <= 0) { say('It spat the lure and vanished into the lantern-light.'); S.combo = 0; resetCast(); }
  } else if (S.phase === 'fighting' && S.fish) {
    const f = S.fish, reeling = held();
    // the fish alternates resting and running; runs spike the tension
    f.runT -= dt;
    if (f.runT <= 0) {
      f.run = f.run > 0 ? 0 : rand(0.7, 1.6);
      f.runT = f.run > 0 ? f.run : rand(0.8, 1.8) / (0.6 + f.sp.strength);
      if (f.run > 0) splash(f.x, WATER_Y, 8);
    }
    const running = f.run > 0;
    if (running) f.run -= dt;
    const forgive = 1 - S.gear.line * 0.11;
    if (reeling) {
      const pull = (running ? 0.34 : 0.13) * f.sp.strength * forgive;
      S.tension = clamp(S.tension + pull * dt * 2.2, 0, 1.15);
      S.distance -= (running ? 14 : 88 + S.gear.rod * 16) * dt;
      S.stamina -= dt * (running ? 0.012 : 0.045);
      if (rng() < dt * 9) sfx.reel();
      if (S.tension > 0.82 && rng() < dt * 5) sfx.strain();
    } else {
      S.tension = clamp(S.tension - 0.55 * dt, 0.08, 1.15);
      S.distance += (running ? 62 * f.sp.strength : 7) * dt;
      S.stamina -= dt * 0.008;
    }
    S.distance = clamp(S.distance, 0, 980);
    f.x = PIER_X + S.distance;
    f.y = WATER_Y + 44 + Math.sin(S.t * (running ? 7 : 3)) * 12;
    if (rng() < dt * (running ? 6 : 1.2)) splash(f.x, WATER_Y, 4);
    if (S.tension >= 1) snapLine();
    else if (S.distance <= 46) landFish();
    else if (S.distance >= 975) { say('It ran to the deep channel and shook free.'); S.combo = 0; resetCast(); }
  } else if (S.phase === 'caught') {
    S.caughtT = (S.caughtT || 0) + dt;
    if (rng() < dt * 3) sparks(PIER_X + 150, WATER_Y - 90, 3, RARITY_COLOR[S.lastCatch.rarity]);
  }
}

// ---------- painting the harbour ----------
// Sky keyframes across the evening: apricot dusk -> violet -> lantern night.
const SKY = [
  { t: 0.0, top: '#3a4a8f', mid: '#c96f4a', low: '#ffb26b', sea: '#2e6b7a', seaDeep: '#173f52', sun: 1 },
  { t: 0.35, top: '#2b2f63', mid: '#8a4a72', low: '#f28c5a', sea: '#26586e', seaDeep: '#122f45', sun: 0.45 },
  { t: 0.7, top: '#141a3d', mid: '#3d2f63', low: '#8a4a72', sea: '#1b4258', seaDeep: '#0c2438', sun: 0 },
  { t: 1.0, top: '#0a0f2b', mid: '#1d2450', low: '#3d2f63', sea: '#14344c', seaDeep: '#081a2c', sun: 0 },
];
function hexRgb(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
function mix(a, b, t) {
  const A = hexRgb(a), B = hexRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
function palette() {
  let i = 0;
  while (i < SKY.length - 2 && S.dayT > SKY[i + 1].t) i++;
  const a = SKY[i], b = SKY[i + 1], t = clamp((S.dayT - a.t) / (b.t - a.t), 0, 1);
  return { top: mix(a.top, b.top, t), mid: mix(a.mid, b.mid, t), low: mix(a.low, b.low, t), sea: mix(a.sea, b.sea, t), seaDeep: mix(a.seaDeep, b.seaDeep, t), sun: lerp(a.sun, b.sun, t) };
}
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function text(str, x, y, size, color, align = 'left', weight = 700) {
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align; ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}
function lantern(x, y, s, hue, glow) {
  const flick = 0.85 + Math.sin(S.t * 7 + x * 0.13) * 0.15;
  if (glow > 0) {
    const g = ctx.createRadialGradient(x, y, 2, x, y, 54 * s);
    g.addColorStop(0, `rgba(255,190,90,${0.5 * glow * flick})`);
    g.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 54 * s, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = hue;
  ctx.beginPath(); ctx.ellipse(x, y, 11 * s, 14 * s, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(90,40,20,0.55)'; ctx.lineWidth = 1;
  for (const k of [-0.55, 0, 0.55]) {
    ctx.beginPath(); ctx.ellipse(x, y, Math.abs(k) * 11 * s + 1, 14 * s, 0, 0, 6.29); ctx.stroke();
  }
  ctx.fillStyle = '#5a3a1e';
  ctx.fillRect(x - 5 * s, y - 16 * s, 10 * s, 3.4 * s);
  ctx.fillRect(x - 5 * s, y + 13 * s, 10 * s, 3.4 * s);
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x, y + 16 * s); ctx.lineTo(x, y + 24 * s); ctx.stroke();
}
function drawFishShape(x, y, len, sp, flip, wiggle) {
  ctx.save(); ctx.translate(x, y); ctx.scale(flip ? -1 : 1, 1); ctx.rotate(wiggle);
  const hgt = len * (sp.ray ? 0.16 : sp.eel ? 0.2 : 0.42);
  // tail
  ctx.fillStyle = sp.fin;
  ctx.beginPath();
  ctx.moveTo(-len * 0.42, 0);
  ctx.lineTo(-len * 0.68, -hgt * (sp.eel ? 0.5 : 0.95));
  ctx.lineTo(-len * 0.6, 0);
  ctx.lineTo(-len * 0.68, hgt * (sp.eel ? 0.5 : 0.95));
  ctx.closePath(); ctx.fill();
  // body
  const g = ctx.createLinearGradient(0, -hgt, 0, hgt);
  g.addColorStop(0, sp.body); g.addColorStop(1, sp.fin);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(-len * 0.48, 0);
  ctx.quadraticCurveTo(-len * 0.1, -hgt, len * 0.34, -hgt * 0.55);
  ctx.quadraticCurveTo(len * 0.52, 0, len * 0.34, hgt * 0.55);
  ctx.quadraticCurveTo(-len * 0.1, hgt, -len * 0.48, 0);
  ctx.fill();
  // stripes / spots
  ctx.strokeStyle = sp.stripe; ctx.globalAlpha = 0.75; ctx.lineWidth = Math.max(2, len * 0.045);
  for (let i = 0; i < 3; i++) {
    const sx = -len * 0.22 + i * len * 0.2;
    ctx.beginPath(); ctx.moveTo(sx, -hgt * 0.72); ctx.quadraticCurveTo(sx + len * 0.05, 0, sx, hgt * 0.72); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // dorsal + pectoral fins
  ctx.fillStyle = sp.fin;
  ctx.beginPath(); ctx.moveTo(-len * 0.12, -hgt * 0.82); ctx.lineTo(len * 0.08, -hgt * 1.35); ctx.lineTo(len * 0.2, -hgt * 0.7); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(len * 0.05, hgt * 0.3); ctx.lineTo(-len * 0.12, hgt * 0.95); ctx.lineTo(len * 0.22, hgt * 0.55); ctx.closePath(); ctx.fill();
  if (sp.squid) { // trailing tentacles
    ctx.strokeStyle = sp.fin; ctx.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(-len * 0.45, i * 4);
      ctx.quadraticCurveTo(-len * 0.75, i * 9 + Math.sin(S.t * 6 + i) * 5, -len * 0.95, i * 12); ctx.stroke();
    }
  }
  // eye + gill
  ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(len * 0.32, -hgt * 0.22, len * 0.075, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#14202e'; ctx.beginPath(); ctx.arc(len * 0.345, -hgt * 0.22, len * 0.042, 0, 6.29); ctx.fill();
  ctx.strokeStyle = 'rgba(20,32,46,0.4)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(len * 0.18, 0, hgt * 0.62, -1.1, 1.1); ctx.stroke();
  ctx.restore();
}
function drawScene() {
  const pal = palette(), night = clamp((S.dayT - 0.3) / 0.5, 0, 1);
  // sky
  const sky = ctx.createLinearGradient(0, 0, 0, WATER_Y);
  sky.addColorStop(0, pal.top); sky.addColorStop(0.62, pal.mid); sky.addColorStop(1, pal.low);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, WATER_Y + 2);
  // stars fade in
  if (night > 0.05) {
    for (const st of S.stars) {
      ctx.globalAlpha = night * (0.45 + 0.55 * Math.abs(Math.sin(S.t * 1.4 + st.tw)));
      ctx.fillStyle = '#fff7dd'; ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, 6.29); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // sun sinking / moon rising
  if (pal.sun > 0.02) {
    const sx = 1010, sy = WATER_Y - 30 - pal.sun * 150;
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, 130);
    g.addColorStop(0, 'rgba(255,205,120,0.95)'); g.addColorStop(0.28, 'rgba(255,160,80,0.55)'); g.addColorStop(1, 'rgba(255,140,70,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(sx, sy, 130, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffd9a0'; ctx.beginPath(); ctx.arc(sx, sy, 34, 0, 6.29); ctx.fill();
  }
  if (night > 0.1) {
    const mx = 1090, my = 96;
    ctx.globalAlpha = night;
    const g = ctx.createRadialGradient(mx, my, 4, mx, my, 80);
    g.addColorStop(0, 'rgba(240,244,255,0.8)'); g.addColorStop(1, 'rgba(240,244,255,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(mx, my, 80, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f4f1de'; ctx.beginPath(); ctx.arc(mx, my, 27, 0, 6.29); ctx.fill();
    ctx.fillStyle = pal.top; ctx.beginPath(); ctx.arc(mx + 13, my - 7, 23, 0, 6.29); ctx.fill();
    ctx.globalAlpha = 1;
  }
  // far islands + lighthouse
  ctx.fillStyle = mix('#4a3a63', '#141a36', night);
  ctx.beginPath();
  ctx.moveTo(0, WATER_Y); ctx.lineTo(0, 408); ctx.quadraticCurveTo(240, 356, 470, 404);
  ctx.quadraticCurveTo(700, 438, 900, 402); ctx.quadraticCurveTo(1120, 366, W, 410); ctx.lineTo(W, WATER_Y);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = mix('#5d4878', '#1a2145', night);
  ctx.beginPath(); ctx.moveTo(430, WATER_Y); ctx.quadraticCurveTo(640, 384, 850, WATER_Y); ctx.closePath(); ctx.fill();
  // lighthouse beam
  const lx = 1186, ly = 348;
  ctx.fillStyle = '#e8e0d0'; ctx.fillRect(lx - 9, ly, 18, 74);
  ctx.fillStyle = '#c44a32'; ctx.fillRect(lx - 9, ly + 18, 18, 13); ctx.fillRect(lx - 9, ly + 46, 18, 13);
  ctx.fillStyle = '#2b2f45'; ctx.beginPath(); ctx.moveTo(lx - 13, ly); ctx.lineTo(lx, ly - 20); ctx.lineTo(lx + 13, ly); ctx.closePath(); ctx.fill();
  if (night > 0.15) {
    const ang = Math.sin(S.t * 0.35) * 0.5 + 2.75;
    const bg = ctx.createLinearGradient(lx, ly - 6, lx + Math.cos(ang) * 420, ly - 6 + Math.sin(ang) * 420);
    bg.addColorStop(0, `rgba(255,240,190,${0.34 * night})`); bg.addColorStop(1, 'rgba(255,240,190,0)');
    ctx.fillStyle = bg;
    ctx.beginPath(); ctx.moveTo(lx, ly - 6);
    ctx.lineTo(lx + Math.cos(ang - 0.07) * 430, ly - 6 + Math.sin(ang - 0.07) * 430);
    ctx.lineTo(lx + Math.cos(ang + 0.07) * 430, ly - 6 + Math.sin(ang + 0.07) * 430);
    ctx.closePath(); ctx.fill();
    lantern(lx, ly - 6, 0.55, '#ffe9a8', night);
  }
  // gulls
  ctx.strokeStyle = `rgba(20,26,48,${0.75 - night * 0.4})`; ctx.lineWidth = 2.4;
  for (const g of S.gulls) {
    const flap = Math.sin(S.t * 6 + g.ph) * 6;
    ctx.beginPath();
    ctx.moveTo(g.x - 13, g.y + flap); ctx.quadraticCurveTo(g.x - 4, g.y - 4, g.x, g.y);
    ctx.quadraticCurveTo(g.x + 4, g.y - 4, g.x + 13, g.y + flap); ctx.stroke();
  }
  // sea
  const sea = ctx.createLinearGradient(0, WATER_Y, 0, H);
  sea.addColorStop(0, pal.sea); sea.addColorStop(1, pal.seaDeep);
  ctx.fillStyle = sea; ctx.fillRect(0, WATER_Y, W, H - WATER_Y);
  // sun/moon glitter path
  const glitterX = pal.sun > 0.25 ? 1010 : 1090;
  for (let i = 0; i < 46; i++) {
    const yy = WATER_Y + 8 + i * 5.6;
    const spread = 26 + i * 2.6;
    const xx = glitterX + Math.sin(i * 12.9898 + Math.floor(S.t * 2.2) * 0.7) * spread;
    ctx.globalAlpha = 0.16 + 0.3 * Math.abs(Math.sin(i * 3.7 + S.t * 2));
    ctx.fillStyle = pal.sun > 0.25 ? '#ffcf8a' : '#dfe9ff';
    ctx.fillRect(xx - (10 + i * 0.5), yy, 20 + i, 2.2);
  }
  ctx.globalAlpha = 1;
  // wavelets
  ctx.strokeStyle = 'rgba(210,240,255,0.20)'; ctx.lineWidth = 1.6;
  for (let row = 0; row < 7; row++) {
    const yy = WATER_Y + 26 + row * 34;
    ctx.beginPath();
    for (let x = 0; x <= W; x += 32) {
      const y2 = yy + Math.sin(x * 0.02 + S.t * (1.1 + row * 0.14) + row * 2) * 3;
      x === 0 ? ctx.moveTo(x, y2) : ctx.lineTo(x, y2);
    }
    ctx.stroke();
  }
  // boats with lanterns
  for (const b of S.boats) {
    const by = WATER_Y - 6 + Math.sin(S.t * 1.3 + b.ph) * 3;
    ctx.save(); ctx.translate(b.x, by); ctx.scale(b.s, b.s);
    ctx.fillStyle = b.hull;
    ctx.beginPath(); ctx.moveTo(-52, 0); ctx.lineTo(52, 0); ctx.lineTo(36, 20); ctx.lineTo(-36, 20); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -78); ctx.stroke();
    ctx.fillStyle = b.sail; ctx.globalAlpha = 0.92;
    ctx.beginPath(); ctx.moveTo(3, -76); ctx.quadraticCurveTo(38, -40, 3, -6); ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    lantern(-34, -26, 0.8, '#ffb26b', 0.25 + night * 0.75);
    lantern(40, -18, 0.65, '#ff8a7a', 0.25 + night * 0.75);
    ctx.restore();
    // reflection streak
    ctx.globalAlpha = 0.25 + night * 0.4; ctx.fillStyle = '#ffb26b';
    for (let i = 0; i < 6; i++) ctx.fillRect(b.x - 30 + Math.sin(S.t * 3 + i * 2.4 + b.ph) * 7, WATER_Y + 18 + i * 9, 60 - i * 7, 2.4);
    ctx.globalAlpha = 1;
  }
  // ripples + particles
  for (const r of S.ripples) {
    ctx.globalAlpha = Math.max(0, r.a); ctx.strokeStyle = '#cfeeff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(r.x, r.y, r.r, r.r * 0.32, 0, 0, 6.29); ctx.stroke();
  }
  ctx.globalAlpha = 1;
  for (const p of S.particles) {
    ctx.globalAlpha = clamp(p.life * 1.6, 0, 1); ctx.fillStyle = p.c;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawPierAndFisher() {
  const night = clamp((S.dayT - 0.3) / 0.5, 0, 1);
  // market stalls behind the pier
  const stalls = [
    { x: 6, c: '#c44a32', sign: 'FISH' }, { x: 96, c: '#2e8f86', sign: 'TEA' }, { x: 186, c: '#8a4a72', sign: 'NETS' },
  ];
  for (const st of stalls) {
    ctx.fillStyle = '#3d2c33'; ctx.fillRect(st.x, 392, 84, 62);
    ctx.fillStyle = st.c;
    ctx.beginPath(); ctx.moveTo(st.x - 6, 394); ctx.lineTo(st.x + 42, 362); ctx.lineTo(st.x + 90, 394); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let i = 0; i < 4; i++) ctx.fillRect(st.x + 6 + i * 21, 380 - Math.abs(i - 1.5) * 4, 10, 15);
    ctx.fillStyle = '#ffe9c9'; rr(st.x + 14, 402, 56, 20, 4); ctx.fill();
    text(st.sign, st.x + 42, 417, 13, '#5a3a1e', 'center');
    lantern(st.x + 10, 436, 0.6, '#ffd166', 0.3 + night * 0.7);
    lantern(st.x + 74, 436, 0.6, '#ff9d8a', 0.3 + night * 0.7);
  }
  // pier deck + posts
  ctx.fillStyle = '#6b4a33'; ctx.fillRect(0, 452, 330, 16);
  ctx.fillStyle = '#7d583c';
  for (let x = 4; x < 330; x += 34) ctx.fillRect(x, 452, 28, 5);
  ctx.fillStyle = '#4e3524';
  for (const px of [26, 120, 214, 304]) ctx.fillRect(px, 466, 13, 86);
  ctx.strokeStyle = 'rgba(255,200,130,0.35)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 452); ctx.lineTo(330, 452); ctx.stroke();
  // lantern string over the pier
  ctx.strokeStyle = 'rgba(30,24,40,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 300); ctx.quadraticCurveTo(170, 352, 336, 306); ctx.stroke();
  const hues = ['#ffb26b', '#ff8a7a', '#ffd166', '#9fe8c9', '#ffb26b', '#ff8a7a', '#ffd166'];
  for (let i = 0; i < 7; i++) {
    const t = (i + 0.5) / 7;
    const x = lerp(0, 336, t), y = (1 - t) * (1 - t) * 300 + 2 * (1 - t) * t * 352 + t * t * 306;
    ctx.strokeStyle = 'rgba(30,24,40,0.8)';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y + 12); ctx.stroke();
    lantern(x, y + 27, 0.85, hues[i], 0.35 + night * 0.85);
    // reflection
    ctx.globalAlpha = 0.16 + night * 0.3; ctx.fillStyle = hues[i];
    for (let k = 0; k < 5; k++) ctx.fillRect(x - 9 + Math.sin(S.t * 2.6 + k * 2 + i) * 4, WATER_Y + 16 + k * 11, 18 - k * 2, 2.4);
    ctx.globalAlpha = 1;
  }
  // basket of caught fish on the pier
  ctx.fillStyle = '#8a6238';
  ctx.beginPath(); ctx.moveTo(238, 452); ctx.lineTo(250, 418); ctx.lineTo(306, 418); ctx.lineTo(318, 452); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5e4020'; ctx.lineWidth = 2;
  for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(244 + i * 4, 430 + i * 8); ctx.lineTo(312 - i * 4, 430 + i * 8); ctx.stroke(); }
  S.basket.slice(-3).forEach((f, i) => drawFishShape(262 + i * 17, 414 - i * 3, 44, f.sp, i % 2 === 0, Math.sin(S.t * 5 + i * 2) * 0.14));
  text(`${S.basket.length}`, 278, 446, 17, '#fff3d6', 'center');
  // the fisher: straw hat, indigo coat, rod bending with the fight
  const fx = PIER_X, fy = 452, bob = Math.sin(S.t * 2) * 1.6;
  const lean = S.phase === 'fighting' ? -S.tension * 0.16 : S.phase === 'charging' ? -S.power * 0.12 : 0.03;
  ctx.save(); ctx.translate(fx, fy); ctx.rotate(lean);
  ctx.strokeStyle = '#2e3a5c'; ctx.lineWidth = 11; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(-13, -4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, -52); ctx.lineTo(15, -4); ctx.stroke();
  ctx.fillStyle = '#33507e'; rr(-15, -112 + bob, 31, 64, 12); ctx.fill();
  ctx.fillStyle = '#f2c94c'; ctx.fillRect(-15, -66 + bob, 31, 7);   // sash
  ctx.fillStyle = '#e8b58a'; ctx.beginPath(); ctx.arc(3, -126 + bob, 14, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#d9a94f';
  ctx.beginPath(); ctx.ellipse(3, -136 + bob, 30, 8, -0.08, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3, -141 + bob, 16, 9, 0, Math.PI, 6.29); ctx.fill();
  ctx.strokeStyle = '#33507e'; ctx.lineWidth = 9;
  ctx.beginPath(); ctx.moveTo(10, -102 + bob); ctx.lineTo(38, -88 + bob); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -96 + bob); ctx.lineTo(30, -74 + bob); ctx.stroke();
  ctx.restore();
  // rod
  const tip = rodTip();
  ctx.strokeStyle = '#8a6238'; ctx.lineWidth = 4.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(fx + 26, fy - 80 + bob);
  ctx.quadraticCurveTo(fx + 84, fy - 168, tip.x, tip.y); ctx.stroke();
  ctx.strokeStyle = '#c9962a'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(fx + 26, fy - 80 + bob);
  ctx.quadraticCurveTo(fx + 84, fy - 168, tip.x, tip.y); ctx.stroke();
  // reel
  ctx.fillStyle = '#c9a227'; ctx.beginPath(); ctx.arc(fx + 40, fy - 72 + bob, 7, 0, 6.29); ctx.fill();
  return tip;
}
function drawLineAndFish(tip) {
  const b = S.bobber;
  if (S.phase === 'ready' || S.phase === 'charging') {
    // aim arc preview
    if (S.phase === 'charging') {
      ctx.strokeStyle = 'rgba(255,240,200,0.55)'; ctx.setLineDash([5, 7]); ctx.lineWidth = 2.4;
      ctx.beginPath();
      const reach = 300 + S.gear.rod * 55;
      const dist = 190 + S.power * reach + S.aim * 160;
      for (let i = 0; i <= 22; i++) {
        const t = i / 22;
        const x = lerp(tip.x, PIER_X + dist, t);
        const y = lerp(tip.y, WATER_Y, t) - Math.sin(t * Math.PI) * (120 + S.aim * 130);
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke(); ctx.setLineDash([]);
      // power bar
      ctx.fillStyle = 'rgba(10,16,38,0.72)'; rr(PIER_X - 8, 196, 190, 20, 9); ctx.fill();
      const pg = ctx.createLinearGradient(PIER_X, 0, PIER_X + 180, 0);
      pg.addColorStop(0, '#8fe3b0'); pg.addColorStop(0.65, '#ffd166'); pg.addColorStop(1, '#ff8a7a');
      ctx.fillStyle = pg; rr(PIER_X - 3, 200, 180 * S.power, 12, 6); ctx.fill();
      text('CAST POWER', PIER_X + 87, 190, 13, '#fff3d6', 'center');
    }
    // lure dangling from the tip, glowing like a firefly
    const sway = Math.sin(S.t * 2.2) * 7;
    ctx.strokeStyle = 'rgba(240,248,255,0.85)'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(tip.x, tip.y); ctx.lineTo(tip.x + sway, tip.y + 52); ctx.stroke();
    const g = ctx.createRadialGradient(tip.x + sway, tip.y + 58, 1, tip.x + sway, tip.y + 58, 22);
    g.addColorStop(0, 'rgba(255,233,138,0.95)'); g.addColorStop(1, 'rgba(255,233,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(tip.x + sway, tip.y + 58, 22, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(tip.x + sway, tip.y + 58, 4.5, 0, 6.29); ctx.fill();
    return;
  }
  if (!b && S.phase !== 'fighting' && S.phase !== 'caught') return;
  const target = S.phase === 'fighting' && S.fish ? { x: S.fish.x - (86 + S.fish.kg * 17) * 0.42, y: WATER_Y + 14 }
    : S.phase === 'caught' ? { x: PIER_X + 150, y: WATER_Y - 96 }
    : { x: b.x, y: b.y };
  // the line: taut and trembling in a fight, slack and curved at rest
  const taut = S.phase === 'fighting' ? S.tension : 0.12;
  ctx.strokeStyle = taut > 0.8 ? '#ffb3a0' : 'rgba(240,248,255,0.9)';
  ctx.lineWidth = taut > 0.8 ? 2.4 : 1.7;
  ctx.beginPath(); ctx.moveTo(tip.x, tip.y);
  const midX = (tip.x + target.x) / 2, midY = (tip.y + target.y) / 2 + (1 - taut) * 60 + Math.sin(S.t * 30) * taut * 2.2;
  ctx.quadraticCurveTo(midX, midY, target.x, target.y);
  ctx.stroke();
  if (S.phase === 'waiting' || S.phase === 'bite' || S.phase === 'flying') {
    // bobber + firefly lure glow under the surface
    const dip = S.phase === 'bite' ? 7 : S.nibble > 0 ? 3.5 : 0;
    ctx.fillStyle = '#e8452c'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 7, Math.PI, 6.29); ctx.fill();
    ctx.fillStyle = '#fff6e8'; ctx.beginPath(); ctx.arc(b.x, b.y + dip, 7, 0, Math.PI); ctx.fill();
    ctx.fillStyle = '#2b2f45'; ctx.fillRect(b.x - 1.2, b.y - 13 + dip, 2.4, 7);
    const g = ctx.createRadialGradient(b.x, WATER_Y + 22, 2, b.x, WATER_Y + 22, 46);
    g.addColorStop(0, 'rgba(255,233,138,0.4)'); g.addColorStop(1, 'rgba(255,233,138,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(b.x, WATER_Y + 22, 46, 0, 6.29); ctx.fill();
    // curious silhouettes circling the lure
    for (let i = 0; i < 3; i++) {
      const a = S.t * (0.7 + i * 0.23) + i * 2.1;
      const fx2 = b.x + Math.cos(a) * (52 + i * 22), fy2 = WATER_Y + 44 + Math.sin(a) * 13 + i * 17;
      ctx.globalAlpha = 0.4;
      drawFishShape(fx2, fy2, 56 - i * 8, SPECIES[i + 2], Math.sin(a) > 0, Math.sin(S.t * 6 + i) * 0.12);
      ctx.globalAlpha = 1;
    }
    if (S.phase === 'bite') {
      const pulse = 1 + Math.sin(S.t * 18) * 0.16;
      ctx.save(); ctx.translate(b.x, b.y - 64); ctx.scale(pulse, pulse);
      ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(0, 0, 25, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#b97e2e'; ctx.lineWidth = 3; ctx.stroke();
      text('!', 0, 13, 38, '#7a2d12', 'center', 900);
      ctx.restore();
      // strike window ring
      const total = 0.85 + S.gear.lure * 0.14;
      ctx.strokeStyle = '#8fe3b0'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(b.x, b.y - 64, 33, -Math.PI / 2, -Math.PI / 2 + 6.29 * clamp(S.biteWindow / total, 0, 1)); ctx.stroke();
    }
  }
  if (S.phase === 'fighting' && S.fish) {
    const f = S.fish, len = 86 + f.kg * 17;
    const leap = f.run > 0 ? Math.abs(Math.sin(S.t * 5.2)) * 34 : 0;
    drawFishShape(f.x, WATER_Y + 26 - leap, len, f.sp, true, Math.sin(S.t * 9) * 0.3);
    text(f.sp.name, f.x, WATER_Y - 58 - leap, 19, RARITY_COLOR[f.sp.rarity], 'center');
    // tension meter over the fish
    const tw = 210, tx = clamp(f.x - tw / 2, 340, W - tw - 16), ty = 118;
    ctx.fillStyle = 'rgba(10,16,38,0.78)'; rr(tx - 10, ty - 30, tw + 20, 62, 12); ctx.fill();
    text(f.run > 0 ? 'IT RUNS — EASE OFF!' : 'REEL — HOLD!', tx + tw / 2, ty - 8, 16, f.run > 0 ? '#ffb3a0' : '#8fe3b0', 'center');
    ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(tx, ty, tw, 14, 7); ctx.fill();
    const tg = ctx.createLinearGradient(tx, 0, tx + tw, 0);
    tg.addColorStop(0, '#8fe3b0'); tg.addColorStop(0.62, '#ffd166'); tg.addColorStop(0.85, '#ff8a5c'); tg.addColorStop(1, '#ff4d4d');
    ctx.fillStyle = tg; rr(tx, ty, tw * clamp(S.tension, 0, 1), 14, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillRect(tx + tw * 0.85, ty - 3, 2.4, 20);
    text('LINE TENSION', tx + tw / 2, ty + 30, 11, '#cfd8ff', 'center');
  }
  if (S.phase === 'caught' && S.lastCatch) {
    const c = S.lastCatch, bounce = Math.abs(Math.sin(S.t * 6)) * 12;
    const g = ctx.createRadialGradient(PIER_X + 150, WATER_Y - 96, 4, PIER_X + 150, WATER_Y - 96, 110);
    g.addColorStop(0, 'rgba(255,209,102,0.5)'); g.addColorStop(1, 'rgba(255,209,102,0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(PIER_X + 150, WATER_Y - 96, 110, 0, 6.29); ctx.fill();
    drawFishShape(PIER_X + 150, WATER_Y - 96 - bounce, 128 + c.kg * 16, c.sp, false, Math.sin(S.t * 8) * 0.22);
  }
}
function drawHUD() {
  // top bar: coins, basket, catch count, the evening clock
  ctx.fillStyle = 'rgba(9,13,34,0.72)'; rr(14, 12, 560, 54, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; ctx.lineWidth = 1.6; rr(14, 12, 560, 54, 14); ctx.stroke();
  ctx.fillStyle = '#ffd166'; ctx.beginPath(); ctx.arc(42, 39, 12, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#b97e2e'; text('c', 42, 45, 15, '#7a4d14', 'center', 900);
  text(`${S.coins}`, 62, 47, 24, '#ffe9a8');
  text(`Basket ${S.basket.length} fish · ${basketValue()}c`, 150, 47, 19, '#eaf2ff');
  text(`Caught ${S.caught}`, 392, 47, 19, '#8fe3b0');
  // clock + day arc
  ctx.fillStyle = 'rgba(9,13,34,0.72)'; rr(W - 330, 12, 316, 54, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.4)'; rr(W - 330, 12, 316, 54, 14); ctx.stroke();
  text(`Day ${S.day} · ${clockLabel()}`, W - 314, 47, 21, '#ffe9a8');
  const bx = W - 168, bw = 138;
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; rr(bx, 32, bw, 12, 6); ctx.fill();
  const dg = ctx.createLinearGradient(bx, 0, bx + bw, 0);
  dg.addColorStop(0, '#ffb26b'); dg.addColorStop(0.55, '#c96f9a'); dg.addColorStop(1, '#5a6fd6');
  ctx.fillStyle = dg; rr(bx, 32, bw * S.dayT, 12, 6); ctx.fill();
  lantern(bx + bw * S.dayT, 38, 0.42, '#ffd166', 0.7);
  if (S.combo > 1) text(`Perfect-hook combo ×${S.combo}`, 20, 92, 18, '#ffd166');
  // message ribbon
  if (S.messageT > 0 && S.message && S.screen === 'play') {
    ctx.globalAlpha = clamp(S.messageT, 0, 1);
    const w = Math.min(860, 34 + S.message.length * 9.4);
    ctx.fillStyle = 'rgba(9,13,34,0.82)'; rr(W / 2 - w / 2, H - 64, w, 42, 13); ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.45)'; rr(W / 2 - w / 2, H - 64, w, 42, 13); ctx.stroke();
    text(S.message, W / 2, H - 37, 19, '#fff3d6', 'center');
    ctx.globalAlpha = 1;
  }
  // controls hint
  text('Hold+release: cast · click/SPACE on !: strike · hold: reel · B: market & log · M: mute', W / 2, H - 8, 13.5, 'rgba(230,238,255,0.75)', 'center', 400);
  if (S.phase === 'caught' && S.lastCatch) {
    const c = S.lastCatch;
    ctx.fillStyle = 'rgba(9,13,34,0.88)'; rr(430, 150, 420, 150, 18); ctx.fill();
    ctx.strokeStyle = RARITY_COLOR[c.rarity]; ctx.lineWidth = 2.4; rr(430, 150, 420, 150, 18); ctx.stroke();
    text(RARITY[c.rarity].toUpperCase() + ' CATCH!', 640, 188, 17, RARITY_COLOR[c.rarity], 'center');
    text(c.name, 640, 226, 31, '#fff3d6', 'center');
    text(`${c.kg.toFixed(1)} kg · worth ${c.price} coins · catch #${S.caught}`, 640, 258, 19, '#eaf2ff', 'center');
    text('Click or SPACE to cast again — B for the market', 640, 286, 15, '#9fb4d8', 'center', 400);
  }
}
function drawShop() {
  ctx.fillStyle = 'rgba(7,10,28,0.78)'; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = '#1d2148'; rr(300, 64, 680, 600, 22); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.4; rr(300, 64, 680, 600, 22); ctx.stroke();
  lantern(348, 112, 0.9, '#ffb26b', 0.9); lantern(932, 112, 0.9, '#ff8a7a', 0.9);
  text('THE NIGHT MARKET', 640, 118, 34, '#ffe9a8', 'center');
  text(`Coins ${S.coins} · basket ${S.basket.length} fish worth ${basketValue()}c · caught today ${S.caught}`, 640, 148, 18, '#eaf2ff', 'center');
  text('↑↓ choose · ENTER buy · B or ESC back to the pier', 640, 174, 15, '#9fb4d8', 'center', 400);
  const rows = [{ name: `Sell the basket (${S.basket.length} fish)`, blurb: S.basket.length ? `The stallkeeper pays ${basketValue()} coins, no haggling` : 'Empty — go catch something first', price: S.basket.length ? `+${basketValue()}c` : '—', lvl: null },
    ...UPGRADES.map((u) => ({ name: u.name, blurb: u.blurb, price: S.gear[u.id] >= u.max ? 'MAX' : `${upgradeCost(u)}c`, lvl: S.gear[u.id] }))];
  rows.forEach((row, i) => {
    const y = 236 + i * 74, sel = S.shopSel === i;
    ctx.fillStyle = sel ? 'rgba(255,209,102,0.18)' : 'rgba(255,255,255,0.05)';
    rr(330, y, 620, 62, 13); ctx.fill();
    if (sel) { ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; rr(330, y, 620, 62, 13); ctx.stroke(); }
    text(row.name, 356, y + 27, 21, sel ? '#ffe9a8' : '#eaf2ff');
    text(row.blurb, 356, y + 50, 15, '#9fb4d8', 'left', 400);
    if (row.lvl !== null) {
      for (let k = 0; k < 4; k++) {
        ctx.fillStyle = k <= row.lvl ? '#ffd166' : 'rgba(255,255,255,0.18)';
        ctx.beginPath(); ctx.arc(742 + k * 22, y + 32, 7, 0, 6.29); ctx.fill();
      }
    }
    text(row.price, 924, y + 39, 22, row.price === 'MAX' ? '#8fe3b0' : '#ffd166', 'right');
  });
  // the day's log along the bottom of the stall
  const ly = 236 + rows.length * 74 + 16;
  text("TODAY'S LOG", 640, ly, 16, '#ffd166', 'center');
  if (!S.log.length) text('Nothing yet — the lanterns are waiting.', 640, ly + 28, 16, '#9fb4d8', 'center', 400);
  S.log.slice(0, 2).forEach((f, i) => {
    text(`${f.when}  ${f.name}  ·  ${f.kg.toFixed(1)} kg  ·  ${f.price}c`, 640, ly + 28 + i * 24, 16.5, RARITY_COLOR[f.rarity], 'center');
  });
}
function drawTitle() {
  ctx.fillStyle = 'rgba(7,10,28,0.42)'; ctx.fillRect(0, 0, W, H);
  lantern(300, 196, 1.5, '#ffb26b', 1); lantern(980, 196, 1.5, '#ff8a7a', 1);
  lantern(408, 150, 1.0, '#ffd166', 1); lantern(872, 150, 1.0, '#9fe8c9', 1);
  text('LANTERN TIDE', 640, 232, 84, '#ffe9a8', 'center', 900);
  text('the night-market fishing game', 640, 272, 26, '#ffd9c9', 'center', 400);
  ctx.fillStyle = 'rgba(9,13,34,0.82)'; rr(340, 308, 600, 196, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.5)'; rr(340, 308, 600, 196, 18); ctx.stroke();
  const lines = [
    'Hold to charge, release to cast into the lantern-light.',
    'Strike the instant the bobber dives — early is perfect.',
    'Reel while it rests, ease off while it runs, or the line snaps.',
    'Sell your basket at the market, upgrade rod, line,',
    'lantern and lure. Rare fish only rise after dark…',
  ];
  lines.forEach((l, i) => text(l, 640, 348 + i * 30, 19, '#eaf2ff', 'center', 400));
  const pulse = 0.72 + Math.sin(S.t * 3.4) * 0.28;
  ctx.globalAlpha = pulse;
  text('Click or press SPACE to fish the evening', 640, 556, 25, '#8fe3b0', 'center');
  ctx.globalAlpha = 1;
  text('One evening, 17:40 to the last ferry bell · keyboard + mouse · sound on (M to mute)', 640, 592, 15, '#9fb4d8', 'center', 400);
}
function drawDayEnd() {
  ctx.fillStyle = 'rgba(7,10,28,0.72)'; ctx.fillRect(0, 0, W, H);
  lantern(430, 170, 1.3, '#ffb26b', 1); lantern(850, 170, 1.3, '#ff8a7a', 1);
  text('THE LAST FERRY BELL', 640, 216, 46, '#ffe9a8', 'center', 900);
  text(`Day ${S.day} on the pier is done. The market counts your worth:`, 640, 256, 20, '#eaf2ff', 'center', 400);
  ctx.fillStyle = 'rgba(9,13,34,0.88)'; rr(390, 290, 500, 252, 18); ctx.fill();
  ctx.strokeStyle = '#ffd166'; rr(390, 290, 500, 252, 18); ctx.stroke();
  const rows = [
    ['Fish caught', `${S.caught}`],
    ['In the basket', `${S.basket.length} fish · ${basketValue()}c`],
    ['Coins in purse', `${S.coins}c`],
    ['Best fish', S.bestKg ? `${S.bestKg.toFixed(1)} kg` : '—'],
    ['Earned at market', `${S.totalEarned}c`],
  ];
  rows.forEach(([k, v], i) => {
    text(k, 440, 340 + i * 42, 20, '#9fb4d8');
    text(v, 840, 340 + i * 42, 20, '#fff3d6', 'right');
  });
  const grade = S.caught >= 14 ? 'Legend of the Lantern Pier' : S.caught >= 9 ? 'Master of the Night Market' : S.caught >= 5 ? 'A fine evening’s fishing' : 'The fish keep their secrets… tonight';
  text(grade, 640, 586, 24, '#8fe3b0', 'center');
  text('Click or SPACE for the next dusk (gear and coins carry over)', 640, 624, 16, '#9fb4d8', 'center', 400);
}
function draw() {
  ctx.save();
  if (S.shake > 0) ctx.translate(rand(-6, 6) * S.shake, rand(-4, 4) * S.shake);
  drawScene();
  const tip = drawPierAndFisher();
  if (S.screen !== 'title') drawLineAndFish(tip);
  else { S.phase = 'ready'; drawLineAndFish(tip); }
  ctx.restore();
  if (S.screen === 'title') drawTitle();
  else if (S.screen === 'shop') { drawHUD(); drawShop(); }
  else if (S.screen === 'dayend') { drawHUD(); drawDayEnd(); }
  else drawHUD();
}

// ---------- screenshot staging (?shot=title|fight|catch|shop) ----------
// Each scene is the real game state, set up the way a good evening reaches it,
// so the frame is an honest render of the code below.
function stageShot(name) {
  S.screen = 'play'; S.dayT = 0.62; S.coins = 186; S.caught = 7; S.combo = 2;
  S.gear = { rod: 1, line: 1, lantern: 2, lure: 1 };
  const mk = (i, kg, when) => ({ name: SPECIES[i].name, rarity: SPECIES[i].rarity, kg, price: Math.round(kg * SPECIES[i].value), sp: SPECIES[i], when });
  S.basket = [mk(3, 1.8, '19:05'), mk(6, 2.2, '19:41'), mk(4, 1.1, '20:02')];
  S.log = [mk(6, 2.2, '19:41'), mk(3, 1.8, '19:05'), mk(1, 0.7, '18:22'), ...S.basket];
  if (name === 'title') { S.screen = 'title'; S.dayT = 0.3; resetCast(); }
  else if (name === 'fight') {
    S.phase = 'fighting'; S.distance = 560; S.tension = 0.68;
    S.fish = { sp: SPECIES[10], kg: 3.6, x: PIER_X + 560, y: WATER_Y + 30, run: 0.9, runT: 0.9, dir: -1 };
    S.bobber = { x: S.fish.x, y: WATER_Y };
    say('IT RUNS — ease off the reel or the silk line snaps!');
  } else if (name === 'catch') {
    S.lastCatch = mk(10, 3.6, '20:18'); S.phase = 'caught'; S.caught = 8;
    S.basket.push(S.lastCatch); S.log.unshift(S.lastCatch);
    say('Caught a Golden Arowana — 3.6 kg, worth 540 coins!');
    sparks(PIER_X + 150, WATER_Y - 110, 40, '#ffd166');
  } else if (name === 'shop') {
    S.screen = 'shop'; S.shopSel = 3; S.phase = 'ready';
    say('The stallkeeper weighs your basket and smiles.');
  } else { S.screen = 'title'; resetCast(); }
  for (let i = 0; i < 90; i++) update(1 / 60);   // let ripples, gulls and lanterns settle
  if (name === 'fight') { S.phase = 'fighting'; S.tension = 0.68; S.fish.run = 0.9; S.messageT = 3; }
  if (name === 'catch') { S.phase = 'caught'; S.messageT = 3; }
  if (name === 'shop') { S.screen = 'shop'; S.messageT = 3; }
}

const shot = params.get('shot');
if (shot) {
  stageShot(shot);
  let painted = 0;
  const paint = () => {
    draw(); painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  let last = performance.now();
  const frame = (now) => {
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    update(dt); draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
