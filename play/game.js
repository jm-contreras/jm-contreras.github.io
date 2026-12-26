(() => {
const $ = s => document.querySelector(s), app = $('#app');
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem('sc:' + k)); } catch { return null; } },
  set(k, v) { try { localStorage.setItem('sc:' + k, JSON.stringify(v)); } catch {} },
};
const rnd = n => Math.floor(Math.random() * n);
const esc = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const LETTERS = 'BCDFGHJKLMNPQRTVWXYZ';
const uid = () => Array.from(crypto.getRandomValues(new Uint8Array(8)), b => b.toString(16).padStart(2, '0')).join('');

const COLORS = ['#1c1a24', '#8a8794', '#f2452f', '#ff9d2e', '#ffd935', '#2fae5a', '#2f7bf2', '#8b4be0', '#ff8fc0', '#9a5b34'];
const HUES = ['#ff7a66', '#7fd4ff', '#8ee08a', '#ffb0d6', '#c3a6ff', '#ffb14d', '#66dccb', '#f3e36b', '#b9c4d6', '#e0a37e', '#9ab6ff', '#d7ec7a'];
const SIZES = [8, 20, 46];
const MAX = 12;
const IDEAS = `A cat driving a bus|Grandma winning a skateboard contest|A penguin at the beach|Santa stuck in a revolving door|A giraffe in an elevator|A very fancy sandwich|Two llamas getting married|A shark at the dentist|Dad fighting a tent|A snowman on vacation|A chicken crossing the finish line|An octopus doing the dishes|A dinosaur eating spaghetti|A ghost afraid of the dark|A bear stealing a picnic|A robot learning to dance|A dog walking its human|Someone sneezing on a birthday cake|A turtle getting a speeding ticket|The moon taking a nap|A pirate looking for his glasses|A cow jumping on a trampoline|A wizard who ran out of toilet paper|A flamingo doing yoga|A burrito wearing a blanket|Aliens discovering leftovers|A T. rex making the bed|A mermaid at the car wash|A sloth late for work|Bigfoot taking a selfie|A potato running for president|A hamster lifting weights|Falling asleep at the dinner table|A crab playing the drums|A knight riding a vacuum cleaner|An avocado breaking up with toast|A reindeer in a traffic jam|A baby bossing everyone around|A frog in a business meeting|A haunted refrigerator|A squirrel robbing a bank|A volcano erupting popcorn|Someone singing too loud in the shower|A unicorn stuck in a tree|A snail winning a race|An elephant hiding behind a lamp|A vampire at the salad bar|A grumpy cloud|A raccoon opening presents|A horse on a video call|A cactus asking for a hug|A bee allergic to flowers|Losing a fight with a jar|A goldfish walking a dog|A monkey cutting someone's hair|A duck in cowboy boots|The world's worst magician|A pizza delivered to the moon|A very tall man in a very small car|A goose chasing a mailman`.split('|');
const idea = () => IDEAS[rnd(IDEAS.length)];

const me = store.get('me') || { id: uid(), name: '' };
store.set('me', me);
let room = null, isHost = false, send = null, up = 0;
let S = null, lastS = 0;          // latest state from the host
let G = null;                     // full game, host only
let pages = {}, asked = {};       // revealed pages this phone has
let task = null, sub = null;      // the page to work from; my submitted page
let screen = '', deadline = 0, pad = null;

// ---------- checks on anything that arrives from another phone ----------
const text = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
function cleanPage(p) {
  if (!p || typeof p !== 'object') return null;
  const out = { k: p.k === 'd' ? 'd' : 't', by: String(p.by || '').slice(0, 32), auto: !!p.auto };
  if (out.k === 't') out.v = text(p.v, 90);
  else out.v = (Array.isArray(p.v) ? p.v : []).slice(0, 3000).filter(s => s && Array.isArray(s.p)).map(s => ({
    c: s.c === -1 ? -1 : (s.c | 0) % COLORS.length, w: (s.w | 0) % SIZES.length, p: s.p.slice(0, 20000).map(n => Math.max(0, Math.min(1000, n | 0))) }));
  return out;
}

// ---------- host ----------
const save = () => store.set('host', { at: Date.now(), G });
const holder = (i, r) => { const n = G.ord.length; return ((i - r) % n + n) % n; };
const pub = () => ({
  t: 'state', seq: G.seq = Math.max(Date.now(), G.seq + 1), gid: G.gid, phase: G.phase, host: me.id,
  players: G.players.map(p => ({ id: p.id, name: p.name, hue: p.hue, on: p.id === me.id || Date.now() - (p.seen || 0) < 13000 })),
  ord: G.ord, len: G.len, pace: G.pace, rounds: G.rounds, round: G.round, left: G.ends - Date.now(),
  done: G.phase === 'play' ? G.ord.filter((_, i) => G.books[holder(i, G.round)][G.round]) : [],
  rb: G.rb, rp: G.rp, likes: G.likes });
let lastCast = 0;
function cast() { lastCast = Date.now(); const s = pub(); tell(s); save(); }
function tell(m) { if (send) send(m); fromHost(m); }

const lengths = n => [3, 5, 7, 9, 11].filter(x => x <= Math.max(3, n));
function start() {
  if (G.players.length < 3) return;
  G.gid = uid(); G.ord = shuffle(G.players.map(p => p.id));
  G.rounds = Math.min(G.len, lengths(G.ord.length).pop());
  G.books = G.ord.map(() => []); G.likes = {}; G.rb = G.rp = 0; G.round = -1; G.phase = 'play';
  nextRound();
}
function nextRound() {
  G.round++;
  if (G.round >= G.rounds) { G.phase = 'reveal'; G.rb = G.rp = 0; cast(); castPage(0, 0); return; }
  const secs = (G.round % 2 ? 80 : 45) * (G.pace === 'slow' ? 1.75 : 1);
  G.ends = Date.now() + secs * 1000;
  cast();
  G.ord.forEach((id, i) => G.round && giveTask(id, i));
}
function giveTask(id, i) { tell({ t: 'task', to: id, gid: G.gid, round: G.round, page: G.books[holder(i, G.round)][G.round - 1] }); }
function castPage(b, p) { tell({ t: 'page', gid: G.gid, b, p, page: G.books[b][p] }); }
function put(i, page) {
  const bk = G.books[holder(i, G.round)];
  if (bk[G.round]) return;
  page.k = G.round % 2 ? 'd' : 't'; page.by = G.ord[i];
  if (page.k === 't' && !page.v) { page.v = idea(); page.auto = true; }
  bk[G.round] = page;
}
const allIn = () => G.books.every(b => b[G.round]);
function advance(b, p) {
  if (G.phase !== 'reveal' || b !== G.rb || p !== G.rp) return;
  if (G.rp < G.rounds - 1) G.rp++;
  else if (G.rb < G.ord.length - 1) { G.rb++; G.rp = 0; }
  else { G.phase = 'end'; return cast(); }
  castPage(G.rb, G.rp); cast();
}
function toHost(m) {
  if (!G || !m || typeof m !== 'object') return;
  const id = String(m.id || '').slice(0, 32); if (!id) return;
  let p = G.players.find(x => x.id === id);
  if (p) p.seen = Date.now();
  const i = G.ord.indexOf(id), live = m.gid === G.gid;
  if (m.t === 'hi') {
    const name = text(m.name, 14) || 'Player';
    if (!p) {
      if (G.players.length >= MAX || G.out.includes(id)) return;
      const used = G.players.map(x => x.hue);
      p = { id, name, hue: HUES.findIndex((_, h) => !used.includes(h)), seen: Date.now() };
      G.players.push(p); cast();
    } else if (p.name !== name) { p.name = name; cast(); }
    else if (m.fresh) cast();
  } else if (m.t === 'need' && live && G.phase === 'play' && G.round && i >= 0) giveTask(id, i);
  else if (m.t === 'sub' && live && G.phase === 'play' && i >= 0) {
    if (m.round !== G.round) return;
    const page = cleanPage(m.page); if (!page) return;
    page.auto = false;
    put(i, page); allIn() ? nextRound() : cast();
  } else if (m.t === 'page' && live && G.phase !== 'play') {
    const b = m.b | 0, q = m.p | 0;
    if (G.books[b] && G.books[b][q] && (G.phase === 'end' || b < G.rb || (b === G.rb && q <= G.rp))) castPage(b, q);
  } else if (m.t === 'next' && live && (id === me.id || G.ord[G.rb] === id)) advance(m.b, m.p);
  else if (m.t === 'like' && live && p && G.phase !== 'play') {
    const page = (G.books[m.b | 0] || [])[m.p | 0]; if (!page || page.by === id) return;
    const k = (m.b | 0) + '-' + (m.p | 0), set = new Set(G.likes[k]);
    m.on ? set.add(id) : set.delete(id); G.likes[k] = [...set]; cast();
  }
}
function hostTick() {
  if (!G) return;
  if (G.phase === 'play' && Date.now() > G.ends + 5000) {
    G.ord.forEach((_, i) => put(i, { v: G.round % 2 ? [] : '', auto: true }));
    return nextRound();
  }
  if (Date.now() - lastCast > 2000) cast();
}

// ---------- every phone ----------
const toH = m => { m.id = me.id; if (S && !m.gid) m.gid = S.gid; isHost ? toHost(m) : send && send(m); };
const who = id => (S.players.find(p => p.id === id)) || { id, name: 'Someone', hue: 8 };
function fromHost(m) {
  if (!m || typeof m !== 'object') return;
  if (m.t === 'state') {
    if (S && m.seq <= S.seq) return;
    if (!S || S.gid !== m.gid) { pages = {}; asked = {}; task = null; sub = null; }
    S = m; lastS = Date.now(); deadline = Date.now() + m.left; render();
  } else if (m.t === 'task' && m.to === me.id && S && m.gid === S.gid) {
    task = { round: m.round, page: cleanPage(m.page) }; render();
  } else if (m.t === 'page' && S && m.gid === S.gid) { pages[m.b + '-' + m.p] = cleanPage(m.page); render(); }
}
const key = () => S.gid + ':' + S.round;
function submit() {
  if (!S || S.phase !== 'play' || (sub && sub.key === key())) return;
  const draw = S.round % 2;
  sub = { key: key(), round: S.round, page: { k: draw ? 'd' : 't', v: draw ? (pad ? pad.out() : []) : text($('#say') && $('#say').value, 90) } };
  toH({ t: 'sub', round: sub.round, page: sub.page }); render();
}
function clock() {
  const c = $('.clock'); if (!c) return;
  const s = Math.max(0, Math.ceil((deadline - Date.now()) / 1000)); c.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); c.classList.toggle('low', s <= 10);
}
let lastHi = 0, lastSub = 0;
function tick() {
  if (!room) return;
  if (isHost) hostTick();
  const now = Date.now();
  if (!isHost && now - lastHi > (S ? 4000 : 1500)) { lastHi = now; toH({ t: 'hi', name: me.name, fresh: !S }); }
  if (S && S.phase === 'play' && S.ord.includes(me.id) && !S.done.includes(me.id)) {
    if (sub && sub.key === key()) { if (now - lastSub > 2500) { lastSub = now; toH({ t: 'sub', round: sub.round, page: sub.page }); } }
    else if (S.round && (!task || task.round !== S.round)) ask('t' + S.round, { t: 'need' });
    else if (now > deadline) submit();
  }
  if (S && (S.phase === 'reveal' || S.phase === 'end')) wanted().forEach(([b, p]) => pages[b + '-' + p] || ask(b + '-' + p, { t: 'page', b, p }));
  clock();
  const off = $('#off');
  const lost = !up ? 'Connecting…' : !isHost && now - lastS > 9000 && S ? "Waiting for the host's phone. Is it awake?" : '';
  if (off.textContent !== lost) off.textContent = lost;
  off.hidden = !lost || (!S && !isHost);
}
function ask(k, m) { if (Date.now() - (asked[k] || 0) > 1500) { asked[k] = Date.now(); toH(m); } }
function wanted() {
  if (S.phase === 'reveal') return Array.from({ length: S.rp + 1 }, (_, p) => [S.rb, p]);
  return Object.keys(S.likes).filter(k => S.likes[k].length).map(k => k.split('-').map(Number));
}

async function enter(code, host) {
  room = code; isHost = host; S = null; screen = '';
  history.replaceState(null, '', location.pathname + location.search + '#' + code);
  if (host) {
    const old = store.get('host');
    G = old && old.G && old.G.code === code ? old.G
      : { code, seq: 0, gid: uid(), phase: 'lobby', players: [], ord: [], out: [], books: [], likes: {}, len: 5, pace: 'normal', rounds: 0, round: 0, ends: 0, rb: 0, rp: 0 };
    if (G.phase === 'play' && G.ends < Date.now()) G.ends = Date.now() + 20000;
    toHost({ t: 'hi', id: me.id, name: me.name });
    cast();
  } else store.set('host', null);
  store.set('room', { code, host, at: Date.now() });
  render(); awake();
  send = await joinRoom(code, host ? 'h' : 'c', host ? toHost : fromHost, n => { up = n; });
  setInterval(tick, 400);
}
let lock = null;
async function awake() { try { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => room && document.visibilityState === 'visible' && awake());
document.addEventListener('pointerdown', () => room && awake());

// ---------- drawing ----------
function stroke(ctx, s, k) {
  ctx.strokeStyle = ctx.fillStyle = s.c < 0 ? '#fff' : COLORS[s.c]; ctx.lineWidth = SIZES[s.w] * k * (s.c < 0 ? 1.6 : 1);
  ctx.lineCap = ctx.lineJoin = 'round'; const p = s.p; ctx.beginPath();
  if (p.length < 4) { ctx.arc(p[0] * k, p[1] * k, ctx.lineWidth / 2, 0, 7); ctx.fill(); return; }
  ctx.moveTo(p[0] * k, p[1] * k);
  for (let i = 2; i < p.length - 2; i += 2) ctx.quadraticCurveTo(p[i] * k, p[i + 1] * k, (p[i] + p[i + 2]) / 2 * k, (p[i + 1] + p[i + 3]) / 2 * k);
  ctx.lineTo(p[p.length - 2] * k, p[p.length - 1] * k); ctx.stroke();
}
function paint(cv, strokes, px = 900) {
  cv.width = cv.height = px; const ctx = cv.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, px, px); strokes.forEach(s => s.p.length > 1 && stroke(ctx, s, px / 1000));
}
function makePad(k) {
  const cv = $('#pad'), box = $('.sheet'), saved = store.get('draft');
  let strokes = saved && saved.k === k ? saved.v : [], cur = null, pid = null, c = 0, w = 1;
  const fit = () => { const n = Math.floor(Math.min(box.clientWidth, box.clientHeight)); cv.style.width = cv.style.height = n + 'px'; };
  const all = () => paint(cv, strokes);
  const keep = () => { store.set('draft', { k, v: strokes }); all(); };
  const at = e => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width * 1000, (e.clientY - r.top) / r.height * 1000].map(n => Math.round(Math.max(0, Math.min(1000, n)))); };
  const ro = new ResizeObserver(fit); ro.observe(box); fit(); all();
  cv.onpointerdown = e => { if (pid !== null) return; e.preventDefault(); pid = e.pointerId; try { cv.setPointerCapture(pid); } catch {} cur = { c, w, p: at(e) }; strokes.push(cur); all(); };
  cv.onpointermove = e => {
    if (e.pointerId !== pid || !cur) return;
    for (const x of (e.getCoalescedEvents && e.getCoalescedEvents().length ? e.getCoalescedEvents() : [e])) {
      const [a, b] = at(x), p = cur.p, n = p.length;
      if (Math.hypot(a - p[n - 2], b - p[n - 1]) >= 6) p.push(a, b);
    }
    all();
  };
  const end = e => { if (e.pointerId !== pid) return; pid = cur = null; keep(); };
  cv.onpointerup = cv.onpointercancel = end;
  const marks = () => {
    document.querySelectorAll('[data-c]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.c === c));
    document.querySelectorAll('[data-w]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.w === w));
  };
  document.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { c = +b.dataset.c; marks(); });
  document.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { w = +b.dataset.w; marks(); });
  $('#undo').onclick = () => { strokes.pop(); keep(); };
  marks();
  return {
    stop: () => ro.disconnect(),
    out() { // keep a very busy drawing small enough for the relays
      let v = strokes;
      while (JSON.stringify(v).length > 60000) {
        const thin = v.map(s => ({ ...s, p: s.p.length < 9 ? s.p : s.p.filter((_, i) => i < 2 || i >= s.p.length - 2 || (i >> 1) % 2 === 0) }));
        v = JSON.stringify(thin).length < JSON.stringify(v).length ? thin : v.slice(-Math.floor(v.length / 2));
      }
      return v;
    },
  };
}

// ---------- screens ----------
function face(p) {
  const n = parseInt(p.id.slice(0, 4), 16) || 0, mouth = ['M11 22q7 7 14 0', 'M12 24h12', 'M11 21q7 10 14 0z', 'M13 25q5-5 10 0', 'M12 22q4 5 12 1'][n % 5];
  const eye = [2.2, 3, 1.7][(n >> 3) % 3], dx = [5, 6, 7][(n >> 5) % 3];
  return `<svg class="face" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="18" fill="${HUES[p.hue] || HUES[8]}"/><circle cx="${18 - dx}" cy="14" r="${eye}"/><circle cx="${18 + dx}" cy="14" r="${eye}"/><path d="${mouth}" fill="${n % 5 === 2 ? '#1c1a24' : 'none'}" stroke="#1c1a24" stroke-width="2.4" stroke-linecap="round"/></svg>`;
}
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20.5C5 15.5 2.5 12 2.5 8.300 2.500 5.500 4.600 3.500 7.200 3.500c2 0 3.700 1.100 4.800 3 1.100-1.900 2.800-3 4.800-3 2.600 0 4.700 2 4.700 4.800 0 3.700-2.500 7.200-9.500 12.200z"/></svg>';
const ART = `<svg class="art" viewBox="0 0 340 190" fill="none" stroke="#1c1a24" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" role="img" aria-label="A cat drawing gets passed along and comes out as a cactus">
<path d="M78 95q22-24 44 0M218 95q22-24 44 0" stroke-dasharray="1 11"/>
<g transform="rotate(-6 45 95)"><rect x="4" y="42" width="84" height="104" rx="12" fill="#fff"/><path d="M24 98V68l12 11h18l12-11v30q-21 24-42 0z" fill="#ff9d2e"/><path d="M38 93v1M53 93v1M41 104q4 4 8 0"/></g>
<g transform="rotate(4 170 95)"><rect x="128" y="42" width="84" height="104" rx="12" fill="#7fd4ff"/><path d="M144 70q13-10 26 2t26-2M144 92q15 9 27-1t24 2M144 114q10-7 20 0t16-2"/></g>
<g transform="rotate(-3 296 95)"><rect x="252" y="42" width="84" height="104" rx="12" fill="#fff"/><path d="M286 126V72q8-15 16 0v54zM286 104h-8q-7 0-7-8v-9M302 98h7q7 0 7-8v-8" fill="#2fae5a"/><path d="M280 128h29" stroke="#f2452f" stroke-width="9"/></g></svg>`;

function show(k, html, fixed) {
  if (pad) { pad.stop(); pad = null; }
  screen = k; app.className = fixed ? 'fix' : ''; app.innerHTML = html; clock(); scrollTo(0, 0);
}
const folk = (list, dim, x) => list.map(p => `<li class="${dim(p) ? 'dim' : ''}">${face(p)}<span>${esc(p.name)}${p.id === me.id ? ' (you)' : ''}</span>${x && p.id !== me.id ? `<button data-kick="${esc(p.id)}" aria-label="Remove ${esc(p.name)}">✕</button>` : ''}</li>`).join('');
const put$ = (sel, html) => { const e = $(sel); if (e && e._h !== html) { e._h = html; e.innerHTML = html; return true; } };

function home() {
  const code = (location.hash.slice(1).toUpperCase().match(/^[A-Z]{5}$/) || [''])[0];
  show('home', `<div class="grow"></div>${ART}<h1>Fam Jam Scribble</h1>
  <p>Write something silly. Someone draws it, the next person guesses the drawing, and it only gets worse from there.</p>
  <form class="stack"><input id="nm" maxlength="14" placeholder="Your name" aria-label="Your name" autocomplete="given-name" enterkeyhint="done">
  ${code ? `<button class="go">Join game ${code}</button><button type="button" class="link" id="fresh">Start a different game</button>`
    : `<button class="go" id="mk">Start a new game</button><div class="row"><input id="cd" class="code" maxlength="5" placeholder="CODE" aria-label="Game code" autocapitalize="characters" autocomplete="off" autocorrect="off"><button type="button" id="jn">Join</button></div>`}
  <p class="note" id="err" role="alert"></p></form><div class="grow"></div>`);
  $('#nm').value = me.name;
  const named = () => { const n = text($('#nm').value, 14); if (!n) { $('#err').textContent = 'Add your name first.'; $('#nm').focus(); return false; } me.name = n; store.set('me', me); return true; };
  const join = c => { if (!named()) return; if (!/^[A-Z]{5}$/.test(c)) { $('#err').textContent = 'The code is five letters.'; return; } enter(c, false); };
  $('form').onsubmit = e => {
    e.preventDefault(); const typed = $('#cd') && $('#cd').value.trim().toUpperCase();
    if (code || typed) return join(code || typed);
    if (named()) enter(Array.from(crypto.getRandomValues(new Uint32Array(5)), n => LETTERS[n % LETTERS.length]).join(''), true);
  };
  if (code) $('#fresh').onclick = () => { history.replaceState(null, '', location.pathname + location.search); home(); };
  else $('#jn').onclick = () => join($('#cd').value.trim().toUpperCase());
}

function render() {
  if (!room) return;
  if (!S) { if (screen !== 'conn') show('conn', `<div class="grow"></div>${ART}<h2>Finding game ${esc(room)}…</h2><p>If this takes more than a few seconds, check the code and make sure the host's phone is awake with the game open.</p><button id="bk">Back</button><div class="grow"></div>`); $('#bk').onclick = leave; return; }
  if (S.phase === 'lobby') return lobby();
  if (S.phase === 'play') return play();
  if (S.phase === 'reveal') return reveal();
  return ending();
}
function leave() { store.set('room', null); store.set('host', null); location.replace(location.pathname + location.search); }

function lobby() {
  if (screen !== 'lobby') {
    const url = location.origin + location.pathname + '#' + room;
    show('lobby', `<div class="invite"><div id="qr"></div><div><p class="note">Scan with the iPhone camera, or enter this code</p><p class="big">${esc(room)}</p></div></div>
    <button id="inv">Send the link</button><h2 id="cnt"></h2><ul class="folk" id="fk"></ul>${isHost ? `<button class="go" id="st">Start</button><div class="set"><span>Passes</span><div class="seg" id="ln"></div><span>Pace</span><div class="seg" id="pc"></div></div><p class="note">Keep this phone awake and on this page. It runs the game.</p>` : '<p class="note">The host starts the game when everyone is in.</p>'}`);
    const q = qrcode(0, 'M'); q.addData(url); q.make(); $('#qr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
    $('#inv').onclick = async () => {
      try { if (navigator.share) return await navigator.share({ title: 'Fam Jam Scribble', url }); await navigator.clipboard.writeText(url); $('#inv').textContent = 'Link copied'; }
      catch (e) { if (e.name !== 'AbortError') $('#inv').textContent = url; }
    };
    if (isHost) $('#st').onclick = start;
  }
  put$('#cnt', S.players.length + (S.players.length === 1 ? ' player' : ' players') + (S.players.length < 3 ? ', need at least 3' : ''));
  if (put$('#fk', folk(S.players, p => !p.on, isHost)) && isHost) document.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => { G.out.push(b.dataset.kick); G.players = G.players.filter(p => p.id !== b.dataset.kick); cast(); });
  if (isHost) {
    const ls = lengths(S.players.length).filter(x => x > 3 || S.players.length < 5), cur = Math.min(S.len, ls[ls.length - 1]);
    if (put$('#ln', ls.map(n => `<button data-l="${n}" aria-pressed="${n === cur}">${n}</button>`).join(''))) document.querySelectorAll('[data-l]').forEach(b => b.onclick = () => { G.len = +b.dataset.l; cast(); });
    if (put$('#pc', [['normal', 'Normal'], ['slow', 'Relaxed']].map(([v, t]) => `<button data-p="${v}" aria-pressed="${v === S.pace}">${t}</button>`).join(''))) document.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { G.pace = b.dataset.p; cast(); });
    $('#st').disabled = S.players.length < 3;
  }
}

const head = t => `<div class="top"><span>${t}</span><span class="clock" role="timer"></span></div>`;
function play() {
  const mine = S.ord.includes(me.id), step = `Pass ${S.round + 1} of ${S.rounds}`;
  if (!mine || S.done.includes(me.id) || (sub && sub.key === key())) {
    const k = 'wait' + key();
    if (screen !== k) {
      show(k, head(step) + `<div class="grow"></div><h2>${mine ? 'Passed along!' : "You're in for the next game"}</h2><p>${mine ? 'Waiting for the slowpokes.' : 'This one already started. Watch the reveal with everyone.'}</p><ul class="folk" id="fk"></ul><div class="grow"></div>${isHost ? '<button id="sk">Stop waiting and move on</button>' : ''}`);
      if (isHost) $('#sk').onclick = () => { G.ends = Math.min(G.ends, Date.now() - 1000); cast(); };
    }
    put$('#fk', folk(S.ord.map(who), p => !S.done.includes(p.id)));
    return;
  }
  if (S.round && (!task || task.round !== S.round)) { if (screen !== 'load' + key()) show('load' + key(), head(step) + '<div class="grow"></div><h2>Your page is on its way…</h2><div class="grow"></div>'); return; }
  const k = 'do' + key(); if (screen === k) return;
  if (S.round % 2) {
    show(k, head(step) + `<div><p class="note">Draw this. No letters or numbers!</p><h2 id="q"></h2></div><div class="sheet"><canvas id="pad" aria-label="Drawing area"></canvas></div>
    <div class="pal">${COLORS.map((c, i) => `<button data-c="${i}" style="background:${c}" aria-label="Color ${i + 1}"></button>`).join('')}</div>
    <div class="tools">${SIZES.map((s, i) => `<button class="siz" data-w="${i}" aria-label="Brush size ${i + 1}"><i style="width:${[6, 13, 24][i]}px;height:${[6, 13, 24][i]}px"></i></button>`).join('')}<button data-c="-1">Erase</button><button id="undo">Undo</button><button class="go" id="ok">Done</button></div>`, true);
    $('#q').textContent = task.page.v; pad = makePad(key());
  } else {
    show(k, head(step) + (S.round ? `<h2>What is this?</h2><canvas id="pic" style="width:100%;height:auto"></canvas>` : `<div class="grow"></div><h2>Write something for someone to draw</h2><p>A person, an animal, a disaster. The odder the better.</p>`)
      + `<textarea id="say" rows="2" maxlength="90" enterkeyhint="done" aria-label="${S.round ? 'Your guess' : 'Your phrase'}" placeholder="${S.round ? 'Your best guess' : esc(idea())}"></textarea><div class="row">${S.round ? '' : '<button id="sg">Give me one</button>'}<button class="go" id="ok">Done</button></div><div class="grow"></div>`);
    if (S.round) paint($('#pic'), task.page.v);
    const say = $('#say'), d = store.get('say'); if (d && d.k === key()) say.value = d.v;
    say.oninput = () => { if (say.value.includes('\n')) say.value = say.value.replace(/\n/g, ' '); store.set('say', { k: key(), v: say.value }); };
    say.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); say.blur(); } };
    if (!S.round) $('#sg').onclick = () => { say.value = idea(); say.oninput(); };
  }
  $('#ok').onclick = () => {
    const empty = S.round % 2 ? !pad.out().length : !text($('#say').value, 90);
    if (empty) { $('#ok').textContent = S.round % 2 ? 'Draw first' : 'Write first'; return; }
    submit();
  };
}

const VERB = p => p === 0 ? 'wrote' : p % 2 ? 'drew' : 'guessed';
function card(b, p, cls = '') {
  const pg = pages[b + '-' + p], a = who(pg.by), e = document.createElement('article');
  e.className = 'page ' + pg.k + ' ' + cls; e.id = 'pg' + b + '-' + p;
  e.innerHTML = `<div class="who">${face(a)}<span>${esc(a.name)} ${pg.auto ? 'ran out of time' : VERB(p)}</span><button class="heart" aria-label="Like"${pg.by === me.id ? ' disabled' : ''}>${HEART}<span></span></button></div>${pg.k === 't' ? '<p class="say"></p>' : '<canvas></canvas>'}`;
  if (pg.k === 't') e.querySelector('.say').textContent = pg.v; else paint(e.querySelector('canvas'), pg.v, 700);
  e.querySelector('.heart').onclick = () => toH({ t: 'like', b, p, on: !(S.likes[b + '-' + p] || []).includes(me.id) });
  hearts(e, b, p); return e;
}
function hearts(e, b, p) { const l = S.likes[b + '-' + p] || [], h = e.querySelector('.heart'); h.setAttribute('aria-pressed', l.includes(me.id)); h.lastChild.textContent = l.length || ''; }
function reveal() {
  const k = 'rev' + S.gid + S.rb, boss = S.ord[S.rb], owner = who(boss), can = isHost || boss === me.id;
  if (screen !== k) {
    show(k, `<div class="top"><span>Chain ${S.rb + 1} of ${S.ord.length}</span></div><h2></h2><p>${boss === me.id ? 'Read it out loud and tap to turn each page.' : 'They read it out loud. Tap hearts on your favorites.'}</p><div class="stack" id="pp"></div><div class="bar">${can ? '<button class="go" id="nx"></button>' : ''}</div>`);
    $('h2').textContent = boss === me.id ? 'Your chain' : owner.name + "'s chain";
  }
  let fresh = null;
  for (let p = 0; p <= S.rp; p++) {
    const e = $('#pg' + S.rb + '-' + p);
    if (e) hearts(e, S.rb, p);
    else if (pages[S.rb + '-' + p]) { fresh = card(S.rb, p); const later = [...$('#pp').children].find(x => +x.id.split('-')[1] > p); $('#pp').insertBefore(fresh, later || null); }
  }
  if (fresh && S.rp) fresh.scrollIntoView({ behavior: 'smooth', block: 'center' });
  if (can) {
    const last = S.rp >= S.rounds - 1, b = $('#nx');
    b.textContent = !last ? 'Turn the page' : S.rb < S.ord.length - 1 ? 'Next chain' : 'See the favorites';
    const at = [S.rb, S.rp]; b.onclick = () => toH({ t: 'next', b: at[0], p: at[1] });
  }
}
function ending() {
  const k = 'end' + S.gid;
  if (screen !== k) {
    show(k, `<h1>That's a wrap</h1><div class="stack" id="aw"></div><div class="grow"></div>${isHost ? '<button class="go" id="ag">Play again</button>' : '<p class="note">The host can start another one.</p>'}<button class="link" id="lv">Leave</button>`);
    if (isHost) $('#ag').onclick = () => { G.phase = 'lobby'; G.gid = uid(); G.ord = []; G.books = []; G.likes = {}; G.round = 0; cast(); };
    $('#lv').onclick = leave;
  }
  const best = odd => Object.entries(S.likes).filter(([k, l]) => l.length && +k.split('-')[1] % 2 === odd).sort((a, b) => b[1].length - a[1].length)[0];
  const win = [['Favorite drawing', best(1)], ['Favorite words', best(0)]].filter(x => x[1]);
  if (win.some(([, w]) => !pages[w[0]])) return;
  const sig = JSON.stringify(win) + S.players.length, box = $('#aw'); if (box._h === sig) return; box._h = sig; box.innerHTML = '';
  if (!win.length) box.innerHTML = '<p>No hearts this time. Tough crowd.</p>';
  win.forEach(([t, w]) => { const h = document.createElement('h2'); h.textContent = t; const [b, p] = w[0].split('-').map(Number); box.append(h, card(b, p)); });
}

const was = store.get('room'), hash = location.hash.slice(1).toUpperCase();
if (was && me.name && Date.now() - was.at < 6 * 3600e3 && (!hash || hash === was.code)) enter(was.code, was.host); else home();
addEventListener('hashchange', () => { if (location.hash.slice(1).toUpperCase() !== room) location.reload(); });
})();
