'use strict';
const $ = id => document.getElementById(id);
const canvas = $('game'), ctx = canvas.getContext('2d');

/* ---------- saved data (this browser only) ---------- */
const KEY = 'meteorite-rise-v5', MAX_RUNS = 10;
let store = {name: 'Pilot', best: 0, flights: 0, closes: 0, skin: 0, muted: false, runs: []};
try { Object.assign(store, JSON.parse(localStorage.getItem(KEY)) || {}); } catch {}
if (!Array.isArray(store.runs)) store.runs = [];
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

/* ---------- pilot card and board ---------- */
const SKINS = [['Classic',0,'#f1edff','#ff4d6d','#7b4dff'], ['Comet',150,'#bff6ff','#1687d9','#55e6ff'],
  ['Ember',400,'#ffb08a','#9c1f3d','#ff4d6d'], ['Gold',800,'#ffe08a','#fff6cf','#d98a00'],
  ['Aurora',1200,'#d6ffe8','#2fd6a0','#55e6ff'], ['Nebula',2000,'#e7d6ff','#ff4dd8','#7b4dff']];
let lastRunAt = 0;

function renderSkins() {
  if (!SKINS[store.skin] || SKINS[store.skin][1] > store.best) store.skin = 0;
  $('skins').replaceChildren(...SKINS.map(([name, need], i) => {
    const b = Object.assign(document.createElement('button'), {className: 'ghost', disabled: store.best < need,
      textContent: store.best < need ? `${name} at ${need}` : name});
    b.setAttribute('aria-pressed', i === store.skin);
    b.onclick = () => { store.skin = i; save(); renderSkins(); b.blur(); };
    return b;
  }));
}
function renderPilot() {
  $('pilotName').textContent = store.name;
  $('pilotBest').textContent = store.best;
  $('pilotFlights').textContent = store.flights;
  $('pilotCloses').textContent = store.closes;
  renderSkins();
  $('board').replaceChildren(...store.runs.map((r, i) => {
    const li = document.createElement('li');
    if (r.t === lastRunAt) li.className = 'me';
    const place = Object.assign(document.createElement('span'), {className: 'place', textContent: i + 1});
    const who = Object.assign(document.createElement('div'), {className: 'who', textContent: r.z});
    who.append(Object.assign(document.createElement('small'), {textContent: new Date(r.t).toLocaleDateString()}));
    li.append(place, who, Object.assign(document.createElement('span'), {className: 'score', textContent: r.s}));
    return li;
  }));
  $('boardNote').textContent = store.runs.length ? '' : 'No flights yet. Your best ten will show up here.';
  $('resetButton').hidden = !store.flights;
}

/* ---------- global top 10 (Netlify Function, see netlify/functions/leaderboard.mjs) ---------- */
const API = '/.netlify/functions/leaderboard';
let globalRows = [];
function renderGlobal(note = '') {
  $('globalBoard').replaceChildren(...globalRows.map((r, i) => {
    const li = document.createElement('li');
    if (r.n.toLowerCase() === store.name.toLowerCase()) li.className = 'me';
    const who = Object.assign(document.createElement('div'), {className: 'who', textContent: r.n});
    who.append(Object.assign(document.createElement('small'), {textContent: r.z}));
    li.append(Object.assign(document.createElement('span'), {className: 'place', textContent: i + 1}), who,
      Object.assign(document.createElement('span'), {className: 'score', textContent: r.s}));
    return li;
  }));
  $('globalNote').textContent = note || (globalRows.length ? '' : 'No scores yet. Be the first!');
}
async function loadGlobal() {
  try { const res = await fetch(API); if (!res.ok) throw 0; globalRows = await res.json(); renderGlobal(); }
  catch { renderGlobal('Global top 10 is offline here. It works once deployed on Netlify.'); }
}
let pendingScore = null;
async function submitScore(points, secs, nearMisses, zoneName) {
  if (points <= 0) return;
  if (store.name === 'Pilot') { pendingScore = [points, secs, nearMisses, zoneName]; renderGlobal('Choose a pilot name to enter the global top 10.'); return; }
  pendingScore = null;
  try {
    const res = await fetch(API, {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({name: store.name, score: points, flight: Math.round(secs), closes: nearMisses, zone: zoneName})});
    const data = await res.json().catch(() => null);
    if (res.ok && Array.isArray(data)) { globalRows = data; renderGlobal(); }
    else renderGlobal(`Score not saved globally: ${data?.error || 'server error ' + res.status}`);
  } catch { renderGlobal('Score not saved globally: could not reach the server.'); }
}

/* ---------- panels ---------- */
function showPanel(which) {
  $('overlay').hidden = !which;
  $('overlay').classList.toggle('sheet', which === 'result');   // result panel never blocks taps on the game
  $('nameForm').hidden = which !== 'name';
  $('resultPanel').hidden = which !== 'result';
}
function askName() {
  $('nameInput').value = store.name === 'Pilot' ? '' : store.name;
  $('nameError').textContent = '';
  showPanel('name');
  $('nameInput').focus();
}
$('nameForm').addEventListener('submit', e => {
  e.preventDefault();
  const name = $('nameInput').value.split(/\s+/).filter(Boolean).join(' ');
  if (!name) { $('nameError').textContent = 'Please enter a name.'; return; }
  store.name = name.slice(0, 16); save(); renderPilot();
  showPanel('result'); $('flyButton').focus();
  if (pendingScore) submitScore(...pendingScore);
});
$('nameCancel').onclick = () => showPanel('result');
$('renameButton').onclick = () => { if (state !== 'flying') askName(); };
$('resetButton').onclick = () => {
  if (state === 'flying' || !confirm('Delete your saved scores, stats and unlocked rockets?')) return;
  store = {name: store.name, best: 0, flights: 0, closes: 0, skin: 0, muted: store.muted, runs: []};
  save(); renderPilot();
  $('resultScore').hidden = true; $('shareButton').hidden = true; $('runStats').textContent = '';
  $('resultTitle').textContent = 'Ready for launch?';
  $('resultText').textContent = 'Saved data deleted. Fresh start!';
  $('goals').replaceChildren(); $('tapHint').textContent = 'Tap anywhere or press Space to launch';
};
$('shareButton').onclick = async () => {
  const text = `I reached ${lastScore} in Meteorite Rise 🚀 Can you beat it?`, url = location.href.split('#')[0];
  try {
    if (navigator.share) await navigator.share({title: 'Meteorite Rise', text, url});
    else { await navigator.clipboard.writeText(`${text} ${url}`); $('shareButton').textContent = 'Copied!'; setTimeout(() => $('shareButton').textContent = 'Share score', 1500); }
  } catch {}
};

/* ---------- game ---------- */
const W = 480, H = 640, BY = 520;          // fixed world, so it is equally hard on every screen
const STEP = 100, GAIN = .25, MAX = 5;     // +0.25x every 100 points, up to 5x
// circles covering the rocket: [x offset, y offset, radius]
const HITBOX = [[0,-28,7], [0,-10,13], [0,10,13], [-16,30,7], [16,30,7]];
const ZONES = [[0,'Lower sky'], [150,'Orbit','#3d7bff'], [350,'Moon run','#c9c9d8'], [650,'Mars pass','#e0603a'],
  [1000,'Deep space','#9a5cff'], [1600,'Nebula','#ff4dd8'], [2400,'Event horizon','#ff8a4c']];
const PICKUPS = ['star', 'magnet', 'star', 'slow', 'star', 'shield'];   // order of orbs
let state = 'idle', x, vx = 0, target = null, parts = [], climbed, bonus, speed, level, flash, rocks, stars, nextRock, nextStar,
    last = 0, crashedAt = -1000, time = 0, scroll = 0, lastScore = 0;
let zone = 0, banner = '', bannerTime = 0, shower = 0, nextShower = 100, beaten = false;
let shield, safe, combo, comboTime, shake, pops, pickups = 0, slow = 0, magnet = 0, beat = 0, closes = 0, flight = 0, paused = false, audio;
const keys = new Set();
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rand = (a, b) => a + Math.random()*(b - a);
const announce = text => { banner = text; bannerTime = 2; beep(300, 600, .4, 'triangle', .1); };
function beep(freq, to, dur, type='square', vol=.06) {
  if (store.muted || !audio) return;
  const o = audio.createOscillator(), g = audio.createGain(), t = audio.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(to, t+dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t+dur);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t+dur);
}
const pop = (text, color) => pops.push({text, color, x, y:BY-55, life:.9});
function setPause(on) { paused = on && state === 'flying'; keys.clear(); }

function reset() {
  x = W/2; vx = 0; target = null; parts = []; climbed = bonus = level = flash = 0; speed = 1;
  zone = bannerTime = shower = 0; nextShower = 100; slow = magnet = beat = closes = flight = 0; beaten = false;
  shield = false; safe = combo = comboTime = shake = 0; pops = []; setPause(false);
  rocks = []; stars = []; nextRock = .6; nextStar = 800;
}
const score = () => Math.floor(climbed / 21) + bonus;

function start() {
  if (state === 'flying' || !$('nameForm').hidden || performance.now() - crashedAt < 350) return;
  reset();
  state = 'flying';
  try { audio = audio || new AudioContext(); audio.resume(); } catch {}
  beep(180, 720, .35, 'sawtooth');
  showPanel(null);
  document.activeElement.blur();
}

// "so close" feedback: show how far the run was from the best score and the next rocket
function renderGoals(final, prevBest, improved, place) {
  const rows = [], gap = store.best - final;
  const unlocked = SKINS.filter(k => k[1] > prevBest && k[1] <= store.best).map(k => k[0]);
  let head;
  if (improved && final > 0) head = prevBest ? `New best! +${final - prevBest} over your old record.` : 'First flight in the books!';
  else if (store.best > 0) {
    head = gap <= Math.max(5, store.best*.1) ? `So close! Only ${gap} short of your best.`
      : `${gap} short of your best${place ? `. #${place} in your top ${MAX}` : ''}.`;
    rows.push(['Your best', `${gap} to go`, final/store.best, final/store.best >= .85]);
  } else head = 'Dodge the meteorites to climb higher.';
  if (unlocked.length) head = `Unlocked ${unlocked.join(' and ')} rocket! ` + head;
  const ni = SKINS.findIndex(k => k[1] > store.best);
  if (ni > 0) {
    const [name, need] = SKINS[ni], from = SKINS[ni-1][1], left = need - store.best;
    rows.push([`Next rocket: ${name}`, `${left} to go`, (store.best - from)/(need - from), left <= (need - from)*.2]);
  }
  $('resultText').textContent = head;
  $('goals').replaceChildren(...rows.map(([label, note, pct, hot]) => {
    const row = Object.assign(document.createElement('div'), {className: 'goal' + (hot ? ' hot' : '')});
    const top = Object.assign(document.createElement('div'), {className: 'goalTop'});
    top.append(Object.assign(document.createElement('span'), {textContent: label}), Object.assign(document.createElement('b'), {textContent: note}));
    const track = Object.assign(document.createElement('div'), {className: 'track'}), fill = document.createElement('i');
    fill.style.width = '0%'; track.append(fill); row.append(top, track);
    setTimeout(() => fill.style.width = Math.round(clamp(pct, 0, 1)*100) + '%', 60);
    return row;
  }));
}

function crash() {
  state = 'over'; keys.clear(); burst(); shake = 14; navigator.vibrate?.([90, 40, 160]);
  beep(220, 35, .6, 'sawtooth', .12); crashedAt = performance.now();
  const final = lastScore = score(), zoneName = ZONES[zone][1], improved = final > store.best, prevBest = store.best;
  store.flights++; store.closes += closes;
  if (improved) store.best = final;
  if (final > 0) {
    lastRunAt = Date.now();
    store.runs.push({s: final, t: lastRunAt, z: zoneName});
    store.runs.sort((a, b) => b.s - a.s || a.t - b.t);
    store.runs.length = Math.min(store.runs.length, MAX_RUNS);
  }
  save(); renderPilot();
  const place = store.runs.findIndex(r => r.t === lastRunAt) + 1;
  $('resultTitle').textContent = 'Hit by a meteorite';
  $('resultScore').textContent = final; $('resultScore').hidden = false;
  $('runStats').textContent = `Flight time ${Math.round(flight)} s, close calls ${closes}, reached ${zoneName}`;
  renderGoals(final, prevBest, improved, place);
  $('flyButton').textContent = 'Launch again'; $('tapHint').textContent = 'Tap anywhere or press Space to fly again';
  $('shareButton').hidden = final <= 0;
  showPanel('result');
  submitScore(final, flight, closes, zoneName);
  if (store.name === 'Pilot' && final > 0) askName();   // first flight: ask for a name so the score can be posted
}

const MAXV = 760;                          // sideways speed in pixels per second

function spawnObstacle() {
  const s = score(), kinds = ['rock','rock','rock'];
  if (s >= 40) kinds.push('satellite');
  if (s >= 120) kinds.push('ufo');
  if (s >= 220) kinds.push('comet');
  if (s >= 300 && !rocks.some(m => m.kind === 'gate')) kinds.push('gate', 'gate');
  const kind = shower > 0 ? 'rock' : kinds[Math.floor(Math.random()*kinds.length)];
  // some obstacles aim at the rocket so that standing still is not safe
  const aim = Math.random() < .3 ? x : rand(45, W-45);
  const m = {kind, x:aim, y:-60, vx:0, vy:0, wait:0, age:rand(0, 6), spin:0, angle:0};
  if (kind === 'rock') Object.assign(m, {r:shower > 0 ? rand(12, 21) : rand(17, 38), vx:rand(-30, 30), vy:rand(0, 80), spin:rand(-2, 2),
    shape:Array.from({length:10}, () => rand(.8, 1.1))});
  if (kind === 'satellite') Object.assign(m, {vx:rand(50, 100)*(aim < W/2 ? 1 : -1), spin:rand(-.4, .4)});
  if (kind === 'ufo') Object.assign(m, {home:Math.max(110, Math.min(W-110, aim)), vy:-20});
  if (kind === 'comet') {
    // enters from a side and crosses the rocket's height where the rocket is now
    const left = Math.random() < .5, y0 = rand(70, 230), flight = Math.max(.7, 1.1 - level*.03);
    const hitX = Math.max(60, Math.min(W-60, x + rand(-70, 70)));
    m.x = left ? -20 : W+20; m.y = y0; m.wait = .8;
    m.vx = (hitX - m.x)/flight; m.vy = (BY - y0)/flight;
  }
  if (kind === 'gate') {
    // a laser wall with one gap; shows a warning first, then sweeps down. Gap narrows slowly.
    const gap = Math.max(135, 200 - level*3);
    Object.assign(m, {gap, x:clamp(aim, gap/2 + 30, W - gap/2 - 30), y:-24, vx:rand(-35, 35), wait:.8});
    nextRock = Math.max(nextRock, 1.1);   // breathing room after a gate
  }
  rocks.push(m);
}

// circles that make up each obstacle: [x offset, y offset, radius]
function hitCircles(m) {
  if (m.kind === 'satellite') {
    const c = Math.cos(m.angle), s = Math.sin(m.angle);
    return [[-32*c, -32*s, 10], [0, 0, 15], [32*c, 32*s, 10]];
  }
  if (m.kind === 'ufo') return [[-20,4,9], [0,-2,16], [20,4,9]];
  if (m.kind === 'comet') return [[0,0,14]];
  if (m.kind === 'gate') {
    const out = [[-m.gap/2, 0, 11], [m.gap/2, 0, 11]], l = m.x - m.gap/2, r = m.x + m.gap/2;
    for (let cx = 0; cx < l - 8; cx += 12) out.push([cx - m.x, 0, 7]);
    for (let cx = W; cx > r + 8; cx -= 12) out.push([cx - m.x, 0, 7]);
    return out;
  }
  return [[0, 0, m.r*.88]];
}

function burst(bx = x, by = BY) {
  for (let i = 0; i < 40; i++) {
    const a = rand(0, 7), v = rand(60, 320);
    parts.push({x:bx, y:by, vx:Math.cos(a)*v, vy:Math.sin(a)*v, life:rand(.4, .9), max:.9, r:rand(2, 6),
      color:['#ff7a2f','#ffd15c','#ff4d6d'][i%3]});
  }
}

function steer(dt) {
  const dir = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
  let want = dir*MAXV;
  // follow the pointer: fast when far away, easing in when close
  if (!dir && target !== null) want = clamp((target - x)*11, -MAXV, MAXV);
  vx += (want - vx) * (1 - Math.exp(-dt*16));
  x += vx*dt;
  if (x < 24 || x > W-24) { x = clamp(x, 24, W-24); vx = 0; }
}

function update(dt) {
  const want = Math.floor(score() / STEP);
  if (want > level) { level = want; if (1 + level*GAIN <= MAX) { flash = 1.2; beep(520, 1040, .25, 'triangle', .1); } }
  speed += (Math.min(1 + level*GAIN, MAX) - speed) * Math.min(1, dt*3);
  flash = Math.max(0, flash - dt);
  safe -= dt; magnet -= dt; if ((comboTime -= dt) <= 0) combo = 0;

  const z = ZONES.findLastIndex(q => score() >= q[0]);
  if (z > zone) { zone = z; announce(ZONES[z][1]); }
  if (!beaten && store.best > 0 && score() > store.best) { beaten = true; announce('New best!'); }
  bannerTime -= dt;
  if (score() >= nextShower) { nextShower += 250; shower = 6; announce('Meteor shower!'); }
  if (shower > 0 && (shower -= dt) <= 0) { bonus += 20; pop('Survived +20', '#ffd15c'); }
  const rise = 210 * speed;
  climbed += rise * dt;
  steer(dt);

  if ((nextRock -= dt) <= 0) { spawnObstacle(); nextRock = Math.max(nextRock, shower > 0 ? .33 : Math.max(.38, .72 - level*.025) * rand(.75, 1.25)); }
  if ((nextStar -= rise*dt) <= 0) { stars.push({x:rand(30, W-30), y:-20, kind:PICKUPS[pickups++ % PICKUPS.length]}); nextStar = 1400; }

  for (const s of stars) {
    s.y += rise*dt;
    if (magnet > 0 && s.kind === 'star') {         // magnet pulls plain stars in
      const dx = x - s.x, dy = BY - s.y, d = Math.hypot(dx, dy);
      if (d < 220 && d > 1) { s.x += dx/d*420*dt; s.y += dy/d*420*dt; }
    }
    if (Math.hypot(s.x-x, s.y-BY) < 40) {
      s.got = true;
      if (s.kind === 'slow') { slow = 4; pop('Slow time', '#c79bff'); beep(900, 200, .5, 'sine', .12); }
      else if (s.kind === 'shield') { shield = true; pop('Shield', '#7dffb0'); beep(300, 900, .3, 'sine', .12); }
      else if (s.kind === 'magnet') { magnet = 7; pop('Magnet', '#ff9de2'); beep(250, 1100, .3, 'sine', .12); }
      else { bonus += 10; pop('+10', '#8ff0ff'); beep(880, 1760, .12, 'sine', .1); }
    }
  }
  stars = stars.filter(s => !s.got && s.y < H+20);

  const tilt = vx/MAXV*.35, c = Math.cos(tilt), sn = Math.sin(tilt);
  const body = HITBOX.map(([dx,dy,r]) => [x + dx*c - dy*sn, BY + dx*sn + dy*c, r]);
  for (const m of rocks) {
    if (m.wait > 0) { m.wait -= dt; continue; }
    m.age += dt; m.angle += m.spin*dt;
    m.y += ((m.kind === 'comet' ? 0 : rise) + m.vy)*dt;   // comets fly their own path
    if (m.kind === 'ufo') m.x = m.home + Math.sin(m.age*2.6)*80;
    else m.x += m.vx*dt;
    if (m.kind === 'satellite' && (m.x < 45 || m.x > W-45)) { m.vx *= -1; m.x = clamp(m.x, 45, W-45); }
    if (m.kind === 'gate') {
      const lo = m.gap/2 + 30, hi = W - lo;
      if (m.x < lo || m.x > hi) { m.vx *= -1; m.x = clamp(m.x, lo, hi); }
    }
    let gap = Infinity;
    for (const [dx,dy,r] of hitCircles(m))
      for (const [bx,by,br] of body) gap = Math.min(gap, Math.hypot(m.x+dx-bx, m.y+dy-by) - r - br);
    if (gap < 0 && safe <= 0) {
      if (!shield) return crash();
      shield = false; safe = 1; m.dead = true; shake = 9; burst(m.x, m.kind === 'gate' ? BY : m.y); navigator.vibrate?.(60);
      pop('Shield broke', '#ff4d6d'); beep(500, 80, .3);
    } else if (gap < 18 && safe <= 0) m.close = true;
    if (m.close && !m.dead && !m.paid && m.y > BY + 40) {
      closes++; m.paid = true; comboTime = 4; const gain = Math.min(++combo, 5); bonus += gain;
      pop(`Close +${gain}`, '#ffd15c'); beep(400 + gain*120, 900 + gain*120, .08, 'triangle', .09);
    }
  }
  rocks = rocks.filter(m => !m.dead && m.y < H + 60 && m.x > -60 && m.x < W + 60);
}

/* ---------- drawing ---------- */
const circle = (x, y, r, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); };
const field = Array.from({length:110}, (_, i) => ({x:Math.random()*W, y:Math.random()*H, depth:i%3 + 1}));


function drawSatellite(m) {
  ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.angle);
  ctx.strokeStyle = '#cfd6ee'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-44, 0); ctx.lineTo(44, 0); ctx.stroke();
  for (const side of [-44, 18]) {
    ctx.fillStyle = '#2b6cff'; ctx.fillRect(side, -11, 26, 22);
    ctx.strokeStyle = '#9fe8ff'; ctx.lineWidth = 1.5; ctx.strokeRect(side, -11, 26, 22);
    ctx.beginPath(); ctx.moveTo(side+13, -11); ctx.lineTo(side+13, 11); ctx.stroke();
  }
  ctx.fillStyle = '#cfd6ee'; ctx.beginPath(); ctx.roundRect(-13, -15, 26, 30, 5); ctx.fill();
  circle(0, 0, 6, Math.sin(m.age*8) > 0 ? '#ff4d6d' : '#7a2440');
  ctx.restore();
}

function drawUfo(m) {
  ctx.fillStyle = '#9fffd0'; ctx.beginPath(); ctx.arc(m.x, m.y-4, 14, Math.PI, 0); ctx.fill();
  ctx.fillStyle = '#4fd19a'; ctx.beginPath(); ctx.ellipse(m.x, m.y+4, 31, 11, 0, 0, 7); ctx.fill();
  for (let i = -2; i <= 2; i++) circle(m.x + i*11, m.y+5, 2.5, (Math.floor(m.age*10)+i) % 2 ? '#fff' : '#ffd15c');
}

function drawComet(m) {
  if (m.wait > 0) {                       // warning on the side it comes from
    if (Math.floor(m.wait*10) % 2) return;
    const wx = m.x < 0 ? 18 : W-18;
    circle(wx, m.y, 14, '#ff4d6d');
    ctx.fillStyle = '#fff'; ctx.font = '700 20px "Space Grotesk", sans-serif'; ctx.textAlign = 'center'; ctx.fillText('!', wx, m.y+7);
    return;
  }
  const len = Math.hypot(m.vx, m.vy), ux = m.vx/len, uy = m.vy/len;
  const tail = ctx.createLinearGradient(m.x, m.y, m.x - ux*120, m.y - uy*120);
  tail.addColorStop(0, '#55e6ffcc'); tail.addColorStop(1, '#55e6ff00');
  ctx.fillStyle = tail; ctx.beginPath();
  ctx.moveTo(m.x - uy*13, m.y + ux*13); ctx.lineTo(m.x - ux*120, m.y - uy*120); ctx.lineTo(m.x + uy*13, m.y - ux*13); ctx.fill();
  circle(m.x, m.y, 14, '#bff6ff'); circle(m.x, m.y, 7, '#fff');
}

function drawGate(m) {
  const l = m.x - m.gap/2, r = m.x + m.gap/2;
  if (m.wait > 0) {                       // warning at the top of the screen, showing where the gap will be
    if (Math.floor(m.wait*10) % 2) return;
    ctx.fillStyle = '#ff4d6d';
    ctx.fillRect(0, 14, l, 5); ctx.fillRect(r, 14, W - r, 5);
    ctx.fillStyle = '#7dffb0'; ctx.fillRect(l, 14, m.gap, 5);
    return;
  }
  ctx.fillStyle = '#ff4d6d44'; ctx.fillRect(0, m.y-9, l, 18); ctx.fillRect(r, m.y-9, W - r, 18);
  ctx.fillStyle = '#ff4d6d'; ctx.fillRect(0, m.y-3, l, 6); ctx.fillRect(r, m.y-3, W - r, 6);
  ctx.fillStyle = '#ffd6dd'; ctx.fillRect(0, m.y-1, l, 2); ctx.fillRect(r, m.y-1, W - r, 2);
  for (const px of [l, r]) { circle(px, m.y, 11, '#cfd6ee'); circle(px, m.y, 5, Math.sin(m.age*10) > 0 ? '#ff4d6d' : '#7a2440'); }
}


const neb = document.createElement('canvas'); neb.width = W; neb.height = H;
(() => { const c = neb.getContext('2d');
  [[90,120,260,'123,77,255'],[400,330,300,'255,77,216'],[140,520,240,'85,230,255'],[380,40,200,'255,138,76']].forEach(([bx,by,r,col]) => {
    for (const dy of [-H,0,H]) { const g = c.createRadialGradient(bx,by+dy,0,bx,by+dy,r);
      g.addColorStop(0,`rgba(${col},.32)`); g.addColorStop(1,`rgba(${col},0)`); c.fillStyle = g; c.fillRect(0,0,W,H); } });
})();
const vig = ctx.createRadialGradient(W/2,H/2,H*.38,W/2,H/2,H*.78);
vig.addColorStop(0,'#05061a00'); vig.addColorStop(1,'#05061acc');
function drawBackdrop(pace) {
  const o = (scroll*.9) % H;
  ctx.globalAlpha = .6; ctx.drawImage(neb,0,o); ctx.drawImage(neb,0,o-H);
  ctx.globalAlpha = 1;
}
function drawPlanet() {
  const px = zone % 2 ? 380 : 90, py = (climbed*.04 % (H+300)) - 150, r = 70 + zone*12, col = ZONES[zone][2];
  const g = ctx.createRadialGradient(px-r*.35, py-r*.35, r*.1, px, py, r);
  g.addColorStop(0,'#ffffffcc'); g.addColorStop(.25,col); g.addColorStop(1,'#05061a');
  ctx.globalAlpha = .6; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(px,py,r,0,7); ctx.fill();
  ctx.strokeStyle = col; ctx.lineWidth = 3; ctx.globalAlpha = .3; ctx.beginPath(); ctx.ellipse(px,py,r*1.55,r*.34,-.4,0,7); ctx.stroke();
  ctx.globalAlpha = 1;
}
function drawRock(m) {
  const t = ctx.createLinearGradient(0, m.y, 0, m.y - m.r*5);
  t.addColorStop(0,'#ffb03acc'); t.addColorStop(.5,'#ff5a1f66'); t.addColorStop(1,'#ff2d6f00');
  ctx.fillStyle = t; ctx.beginPath();
  ctx.moveTo(m.x - m.r*.95, m.y); ctx.lineTo(m.x - m.vx*.4, m.y - m.r*5); ctx.lineTo(m.x + m.r*.95, m.y); ctx.fill();
  ctx.save(); ctx.translate(m.x, m.y); ctx.rotate(m.angle);
  
  const g = ctx.createRadialGradient(-m.r*.35, -m.r*.4, m.r*.1, 0, 0, m.r*1.1);
  g.addColorStop(0,'#d4ab98'); g.addColorStop(.55,'#7d5a55'); g.addColorStop(1,'#2e1b26');
  ctx.fillStyle = g; ctx.strokeStyle = '#ffa45a'; ctx.lineWidth = 2.5; ctx.beginPath();
  m.shape.forEach((k, i) => { const a = i/m.shape.length*Math.PI*2; ctx.lineTo(Math.cos(a)*m.r*k, Math.sin(a)*m.r*k); });
  ctx.closePath(); ctx.fill(); ctx.stroke();
  circle(-m.r*.3, -m.r*.2, m.r*.24, '#3b252b'); circle(m.r*.35, m.r*.3, m.r*.17, '#3b252b'); circle(-m.r*.05, m.r*.45, m.r*.1, '#3b252b');
  ctx.restore();
}
function drawStar(s) {
  const col = {slow:'199,155,255', shield:'125,255,176', magnet:'255,157,226', star:'85,230,255'}[s.kind], p = 1 + .12*Math.sin(time*5 + s.x);
  ctx.globalCompositeOperation = 'lighter';
  const g = ctx.createRadialGradient(s.x, s.y, 2, s.x, s.y, 32*p); g.addColorStop(0,`rgba(${col},.7)`); g.addColorStop(1,`rgba(${col},0)`);
  ctx.fillStyle = g; ctx.fillRect(s.x-34, s.y-34, 68, 68); ctx.globalCompositeOperation = 'source-over';
  ctx.save(); ctx.translate(s.x, s.y);
  if (s.kind === 'star') {
    ctx.rotate(time*1.5); ctx.fillStyle = '#eafcff'; ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i*Math.PI/4, r = i%2 ? 4.5 : 14; ctx.lineTo(Math.cos(a)*r, Math.sin(a)*r); }
    ctx.fill();
  } else {
    circle(0, 0, 13, `rgb(${col})`); circle(0, 0, 9, '#0b0e24dd');
    ctx.fillStyle = ctx.strokeStyle = `rgb(${col})`; ctx.lineWidth = 2.2; ctx.beginPath();
    if (s.kind === 'shield') { ctx.moveTo(-5,-4); ctx.lineTo(0,-7); ctx.lineTo(5,-4); ctx.lineTo(4,3); ctx.lineTo(0,7); ctx.lineTo(-4,3); ctx.closePath(); ctx.fill(); }
    else if (s.kind === 'slow') { ctx.arc(0, 0, 5.5, 0, 7); ctx.moveTo(0,-3); ctx.lineTo(0,0); ctx.lineTo(3,1.5); ctx.stroke(); }
    else { ctx.arc(0, 1, 5, Math.PI, 0); ctx.moveTo(-5,1); ctx.lineTo(-5,6); ctx.moveTo(5,1); ctx.lineTo(5,6); ctx.stroke(); }
  }
  ctx.restore();
}
function drawParts(dt) {
  if (state === 'flying' && dt > 0) {
    const tilt = vx/MAXV*.35;
    for (let i = 0; i < 2; i++)
      parts.push({x:x - Math.sin(tilt)*32 + rand(-4, 4), y:BY + Math.cos(tilt)*32, vx:rand(-20, 20) - vx*.12,
        vy:rand(150, 260) + speed*50, life:rand(.18, .34), max:.34, r:rand(2, 5), color:i ? '#ffd15c' : '#ff7a2f'});
  }
  ctx.globalCompositeOperation = 'lighter';
  for (const q of parts) {
    q.life -= dt; q.x += q.vx*dt; q.y += q.vy*dt;
    if (q.life <= 0) continue;
    ctx.globalAlpha = Math.min(1, q.life/q.max*1.2);
    circle(q.x, q.y, q.r * (.4 + .6*q.life/q.max) * 1.4, q.color);
  }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  parts = parts.filter(q => q.life > 0);
}
function drawRocket(x, y) {
  const [, , body, nose, fin] = SKINS[store.skin];
  const poly = (color, pts) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach(([a,b]) => ctx.lineTo(x+a, y+b)); ctx.closePath(); ctx.fill(); };
  if (state !== 'over') {
    const f = 18 + Math.sin(time*35)*4 + speed*5;
    ctx.globalCompositeOperation = 'lighter';
    const gl = ctx.createRadialGradient(x, y+42, 2, x, y+42, 46+f); gl.addColorStop(0,'#ff8a4cbb'); gl.addColorStop(1,'#ff8a4c00');
    ctx.fillStyle = gl; ctx.fillRect(x-80, y-10, 160, 160+f); ctx.globalCompositeOperation = 'source-over';
    poly('#ff5a1f', [[-9,30],[9,30],[0,36+f*1.15]]); poly('#ffb03a', [[-6,30],[6,30],[0,32+f*.8]]); poly('#fff6cf', [[-3,30],[3,30],[0,30+f*.4]]);
  }
  poly(fin, [[-12,6],[-25,30],[-25,37],[-10,28]]); poly('#0b0e2455', [[-12,6],[-18,20],[-25,37],[-10,28]]);
  poly(fin, [[12,6],[25,30],[25,37],[10,28]]); poly('#0b0e2455', [[12,6],[18,20],[25,37],[10,28]]);
  poly('#2a2f5c', [[-8,29],[8,29],[6,36],[-6,36]]);
  ctx.save(); ctx.beginPath(); ctx.moveTo(x, y-40);
  ctx.bezierCurveTo(x+20, y-24, x+18, y+8, x+11, y+30); ctx.lineTo(x-11, y+30); ctx.bezierCurveTo(x-18, y+8, x-20, y-24, x, y-40);
  ctx.fillStyle = body; ctx.fill(); ctx.clip();
  ctx.fillStyle = nose; ctx.fillRect(x-20, y-42, 40, 18);
  const sh = ctx.createLinearGradient(x-20, 0, x+20, 0); sh.addColorStop(0,'#ffffff77'); sh.addColorStop(.4,'#ffffff00'); sh.addColorStop(1,'#0b0e2477');
  ctx.fillStyle = sh; ctx.fillRect(x-22, y-42, 44, 76);
  ctx.fillStyle = '#0b0e2433'; ctx.fillRect(x-22, y+18, 44, 3);
  ctx.restore();
  circle(x, y-8, 9, fin);
  const gg = ctx.createRadialGradient(x-2, y-11, 1, x, y-8, 6.5); gg.addColorStop(0,'#eafcff'); gg.addColorStop(.5,'#55e6ff'); gg.addColorStop(1,'#1b4fb0');
  ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y-8, 6.2, 0, 7); ctx.fill();
}

const DRAW = {rock:drawRock, satellite:drawSatellite, ufo:drawUfo, comet:drawComet, gate:drawGate};




function draw(dt) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  const hue = 232 + (state === 'idle' ? 0 : level*22);
  sky.addColorStop(0, `hsl(${hue} 42% 6%)`); sky.addColorStop(1, `hsl(${hue+20} 40% 18%)`);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);
  shake = Math.max(0, shake - dt*30);
  ctx.save(); if (!calm) ctx.translate(rand(-shake, shake), rand(-shake, shake));

  const pace = state === 'flying' ? speed : .3;
  scroll += dt*pace*30;
  for (const s of field) {
    ctx.fillStyle = s.depth === 3 ? '#fff' : '#ffffff77';
    // stars stretch into streaks as the speed climbs
    ctx.fillRect(s.x, (s.y + scroll*s.depth) % H, s.depth*.7, s.depth*.7 + (pace-1 > 0 ? (pace-1)*s.depth*3 : 0));
  }
  if (state !== 'idle' && zone) drawPlanet();
  stars.forEach(drawStar);
  rocks.forEach(m => DRAW[m.kind](m));
  drawParts(dt);
  if (state !== 'over') {
    ctx.save();
    ctx.translate(x, state === 'idle' ? BY + Math.sin(time*2)*6 : BY);
    ctx.rotate(vx/MAXV*.35);
    drawRocket(0, 0);
    if (shield || safe > 0) {
      ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = 3; ctx.globalAlpha = shield ? .9 : .4;
      ctx.beginPath(); ctx.ellipse(0, 0, 34, 50, 0, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    if (magnet > 0 && state === 'flying') {
      ctx.strokeStyle = '#ff9de2'; ctx.lineWidth = 2; ctx.globalAlpha = .25 + .2*Math.sin(time*8);
      ctx.beginPath(); ctx.arc(0, 0, 70 + Math.sin(time*6)*6, 0, 7); ctx.stroke(); ctx.globalAlpha = 1;
    }
    ctx.restore();
  }
  ctx.textAlign = 'center'; ctx.font = '700 18px "Space Grotesk", sans-serif';
  for (const p of pops) {
    p.life -= dt; p.y -= 45*dt; ctx.globalAlpha = Math.max(0, Math.min(1, p.life*2));
    ctx.fillStyle = p.color; ctx.fillText(p.text, p.x, p.y);
  }
  ctx.globalAlpha = 1; pops = pops.filter(p => p.life > 0);
  ctx.restore();

  ctx.fillStyle = vig; ctx.fillRect(0, 0, W, H);
  if (state === 'idle') return;
  const now = Math.min(1 + level*GAIN, MAX), full = 1 + level*GAIN >= MAX;
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'center';
  ctx.font = '700 34px "Space Grotesk", sans-serif'; ctx.fillStyle = '#fff'; ctx.fillText(score(), W/2, 44);
  ctx.font = '600 14px "Space Grotesk", sans-serif'; ctx.fillStyle = '#8e94b3';
  ctx.fillText(+now.toFixed(2) + 'x', W/2, 65);
  ctx.fillStyle = '#ffffff1f'; ctx.fillRect(0, 0, W, 3);
  const pg = ctx.createLinearGradient(0,0,W,0); pg.addColorStop(0,'#7b4dff'); pg.addColorStop(1,'#ff8a4c'); ctx.fillStyle = pg; ctx.fillRect(0, 0, full ? W : W*(score()%STEP)/STEP, 3);
  // left column: best score and active effects
  ctx.textAlign = 'left'; ctx.font = '600 13px "Space Grotesk", sans-serif'; ctx.fillStyle = '#8e94b3';
  let row = 28;
  if (store.best) { ctx.fillText('Best ' + store.best, 14, row); row += 20; }
  if (state === 'flying') {
    if (combo > 1) { ctx.fillStyle = '#ffd15c'; ctx.fillText(`Combo x${combo}`, 14, row); row += 20; }
    if (slow > 0) { ctx.fillStyle = '#c79bff'; ctx.fillText(`Slow ${Math.ceil(slow)}s`, 14, row); row += 20; }
    if (magnet > 0) { ctx.fillStyle = '#ff9de2'; ctx.fillText(`Magnet ${Math.ceil(magnet)}s`, 14, row); row += 20; }
  }
  ctx.textAlign = 'center';
  if (flash > 0 && state === 'flying') {
    ctx.font = '700 18px "Space Grotesk", sans-serif'; ctx.fillStyle = `rgba(255,138,76,${Math.min(1, flash)})`;
    ctx.fillText('Speed up', W/2, 96);
  }
  if (bannerTime > 0 && state === 'flying') {
    ctx.globalAlpha = Math.min(1, bannerTime); ctx.fillStyle = '#fff';
    ctx.font = '700 36px "Space Grotesk", sans-serif'; ctx.fillText(banner, W/2, 180); ctx.globalAlpha = 1;
  }
  if (slow > 0 && state === 'flying') { ctx.fillStyle = '#c79bff22'; ctx.fillRect(0, 0, W, H); }
  if (paused) {
    ctx.fillStyle = '#0f1120bb'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = '700 30px "Space Grotesk", sans-serif'; ctx.fillText('Paused', W/2, H/2);
    ctx.font = '500 15px Inter, sans-serif'; ctx.fillText('Tap or press Space to resume', W/2, H/2+30);
  }
}

let renderScale = 1, slowFrames = 0, frameCount = 0;   // drops automatically on slow devices
function resize() {
  const box = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 1) * renderScale;
  canvas.width = box.width*ratio; canvas.height = box.height*ratio;
  ctx.setTransform(canvas.width/W, 0, 0, canvas.height/H, 0, 0);
}
new ResizeObserver(resize).observe(canvas);

function loop(now) {
  const dt = Math.max(0, Math.min((now - last)/1000, .1)); last = now;
  // adaptive quality: if the device cannot keep ~40 fps while flying, draw fewer pixels
  if (state === 'flying' && !paused && dt > 0 && !document.hidden) {
    frameCount++; if (dt > .026) slowFrames++;
    if (frameCount >= 60) { if (slowFrames > 20 && renderScale > .55) { renderScale *= .8; resize(); } frameCount = slowFrames = 0; }
  }
  if (!document.hidden) { const step = paused ? 0 : slow > 0 ? dt*.55 : dt;
    if (state === 'flying' && !paused) {
      slow -= dt; flight += dt;
      if ((beat -= dt) <= 0) {
        const n = Math.round(flight*3);
        beep([55,55,82,65][n % 4]*2, 55, .18, 'triangle', .09); beat = .45 / (1 + (speed-1)*.25);
      }
    } time += step;
    if (state === 'flying' && !paused) { const n = Math.ceil(step/.025); for (let i = 0; i < n && state === 'flying'; i++) update(step/n); }
    draw(step); }
  requestAnimationFrame(loop);
}

/* ---------- controls ---------- */
const isControl = el => el.closest && el.closest('input,button');
const KEYS = {ArrowLeft:'left', KeyA:'left', ArrowRight:'right', KeyD:'right'};
addEventListener('keydown', e => {
  if (isControl(e.target)) return;
  if (e.code === 'KeyP' || e.code === 'Escape') setPause(!paused);
  else if (paused && e.code === 'Space') { e.preventDefault(); setPause(false); }
  else if (KEYS[e.code]) { e.preventDefault(); keys.add(KEYS[e.code]); target = null; }
  else if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); if (!e.repeat) start(); }
});
addEventListener('keyup', e => { keys.delete(KEYS[e.code]); });
addEventListener('blur', () => setPause(true));
document.addEventListener('visibilitychange', () => { if (document.hidden) setPause(true); });
$('soundButton').onclick = e => {
  store.muted = !store.muted; save();
  e.target.textContent = store.muted ? 'Sound off' : 'Sound on'; e.target.blur();
};
function point(e) {
  const box = canvas.getBoundingClientRect();
  target = (e.clientX - box.left) / box.width * W;
}
canvas.addEventListener('pointerdown', e => { e.preventDefault(); setPause(false); start(); point(e); canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', point);
canvas.addEventListener('contextmenu', e => e.preventDefault());
$('flyButton').onclick = start;

/* ---------- boot ---------- */
if (store.muted) $('soundButton').textContent = 'Sound off';
reset();
renderPilot();
renderGlobal();
loadGlobal();
showPanel('result');
requestAnimationFrame(t => { last = t; loop(t); });

if ('serviceWorker' in navigator && location.protocol.startsWith('http'))
  navigator.serviceWorker.register('/sw.js', {scope: '/'}).catch(() => {});