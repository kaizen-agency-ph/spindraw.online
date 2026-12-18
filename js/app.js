import { Wheel, PALETTES, DEFAULT_THEME } from './wheel.js';
import { spinReason } from './spin-state.js';
import { drawWinnerCard } from './winner-card.js';
import { SEASONS, SEASON_IDS, seasonOf } from './games/seasons.js';
import { fileToDataURL, loadAll } from './images.js';
import * as fair from './fair.js';
import { parseText, buildEntries, csvToItems, sheetCsvUrl, toCSV, ticketNumbers, ticketRange } from './intake.js';
import { Channel } from './sync.js';
import { confetti, sound, audioBlocked } from './fx.js';
import { createGame, MAX_PLAYERS, MAX_WINNERS, BRACKET_MAX, BRACKET_WINNERS } from './games/index.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const KEY = 'spindraw:v1';
const IMG_KEY = 'spindraw:images';
const SAMPLE = 'Juan Dela Cruz\nMaria Santos x2\nAlex Reyes\nSam Lee\nPriya Patel\nChris Tan\nJordan Kim\nAisha Bello';

const defaults = () => ({
  room: Math.random().toString(36).slice(2, 10),
  tab: 'entries',
  title: 'Raffle Draw',
  format: 'lines', rawText: SAMPLE, keyword: '', dedupe: true,
  entries: [], stats: null,
  prizesText: '', removeWinners: true, claimSeconds: 60,
  mode: 'wheel', gameLength: 'normal', winnersPerRun: 1, owedPrizes: [],
  spinSeconds: 7, sound: true, theme: { ...DEFAULT_THEME }, showCommit: true,
  ovLayout: 'wide', ovBg: 'transparent', ovSound: true,
  locked: null, salt: '', draws: [], revealed: false, verifyUrl: '', linkMade: 0,
  countdownEndsAt: 0, claimEndsAt: 0, log: [],
});

function load() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (s) {
      // Older saves only had a palette name.
      if (!s.theme) s.theme = { ...DEFAULT_THEME, preset: s.palette ?? 'stream', colors: PALETTES[s.palette] ?? DEFAULT_THEME.colors };
      delete s.palette;
      return { ...defaults(), ...s, theme: { ...DEFAULT_THEME, ...s.theme } };
    }
  } catch {}
  return defaults();
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} }

const S = load();
// A game's own page opens on that game.
if (['wheel', 'race', 'horse', 'battle', 'slot', 'bracket'].includes(document.body.dataset.startMode)) S.mode = document.body.dataset.startMode;

// Links from the blog can open a game and a theme, like /app.html?mode=horse&theme=christmas.
// Only known values are accepted, and the address is tidied so a reload keeps the user's own choice.
{
  const q = new URLSearchParams(location.search), m = q.get('mode'), t = q.get('theme');
  if (['wheel', 'race', 'horse', 'battle', 'slot', 'bracket'].includes(m)) S.mode = m;
  if (SEASON_IDS.includes(t)) S.theme = { ...S.theme, season: t };
  if (q.has('mode') || q.has('theme')) { save(); history.replaceState(null, '', location.pathname + location.hash); }
}
// The lucky draw page starts on ticket numbers, but never over a list someone has already made.
if (document.body.dataset.fill === 'tickets') {
  document.querySelector('#ticketBox').open = true;
  document.querySelector('#ticketFrom').value = '001';
  if (S.rawText === SAMPLE && !S.locked) { S.rawText = ticketNumbers('001', '100').numbers.join('\n'); S.entries = []; }
}
let spinning = false;
const overlays = new Map(); // overlay id → last seen

const wheel = new Wheel($('#wheel'), S.theme);

// Image data URLs live under their own key so the frequent state saves stay small.
let IMG = {};
try { IMG = JSON.parse(localStorage.getItem(IMG_KEY)) || {}; } catch {}
let imgVersion = 0;
// Ball Race / Pixel Battle view, created when one of those modes is selected.
let game = null;
// max: most names a mode can show (Infinity = any list). winners: most winners in one run.
const MODES = {
  wheel: { label: 'Wheel', start: 'Spin', max: Infinity, winners: 1 },
  race: { label: 'Ball Race', start: 'Start race', max: MAX_PLAYERS, winners: MAX_WINNERS },
  horse: { label: 'Horse Race', start: 'Start race', max: MAX_PLAYERS, winners: MAX_WINNERS },
  battle: { label: 'Pixel Battle', start: 'Start battle', max: MAX_PLAYERS, winners: MAX_WINNERS },
  slot: { label: 'Slot Machine', start: 'Pull the lever', max: Infinity, winners: MAX_WINNERS },
  bracket: { label: 'Bracket', start: 'Start bracket', max: BRACKET_MAX, winners: BRACKET_WINNERS },
};
if (!MODES[S.mode]) S.mode = 'wheel';
const modeMax = () => MODES[S.mode].max;;
const tooMany = () => wheelPool().length > modeMax();
function syncMode() {
  $('.wheel-box').hidden = S.mode !== 'wheel';
  $('#gameBox').hidden = S.mode === 'wheel';
  $('#gameBox').dataset.mode = S.mode;
  if (game) { game.destroy(); game = null; }
  if (S.mode !== 'wheel') {
    game = createGame(S.mode, $('#game'), S.theme);
    game.setEntries(wheelPool());
  }
}

let channel;
channel = new Channel(S.room, 'host', onMessage, renderSync);
sound.enabled = S.sound;

// ---------- derived state ----------
const pool = () => fair.currentPool(S.entries, S.draws, S.removeWinners);
// What the wheel shows: a pending winner keeps their slice until claimed / no-show.
const wheelPool = () => fair.currentPool(S.entries, S.draws.filter(d => d.status !== 'pending'), S.removeWinners);
const pending = () => S.draws.find(d => d.status === 'pending');
const prizes = () => S.prizesText.split('\n').map(p => p.trim()).filter(Boolean);
const wonCount = () => S.draws.filter(d => d.status !== 'noshow').length;
function prizeAt(n) {
  const list = prizes();
  if (list[n]) return list[n];
  return list.length ? `Bonus prize ${n - list.length + 1}` : `Winner #${n + 1}`;
}
// A no-show's prize goes to whoever replaces them, ahead of the next one on the list.
const nextPrize = () => S.owedPrizes[0] ?? prizeAt(wonCount());
// Several winners in one run need Remove winners on, so nobody can win twice in a run.
const winnersWanted = () => (S.mode === 'wheel' || !S.removeWinners ? 1 : Math.max(1, Math.min(MODES[S.mode].winners, S.winnersPerRun || 1)));
const nameOf = i => S.entries[i]?.name ?? '?';
const lastWin = () => [...S.draws].reverse().find(d => d.status !== 'noshow');

function overlayState() {
  const p = pending();
  return {
    title: S.title,
    pool: wheelPool().map(e => [e.name, e.weight]),
    total: S.entries.length,
    theme: S.theme,
    mode: S.mode,
    imgVersion,
    commit: S.showCommit && S.locked ? S.locked.commit : '',
    salt: S.draws.length ? S.salt : '',
    prize: p ? p.prize : nextPrize(),
    winner: p ? nameOf(p.winner) : '',
    winners: S.draws.filter(d => d.status === 'pending').map(d => ({ name: nameOf(d.winner), prize: d.prize })),
    claimEndsAt: p ? S.claimEndsAt : 0,
    countdownEndsAt: S.countdownEndsAt,
    revealed: S.revealed,
  };
}

let bTimer;
function broadcast() {
  clearTimeout(bTimer);
  bTimer = setTimeout(() => channel.send('state', overlayState()), 120);
}

function update({ wheelEntries = false } = {}) {
  if (wheelEntries && !spinning) { wheel.setEntries(wheelPool()); game?.setEntries(wheelPool()); }
  save();
  render();
  broadcast();
}

function addLog(msg) {
  S.log.unshift({ t: Date.now(), msg });
  S.log.length = Math.min(S.log.length, 300);
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
}

// ---------- entries ----------
function applyEntries() {
  if (S.locked) return;
  const { entries, stats } = buildEntries(parseText(S.rawText, S.format), { dedupe: S.dedupe, keyword: S.keyword });
  S.entries = entries;
  S.stats = stats;
  update({ wheelEntries: true });
}

let applyTimer;
const applySoon = () => { clearTimeout(applyTimer); applyTimer = setTimeout(applyEntries, 300); };

function importItems(items, source) {
  const kws = S.keyword.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
  const keep = items.filter(it => !kws.length || it.text === undefined || kws.some(k => it.text.toLowerCase().includes(k)));
  S.rawText = keep.map(it => (it.weight > 1 ? `${it.name} x${it.weight}` : it.name)).join('\n');
  S.format = 'lines';
  applyEntries();
  toast(`Imported ${keep.length} rows from ${source}`);
}

// ---------- draw flow ----------
async function lock() {
  if (S.locked) return true;
  if (!S.entries.length) { toast('Add entries first'); return false; }
  const seed = fair.newSeed();
  const eHash = await fair.entriesHash(S.entries);
  const commit = await fair.commitment(seed, eHash);
  S.locked = { seed, eHash, commit, at: Date.now() };
  const tickets = S.entries.reduce((s, e) => s + e.weight, 0);
  addLog(`Entries locked: ${S.entries.length} people, ${tickets} entries. Commitment ${commit}`);
  update();
  return true;
}

function unlock() {
  if (S.draws.length) return toast('A winner was already drawn. Start a new raffle instead.');
  if (!S.locked) return;
  S.locked = null;
  addLog('Entries unlocked. The old commitment is void.');
  update();
}

async function spin() {
  if (spinning || pending() || S.revealed) return;
  sound.unlock();   // first, while we're still inside the click: Safari refuses it after an await
  setTimeout(() => {
    if (spinning && sound.enabled && audioBlocked()) toast('Your browser is blocking sound. Click anywhere on the page, and check that this site is allowed to play audio.');
  }, 700);
  const wasLocked = !!S.locked;
  if (!(await lock())) return;
  const p = pool();
  if (!p.length) return toast('Nobody left in the wheel');
  if (tooMany()) return toast(`${MODES[S.mode].label} fits up to ${modeMax()} people. Use the wheel or the slot machine for bigger lists.`);
  sound.unlock();
  spinning = true;
  // Bring the wheel or game fully into view: the pinned button can be pressed while it's off screen.
  const stageBox = S.mode === 'wheel' ? $('.wheel-box') : $('#gameBox'), seen = stageBox.getBoundingClientRect();
  if (seen.top < $('.topbar').offsetHeight || seen.bottom > innerHeight) stageBox.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  render();
  // Spinning without locking first: show the fresh commitment before the wheel moves.
  if (!wasLocked) {
    for (let n = 3; n > 0; n--) {
      const msg = `Entries locked · commitment ${S.locked.commit.slice(0, 8)}… · spinning in ${n}`;
      $('#ticker').textContent = msg;
      channel.send('notice', { text: msg });
      await new Promise(r => setTimeout(r, 1000));
    }
  }
  const k = S.draws.length;
  if (k === 0 && S.salt) addLog(`Public salt fixed: "${S.salt}"`);
  // One fair draw per winner, each from whoever is left after the ones before it, exactly as
  // the verify page replays them. Replacing no-shows draws as many as are owed.
  const count = Math.min(S.mode === 'wheel' ? 1 : S.owedPrizes.length || winnersWanted(), p.length);
  const owed = S.owedPrizes.splice(0, count);
  const picks = [];
  for (let j = 0; j < count; j++) {
    const left = fair.currentPool(S.entries, [...S.draws, ...picks], S.removeWinners);
    const e = left[await fair.pickIndex(S.locked.seed, S.locked.eHash, S.salt, k + j, left)];
    picks.push({ prize: owed[j] ?? prizeAt(wonCount() + j), winner: e.i, status: 'pending', at: 0, ...(j === 0 ? { m: [S.mode, S.gameLength, count] } : {}) });
  }
  const winners = picks.map(d => ({ name: nameOf(d.winner), prize: d.prize }));
  const pairs = p.map(e => [e.name, e.weight]);
  $('#winnerCard').hidden = true;
  if (S.mode === 'wheel') {
    const idx = p.findIndex(e => e.i === picks[0].winner);
    wheel.setEntries(p);
    const ms = S.spinSeconds * 1000;
    const { from, to } = wheel.planSpin(idx, S.spinSeconds);
    channel.send('spin', { mode: 'wheel', from, to, ms, pool: pairs, winners });
    await wheel.animate(from, to, ms, e => { $('#ticker').textContent = e.name; sound.tick(); });
  } else {
    // The fair picks above already decided. The game replays a real simulation with each
    // winner's name on a slot that comes out on top, in the same order.
    const winnerIdxs = picks.map(d => p.findIndex(e => e.i === d.winner));
    const seed = await fair.gameSeed(S.locked.seed, S.locked.eHash, S.salt, k);
    game.setEntries(p);
    channel.send('spin', { mode: S.mode, seed, winnerIdxs, length: S.gameLength, pool: pairs, winners });
    try {
      await game.play({ seed, winnerIdxs, length: S.gameLength, sound, onLeader: text => { $('#ticker').textContent = text; } });
    } finally { sound.stopMusic(); }
  }
  picks.forEach((d, j) => {
    d.at = Date.now();
    S.draws.push(d);
    addLog(`Draw #${k + j + 1} (${d.prize}${S.mode === 'wheel' ? '' : `, ${MODES[S.mode].label}`}): ${nameOf(d.winner)}`);
  });
  S.claimEndsAt = S.claimSeconds > 0 ? Date.now() + S.claimSeconds * 1000 : 0;
  keepFrame();
  track('draw_complete', { mode: S.mode, winners: count, theme: S.theme.season });
  spinning = false;
  sound.tada();
  // The games stage their own themed finish on the canvas.
  if (S.mode === 'wheel') confetti();
  update();
  // Show the winner's name and the share buttons without losing sight of the wheel or game.
  $('#shareRow').scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

// After a claim or no-show: on to the next winner in this run, or, when everyone is dealt
// with, reset the wheel and redraw for any no-shows.
function afterResolve() {
  if (pending()) {
    S.claimEndsAt = S.claimSeconds > 0 ? Date.now() + S.claimSeconds * 1000 : 0;
    return update();
  }
  S.claimEndsAt = 0;
  update({ wheelEntries: true });
  if (S.owedPrizes.length) spin();
}

function claimed() {
  const p = pending();
  if (!p || spinning) return;
  p.status = 'claimed';
  addLog(`${nameOf(p.winner)} claimed ${p.prize}`);
  afterResolve();
}

function noShow() {
  const p = pending();
  if (!p || spinning) return;
  p.status = 'noshow';
  S.owedPrizes.push(p.prize);
  addLog(`${nameOf(p.winner)} didn't claim ${p.prize}. Removed; will be redrawn`);
  afterResolve();
}

async function reveal() {
  if (!S.draws.length) return toast('Draw at least one winner first');
  if (spinning) return;
  for (const p of S.draws) if (p.status === 'pending') { p.status = 'claimed'; addLog(`${nameOf(p.winner)} claimed ${p.prize}`); }
  S.claimEndsAt = 0;
  S.owedPrizes = [];
  if (!S.revealed) {
    S.revealed = true;
    addLog(`Raffle finished. Seed revealed: ${S.locked.seed}`);
  }
  S.linkMade = Date.now();
  S.verifyUrl = new URL(`/verify.html#d=${await fair.encodePayload(linkPayload())}`, location.origin).href;
  update();
}

// Everything verify.html needs. Only built after the seed is revealed.
const proofPayload = () => ({
  v: 1,
  title: S.title,
  lockedAt: S.locked.at,
  made: S.linkMade,
  entries: S.entries.map(e => [e.name, e.weight]),
  seed: S.locked.seed,
  salt: S.salt,
  removeWinners: S.removeWinners,
  draws: S.draws.map(({ prize, winner, status, at, m }) => ({ prize, winner, status, at, ...(m ? { m } : {}) })),
});

// The link version: a plain run of ticket numbers travels as its range, or the link gets far too long.
function linkPayload() {
  const { entries, ...p } = proofPayload(), tix = entries.every(e => e[1] === 1) && ticketRange(entries.map(e => e[0]));
  return tix ? { ...p, tix } : { ...p, entries };
}

function newRaffle() {
  if (S.draws.length && !S.revealed && !confirm('This raffle has winners but no verify link yet. Start over anyway?')) return;
  Object.assign(S, { locked: null, salt: '', owedPrizes: [], draws: [], revealed: false, verifyUrl: '', linkMade: 0, claimEndsAt: 0, countdownEndsAt: 0, log: [] });
  addLog('New raffle started');
  track('new_raffle', { mode: S.mode });
  applyEntries();
}

// ---------- downloads ----------
function download(name, blob) {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
const slug = () => S.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'raffle';

function downloadResults() {
  if (!S.draws.length) return toast('No draws yet');
  const rows = [['draw', 'prize', 'winner', 'status', `time (${Intl.DateTimeFormat().resolvedOptions().timeZone})`]];
  S.draws.forEach((d, k) => rows.push([k + 1, d.prize, nameOf(d.winner), d.status, new Date(d.at).toLocaleString('sv-SE')]));
  rows.push([], ['commitment', S.locked?.commit ?? ''], ['seed', S.revealed ? S.locked.seed : '(revealed after finish)'], ['salt', S.salt], ['verify', S.verifyUrl]);
  download(`${slug()}-results.csv`, new Blob([toCSV(rows)], { type: 'text/csv' }));
}

function downloadEntries() {
  if (!S.entries.length) return toast('No entries yet');
  const rows = [['name', 'entries'], ...S.entries.map(e => [e.name, e.weight])];
  download(`${slug()}-entries.csv`, new Blob([toCSV(rows)], { type: 'text/csv' }));
}

// For when the link is too long to post: viewers open this file on verify.html.
function downloadProof() {
  if (!S.revealed) return toast('Finish the raffle first');
  download(`${slug()}-proof.json`, new Blob([JSON.stringify(proofPayload())], { type: 'application/json' }));
}

// Anonymous usage counts for Google Analytics. Never pass names, prizes or titles here.
const track = (event, params = {}) => { try { window.gtag?.('event', event, params); } catch {} };

// The last frame of the wheel or game, kept in memory for the winner image.
let lastFrame = null;
function keepFrame() {
  const src = S.mode === 'wheel' ? $('#wheel') : $('#game');
  if (!src.width) return;
  const c = document.createElement('canvas');
  c.width = src.width; c.height = src.height;
  c.getContext('2d').drawImage(src, 0, 0);
  lastFrame = { canvas: c, draw: S.draws.length };
}

// Phones get the share sheet (send it to a chat, or save it); everything else gets a download.
async function saveCard() {
  const d = pending() ?? lastWin();
  if (!d) return toast('No winner yet');
  await document.fonts?.ready;
  const c = document.createElement('canvas');
  drawWinnerCard(c, {
    title: S.title, winner: nameOf(d.winner), prize: prizes().includes(d.prize) ? d.prize : '',
    names: S.entries.length, season: S.theme.season, mode: S.mode,
    frame: lastFrame && lastFrame.draw === S.draws.length ? lastFrame.canvas : null,
  });
  const blob = await new Promise(r => c.toBlob(r));
  const file = new File([blob], `${slug()}-winner.png`, { type: 'image/png' });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); track('save_image', { method: 'share', mode: S.mode }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  download(file.name, blob);
  track('save_image', { method: 'download', mode: S.mode });
  toast('Winner image saved');
}

async function copyVerifyLink() {
  if (!S.verifyUrl) await reveal();
  if (!S.verifyUrl) return;
  try { await navigator.clipboard.writeText(S.verifyUrl); toast('Verify link copied. Anyone can open it to check the draw.'); }
  catch { toast('Your verify link is ready. Press the button again to copy it.'); }
  track('copy_verify_link', { mode: S.mode });
}

// ---------- overlay ----------
function overlayUrl() {
  const u = new URL('/overlay.html', location.origin);
  u.searchParams.set('room', S.room);
  if (S.ovLayout !== 'wide') u.searchParams.set('layout', S.ovLayout);
  if (S.ovBg !== 'transparent') u.searchParams.set('bg', S.ovBg);
  if (!S.ovSound) u.searchParams.set('sound', '0');
  return u.href;
}

function openOverlay() {
  const u = new URL(overlayUrl());
  if (S.ovBg === 'transparent') u.searchParams.set('bg', 'dark');
  const [w, h] = S.ovLayout === 'vertical' ? [405, 720] : [1280, 720];
  window.open(u.href, 'spindraw-overlay', `width=${w},height=${h}`);
}

function onMessage(type, data, from) {
  if (type === 'hello' || type === 'ping') {
    const fresh = !overlays.has(from);
    overlays.set(from, Date.now());
    if (type === 'hello' || fresh) {
      channel.send('state', overlayState());
      channel.send('images', IMG);
    }
    renderSync();
  }
}

function renderSync() {
  const now = Date.now();
  for (const [id, t] of overlays) if (now - t > 12000) overlays.delete(id);
  const el = $('#syncStatus');
  if (!el) return;
  const n = overlays.size;
  const inUse = channel?.relay === 'room in use';
  // Only shown when it matters: most people never open the Present/overlay view.
  el.hidden = !n && !inUse;
  el.textContent = n ? `Present view connected${n > 1 ? ` ×${n}` : ''}` : 'Room open in another tab';
  el.classList.toggle('live', n > 0);
}
setInterval(renderSync, 4000);

// ---------- render ----------
const fmt = ms => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function renderTimers() {
  const now = Date.now();
  $('#cdText').textContent = S.countdownEndsAt ? (S.countdownEndsAt > now ? `${fmt(S.countdownEndsAt - now)} left` : 'Entries closed') : '—';
  const p = pending();
  if (p) {
    $('#wcTimer').textContent = S.claimEndsAt
      ? (S.claimEndsAt > now ? `Claim within ${fmt(S.claimEndsAt - now)}` : "Time's up: press R to redraw")
      : 'Waiting for the winner to claim';
  }
}
setInterval(renderTimers, 250);

function render() {
  const locked = !!S.locked, p = pending(), drawn = S.draws.length > 0;
  $$('.tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)));
  $$('.tab-panel').forEach(el => { el.hidden = el.dataset.panel !== S.tab; });

  const set = (id, prop, v) => { const el = $(id); if (document.activeElement !== el) el[prop] = v; };
  set('#title', 'value', S.title);
  set('#format', 'value', S.format);
  set('#rawText', 'value', S.rawText);
  set('#keyword', 'value', S.keyword);
  set('#prizesText', 'value', S.prizesText);
  set('#claimSeconds', 'value', S.claimSeconds);
  set('#salt', 'value', S.salt);
  $('#dedupe').checked = S.dedupe;
  $('#removeWinners').checked = S.removeWinners;
  $('#showCommit').checked = S.showCommit;
  renderSoundButton();
  $('#ovSound').checked = S.ovSound;
  $('#spinSeconds').value = S.spinSeconds;
  $('#spinLabel').textContent = S.spinSeconds;
  renderStyle();
  $('#ovLayout').value = S.ovLayout;
  $('#ovBg').value = S.ovBg;
  $('#ovSize').textContent = S.ovLayout === 'vertical' ? '1080×1920' : '1920×1080';
  $('#overlayUrl').value = overlayUrl();

  $('#keywordWrap').hidden = S.format === 'lines';
  ['#format', '#rawText', '#keyword', '#dedupe', '#csvFile', '#sheetUrl', '#sheetBtn', '#clearEntries', '#ticketFill'].forEach(id => { $(id).disabled = locked; });
  $('#lockedNote').hidden = !locked;
  $('#removeWinners').disabled = drawn;
  $('#salt').disabled = drawn || S.revealed;

  const st = S.stats;
  $('#entryStats').textContent = st
    ? `${st.kept} people · ${st.tickets} entries` + (st.dupes ? ` · ${st.dupes} duplicates removed` : '') + (st.filtered ? ` · ${st.filtered} without keyword skipped` : '')
    : '';
  const pl = pool();
  $('#poolCount').textContent = `${pl.length} ${S.mode === 'wheel' ? 'in wheel' : 'in the draw'}`;

  $('.stage').classList.toggle('is-playing', spinning);
  $('.stage').classList.toggle('has-winner', !!p && !spinning);
  $('#spinBtn').disabled = spinning || !!p || S.revealed || !pl.length || tooMany();
  const why = spinReason({ spinning, pendingName: p ? nameOf(p.winner) : '', revealed: S.revealed, entries: S.entries.length, left: pl.length, tooMany: tooMany(), label: MODES[S.mode].label, max: modeMax() });
  $('#spinWhy').hidden = !why || spinning;
  $('#spinWhyText').textContent = why;
  $('#newRaffleQuick').hidden = !drawn;
  $('#shareRow').hidden = spinning || !lastWin();
  $('#shareCard').textContent = matchMedia('(pointer: coarse)').matches && navigator.canShare ? 'Share winner image' : 'Save winner image';
  $('#shareLink').textContent = S.verifyUrl ? 'Copy verify link' : 'Finish & copy verify link';
  const runCount = S.mode === 'wheel' ? 1 : Math.min(S.owedPrizes.length || winnersWanted(), Math.max(pl.length, 1));
  $('#spinBtn').firstChild.textContent = MODES[S.mode].start + (runCount > 1 ? ` · ${runCount} winners` : '');
  $('#winnersSet').hidden = S.mode === 'wheel';
  $('#winnersPerRun').disabled = spinning || !S.removeWinners;
  $('#winnersPerRun').max = String(Math.min(MODES[S.mode].winners, Math.max(pl.length, 1)));
  if (document.activeElement !== $('#winnersPerRun')) $('#winnersPerRun').value = S.removeWinners ? S.winnersPerRun : 1;
  const hint = !S.removeWinners ? 'Turn on “Remove winners” in the Prizes tab to pick several winners.'
    : winnersWanted() < 2 ? '' : S.mode === 'battle' ? 'The last fighters standing win. The one with the most KOs takes the first prize on your list.'
    : S.mode === 'slot' ? 'One pull per winner. The first pull takes the first prize on your list, the next takes the next, and so on.'
    : S.mode === 'bracket' ? `The champion takes the first prize on your list, then the runner-up, then the third-place match. Up to ${BRACKET_WINNERS} winners.`
    : 'First across the line takes the first prize on your list, second takes the next, and so on.';
  $('#winnersHint').textContent = hint;
  $('#winnersHint').hidden = S.mode === 'wheel' || !hint;
  $('#modeNote').hidden = !tooMany();
  $('#modeNote').textContent = `${MODES[S.mode].label} fits up to ${modeMax()} people and this list has ${wheelPool().length}. Switch to the Wheel, or trim the list.`;
  $$('#modeSwitch [data-mode]').forEach(b => { b.toggleAttribute('aria-current', b.dataset.mode === S.mode); if (b.dataset.mode === S.mode) b.setAttribute('aria-current', 'page'); b.setAttribute('aria-disabled', String(spinning)); });
  renderSeason();
  $('#gameLength').value = S.gameLength;
  $('#claimBtn').disabled = spinning || !p;
  $('#redrawBtn').disabled = spinning || !p;
  $('#lockBtn').disabled = locked || !S.entries.length;
  $('#unlockBtn').disabled = !locked || drawn;
  $('#revealBtn').disabled = !drawn || spinning;
  $('#revealBtn').textContent = S.revealed ? 'Refresh verify link' : 'Finish & create verify link';

  $('#commitText').textContent = locked ? S.locked.commit : 'not locked yet';
  $('#saltText').textContent = S.salt ? `"${S.salt}"${drawn ? '' : ' (fixed at first spin)'}` : '—';

  const card = $('#winnerCard');
  if (p && !spinning) {
    card.hidden = false;
    const waiting = S.draws.filter(d => d.status === 'pending');
    $('#wcPrize').textContent = p.prize;
    $('#wcName').textContent = nameOf(p.winner);
    $('#wcMore').hidden = waiting.length < 2;
    $('#wcMore').textContent = waiting.length > 1 ? `Next up: ${waiting.slice(1).map(d => `${nameOf(d.winner)} (${d.prize})`).join(' · ')}` : '';
  } else if (!spinning) card.hidden = true;
  renderTimers();

  $('#doneNote').hidden = !(locked && drawn && !p && !S.revealed && !spinning && !pl.length);
  $('#revealBox').hidden = !S.verifyUrl;
  $('#verifyUrl').value = S.verifyUrl;
  $('#openVerify').href = S.verifyUrl || '#';
  if (S.linkMade) $('#verifyExpiry').textContent = `This link works until ${new Date(S.linkMade + fair.LINK_DAYS * 86400000).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}. After ${fair.LINK_DAYS} days it stops showing the names and results. Save the proof file below to keep a record you can check at any time.`;
  const len = S.verifyUrl.length;
  // YouTube live chat allows 200 characters, TikTok comments 150.
  $('#verifyLen').textContent = !len ? '' : len <= 150
    ? `${len} characters: short enough for any chat or comment.`
    : `${len} characters: too long for TikTok comments and YouTube live chat. Post it in a Facebook/YouTube comment, the video description or a pinned post, or share the proof file instead.`;

  const list = prizes();
  const done = S.draws.filter(d => d.status !== 'noshow');
  $('#prizeList').innerHTML = '';
  const total = Math.max(list.length, done.length);
  for (let i = 0; i < total; i++) {
    const li = document.createElement('li');
    const d = done[i];
    li.className = d ? 'done' : i === done.length ? 'next' : '';
    li.append(Object.assign(document.createElement('span'), { textContent: d ? d.prize : list[i] }));
    li.append(Object.assign(document.createElement('span'), { textContent: d ? nameOf(d.winner) : i === done.length ? 'next' : '' }));
    $('#prizeList').append(li);
  }

  $('#log').innerHTML = '';
  for (const l of S.log) {
    const li = document.createElement('li');
    li.append(Object.assign(document.createElement('time'), { textContent: new Date(l.t).toLocaleTimeString() }));
    li.append(Object.assign(document.createElement('span'), { textContent: l.msg }));
    $('#log').append(li);
  }
}

// ---------- events ----------
$$('.tabs button').forEach(b => b.addEventListener('click', () => { S.tab = b.dataset.tab; save(); render(); }));
if (S.tab === 'settings') S.tab = 'style';

$('#title').addEventListener('input', e => { S.title = e.target.value; save(); broadcast(); });
$('#format').addEventListener('change', e => { S.format = e.target.value; applyEntries(); });
$('#rawText').addEventListener('input', e => { S.rawText = e.target.value; save(); applySoon(); });
$('#keyword').addEventListener('input', e => { S.keyword = e.target.value; save(); applySoon(); });
$('#dedupe').addEventListener('change', e => { S.dedupe = e.target.checked; applyEntries(); });
$('#clearEntries').addEventListener('click', () => { S.rawText = ''; applyEntries(); });

$('#ticketFill').addEventListener('click', () => {
  const r = ticketNumbers($('#ticketFrom').value, $('#ticketTo').value, $('#ticketSkip').value);
  if (r.error) return toast(r.error);
  S.rawText = r.numbers.join('\n');
  S.format = 'lines';
  applyEntries();
  toast(`${r.numbers.length.toLocaleString('en')} tickets in the draw${r.skipped ? `, ${r.skipped.toLocaleString('en')} unsold skipped` : ''}`);
});

$('#csvFile').addEventListener('change', async e => {
  const f = e.target.files[0];
  if (f) importItems(csvToItems(await f.text()), f.name);
  e.target.value = '';
});
$('#sheetBtn').addEventListener('click', async () => {
  const url = sheetCsvUrl($('#sheetUrl').value.trim());
  if (!url) return toast('That doesn’t look like a Google Sheets link');
  try {
    const r = await fetch(url);
    if (!r.ok) throw new Error(r.status);
    importItems(csvToItems(await r.text()), 'Google Sheets');
  } catch {
    toast('Couldn’t read the sheet. Set sharing to “Anyone with the link”.');
  }
});

$('#prizesText').addEventListener('input', e => { S.prizesText = e.target.value; update(); });
$('#removeWinners').addEventListener('change', e => { S.removeWinners = e.target.checked; update({ wheelEntries: true }); });
$('#claimSeconds').addEventListener('input', e => { S.claimSeconds = Math.max(0, parseInt(e.target.value, 10) || 0); save(); });

$('#lockBtn').addEventListener('click', lock);
$('#unlockBtn').addEventListener('click', unlock);
$('#salt').addEventListener('input', e => { S.salt = e.target.value.trim(); save(); render(); });
$('#spinBtn').addEventListener('click', spin);
$('#claimBtn').addEventListener('click', claimed);
$('#redrawBtn').addEventListener('click', noShow);
$('#revealBtn').addEventListener('click', reveal);
$('#newRaffle').addEventListener('click', newRaffle);
$('#doneReveal').addEventListener('click', async () => { S.tab = 'draw'; await reveal(); $('.side').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
// Phones: the entry box sits below the wheel, so give first-time users a way to it.
$('#editEntriesBtn').addEventListener('click', () => { S.tab = 'entries'; save(); render(); $('.side').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
document.addEventListener('themechange', () => wheel.draw());
$('#copyVerify').addEventListener('click', copyVerifyLink);
$('#dlResults').addEventListener('click', downloadResults);
$('#dlEntries').addEventListener('click', downloadEntries);
$('#dlCard').addEventListener('click', saveCard);
$('#shareCard').addEventListener('click', saveCard);
$('#shareLink').addEventListener('click', copyVerifyLink);
$('#newRaffleQuick').addEventListener('click', newRaffle);
$('#dlProof').addEventListener('click', downloadProof);

$('#ovLayout').addEventListener('change', e => { S.ovLayout = e.target.value; save(); render(); });
$('#ovBg').addEventListener('change', e => { S.ovBg = e.target.value; save(); render(); });
$('#ovSound').addEventListener('change', e => { S.ovSound = e.target.checked; save(); render(); });
$('#copyOverlay').addEventListener('click', () => navigator.clipboard.writeText(overlayUrl()).then(() => toast('Overlay URL copied')));
$('#openOverlay').addEventListener('click', openOverlay);
$('#cdStart').addEventListener('click', () => {
  const m = parseFloat($('#cdMinutes').value) || 0;
  if (m <= 0) return;
  S.countdownEndsAt = Date.now() + m * 60000;
  addLog(`Countdown started: ${m} min`);
  update();
});
$('#cdStop').addEventListener('click', () => { S.countdownEndsAt = 0; update(); });
$('#showCommit').addEventListener('change', e => { S.showCommit = e.target.checked; update(); });

// Seasonal themes: click one to turn it on, click it again (or Off) to turn it off.
function renderSeason() {
  const on = seasonOf(S.theme.season) === seasonOf('none') ? 'none' : S.theme.season;
  $$('#seasonSwitch button').forEach(b => { b.setAttribute('aria-pressed', String(b.dataset.season === on)); b.disabled = spinning; });
  const note = $('#seasonNote');
  note.hidden = on === 'none';
  if (on !== 'none') note.textContent = `The ${SEASONS[on].label} theme is using its own colours. Turn it off to use yours again.`;
}
for (const id of SEASON_IDS) {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: SEASONS[id].label });
  b.dataset.season = id;
  b.addEventListener('click', () => { if (!spinning) setTheme({ season: id === S.theme.season ? 'none' : id }); });
  $('#seasonSwitch').append(b);
}
// Each game has its own page. Switching saves the choice and follows the link; everything
// else (names, prizes, theme, a locked raffle) is in the browser, so it carries over.
$$('#modeSwitch [data-mode]').forEach(b => b.addEventListener('click', e => {
  if (spinning) { e.preventDefault(); return; }
  if (S.mode === b.dataset.mode && location.pathname === b.getAttribute('href')) { e.preventDefault(); return; }
  S.mode = b.dataset.mode;
  save();
}));
$('#winnersPerRun').addEventListener('input', e => { S.winnersPerRun = Math.max(1, Math.min(MODES[S.mode].winners, parseInt(e.target.value, 10) || 1)); save(); render(); broadcast(); });
$('#winnersPerRun').addEventListener('change', e => { e.target.value = S.winnersPerRun; });
$('#gameLength').addEventListener('change', e => { S.gameLength = e.target.value; save(); });
$('#spinSeconds').addEventListener('input', e => { S.spinSeconds = +e.target.value; save(); render(); });
// One button for all game audio. Switching on plays a clear sound and says what the browser
// reports, so "the page is blocked" and "it isn't reaching your speakers" can be told apart.
function setSound(on) {
  S.sound = sound.enabled = on;
  save();
  renderSoundButton();
  if (!on) return sound.stopMusic();
  sound.tada();
  if (spinning && S.mode !== 'wheel' && !sound.musicPlaying) sound.startMusic(S.mode);
  setTimeout(() => toast(audioBlocked()
    ? 'Your browser is blocking sound on this page. Check this site’s Auto-Play setting, then click Sound again.'
    : 'Sound is on and playing. If you heard nothing, check the tab isn’t muted and your volume.'), 400);
}
function renderSoundButton() {
  $('#quickSound').textContent = S.sound ? 'Sound on' : 'Sound off';
  $('#quickSound').setAttribute('aria-pressed', String(S.sound));
}
$('#quickSound').addEventListener('click', () => { setSound(!S.sound); $('#quickSound').blur(); });
// The ? guide: one page per tab, opening on whichever tab you're looking at.
function showHelp(tab) {
  document.querySelectorAll('[data-help]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.help === tab)));
  document.querySelectorAll('[data-help-page]').forEach(p => {
    const on = p.dataset.helpPage === tab;
    p.hidden = !on;
    if (on) p.querySelectorAll('img[data-src]').forEach(img => { img.src = img.dataset.src; img.removeAttribute('data-src'); });
  });
}
function openHelp() {
  const current = document.querySelector('[data-tab][aria-selected="true"]')?.dataset.tab;
  showHelp(document.querySelector(`[data-help="${current}"]`) ? current : 'entries');
  $('#helpDialog').showModal();
}
$('#helpBtn').addEventListener('click', openHelp);
document.querySelectorAll('[data-help]').forEach(b => b.addEventListener('click', () => showHelp(b.dataset.help)));
document.querySelectorAll('[data-help-go]').forEach(b => b.addEventListener('click', () => {
  $('#helpDialog').close();
  document.querySelector(`[data-tab="${b.dataset.helpGo}"]`).click();
}));

document.addEventListener('keydown', e => {
  if (e.target.closest('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey || $('#helpDialog').open) return;
  const k = e.key.toLowerCase();
  if (k === ' ') { e.preventDefault(); spin(); }
  else if (k === 'c') claimed();
  else if (k === 'r') noShow();
  else if (k === 'o') openOverlay();
  else if (k === '?') openHelp();
});


// ---------- style ----------
function setTheme(patch) {
  S.theme = { ...S.theme, ...patch };
  wheel.setTheme(S.theme);
  game?.setTheme(S.theme);
  if (!spinning) wheel.setEntries(wheelPool());
  update();
}

async function applyImages() {
  wheel.setImages(await loadAll(IMG));
  renderStyle();
}

function saveImages() {
  try {
    localStorage.setItem(IMG_KEY, JSON.stringify(IMG));
  } catch {
    toast('Images are too big to remember after a reload, but they work for this session');
  }
  imgVersion++;
  channel.send('images', IMG);
  broadcast();
  applyImages();
}

function renderStyle() {
  const th = S.theme;
  $('#preset').value = th.preset;
  const sw = $('#swatches');
  if (!sw.contains(document.activeElement)) {
    sw.innerHTML = '';
    th.colors.forEach((c, i) => {
      const wrap = Object.assign(document.createElement('div'), { className: 'sw' });
      const input = Object.assign(document.createElement('input'), { type: 'color', value: c });
      input.setAttribute('aria-label', `Slice color ${i + 1}`);
      input.addEventListener('input', e => {
        const colors = [...S.theme.colors];
        colors[i] = e.target.value;
        setTheme({ colors, preset: 'custom' });
      });
      wrap.append(input);
      if (th.colors.length > 1) {
        const rm = Object.assign(document.createElement('button'), { type: 'button', textContent: '×', title: 'Remove color' });
        rm.addEventListener('click', () => rm.blur() || setTheme({ colors: S.theme.colors.filter((_, j) => j !== i), preset: 'custom' }));
        wrap.append(rm);
      }
      sw.append(wrap);
    });
    if (th.colors.length < 12) {
      const add = Object.assign(document.createElement('button'), { type: 'button', className: 'add', textContent: '+', title: 'Add color' });
      add.addEventListener('click', () => add.blur() || setTheme({ colors: [...S.theme.colors, th.colors[th.colors.length % 2] ?? '#ffffff'], preset: 'custom' }));
      sw.append(add);
    }
  }
  $('#textColor').value = th.text;
  $('#rimColor').value = th.rim;
  $('#pointerColor').value = th.pointer;
  $('#hubColor').value = th.hub;
  $('#wheelOpacity').value = Math.round(th.wheelOpacity * 100);
  $('#wheelOpacityLabel').textContent = Math.round(th.wheelOpacity * 100);
  $('#bgDim').value = Math.round(th.bgDim * 100);
  $('#bgDimLabel').textContent = Math.round(th.bgDim * 100);
  $('#wheelOpacityWrap').hidden = !IMG.wheel;
  $('#bgDimWrap').hidden = !IMG.bg;
  document.querySelectorAll('.img-slot').forEach(el => {
    const src = IMG[el.dataset.slot];
    const t = el.querySelector('.thumb');
    t.style.backgroundImage = src ? `url(${src})` : '';
    t.classList.toggle('has', !!src);
    el.querySelector('.img-remove').hidden = !src;
  });
  // Preview the overlay background behind the control-panel wheel.
  const box = $('.wheel-box');
  box.classList.toggle('has-bg', !!IMG.bg);
  box.style.backgroundImage = IMG.bg ? `linear-gradient(rgba(0,0,0,${th.bgDim}), rgba(0,0,0,${th.bgDim})), url(${IMG.bg})` : '';
}

$('#preset').addEventListener('change', e => {
  const p = e.target.value;
  setTheme(p === 'custom' ? { preset: p } : { preset: p, colors: [...PALETTES[p]] });
});
$('#textColor').addEventListener('change', e => setTheme({ text: e.target.value }));
$('#rimColor').addEventListener('input', e => setTheme({ rim: e.target.value }));
$('#pointerColor').addEventListener('input', e => setTheme({ pointer: e.target.value }));
$('#hubColor').addEventListener('input', e => setTheme({ hub: e.target.value }));
$('#wheelOpacity').addEventListener('input', e => setTheme({ wheelOpacity: +e.target.value / 100 }));
$('#bgDim').addEventListener('input', e => setTheme({ bgDim: +e.target.value / 100 }));
$('#resetStyle').addEventListener('click', () => {
  IMG = {};
  setTheme({ ...DEFAULT_THEME });
  saveImages();
});
document.querySelectorAll('.img-slot').forEach(el => {
  const slot = el.dataset.slot;
  el.querySelector('input[type=file]').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    try {
      IMG = { ...IMG, [slot]: await fileToDataURL(f, slot) };
      saveImages();
    } catch {
      toast('Couldn’t read that image');
    }
  });
  el.querySelector('.img-remove').addEventListener('click', () => {
    IMG = { ...IMG };
    delete IMG[slot];
    saveImages();
  });
});

// ---------- boot ----------
if (!S.log.length) addLog('Ready. Paste names, then lock and spin.');
if (S.locked) wheel.setEntries(wheelPool()); else applyEntries();
syncMode();
render();
applyImages();
document.fonts?.ready.then(() => { wheel.cache = null; wheel.draw(); game?.draw(); });
