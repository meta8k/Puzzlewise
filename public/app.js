{
/* ================= Puzzle Peaks — game layer ================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const app = $('#app'), hud = $('#hud');
const LEVELS = 4;
const LEVEL_NAMES = ['Trailhead', 'Switchback', 'Ridge', 'Lookout'];
const TYPE_LABEL = { riddle: '🧩 Riddle', 'limerick-riddle': '📜 Rhyme riddle', 'limerick-fill': '🎤 Finish the rhyme', choice: '🤔 Pick one', anagram: '🔤 Anagram', ladder: '🪜 Word ladder', cipher: '🔐 Secret code', sequence: '🔢 What comes next?', number: '🧠 Brain teaser', emoji: '🖼️ Picture puzzle', hidden: '🔎 Hidden word' };
const AVATARS = ['🐐', '🦊', '🐼', '🐧', '🦉', '🐯', '🐨', '🐸'];
const SHOP = [
  { id: 'cap', e: '🧢', n: 'Trail cap', cost: 30, kind: 'hat' },
  { id: 'bow', e: '🎀', n: 'Lucky bow', cost: 40, kind: 'hat' },
  { id: 'flower', e: '🌸', n: 'Mountain flower', cost: 50, kind: 'hat' },
  { id: 'helmet', e: '⛑️', n: 'Climbing helmet', cost: 70, kind: 'hat' },
  { id: 'tophat', e: '🎩', n: 'Fancy top hat', cost: 100, kind: 'hat' },
  { id: 'grad', e: '🎓', n: 'Thinking cap', cost: 140, kind: 'hat' },
  { id: 'crown', e: '👑', n: 'Peak crown', cost: 250, kind: 'hat' },
  { id: 'dino', e: '🦖', n: 'Dino climber', cost: 200, kind: 'ava' },
  { id: 'unicorn', e: '🦄', n: 'Unicorn climber', cost: 300, kind: 'ava' },
  { id: 'dragon', e: '🐉', n: 'Dragon climber', cost: 450, kind: 'ava' },
];
const SKINS = [
  { id: 'sky', n: 'Blue Sky', d: 'The classic. Goes dark at night' },
  { id: 'bubblegum', n: 'Bubblegum', d: 'Soft pink and lilac' },
  { id: 'ocean', n: 'Ocean Breeze', d: 'Cool aqua and coral' },
  { id: 'jungle', n: 'Jungle Leaf', d: 'Fresh greens and mango' },
  { id: 'sunset', n: 'Sunset Glow', d: 'Warm peach and plum' },
  { id: 'lemon', n: 'Lemon Pop', d: 'Sunny yellow and blue' },
  { id: 'starry', n: 'Starry Night', d: 'Deep blue with gold stars' },
];
const RANKS = [[0, 'Pebble Picker'], [150, 'Trail Scout'], [400, 'Path Finder'], [800, 'Rock Hopper'], [1400, 'Ridge Runner'], [2200, 'Cliff Climber'], [3200, 'Peak Seeker'], [4500, 'Summit Master']];
const PIP_RIGHT = ['Brilliant thinking!', 'You cracked it!', 'Wow, super smart!', 'Nailed it!', 'Big-brain move!', 'Yes! Up we climb!'];
const PIP_WRONG = ['Ooh, close! Try again.', 'Not quite. Think about the clues!', 'Hmm, have another go.', "That's a good guess. Try once more!"];

/* ---------------- state ---------------- */
const KEY = 'puzzlepeaks.v2';
const DEF = () => ({ v: 2, name: '', avatar: '', xp: 0, coins: 25, earned: 0, solved: {}, levels: {}, badges: {}, owned: [], hat: '', sound: true, unlockAll: false, streak: { last: '', count: 0, best: 0 }, daily: { date: '', done: false }, speedBest: 0, stats: { solved: 0, three: 0, comboMax: 0, hints: 0, ciphers: 0, words: 0, spent: 0, reads: 0, ai: 0, daily: 0, speedRuns: 0 }, updated: 0 });
function merge(raw) { const d = DEF(); if (!raw || raw.v !== 2) return d; return { ...d, ...raw, stats: { ...d.stats, ...(raw.stats || {}) }, streak: { ...d.streak, ...(raw.streak || {}) }, daily: { ...d.daily, ...(raw.daily || {}) } }; }
function loadLocal() { try { return merge(JSON.parse(localStorage.getItem(KEY))); } catch { return DEF(); } }
let S = loadLocal();
function applySkin() { const id = SKINS.some(k => k.id === S.theme) ? S.theme : 'sky'; document.documentElement.dataset.skin = id; }
applySkin();
let cloudRef = null, cloudBusy = false, cloudDirty = false, saveT = 0;
function save() {
  S.updated = Date.now();
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {}
  clearTimeout(saveT); saveT = setTimeout(cloudSave, 1500);
}
async function cloudSave() {
  if (!cloudRef) return;
  if (cloudBusy) { cloudDirty = true; return; }
  cloudBusy = true;
  try { await cloudRef.set(JSON.parse(JSON.stringify(S))); } catch (e) { if (e && e.code === 'invalid_argument') cloudRef = null; }
  cloudBusy = false;
  if (cloudDirty) { cloudDirty = false; cloudSave(); }
}
async function initCloud() {
  try {
    if (!window.claude || !claude.use) return;
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')]);
    if (!db || !user) return;
    const id = await user.id();
    if (!id) return;
    const ref = db.collection('data/users/' + id).doc('save');
    const snap = await Promise.race([ref.get(), new Promise(r => setTimeout(() => r(null), 10000))]);
    cloudRef = ref;
    if (snap && snap.exists) {
      const remote = merge(snap.data());
      if ((remote.updated || 0) > (S.updated || 0)) { S = remote; applySkin(); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} route(); }
      else if ((S.updated || 0) > (remote.updated || 0)) cloudSave();
    } else if (S.updated) cloudSave();
  } catch {}
}

/* ---------------- helpers ---------------- */
let DATA = null;
const camp = id => DATA.camps.find(c => c.id === id);
const levelPuzzles = (c, l) => DATA.puzzles.filter(p => p.camp === c && p.level === l);
const lkey = (c, l) => c + '-' + l;
const levelDone = (c, l) => !!(S.levels[lkey(c, l)] && S.levels[lkey(c, l)].done);
function levelOpen(c, l) {
  if (S.unlockAll || (c === 1 && l === 1)) return true;
  return l > 1 ? levelDone(c, l - 1) : levelDone(c - 1, LEVELS);
}
const campOpen = c => levelOpen(c, 1);
const campDone = c => levelDone(c, LEVELS);
const campStars = c => DATA.puzzles.filter(p => p.camp === c).reduce((a, p) => a + (S.solved[p.id] || 0), 0);
const levelStars = (c, l) => levelPuzzles(c, l).reduce((a, p) => a + (S.solved[p.id] || 0), 0);
function currentCamp() { let cur = 1; for (const c of DATA.camps) if (campOpen(c.id)) cur = c.id; return cur; }
function rankOf(xp) { let i = 0; RANKS.forEach((r, k) => { if (xp >= r[0]) i = k; }); const next = RANKS[i + 1]; return { name: RANKS[i][1], idx: i, pct: next ? Math.round((xp - RANKS[i][0]) / (next[0] - RANKS[i][0]) * 100) : 100, next: next ? next[0] : null }; }
const avatarEmoji = () => S.avatar || '🐐';
const hatEmoji = () => (SHOP.find(i => i.id === S.hat) || {}).e || '';
const ava = (big) => `<span class="ava${big ? ' big' : ''}">${hatEmoji() ? `<span class="hat">${hatEmoji()}</span>` : ''}${avatarEmoji()}</span>`;
const today = () => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
function seeded(seed) { let h = 2166136261; for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return () => { h ^= h << 13; h ^= h >>> 17; h ^= h << 5; return ((h >>> 0) % 100000) / 100000; }; }
function shuffle(a, rnd = Math.random) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
const starStr = n => `<span class="stars" aria-label="${n} of 3 stars">${[0, 1, 2].map(i => `<span class="${i < n ? '' : 'off'}">⭐</span>`).join('')}</span>`;

function norm(s) {
  return String(s ?? '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/[£$€]/g, '').replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(a|an|the|my|your|it|its|s|is|i|think)\b/g, ' ').replace(/\s+/g, '');
}
function lev(a, b) { const m = a.length, n = b.length; if (Math.abs(m - n) > 1) return 2; const d = Array.from({ length: m + 1 }, (_, i) => [i]); for (let j = 1; j <= n; j++) d[0][j] = j; for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[m][n]; }
function check(p, guess) {
  const raw = String(guess ?? '').trim().toLowerCase();
  if (!raw) return { ok: false, empty: true };
  if (p.answers.some(a => String(a).trim().toLowerCase() === raw)) return { ok: true };
  const g = norm(guess); if (!g) return { ok: false };
  for (const a of p.answers) if (norm(a) === g) return { ok: true };
  const fuzzyOk = ['riddle', 'limerick-riddle', 'emoji'].includes(p.type) && p.skill !== 'spelling';
  if (fuzzyOk) for (const a of p.answers) { const na = norm(a); if (na.length >= 5 && lev(na, g) <= 1) return { ok: true, close: p.answers[0] }; }
  return { ok: false };
}
const display = p => { const a = p.answers[0]; return p.type === 'choice' ? a : a.replace(/\b\w/g, c => c.toUpperCase()); };

/* ---------------- sound ---------------- */
let AC = null;
function tone(freqs, dur = .12, type = 'sine', vol = .16) {
  if (!S.sound) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    let t = AC.currentTime;
    for (const f of freqs) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.001, t + dur);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + dur + .02); t += dur * .8;
    }
  } catch {}
}
const SFX = {
  right: () => tone([660, 880, 1320], .11, 'triangle'),
  wrong: () => tone([220, 180], .16, 'square', .07),
  coin: () => tone([1200, 1600], .07, 'square', .06),
  tap: () => tone([520], .05, 'triangle', .08),
  level: () => tone([523, 659, 784, 1046, 784, 1046], .14, 'triangle'),
  badge: () => tone([880, 1175, 1568], .13, 'sine', .14),
  tick: () => tone([900], .03, 'square', .04),
};

/* ---------------- effects ---------------- */
const reduced = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
function confetti(n = 60) {
  if (reduced()) return;
  const fx = $('#fx'), cols = ['#ffc83d', '#ff6b4a', '#18a864', '#2f7de0', '#7c4fe0', '#ff8fc4'];
  for (let i = 0; i < n; i++) {
    const d = document.createElement('i'); d.className = 'conf';
    d.style.left = Math.random() * 100 + 'vw'; d.style.background = cols[i % cols.length];
    d.style.animationDuration = (1.6 + Math.random() * 1.6) + 's'; d.style.animationDelay = (Math.random() * .4) + 's';
    fx.appendChild(d); setTimeout(() => d.remove(), 3800);
  }
}
function floatText(txt, el) {
  if (reduced() || !el) return;
  const r = el.getBoundingClientRect(), d = document.createElement('span');
  d.className = 'floatup'; d.textContent = txt; d.style.left = (r.left + r.width / 2 - 30) + 'px'; d.style.top = (r.top) + 'px';
  $('#fx').appendChild(d); setTimeout(() => d.remove(), 1300);
}
function toast(e, msg) {
  const t = document.createElement('div'); t.className = 'toast';
  t.innerHTML = `<span class="e">${e}</span><span></span>`; t.lastChild.textContent = msg;
  $('#toasts').appendChild(t); setTimeout(() => t.remove(), 3700);
}

/* ---------------- read aloud ---------------- */
let TTS = null;
async function speak(text) {
  S.stats.reads++; save(); checkBadges();
  const clean = String(text).replace(/_{2,}/g, 'blank').replace(/[\u{1F300}-\u{1FAFF}☀-➿️]/gu, ' ');
  if (TTS) { try { await TTS.speak(clean.slice(0, 1900), { voice: 'airy', rate: .95, language: 'en' }); return; } catch (e) { if (e && e.code === 'not_granted') TTS = null; else return; } }
  try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(clean); u.rate = .9; speechSynthesis.speak(u); } catch {}
}
const canSpeak = () => !!TTS || ('speechSynthesis' in window);

/* ---------------- rewards, streaks, badges ---------------- */
function addCoins(n, el) { if (!n) return; S.coins += n; if (n > 0) S.earned += n; renderHud(); const pill = $('.pill.coins'); if (pill) { pill.classList.remove('bump'); void pill.offsetWidth; pill.classList.add('bump'); } if (n > 0) { SFX.coin(); floatText('+' + n + ' 🪙', el || pill); } }
function addXp(n) {
  const before = rankOf(S.xp).idx; S.xp += n; const after = rankOf(S.xp);
  if (after.idx > before) { setTimeout(() => { SFX.level(); confetti(90); toast('🎖️', `New rank: ${after.name}!`); }, 600); }
  renderHud();
}
function touchStreak() {
  const t = today(); if (S.streak.last === t) return;
  S.streak.count = S.streak.last === yesterday() ? S.streak.count + 1 : 1;
  S.streak.last = t; S.streak.best = Math.max(S.streak.best, S.streak.count);
  if (S.streak.count > 1) toast('🔥', `${S.streak.count}-day streak! Keep it going tomorrow.`);
}
const BADGES = [
  { id: 'first', e: '👣', n: 'First Steps', d: 'Solve your first puzzle', t: () => S.stats.solved >= 1 },
  { id: 'ten', e: '🧠', n: 'Brain Warm-up', d: 'Solve 10 puzzles', t: () => S.stats.solved >= 10 },
  { id: 'fifty', e: '🏅', n: 'Puzzle Pro', d: 'Solve 50 puzzles', t: () => S.stats.solved >= 50 },
  { id: 'sharp', e: '🎯', n: 'Sharp Shooter', d: 'Get 3 stars on 10 puzzles', t: () => S.stats.three >= 10 },
  { id: 'combo', e: '🔥', n: 'On Fire', d: 'Get a 5-puzzle combo', t: () => S.stats.comboMax >= 5 },
  { id: 'perfect', e: '💯', n: 'Perfect Level', d: 'Finish a level with all 24 stars', t: () => Object.values(S.levels).some(l => l.stars >= 24) },
  { id: 'c1', e: '🌼', n: 'Meadow Champ', d: 'Finish Meadow camp', t: () => campDone(1) },
  { id: 'c2', e: '🌲', n: 'Forest Champ', d: 'Finish Forest camp', t: () => campDone(2) },
  { id: 'c3', e: '🌊', n: 'River Champ', d: 'Finish River camp', t: () => campDone(3) },
  { id: 'c4', e: '⛰️', n: 'Cliffs Champ', d: 'Finish Cliffs camp', t: () => campDone(4) },
  { id: 'c5', e: '🏔️', n: 'Summit Legend', d: 'Reach the top of the mountain', t: () => campDone(5) },
  { id: 'codes', e: '🔐', n: 'Code Cracker', d: 'Crack 5 secret codes', t: () => S.stats.ciphers >= 5 },
  { id: 'words', e: '🔤', n: 'Word Wizard', d: 'Solve 5 anagrams or ladders', t: () => S.stats.words >= 5 },
  { id: 'speed', e: '⚡', n: 'Speedy Climber', d: 'Score 10 in Speed Climb', t: () => S.speedBest >= 10 },
  { id: 'daily', e: '📅', n: 'Daily Explorer', d: 'Finish a Daily Challenge', t: () => S.stats.daily >= 1 },
  { id: 'streak3', e: '🌟', n: '3-Day Streak', d: 'Play 3 days in a row', t: () => S.streak.best >= 3 },
  { id: 'streak7', e: '🏆', n: 'Week Warrior', d: 'Play 7 days in a row', t: () => S.streak.best >= 7 },
  { id: 'shop', e: '🛍️', n: 'Gear Up', d: 'Buy something in the shop', t: () => S.stats.spent > 0 },
  { id: 'rich', e: '💰', n: 'Treasure Hoard', d: 'Earn 500 coins in total', t: () => S.earned >= 500 },
  { id: 'style', e: '🎨', n: 'Fresh Look', d: 'Try a new colour theme', t: () => !!S.theme && S.theme !== 'sky' },
  { id: 'listen', e: '🔊', n: 'Good Listener', d: 'Use read-aloud', t: () => S.stats.reads >= 1 },
  { id: 'ai', e: '✨', n: 'Fresh Explorer', d: 'Solve a brand-new bonus puzzle', t: () => S.stats.ai >= 1 },
];
function checkBadges() {
  if (!DATA) return;
  for (const b of BADGES) if (!S.badges[b.id] && b.t()) { S.badges[b.id] = today(); setTimeout(() => { SFX.badge(); toast(b.e, `Badge unlocked: ${b.n}!`); }, 400); }
  save();
}

/* ---------------- HUD ---------------- */
function renderHud() {
  if (!S.name || !DATA) { hud.hidden = true; return; }
  hud.hidden = false;
  const r = rankOf(S.xp);
  hud.innerHTML = `<div class="hud-in">
    <a class="me" href="#" aria-label="Home">${ava()}<span class="me-txt"><span class="me-name"></span><span class="xpbar" title="${r.name}"><i style="width:${r.pct}%"></i></span></span></a>
    ${S.streak.count ? `<span class="pill fire" title="Day streak">🔥 ${S.streak.count}</span>` : ''}
    <span class="pill coins" title="Coins">🪙 ${S.coins}</span>
    <a class="iconbtn" href="#themes" aria-label="Change colours">🎨</a>
    <button class="iconbtn" id="sndbtn" aria-label="${S.sound ? 'Turn sound off' : 'Turn sound on'}">${S.sound ? '🔔' : '🔕'}</button></div>`;
  $('.me-name', hud).textContent = S.name;
  $('#sndbtn').onclick = () => { S.sound = !S.sound; save(); renderHud(); SFX.tap(); };
}

/* ---------------- mountain scene ---------------- */
const NODES = [[130, 345], [272, 300], [392, 252], [500, 168], [598, 66]];
function scene() {
  const cur = currentCamp();
  const pts = NODES.map(n => n.join(',')).join(' ');
  const labels = DATA.camps.map((c, i) => {
    const [x, y] = NODES[i], open = campOpen(c.id), done = campDone(c.id);
    const left = i % 2 === 1, lx = left ? x - 30 : x + 30, anchor = left ? 'end' : 'start';
    const w = c.name.length * 11 + 28 + (open ? 0 : 24), rx = left ? lx - w + 8 : lx - 8;
    return `<g class="camp-node" data-camp="${c.id}" tabindex="${open ? 0 : -1}" role="link" aria-label="${c.name} camp${open ? '' : ', locked'}" style="opacity:${open ? 1 : .55}">
      <rect x="${rx}" y="${y - 17}" width="${w}" height="30" rx="15" fill="var(--card)" stroke="var(--line)" stroke-width="2"/>
      <text x="${lx}" y="${y + 4}" text-anchor="${anchor}" font-size="17" fill="var(--ink)">${open ? '' : '🔒 '}${esc(c.name)}</text>
      <circle cx="${x}" cy="${y}" r="17" fill="${done ? '#ffc83d' : open ? '#fff' : '#9fb3c4'}" stroke="#12304a" stroke-width="3"/>
      <text x="${x}" y="${y + 6}" text-anchor="middle" font-size="16">${c.emoji}</text>
      ${done ? `<line x1="${x}" y1="${y - 17}" x2="${x}" y2="${y - 48}" stroke="#5a3a1a" stroke-width="3"/><path d="M${x} ${y - 48} l22 7 -22 8z" fill="#ff6b4a"/>` : ''}
    </g>`;
  }).join('');
  const [cx, cy0] = NODES[cur - 1], cy = Math.max(cy0, 76);
  return `<svg class="scene" viewBox="0 0 760 390" role="img" aria-label="The mountain with five camps. You are at ${esc(camp(cur).name)}.">
    <defs><linearGradient id="mt" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--mt1)"/><stop offset="1" style="stop-color:var(--mt2)"/></linearGradient>
    <linearGradient id="bk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--bk1)"/><stop offset="1" style="stop-color:var(--bk2)"/></linearGradient></defs>
    ${S.theme === 'starry' ? [[40, 30], [180, 24], [330, 50], [460, 22], [520, 90], [690, 40], [740, 80], [250, 120], [420, 120]].map(([x, y], k) => `<circle cx="${x}" cy="${y}" r="${k % 3 ? 1.6 : 2.4}" fill="#fff6c8"/>`).join('') : ''}
    <circle cx="96" cy="70" r="38" fill="var(--sun)" opacity=".95"/><circle cx="96" cy="70" r="54" fill="var(--sun)" opacity=".18"/>
    <g fill="#fff" opacity=".9"><ellipse cx="250" cy="70" rx="46" ry="15"/><ellipse cx="282" cy="60" rx="30" ry="16"/><ellipse cx="690" cy="120" rx="40" ry="12"/><ellipse cx="712" cy="111" rx="24" ry="12"/></g>
    <path d="M0 390V250l120-100 90 80 90-110 160 140 240-130 60 40v220Z" fill="url(#bk)" opacity=".75"/>
    <path d="M40 390 330 170l90 40 180-170 160 260v90Z" fill="url(#mt)"/>
    <path d="M600 40l-52 52 22-8 18 14 18-16 18 14 13 4Z" style="fill:var(--snow)"/><path d="M330 170l-25 18 15-2 13 8 12-10 15 3Z" style="fill:var(--snow)"/>
    <path d="M600 40 760 300v90H560Z" fill="#000" opacity=".12"/>
    <g style="fill:var(--mt2);filter:brightness(.8)">${[[60, 372], [92, 380], [180, 372], [212, 384], [700, 360], [730, 372]].map(([x, y]) => `<path d="M${x} ${y}l14-34 14 34Z"/>`).join('')}</g>
    <polyline points="${pts}" fill="none" stroke="#fff3d6" stroke-width="6" stroke-linecap="round" stroke-dasharray="2 14"/>
    ${labels}
    <g class="climber" style="pointer-events:none"><circle cx="${cx - 48}" cy="${cy - 26}" r="24" fill="var(--card)" stroke="#ff6b4a" stroke-width="3"/><text x="${cx - 48}" y="${cy - 17}" text-anchor="middle" font-size="26">${avatarEmoji()}</text>${hatEmoji() ? `<text x="${cx - 48}" y="${cy - 44}" text-anchor="middle" font-size="20">${hatEmoji()}</text>` : ''}</g>
  </svg>`;
}
function bindScene() {
  $$('.camp-node').forEach(g => {
    const go = () => { const id = +g.dataset.camp; if (campOpen(id)) location.hash = 'camp-' + id; else toast('🔒', `Finish ${camp(id - 1).name} to unlock ${camp(id).name}!`); };
    g.addEventListener('click', go); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } });
  });
}

/* ---------------- views ---------------- */
function nextLevelToPlay() {
  for (const c of DATA.camps) for (let l = 1; l <= LEVELS; l++) if (levelOpen(c.id, l) && !levelDone(c.id, l)) return [c.id, l];
  return null;
}
function viewWelcome() {
  let pick = S.avatar || AVATARS[0];
  app.innerHTML = `<div class="wrap">
    <section class="hero"><h1>Puzzle Peaks</h1><p class="sub">Climb a mountain of riddles, rhymes and brain-teasers, one camp at a time!</p>${scene()}</section>
    <div class="panel" style="margin-top:18px">
      <h2>Pick your climber</h2>
      <div class="avpick" role="group" aria-label="Choose a climber">${AVATARS.map(a => `<button type="button" data-a="${a}" aria-pressed="${a === pick}" aria-label="Climber ${a}">${a}</button>`).join('')}</div>
      <form id="wf"><label class="field">What should we call you?<input id="nm" maxlength="16" autocomplete="nickname" placeholder="Your explorer name" value="${esc(S.name)}"></label>
      <button class="btn" type="submit">Start climbing 🚀</button></form>
      <p class="note" style="margin-top:12px">Made for kids aged 6–12. No ads, just puzzles. Grown-ups can find settings on the home screen.</p>
    </div></div>`;
  $$('.avpick button').forEach(b => b.onclick = () => { pick = b.dataset.a; SFX.tap(); $$('.avpick button').forEach(x => x.setAttribute('aria-pressed', x === b)); });
  $('#wf').onsubmit = e => {
    e.preventDefault(); const n = $('#nm').value.trim().slice(0, 16);
    if (!n) { $('#nm').focus(); return; }
    S.name = n; S.avatar = pick; save(); SFX.level(); confetti(); location.hash = ''; route();
  };
}

function viewHome() {
  const r = rankOf(S.xp), nl = nextLevelToPlay();
  const dailyDone = S.daily.date === today() && S.daily.done;
  const totalStars = DATA.puzzles.reduce((a, p) => a + (S.solved[p.id] || 0), 0);
  app.innerHTML = `<div class="wrap">
    <section class="hero"><h1>Puzzle Peaks</h1><p class="sub">Solve puzzles to climb from the Meadow all the way to the Summit.</p>${scene()}</section>
    <div class="cta-row">${nl ? `<a class="btn" href="#play-${nl[0]}-${nl[1]}">▶ ${S.solved && Object.keys(S.solved).length ? 'Keep climbing' : 'Start climbing'}: ${esc(camp(nl[0]).name)} ${LEVEL_NAMES[nl[1] - 1]}</a>` : `<a class="btn gold" href="#camp-5">🏔️ You conquered the mountain! Replay for stars</a>`}</div>
    <div class="player">${ava(true)}<div style="flex:1">
      <div class="rank">${r.name}</div><h2 class="pname"></h2>
      <div class="xpbar" aria-label="${r.pct}% to next rank"><i style="width:${r.pct}%"></i></div>
      <p class="note">${r.next ? `${r.next - S.xp} XP to your next rank` : 'Top rank reached!'}</p>
      <div class="stats"><span class="pill">⭐ ${totalStars}</span><span class="pill coins">🪙 ${S.coins}</span><span class="pill fire">🔥 ${S.streak.count} day${S.streak.count === 1 ? '' : 's'}</span><span class="pill">🏅 ${Object.keys(S.badges).length}/${BADGES.length}</span></div>
    </div></div>
    <div class="grid">
      <a class="tile" href="#daily">${dailyDone ? '<span class="tag done">Done ✓</span>' : '<span class="tag">New!</span>'}<span class="ic">📅</span><span><b>Daily Challenge</b><small>5 puzzles every day. Win a treasure chest!</small></span></a>
      <a class="tile" href="#speed"><span class="ic">⚡</span><span><b>Speed Climb</b><small>How many can you solve in 60 seconds? Best: ${S.speedBest}</small></span></a>
      <a class="tile" href="#badges"><span class="ic">🏅</span><span><b>Badges</b><small>${Object.keys(S.badges).length} of ${BADGES.length} collected</small></span></a>
      <a class="tile" href="#themes"><span class="ic">🎨</span><span><b>Themes</b><small>Pick your favourite colours: ${esc((SKINS.find(k => k.id === (S.theme || 'sky')) || SKINS[0]).n)}</small></span></a>
      <a class="tile" href="#shop"><span class="ic">🛍️</span><span><b>Gear Shop</b><small>Spend coins on hats and new climbers</small></span></a>
      <a class="tile" href="#bonus" id="bonusTile" ${AI() ? '' : 'hidden'}><span class="ic">✨</span><span><b>Fresh Puzzles</b><small>Brand-new puzzles made just for you</small></span></a>
      <a class="tile" href="#grownups"><span class="ic">⚙️</span><span><b>Grown-ups</b><small>Sound, unlocking and progress</small></span></a>
    </div>
    <div class="section-title"><h2>The camps</h2><span class="note">${DATA.puzzles.length} puzzles in all</span></div>
    <ol class="camps">${DATA.camps.map(c => { const open = campOpen(c.id), done = DATA.puzzles.filter(p => p.camp === c.id && S.solved[p.id] != null).length, tot = DATA.puzzles.filter(p => p.camp === c.id).length; return `<li><a class="campcard camp-${c.id} ${open ? '' : 'locked'}" href="#camp-${c.id}" ${open ? '' : 'aria-disabled="true" tabindex="-1"'}><span class="num">${open ? c.emoji : '🔒'}</span><span style="flex:1"><h3>${esc(c.name)} <small class="muted" style="font-size:15px">ages ${c.ageRange}</small></h3><p>${esc(c.tagline)}</p><div class="meter"><i style="width:${Math.round(done / tot * 100)}%"></i></div></span><span class="prog">⭐ ${campStars(c.id)}/${tot * 3}</span></a></li>`; }).join('')}</ol>
    ${pip(S.streak.last === today() ? `Welcome back, ${S.name}! Ready for more?` : `Hi ${S.name}! Solve a puzzle today to grow your streak 🔥`)}
  </div>`;
  $('.pname').textContent = S.name;
  bindScene();
}
const pip = msg => `<div class="pip"><span class="goat" aria-hidden="true">🐐</span><p class="say">Pip says: ${esc(msg)}</p></div>`;

function viewCamp(id) {
  const c = camp(id); if (!c) return viewHome();
  if (!campOpen(id)) { toast('🔒', `Finish ${camp(id - 1).name} first!`); location.hash = ''; return; }
  const nl = nextLevelToPlay();
  app.innerHTML = `<div class="wrap camp-${id}">
    <a class="back" href="#">← Mountain</a>
    <div class="camphead"><span class="big">${c.emoji}</span><div><h1>${esc(c.name)} camp</h1><p>${esc(c.tagline)} · ages ${c.ageRange}</p><p><b>⭐ ${campStars(id)} / ${DATA.puzzles.filter(p => p.camp === id).length * 3}</b></p></div></div>
    <ol class="trail">${[1, 2, 3, 4].map(l => {
      const open = levelOpen(id, l), done = levelDone(id, l), here = nl && nl[0] === id && nl[1] === l;
      const solvedN = levelPuzzles(id, l).filter(p => S.solved[p.id] != null).length;
      return `<li class="stop ${done ? 'done' : ''} ${here ? 'cur' : ''} ${open ? '' : 'locked'}"><a class="stopbtn" href="#play-${id}-${l}" ${open ? '' : 'aria-disabled="true" tabindex="-1"'}>
        <span class="disc">${open ? (done ? '✓' : l) : '🔒'}</span>${here ? `<span class="me-here">${avatarEmoji()}</span>` : ''}
        <span class="lbl">${LEVEL_NAMES[l - 1]}</span>${done ? starStr(Math.round(levelStars(id, l) / 8)) : `<span class="note">${solvedN}/8 solved</span>`}</a></li>`;
    }).join('')}</ol>
    ${AI() ? `<div class="cta-row" style="justify-content:center"><a class="btn ghost small" href="#bonus-${id}">✨ Fresh ${esc(c.name)} puzzles</a></div>` : ''}
    ${pip(campDone(id) ? `You finished ${c.name}! Replay levels to collect every star.` : `Each level has 8 puzzles. Finish all four to unlock the next camp!`)}
  </div>`;
}

/* ---------------- playing ---------------- */
let G = null; // game session
function startSession(opts) {
  G = { combo: 0, coins: 0, xp: 0, i: 0, results: [], ...opts };
  G.i = opts.startAt || 0;
  newPuzzle(); renderPlay();
}
function newPuzzle() {
  const p = G.list[G.i];
  G.P = { tries: 0, hints: 0, choices: false, done: false, stars: null, msg: '', bad: false, tiles: null, slots: null, rungs: p && p.rungs ? p.rungs.map(() => null) : null, shift: 0 };
  if (p && p.type === 'anagram') { G.P.tiles = p.letters.split('').map((ch, k) => ({ ch, k, used: false })); G.P.slots = []; }
}
function viewPlay(c, l) {
  if (!camp(c) || l < 1 || l > LEVELS) return viewHome();
  if (!levelOpen(c, l)) { toast('🔒', 'That level is still locked!'); location.hash = 'camp-' + c; return; }
  const list = levelPuzzles(c, l);
  let start = 0; if (!levelDone(c, l)) { start = list.findIndex(p => S.solved[p.id] == null); if (start < 0) start = 0; }
  startSession({ mode: 'level', camp: c, level: l, list, startAt: start, title: `${camp(c).name} · ${LEVEL_NAMES[l - 1]}`, back: '#camp-' + c });
}

function choicesFor(p) {
  if (p.options) return p.options;
  const rnd = seeded(p.id);
  const correct = display(p);
  let pool;
  if (/^\d+$/.test(p.answers[0])) {
    const n = +p.answers[0]; const s = new Set(); const deltas = shuffle([1, 2, -1, -2, 3, 5, 10, -3], rnd);
    for (const d of deltas) { if (n + d >= 0 && n + d !== n) s.add(String(n + d)); if (s.size >= 3) break; }
    pool = [...s];
  } else if (p.answers[0].length === 1) {
    const al = 'abcdefghijklmnopqrstuvwxyz', k = al.indexOf(p.answers[0]);
    pool = [1, 2, -1].map(d => al[(k + d + 26) % 26].toUpperCase());
  } else {
    const others = shuffle(DATA.puzzles.filter(q => q.id !== p.id && !q.options && !/^\d+$/.test(q.answers[0]) && q.answers[0].length > 1 && (q.camp === p.camp || Math.abs(q.camp - p.camp) <= 1)), rnd).map(display);
    pool = [...new Set(others)].filter(x => norm(x) !== norm(correct)).slice(0, 3);
  }
  return shuffle([p.answers[0].length === 1 ? correct.toUpperCase() : correct, ...pool], rnd);
}

function renderPlay() {
  const p = G.list[G.i];
  if (!p) return renderFinish();
  const P = G.P, campId = p.camp || G.camp || 1;
  const dots = G.list.map((q, k) => { const r = G.results[k]; return `<i class="${k === G.i ? 'now ' : ''}${r == null ? '' : r > 0 ? 's' : 'x'}"></i>`; }).join('');
  const textType = !['choice', 'anagram', 'ladder'].includes(p.type);
  const hintCost = [0, 5, 10][P.hints];
  app.innerHTML = `<div class="wrap camp-${campId}">
    <div class="playtop"><a class="back" href="${G.back}">← ${G.mode === 'level' ? 'Camp' : 'Back'}</a><span class="badge-type">${esc(G.title)}</span></div>
    <div class="dots" aria-label="Puzzle ${G.i + 1} of ${G.list.length}">${dots}</div>
    <article class="pcard" id="pcard">
      ${G.combo >= 2 ? `<span class="combo">🔥 Combo x${G.combo}${G.combo >= 3 ? ' · double coins!' : ''}</span>` : ''}
      <span class="badge-type">${TYPE_LABEL[p.type] || '🧩 Puzzle'}</span>
      <div class="prompt-row"><p class="prompt ${p.type.startsWith('limerick') ? 'lim' : ''}" id="ptext"></p>${canSpeak() ? `<button class="iconbtn speak" id="say" aria-label="Read the puzzle aloud">🔊</button>` : ''}</div>
      <div id="widget"></div>
      <div class="feedback ${P.bad ? 'bad' : ''}" id="fb" role="status"></div>
      ${P.done ? '' : `<div class="powers">
        ${P.hints < 3 ? `<button class="power" id="hintbtn" ${hintCost > S.coins ? 'disabled' : ''}>💡 Hint ${P.hints + 1} <span class="cost ${hintCost ? '' : 'free'}">${hintCost ? hintCost + ' 🪙' : 'free'}</span></button>` : ''}
        ${textType && !P.choices ? `<button class="power" id="choicebtn" ${S.coins < 15 ? 'disabled' : ''}>🎯 Show choices <span class="cost">15 🪙</span></button>` : ''}
        ${P.tries >= 3 || P.hints >= 3 ? `<button class="power" id="reveal">🙈 Show answer</button>` : `<button class="link" id="skip">Skip →</button>`}
      </div>`}
      <div class="hints">${p.hints.slice(0, P.hints).map((h, k) => `<p class="hint"><b>Hint ${k + 1}:</b> <span data-h="${k}"></span></p>`).join('')}</div>
      <div id="res"></div>
    </article>
    <div id="pipbox">${pip(P.msg || (G.i === 0 && !P.tries ? 'Read carefully. Every word is a clue!' : 'You can do it!'))}</div>
  </div>`;
  $('#ptext').textContent = p.prompt;
  $$('[data-h]').forEach(s => s.textContent = p.hints[+s.dataset.h]);
  $('#fb').textContent = P.fb || '';
  const say = $('#say'); if (say) say.onclick = () => speak(p.prompt + (p.options ? '. Is it ' + p.options.join(', or ') + '?' : ''));
  renderWidget(p);
  const hb = $('#hintbtn'); if (hb) hb.onclick = () => { const cost = [0, 5, 10][P.hints]; if (cost > S.coins) return; if (cost) addCoins(-cost); P.hints++; S.stats.hints++; SFX.tap(); P.msg = 'Here\'s a clue to help you!'; save(); renderPlay(); };
  const cb = $('#choicebtn'); if (cb) cb.onclick = () => { if (S.coins < 15) return; addCoins(-15); P.choices = true; SFX.tap(); save(); renderPlay(); };
  const rv = $('#reveal'); if (rv) rv.onclick = () => finishPuzzle(false);
  const sk = $('#skip'); if (sk) sk.onclick = () => { G.results[G.i] = 0; if (G.mode === 'level' && S.solved[p.id] == null) { S.solved[p.id] = 0; save(); } G.combo = 0; nextPuzzle(); };
  if (P.done) renderResult(p);
}

function renderWidget(p) {
  const w = $('#widget'), P = G.P;
  if (P.done) { w.innerHTML = ''; return; }
  if (p.type === 'choice' || P.choices) {
    const opts = choicesFor(p);
    w.innerHTML = `<div class="choices">${opts.map((o, k) => `<button class="choice ${P.wrongOpts && P.wrongOpts.includes(o) ? 'wrong' : ''}" data-k="${k}" ${P.wrongOpts && P.wrongOpts.includes(o) ? 'disabled' : ''}></button>`).join('')}</div>`;
    $$('.choice', w).forEach(b => { const o = opts[+b.dataset.k]; b.textContent = o; b.onclick = () => submit(o, b); });
    return;
  }
  if (p.type === 'anagram') {
    const n = p.letters.length;
    w.innerHTML = `<div class="slots">${Array.from({ length: n }, (_, k) => `<button class="slot ${P.slots[k] ? 'f' : ''}" data-s="${k}" aria-label="Slot ${k + 1}">${P.slots[k] ? esc(P.slots[k].ch) : ''}</button>`).join('')}</div>
      <div class="tiles">${P.tiles.map((t, k) => `<button class="tilel ${t.used ? 'used' : ''}" data-t="${k}" aria-label="Letter ${esc(t.ch)}">${esc(t.ch)}</button>`).join('')}</div>
      <div class="next-row" style="justify-content:center"><button class="btn ghost small" id="shuf">🔀 Shuffle</button><button class="btn ghost small" id="clr">↩ Clear</button></div>`;
    $$('.tilel', w).forEach(b => b.onclick = () => { const t = P.tiles[+b.dataset.t]; if (t.used) return; const free = Array.from({ length: n }, (_, k) => k).find(k => !P.slots[k]); if (free == null) return; P.slots[free] = t; t.used = true; SFX.tap(); renderWidget(p); if (P.slots.filter(Boolean).length === n) submit(P.slots.map(s => s.ch).join('')); });
    $$('.slot', w).forEach(b => b.onclick = () => { const k = +b.dataset.s, t = P.slots[k]; if (!t) return; t.used = false; P.slots[k] = null; renderWidget(p); });
    $('#shuf').onclick = () => { const free = shuffle(P.tiles.filter(t => !t.used)); let j = 0; P.tiles = P.tiles.map(t => t.used ? t : free[j++]); renderWidget(p); };
    $('#clr').onclick = () => { P.tiles.forEach(t => t.used = false); P.slots = []; renderWidget(p); };
    return;
  }
  if (p.type === 'ladder') {
    const words = [p.start, ...p.rungs.map(r => r.word), p.end];
    const firstOpen = P.rungs.findIndex(x => !x);
    w.innerHTML = `<div class="ladder">${words.map((wd, k) => {
      if (k === 0) return `<div class="rung"><span class="word">${esc(wd)}</span><span class="clue">Start here</span>${firstOpen === 0 ? `<span class="climber">${avatarEmoji()}</span>` : ''}</div>`;
      if (k === words.length - 1) return `<div class="rung end"><span class="word">${esc(wd)}</span><span class="clue">🚩 The top!</span></div>`;
      const r = p.rungs[k - 1], ok = P.rungs[k - 1];
      if (ok) return `<div class="rung ok"><span class="word">${markDiff(words[k - 1], wd)}</span><span class="clue">✓ ${esc(r.clue)}</span>${firstOpen === k ? `<span class="climber">${avatarEmoji()}</span>` : ''}</div>`;
      return `<div class="rung"><input data-r="${k - 1}" maxlength="${wd.length}" autocomplete="off" autocapitalize="characters" spellcheck="false" aria-label="Step ${k}: ${esc(r.clue)}" ${k - 1 === firstOpen ? '' : 'disabled'}><span class="clue">${esc(r.clue)}</span></div>`;
    }).join('')}</div><p class="note" style="text-align:center;margin-top:8px">Fill in each step from the bottom up. Each word changes one letter.</p>`;
    $$('input[data-r]', w).forEach(inp => {
      inp.addEventListener('input', () => {
        const k = +inp.dataset.r, want = p.rungs[k].word;
        if (inp.value.length < want.length) return;
        if (inp.value.toLowerCase() === want) { P.rungs[k] = true; SFX.right(); if (P.rungs.every(Boolean)) submit(p.end); else { renderWidget(p); const nx = $('input[data-r]:not([disabled])', w); nx && nx.focus(); } }
        else { P.tries++; SFX.wrong(); inp.parentElement.classList.remove('shake'); inp.select(); setFb(diffHint(words[k], inp.value, want), true); }
      });
    });
    const f = $('input[data-r]:not([disabled])', w); if (f && G.focus !== false) setTimeout(() => f.focus(), 50);
    return;
  }
  // text-entry types (riddle, cipher, number, sequence, hidden, emoji, limericks)
  let extra = '';
  if (p.type === 'cipher') extra = `<div class="code" aria-label="Secret code">${esc(p.code)}</div>${decoder(p)}`;
  const numeric = ['number', 'sequence'].includes(p.type) && /^\d+$/.test(p.answers[0]);
  w.innerHTML = `${extra}<form class="answer-row" id="af"><input id="ans" ${numeric ? 'inputmode="numeric"' : ''} autocomplete="off" spellcheck="false" placeholder="Type your answer" aria-label="Your answer"><button class="btn camp" type="submit">Check ✓</button></form>`;
  $('#af').onsubmit = e => { e.preventDefault(); submit($('#ans').value); };
  const sl = $('#shift', w); if (sl) sl.oninput = () => { P.shift = +sl.value; const d = $('.decoder', w); d.outerHTML = decoder(p); renderWidgetDecoderBind(p); };
  if (G.focus !== false) setTimeout(() => { const a = $('#ans'); a && a.focus({ preventScroll: true }); }, 50);
}
function renderWidgetDecoderBind(p) { const sl = $('#shift'); if (sl) { sl.oninput = () => { G.P.shift = +sl.value; $('.decoder').outerHTML = decoder(p); renderWidgetDecoderBind(p); }; sl.focus(); } }
function markDiff(a, b) { return b.split('').map((ch, i) => a[i] !== ch ? `<span class="diff">${esc(ch)}</span>` : esc(ch)).join(''); }
function diffHint(prev, guess, want) {
  guess = guess.toLowerCase();
  const changes = guess.split('').filter((ch, i) => ch !== prev[i]).length;
  if (changes !== 1) return `Remember: change exactly one letter of ${prev.toUpperCase()}.`;
  return `${guess.toUpperCase()} isn't the word for this clue. Try another letter!`;
}
function decoder(p) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const half = (top, bot, cls) => [0, 13].map(o => `<div class="row">${top.slice(o, o + 13).map(c => `<span>${c}</span>`).join('')}</div><div class="row ${cls}">${bot.slice(o, o + 13).map(c => `<span>${c}</span>`).join('')}</div><div class="sep"></div>`).join('');
  if (p.method === 'a1z26') return `<div class="decoder" aria-label="Number decoder">${half(A.map((_, i) => i + 1), A, 'b')}</div>`;
  if (p.method === 'atbash') return `<div class="decoder" aria-label="Mirror decoder">${half(A, A.slice().reverse(), 'b')}<p class="note">Top letter in the code → bottom letter in the answer.</p></div>`;
  if (p.method === 'caesar' || p.method === 'reverse-caesar') {
    const k = G.P.shift || 0, bot = A.map((_, i) => A[(i - k + 26) % 26]);
    return `<div class="decoder" aria-label="Shift decoder wheel">${half(A, bot, 'b')}<label for="shift">🎡 Decoder shift: <b>${k}</b><input type="range" id="shift" min="0" max="25" value="${k}"></label><p class="note">Slide to the shift number. Find each code letter on top, and read the gold letter under it.</p></div>`;
  }
  return `<p class="note" style="margin-bottom:10px">Tip: start reading from the end!</p>`;
}
function setFb(msg, bad) { G.P.fb = msg; G.P.bad = bad; const f = $('#fb'); if (f) { f.textContent = msg; f.className = 'feedback' + (bad ? ' bad' : ''); } }
function setPip(msg) { G.P.msg = msg; const b = $('#pipbox'); if (b) b.innerHTML = pip(msg); }

function submit(guess, btn) {
  const p = G.list[G.i], P = G.P; if (P.done) return;
  const r = check(p, guess);
  if (r.empty) { setFb('Type an answer first!', true); return; }
  if (r.ok) { if (r.close) P.close = r.close; finishPuzzle(true); return; }
  P.tries++; SFX.wrong();
  const card = $('#pcard'); if (card) { card.classList.remove('shake'); void card.offsetWidth; card.classList.add('shake'); }
  if (p.type === 'choice' || P.choices) { P.wrongOpts = [...(P.wrongOpts || []), guess]; }
  if (p.type === 'anagram') { P.tiles.forEach(t => t.used = false); P.slots = []; }
  G.combo = 0;
  setPip(P.tries >= 2 && P.hints < 3 ? 'Tricky one! Try a 💡 hint.' : PIP_WRONG[P.tries % PIP_WRONG.length]);
  setFb(p.type === 'anagram' ? 'Not quite. Try a different order!' : 'Not quite. Try again!', true);
  if (p.type === 'choice' || P.choices || p.type === 'anagram' || P.tries === 3) { G.focus = false; renderPlay(); G.focus = true; setFb(G.P.fb, true); }
  else { const a = $('#ans'); if (a) { a.select(); } }
}

function finishPuzzle(solved) {
  const p = G.list[G.i], P = G.P; P.done = true; P.fb = ''; P.bad = false;
  let stars = 0;
  if (solved) { const pen = P.hints + P.tries + (P.choices ? 1 : 0); stars = pen === 0 ? 3 : pen <= 1 ? 2 : 1; }
  P.stars = stars; G.results[G.i] = stars;
  let coins = 0, xp = 0;
  const prev = G.mode === 'level' ? S.solved[p.id] : null;
  if (solved) {
    G.combo = stars === 3 ? G.combo + 1 : 0;
    S.stats.comboMax = Math.max(S.stats.comboMax, G.combo);
    const base = [0, 3, 6, 10][stars], baseXp = [5, 15, 25, 35][stars];
    if (G.mode === 'level' && prev != null) { coins = Math.max(1, base - [0, 3, 6, 10][prev]); xp = Math.max(5, baseXp - [5, 15, 25, 35][prev]); }
    else { coins = base; xp = baseXp; }
    if (G.combo >= 3) coins *= 2;
    if (G.mode !== 'level' || prev == null) S.stats.solved++;
    if (stars === 3 && (G.mode !== 'level' || prev == null || prev < 3)) S.stats.three++;
    if (p.type === 'cipher') S.stats.ciphers++;
    if (p.type === 'anagram' || p.type === 'ladder') S.stats.words++;
    if (G.mode === 'bonus') S.stats.ai++;
    touchStreak();
    SFX.right(); confetti(stars === 3 ? 50 : 24);
  } else { G.combo = 0; xp = 2; }
  if (G.mode === 'level') S.solved[p.id] = Math.max(prev ?? 0, stars);
  P.coins = coins; P.xp = xp; G.coins += coins; G.xp += xp;
  P.msg = solved ? PIP_RIGHT[Math.floor(Math.random() * PIP_RIGHT.length)] : "That was a tough one. Now you know the trick!";
  save();
  renderPlay();
  const card = $('#pcard'); if (card && solved) card.classList.add('win');
  addCoins(coins, $('#res')); addXp(xp);
  checkBadges();
}
function renderResult(p) {
  const P = G.P, solved = P.stars > 0;
  const res = $('#res');
  res.innerHTML = `<div class="result ${solved ? '' : 'miss'}">
    <h3>${solved ? '🎉 That\'s it!' : '🔑 The answer is'} <span class="answord"></span> ${solved ? starStr(P.stars) : ''}</h3>
    ${P.close ? `<p class="note">So close! It's spelled <b class="closeword"></b>.</p>` : ''}
    <div class="earn">${P.coins ? `<span class="pill coins">+${P.coins} 🪙</span>` : ''}<span class="pill">+${P.xp} XP</span>${G.combo >= 3 ? `<span class="pill fire">🔥 x${G.combo} combo</span>` : ''}</div>
    <p class="expl"></p>
    <div class="next-row">${canSpeak() ? `<button class="btn ghost small" id="sayx">🔊 Explain</button>` : ''}<button class="btn camp" id="next">${G.i + 1 >= G.list.length ? 'Finish 🏁' : 'Next puzzle →'}</button></div>
  </div>`;
  $('.answord', res).textContent = solved ? '' : display(p);
  if (P.close) $('.closeword', res).textContent = P.close;
  $('.expl', res).textContent = p.explanation;
  const sx = $('#sayx'); if (sx) sx.onclick = () => speak(p.explanation);
  $('#next').onclick = nextPuzzle;
  setTimeout(() => { $('#next') && $('#next').focus({ preventScroll: true }); res.scrollIntoView({ block: 'nearest', behavior: reduced() ? 'auto' : 'smooth' }); }, 80);
}
function nextPuzzle() { G.i++; newPuzzle(); renderPlay(); window.scrollTo({ top: 0 }); }

function renderFinish() {
  const total = G.results.reduce((a, b) => a + (b || 0), 0), max = G.list.length * 3, solvedN = G.results.filter(r => r > 0).length;
  let bonus = 0, title = 'Level complete!', extra = '';
  if (G.mode === 'level') {
    const key = lkey(G.camp, G.level), was = levelDone(G.camp, G.level);
    const allSeen = G.list.every(p => S.solved[p.id] != null);
    if (allSeen) {
      S.levels[key] = { done: true, stars: levelStars(G.camp, G.level) };
      if (!was) { bonus = 20 + (S.levels[key].stars >= 24 ? 30 : 0); if (G.level === LEVELS) { bonus += 50; extra = `🏕️ You finished ${camp(G.camp).name} camp!` + (G.camp < 5 ? ` ${camp(G.camp + 1).name} is now open.` : ' You are a Summit Legend!'); } }
    }
  } else if (G.mode === 'daily') {
    title = 'Daily Challenge complete!';
    if (!(S.daily.date === today() && S.daily.done)) { bonus = 40 + total; S.daily = { date: today(), done: true }; S.stats.daily++; }
  } else if (G.mode === 'bonus') title = 'Fresh puzzles complete!';
  save();
  const nl = nextLevelToPlay();
  const starsShown = Math.round(total / max * 3);
  app.innerHTML = `<div class="wrap camp-${G.camp || 1}"><div class="finish">
    <div class="chest" aria-hidden="true">${bonus ? '🎁' : '🏆'}</div>
    <h1>${title}</h1>
    <div class="bigstars" aria-label="${starsShown} stars">${[0, 1, 2].map(i => `<span style="${i < starsShown ? '' : 'filter:grayscale(1);opacity:.3'}">⭐</span>`).join('')}</div>
    <p style="font-size:19px">You solved <b>${solvedN}</b> of ${G.list.length} and earned <b>${total}</b> of ${max} stars.</p>
    ${extra ? `<p style="font-size:19px;margin-top:8px"><b>${esc(extra)}</b></p>` : ''}
    <div class="loot"><span class="pill coins" id="lootc">+${G.coins + bonus} 🪙</span><span class="pill">+${G.xp} XP</span>${bonus ? `<span class="pill fire">🎁 Chest bonus ${bonus}</span>` : ''}</div>
    <div class="cta-row" style="justify-content:center">
      ${G.mode === 'level' && nl ? `<a class="btn" href="#play-${nl[0]}-${nl[1]}">Next: ${esc(camp(nl[0]).name)} ${LEVEL_NAMES[nl[1] - 1]} →</a>` : ''}
      <a class="btn ghost" href="${G.mode === 'level' ? '#camp-' + G.camp : '#'}">${G.mode === 'level' ? 'Back to camp' : 'Back home'}</a>
      ${G.mode === 'level' && total < max ? `<button class="btn ghost" id="again">↻ Play again for stars</button>` : ''}
    </div></div>
    ${pip(total === max ? 'A perfect climb! Incredible!' : 'Great climbing! Replay any time to win more stars.')}</div>`;
  if (bonus) { addCoins(bonus, $('#lootc')); }
  SFX.level(); confetti(120);
  const ag = $('#again'); if (ag) ag.onclick = () => startSession({ ...G, startAt: 0, results: [], coins: 0, xp: 0, combo: 0 });
  checkBadges(); renderHud();
}

/* ---------------- daily ---------------- */
function viewDaily() {
  const rnd = seeded('daily-' + today());
  const pool = DATA.puzzles.filter(p => campOpen(p.camp));
  const list = shuffle(pool, rnd).slice(0, 5);
  const done = S.daily.date === today() && S.daily.done;
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <div class="finish" style="margin-top:8px"><div class="chest">📅</div><h1>Daily Challenge</h1>
    <p style="font-size:19px;margin:8px 0">5 mixed puzzles from the camps you've reached. They change every day!</p>
    <p class="note">${done ? 'You already won today\'s chest. Come back tomorrow for a new one. You can still play for fun.' : 'Finish them to open a 🎁 treasure chest worth 40+ coins and keep your 🔥 streak alive.'}</p>
    <div class="cta-row" style="justify-content:center"><button class="btn gold" id="go">${done ? 'Play again' : 'Start the challenge'} ▶</button></div></div></div>`;
  $('#go').onclick = () => startSession({ mode: 'daily', list, title: 'Daily Challenge', back: '#daily' });
}

/* ---------------- speed climb ---------------- */
let SP = null;
function viewSpeed() {
  clearInterval(SP && SP.timer);
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <div class="finish" style="margin-top:8px"><div class="chest">⚡</div><h1>Speed Climb</h1>
    <p style="font-size:19px;margin:8px 0">Answer as many as you can in <b>60 seconds</b>. Every right answer climbs you higher. Wrong answers cost 3 seconds!</p>
    <p class="note">Your best: <b>${S.speedBest}</b>. Each point earns 2 coins.</p>
    <div class="cta-row" style="justify-content:center"><button class="btn" id="go">Ready, set, go! ▶</button></div></div></div>`;
  $('#go').onclick = startSpeed;
}
function speedPool() {
  return shuffle(DATA.puzzles.filter(p => campOpen(p.camp) && !['ladder', 'cipher'].includes(p.type) && p.prompt.length < 220));
}
function startSpeed() {
  SP = { score: 0, end: Date.now() + 60000, pool: speedPool(), k: 0, timer: 0 };
  SP.timer = setInterval(() => { const left = SP.end - Date.now(); const bar = $('#tbar'); if (bar) bar.style.width = Math.max(0, left / 600) + '%'; const tl = $('#tleft'); if (tl) tl.textContent = Math.max(0, Math.ceil(left / 1000)); if (left <= 10000 && left > 0 && Math.ceil(left / 1000) !== SP.lastTick) { SP.lastTick = Math.ceil(left / 1000); SFX.tick(); } if (left <= 0) endSpeed(); }, 200);
  speedQ();
}
function speedQ() {
  if (location.hash !== '#speed') { clearInterval(SP.timer); return; }
  if (SP.k >= SP.pool.length) { SP.pool = speedPool(); SP.k = 0; }
  const p = SP.pool[SP.k++];
  const opts = p.type === 'anagram' ? shuffle([p.answers[0], ...shuffle(DATA.puzzles.filter(q => q.type === 'anagram' && q.id !== p.id)).slice(0, 3).map(q => q.answers[0])]).map(s => s.toUpperCase()) : choicesFor(p);
  const correct = p.type === 'anagram' ? p.answers[0].toUpperCase() : null;
  const prompt = p.type === 'anagram' ? `${p.prompt}\n\n${p.letters.split('').join(' ')}` : p.prompt;
  app.innerHTML = `<div class="wrap camp-${p.camp}">
    <div class="playtop"><span class="badge-type">⚡ Speed Climb</span><span class="pill">⏱️ <span id="tleft">60</span>s</span><span class="pill coins">Score ${SP.score}</span></div>
    <div class="timer"><i id="tbar" style="width:${Math.max(0, (SP.end - Date.now()) / 600)}%"></i></div>
    <article class="pcard" id="pcard"><span class="badge-type">${TYPE_LABEL[p.type] || '🧩'}</span><p class="prompt" id="ptext" style="margin:12px 0 16px"></p>
    <div class="choices">${opts.map((o, k) => `<button class="choice" data-k="${k}"></button>`).join('')}</div></article></div>`;
  $('#ptext').textContent = prompt;
  $$('.choice').forEach(b => { const o = opts[+b.dataset.k]; b.textContent = o; b.onclick = () => {
    const ok = correct ? o === correct : check(p, o).ok;
    if (ok) { SP.score++; SFX.right(); b.classList.add('right'); }
    else { SP.end -= 3000; SFX.wrong(); b.classList.add('wrong'); $$('.choice').forEach(x => { const v = opts[+x.dataset.k]; if (correct ? v === correct : check(p, v).ok) x.classList.add('right'); }); }
    $$('.choice').forEach(x => x.disabled = true);
    setTimeout(() => { if (Date.now() < SP.end) speedQ(); }, ok ? 350 : 900);
  }; });
}
function endSpeed() {
  clearInterval(SP.timer); if (SP.over) return; SP.over = true;
  const best = SP.score > S.speedBest; if (best) S.speedBest = SP.score;
  S.stats.speedRuns++; if (SP.score) touchStreak(); save();
  app.innerHTML = `<div class="wrap"><div class="finish"><div class="chest">${best ? '🥇' : '⏱️'}</div><h1>${best ? 'New best score!' : "Time's up!"}</h1>
    <div class="bigscore">${SP.score}</div><p style="font-size:19px">puzzles solved · best ${S.speedBest}</p>
    <div class="loot"><span class="pill coins" id="lootc">+${SP.score * 2} 🪙</span><span class="pill">+${SP.score * 5} XP</span></div>
    <div class="cta-row" style="justify-content:center"><button class="btn" id="again">⚡ Go again</button><a class="btn ghost" href="#">Home</a></div></div></div>`;
  addCoins(SP.score * 2, $('#lootc')); addXp(SP.score * 5); if (best) confetti(100); SFX.level();
  $('#again').onclick = () => { SP = null; startSpeed(); };
  checkBadges();
}

/* ---------------- badges & shop ---------------- */
function viewBadges() {
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <div class="section-title"><h1>Badges</h1><span class="pill">🏅 ${Object.keys(S.badges).length}/${BADGES.length}</span></div>
    <div class="badges">${BADGES.map(b => `<div class="bdg ${S.badges[b.id] ? 'on' : 'off'}"><span class="e">${b.e}</span><b>${b.n}</b><small>${b.d}</small></div>`).join('')}</div>
    ${pip('Every badge is a new adventure. Which one will you win next?')}</div>`;
}
function viewShop() {
  const hatOn = id => S.hat === id, avaOn = e => S.avatar === e;
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <div class="section-title"><h1>Gear Shop</h1><span class="pill coins">🪙 ${S.coins}</span></div>
    <div class="player" style="margin-top:0">${ava(true)}<div><h2>Your climber</h2><p class="note">Buy gear with coins you earn from puzzles. Tap to wear it.</p></div></div>
    <div class="section-title"><h2>Hats</h2></div>
    <div class="shopgrid">${SHOP.filter(i => i.kind === 'hat').map(i => item(i, S.owned.includes(i.id), hatOn(i.id))).join('')}
      <div class="item ${!S.hat ? 'eq' : ''}"><span class="e">🙂</span><b>No hat</b><button class="btn ghost small" data-wear="">${!S.hat ? 'Wearing' : 'Wear'}</button></div></div>
    <div class="section-title"><h2>Climbers</h2></div>
    <div class="shopgrid">${AVATARS.map(a => `<div class="item ${avaOn(a) ? 'eq' : ''}"><span class="e">${a}</span><b>Free</b><button class="btn ghost small" data-ava="${a}">${avaOn(a) ? 'Chosen' : 'Choose'}</button></div>`).join('')}
      ${SHOP.filter(i => i.kind === 'ava').map(i => item(i, S.owned.includes(i.id), avaOn(i.e))).join('')}</div></div>`;
  $$('[data-buy]').forEach(b => b.onclick = () => {
    const it = SHOP.find(i => i.id === b.dataset.buy); if (S.coins < it.cost) { toast('🪙', `You need ${it.cost - S.coins} more coins. Solve more puzzles!`); return; }
    S.coins -= it.cost; S.stats.spent += it.cost; S.owned.push(it.id); if (it.kind === 'hat') S.hat = it.id; else S.avatar = it.e;
    SFX.badge(); confetti(60); toast(it.e, `You got the ${it.n}!`); save(); checkBadges(); renderHud(); viewShop();
  });
  $$('[data-wear]').forEach(b => b.onclick = () => { S.hat = b.dataset.wear; SFX.tap(); save(); renderHud(); viewShop(); });
  $$('[data-ava]').forEach(b => b.onclick = () => { S.avatar = b.dataset.ava; SFX.tap(); save(); renderHud(); viewShop(); });
}
function item(i, own, on) {
  return `<div class="item ${on ? 'eq' : ''}"><span class="e">${i.e}</span><b>${i.n}</b>${own
    ? (i.kind === 'hat' ? `<button class="btn ghost small" data-wear="${i.id}">${on ? 'Wearing' : 'Wear'}</button>` : `<button class="btn ghost small" data-ava="${i.e}">${on ? 'Chosen' : 'Choose'}</button>`)
    : `<button class="btn gold small" data-buy="${i.id}" ${S.coins < i.cost ? 'aria-disabled="true"' : ''}>🪙 ${i.cost}</button>`}</div>`;
}

/* ---------------- themes ---------------- */
function miniScene() {
  return `<svg viewBox="0 0 200 92" aria-hidden="true"><circle cx="30" cy="24" r="11" style="fill:var(--sun)"/>
    <path d="M0 92V58l34-26 26 22 28-30 46 40 50-30 16 12v46Z" style="fill:var(--bk2)" opacity=".8"/>
    <path d="M12 92 88 36l24 12 46-36 42 64v16Z" style="fill:var(--mt1)"/><path d="M158 12l-14 14 6-2 5 4 5-4 5 3 3 1Z" style="fill:var(--snow)"/>
    <path d="M158 12 200 76v16h-48Z" fill="#000" opacity=".12"/></svg>`;
}
function viewThemes() {
  const cur = S.theme || 'sky';
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <div class="section-title"><h1>Themes</h1></div>
    <p class="muted" style="margin:-4px 0 16px">Tap a theme to change the colours of the whole mountain. Change it as often as you like!</p>
    <div class="skins">${SKINS.map(k => `<button class="skin" data-skin="${k.id}" data-pick="${k.id}" aria-pressed="${k.id === cur}">${miniScene()}
      <span class="sk-body"><span><b>${k.n}</b><small>${k.d}</small></span>${k.id === cur ? '<span class="on">✓ On</span>' : `<span class="dots3"><i style="background:var(--coral)"></i><i style="background:var(--gold)"></i><i style="background:var(--mt1)"></i></span>`}</span></button>`).join('')}</div>
    ${pip('Pick the colours that make you happy. Your puzzles stay the same!')}</div>`;
  $$('[data-pick]').forEach(b => b.onclick = () => {
    S.theme = b.dataset.pick; applySkin(); save(); SFX.tap(); checkBadges(); renderHud(); viewThemes();
  });
}

/* ---------------- grown-ups ---------------- */
function viewGrownups() {
  app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a>
    <h1 style="margin:8px 0 14px">For grown-ups</h1>
    <div class="panel">
      <div class="toggle"><span><b>Sound effects</b><small>Chimes for right answers, coins and level-ups.</small></span><button class="switch" role="switch" id="t-sound" aria-checked="${S.sound}" aria-label="Sound effects"></button></div>
      <div class="toggle"><span><b>Unlock everything</b><small>Open every camp and level, so older kids can jump straight to their age group.</small></span><button class="switch" role="switch" id="t-unlock" aria-checked="${S.unlockAll}" aria-label="Unlock everything"></button></div>
      <div class="toggle"><span><b>Explorer</b><small>Name: <span id="gname"></span> · ${avatarEmoji()}</small></span><button class="btn ghost small" id="rename">Change</button></div>
    </div>
    <div class="panel" style="margin-top:16px">
      <h3>How it works</h3>
      <p class="note" style="margin-top:6px">There are 5 camps with 4 levels of 8 puzzles each (160 puzzles), from simple riddles for 6-year-olds to ciphers and logic for 12-year-olds. Kids earn stars (fewer hints = more stars), coins to spend on gear, XP ranks, badges and a daily streak. Hints are always available: the first is free and later ones cost a few coins, so kids think before asking. Nothing here costs real money.</p>
      <p class="note" style="margin-top:8px">Progress is saved to your Claude account when you're signed in, so it follows you between devices. Otherwise it is kept in this browser only.</p>
    </div>
    <div class="panel" style="margin-top:16px"><h3>Start over</h3><p class="note" style="margin:6px 0 10px">Erase all stars, coins, badges and gear.</p>
      <div id="resetbox"><button class="btn ghost small" id="reset">Reset progress…</button></div></div>
  </div>`;
  $('#gname').textContent = S.name;
  $('#t-sound').onclick = () => { S.sound = !S.sound; save(); renderHud(); viewGrownups(); };
  $('#t-unlock').onclick = () => { S.unlockAll = !S.unlockAll; save(); viewGrownups(); };
  $('#rename').onclick = () => { location.hash = 'welcome'; };
  $('#reset').onclick = () => {
    $('#resetbox').innerHTML = `<p style="font-weight:800;margin-bottom:8px">Are you sure? This can't be undone.</p><button class="btn small" id="yes">Yes, erase it all</button> <button class="btn ghost small" id="no">Cancel</button>`;
    $('#no').onclick = viewGrownups;
    $('#yes').onclick = () => { const keep = { name: '', avatar: '' }; S = { ...DEF(), ...keep, updated: Date.now() }; applySkin(); save(); location.hash = ''; route(); };
  };
}

/* ---------------- fresh AI puzzles ---------------- */
let SAMPLE = null, aiCtl = null;
const SERVER = !window.claude && /^https?:$/.test(location.protocol); // e.g. Netlify: use the serverless function
const AI = () => !!(SAMPLE || SERVER);
function viewBonus(id) {
  if (!AI()) { app.innerHTML = `<div class="wrap"><a class="back" href="#">← Home</a><div class="panel" style="margin-top:10px"><h2>Fresh puzzles</h2><p class="note" style="margin-top:8px">Brand-new puzzles can be made when Puzzle Peaks is opened inside Claude. Every built-in puzzle still works here!</p></div></div>`; return; }
  const open = DATA.camps.filter(c => campOpen(c.id));
  const c = camp(id) || open[open.length - 1];
  app.innerHTML = `<div class="wrap camp-${c.id}"><a class="back" href="#">← Home</a>
    <div class="finish" style="margin-top:8px"><div class="chest"><span class="spin">✨</span></div><h1>Fresh puzzles</h1>
    <p style="font-size:19px;margin:8px 0">Claude will invent ${SAMPLE ? 5 : 6} brand-new puzzles that nobody has ever solved before.</p>
    <div class="cta-row" style="justify-content:center">${open.map(x => `<button class="btn ${x.id === c.id ? 'camp' : 'ghost'} small" data-c="${x.id}">${x.emoji} ${esc(x.name)}</button>`).join('')}</div>
    <div class="cta-row" style="justify-content:center"><button class="btn gold" id="gen">✨ Make my puzzles</button></div>
    <p class="note" id="aistat" role="status"></p></div></div>`;
  $$('[data-c]').forEach(b => b.onclick = () => { location.hash = 'bonus-' + b.dataset.c; });
  $('#gen').onclick = () => generate(c);
}
async function generate(c) {
  const btn = $('#gen'), st = $('#aistat'); btn.disabled = true;
  const lines = ['Dreaming up brand-new riddles…', 'Sprinkling in some rhymes…', 'Double-checking they are kid-friendly…', 'Almost ready…']; let li = 0;
  st.textContent = lines[0]; const iv = setInterval(() => { li = Math.min(li + 1, lines.length - 1); st.textContent = lines[li]; }, 4000);
  aiCtl = new AbortController();
  const prompt = `You write puzzles for a children's puzzle game called Puzzle Peaks.
Write exactly 5 NEW, original, kind, age-appropriate puzzles for children aged ${c.ageRange} in the "${c.name}" camp, whose theme is: ${c.tagline}.
Every puzzle must have exactly one clearly correct answer that a child could reasonably reach. No scary, violent or sad content. British or American spelling are both fine.
Mix these types: "riddle" (the child types a short answer of 1-3 words) and "choice" (4 options, exactly one correct).
Reply with ONLY a JSON array of 5 objects shaped like:
{"type":"riddle","prompt":"...","answers":["main answer","other accepted spelling"],"hints":["gentle hint","stronger hint","almost-gives-it-away hint"],"explanation":"one or two sentences explaining the answer"}
or
{"type":"choice","prompt":"...","options":["A","B","C","D"],"answers":["the correct option, copied exactly"],"hints":["...","...","..."],"explanation":"..."}`;
  try {
    const out = SAMPLE ? await SAMPLE.json(prompt, { signal: aiCtl.signal, cache: false, modelTier: 'default' }) : await fromServer(c, aiCtl.signal);
    const list = (Array.isArray(out) ? out : []).map((q, k) => clean(q, c, k)).filter(Boolean);
    clearInterval(iv);
    if (list.length < 3) { st.textContent = "Hmm, those puzzles didn't come out right. Please try again."; btn.disabled = false; return; }
    startSession({ mode: 'bonus', camp: c.id, list, title: `✨ Fresh ${c.name} puzzles`, back: '#bonus-' + c.id });
  } catch (e) {
    clearInterval(iv); btn.disabled = false;
    const code = e && e.code;
    st.textContent = code === 'not_granted' || code === 'sampling_disabled' ? 'Fresh puzzles are switched off here. The built-in puzzles still work!' : code === 'rate_limited' ? 'Lots of puzzles made already! Try again in a little while.' : code === 'cancelled' || (e && e.name === 'AbortError') ? '' : (e && e.code === 'server' && e.message) || "Couldn't make new puzzles right now. Please try again.";
    if (code === 'not_granted' || code === 'sampling_disabled') btn.hidden = true;
  }
}
async function fromServer(c, signal) {
  const one = async () => {
    const r = await fetch('/.netlify/functions/generate-puzzles', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ camp: c.id, count: 3 }), signal });
    let body = null; try { body = await r.json(); } catch {}
    if (!r.ok) throw { code: r.status === 429 ? 'rate_limited' : 'server', message: body && typeof body.error === 'string' ? body.error : '' };
    return body && Array.isArray(body.puzzles) ? body.puzzles : [];
  };
  const res = await Promise.allSettled([one(), one()]);
  const ok = res.filter(x => x.status === 'fulfilled').flatMap(x => x.value);
  if (!ok.length) { const err = res.find(x => x.status === 'rejected'); throw err ? err.reason : { code: 'server' }; }
  return ok;
}
function clean(q, c, k) {
  if (!q || typeof q !== 'object') return null;
  const str = (v, n = 400) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const type = q.type === 'choice' ? 'choice' : 'riddle';
  const prompt = str(q.prompt, 500); const answers = (Array.isArray(q.answers) ? q.answers : []).map(a => str(a, 60)).filter(Boolean);
  let hints = (Array.isArray(q.hints) ? q.hints : []).map(h => str(h, 200)).filter(Boolean).slice(0, 3);
  while (hints.length < 3) hints.push('Read the puzzle again slowly. Every word is a clue!');
  if (!prompt || !answers.length) return null;
  const p = { id: `ai-${c.id}-${Date.now()}-${k}`, camp: c.id, level: 0, type, prompt, answers: answers.map(a => a.toLowerCase()), hints, explanation: str(q.explanation, 400) || 'Great thinking!', skill: 'knowledge' };
  if (type === 'choice') {
    const opts = (Array.isArray(q.options) ? q.options : []).map(o => str(o, 80)).filter(Boolean).slice(0, 4);
    const right = opts.find(o => o.toLowerCase() === answers[0].toLowerCase()) || opts.find(o => norm(o) && norm(o) === norm(answers[0]));
    if (opts.length < 2 || !right) return null;
    p.options = opts; p.answers = [right.toLowerCase()];
  }
  return p;
}

/* ---------------- router ---------------- */
function route() {
  if (!DATA) return;
  if (SP && SP.timer && location.hash !== '#speed') clearInterval(SP.timer);
  if (aiCtl && !location.hash.startsWith('#bonus')) { try { aiCtl.abort(); } catch {} aiCtl = null; }
  const h = location.hash.replace(/^#/, '');
  renderHud();
  if (!S.name || h === 'welcome') { hud.hidden = !S.name; return viewWelcome(); }
  let m;
  if ((m = h.match(/^camp-(\d)$/))) viewCamp(+m[1]);
  else if ((m = h.match(/^play-(\d)-(\d)$/))) viewPlay(+m[1], +m[2]);
  else if (h === 'daily') viewDaily();
  else if (h === 'speed') viewSpeed();
  else if (h === 'badges') viewBadges();
  else if (h === 'shop') viewShop();
  else if (h === 'themes') viewThemes();
  else if (h === 'grownups') viewGrownups();
  else if ((m = h.match(/^bonus(?:-(\d))?$/))) viewBonus(m && m[1] ? +m[1] : currentCamp());
  else viewHome();
  if (!h.startsWith('play-')) window.scrollTo({ top: 0 });
}
addEventListener('hashchange', route);

/* ---------------- boot ---------------- */
fetch('puzzles.json').then(r => r.json()).then(d => {
  DATA = d; route(); checkBadges();
}).catch(() => { app.innerHTML = '<div class="wrap"><div class="panel"><h2>Oh no!</h2><p>The puzzles could not be loaded. Please refresh the page.</p></div></div>'; });
setTimeout(async () => {
  if (!window.claude || !claude.use) return;
  initCloud();
  try { TTS = await claude.use('tts'); } catch {}
  try {
    SAMPLE = await claude.use('sample');
    if (SAMPLE && DATA) { const t = $('#bonusTile'); if (t) t.hidden = false; else if (/^#?(camp-\d)?$/.test(location.hash)) route(); }
  } catch {}
}, 0);
}
