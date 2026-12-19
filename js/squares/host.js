// Football squares host page: fill the grid, lock it, draw the numbers, and show the winners. Either
// the page plays out a made-up game by itself, or the host taps the points in from a real one.
import * as Q from './core.js';
import { renderGrid, describe } from './grid.js';
import { parseText, buildEntries } from '../intake.js';
import { encodePayload, newSeed } from '../fair.js';
import { sound, confetti } from '../fx.js';

const $ = s => document.querySelector(s);
const KEY = 'spindraw:squares';
const fresh = () => ({ v: 2, mode: 'auto', title: '', teams: ['Home', 'Away'], cells: Q.emptyGrid(), list: '', brush: '', seed: null, commit: null, gHash: '', salt: '', lockedAt: null, made: null, ended: [], now: [0, 0], past: [] });
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch {}
// Grids from the first version had typed scores: keep them as the quarters of a real game.
if (S?.v === 1) {
  const typed = (S.scores ?? []).map(([a, b]) => [parseInt(a, 10), parseInt(b, 10)]), n = typed.findIndex(x => x.some(Number.isNaN)), ended = n < 0 ? typed : typed.slice(0, n);
  S = { ...fresh(), ...S, v: 2, mode: 'real', ended, now: [...(ended.at(-1) ?? [0, 0])] };
}
if (S?.v !== 2 || !Array.isArray(S.cells) || S.cells.length !== Q.SQUARES) S = fresh();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

let digits = null, shown = 0, rolling = false;
let game = null, reveal = 4, live = null; // the made-up game, how many of its quarters are showing, and the score mid-count
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = ms => new Promise(done => setTimeout(done, ms));
const teams = () => [S.teams[0].trim() || 'Home', S.teams[1].trim() || 'Away'];
const taken = () => S.cells.filter(Boolean).length;
const track = (event, params) => { try { window.gtag?.('event', event, params); } catch {} };
// Cryptographic randomness for placing names too.
const rand = () => crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 3200);
}

// The quarters that are settled so far, as [top, side] scores.
const settled = () => (!S.made ? [] : S.mode === 'auto' ? (game ?? []).slice(0, reveal) : S.ended);
function wins() {
  const out = new Map();
  settled().forEach(([a, b], k) => { const i = Q.winningSquare(digits, a, b); out.set(i, [...(out.get(i) ?? []), Q.PERIODS[k]]); });
  return out;
}

function render() {
  const locked = !!S.seed, done = !!S.made, [top, side] = teams();
  $('#sheetTitle').textContent = S.title.trim() || 'Football squares';
  $('#teamTop').textContent = top; $('#teamSide').textContent = side;
  renderGrid($('#grid'), { cells: S.cells, digits, shown, wins: shown < 20 ? new Map() : wins(), leading: S.made && shown >= 20 && S.mode === 'real' && S.ended.length < 4 ? Q.winningSquare(digits, ...S.now) : -1, button: !locked, teams: [top, side] });
  for (const [id, v] of [['#title', S.title], ['#top', S.teams[0]], ['#side', S.teams[1]], ['#brush', S.brush], ['#list', S.list], ['#salt', S.salt]]) if (document.activeElement !== $(id)) $(id).value = v;
  ['#top', '#side', '#title', '#brush', '#list', '#placeBtn', '#evenBtn', '#clearBtn', '#lockBtn'].forEach(id => { $(id).disabled = locked; });
  $('#lockBtn').textContent = locked ? 'Grid locked' : 'Lock the grid';
  $('#salt').disabled = !locked || done || rolling;
  $('#drawBtn').hidden = done; $('#drawBtn').disabled = rolling;
  $('#drawBtn').textContent = rolling ? 'Drawing…' : 'Draw the numbers';
  const n = taken();
  const over = settled().length === 4;
  $('#status').textContent = done && shown >= 20 ? (S.mode === 'auto' ? (over ? 'That’s the game! Here are your winners.' : 'Playing it out…') : over ? 'Final score in. Here are your winners.' : 'Numbers drawn. Tap the points as they’re scored.')
    : rolling ? 'Drawing the numbers' : locked ? 'Locked. Ready to draw.' : n === Q.SQUARES ? 'All 100 squares are taken.' : `${n} of 100 squares taken`;
  document.querySelectorAll('.sq-mode button').forEach(b => { b.setAttribute('aria-checked', String(b.dataset.mode === S.mode)); b.disabled = rolling; });
  $('#code').hidden = !locked;
  $('#code').textContent = locked ? `Code: ${S.commit.slice(0, 16)}` : '';
  $('#copyLink').disabled = !done || rolling;
  $('#sheetFoot').textContent = done ? `Numbers drawn ${new Date(S.made).toLocaleString()} · code ${S.commit.slice(0, 16)} · spindraw.online/football-squares` : 'spindraw.online/football-squares';
  renderResults(done && shown >= 20);
}

function renderResults(on) {
  const box = $('#results'), [top, side] = teams(), rows = settled(), real = S.mode === 'real';
  box.hidden = !on;
  $('#taps').hidden = !on || !real || S.ended.length >= 4;
  if (!on) return;
  box.innerHTML = '';
  Q.PERIODS.forEach((name, k) => {
    const isNow = k === rows.length, score = rows[k] ?? (isNow ? (real ? S.now : live) : null);
    const card = document.createElement('div');
    card.className = `sq-card${rows[k] ? ' won' : isNow && score ? ' now' : ''}`;
    const add = (cls, text) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; card.append(e); };
    add('sq-period', name);
    add('sq-pts', score ? `${score[0]} – ${score[1]}` : '–');
    const who = score && (rows[k] || real) ? S.cells[Q.winningSquare(digits, ...score)] || 'Empty square' : '';
    add('sq-who', who);
    if (who) add('sq-tag', rows[k] ? 'Winner' : 'Winning now');
    box.append(card);
  });
  const note = document.createElement('p');
  note.className = 'sq-note';
  note.textContent = `Scores are ${top} – ${side}.${real ? '' : ' This game is made up by the draw. It isn’t a real match.'}`;
  box.append(note);
  document.querySelectorAll('.sq-team').forEach(t => { t.querySelector('.sq-tname').textContent = [top, side][t.dataset.team]; t.querySelectorAll('[data-pts]').forEach(b => b.setAttribute('aria-label', `${[top, side][t.dataset.team]}: add ${b.dataset.pts}`)); });
  $('#endQuarter').textContent = ['End of 1st quarter', 'Halftime', 'End of 3rd quarter', 'Final score'][S.ended.length] ?? '';
  $('#undoBtn').disabled = !S.past.length;
}

// Reveals the made-up game a quarter at a time, with the score counting up.
async function playOut() {
  game ??= await Q.playGame(S.seed, S.gHash, S.salt);
  if (calm()) { reveal = 4; return; }
  rolling = true;
  for (reveal = 0; reveal < 4;) {
    const from = game[reveal - 1] ?? [0, 0], to = game[reveal];
    for (let k = 0; k <= 8; k++) { live = [0, 1].map(t => Math.round(from[t] + (to[t] - from[t]) * k / 8)); render(); await wait(90); }
    live = null; reveal++;
    render();
    if (reveal < 4) sound.beep(true); else sound.tada();
    await wait(1100);
  }
  rolling = false;
}

async function lock() {
  if (S.seed) return;
  S.teams = teams();
  S.gHash = await Q.gridHash(S.teams, S.cells);
  S.seed = newSeed();
  S.commit = await Q.squaresCommit(S.seed, S.gHash);
  S.lockedAt = Date.now();
  save(); render();
}

async function draw() {
  if (S.made || rolling) return;
  sound.unlock();
  // Names still sitting in the list box: put them on the grid, so "type names, draw" just works.
  const list = people();
  if (!S.seed && !taken() && list.length && list.length <= Q.SQUARES) S.cells = list.some(p => p.weight > 1) ? Q.placeNames(S.cells, list, rand).cells : Q.shareEvenly(S.cells, list.map(p => p.name), rand);
  const empty = Q.SQUARES - taken();
  if (!S.seed && empty === Q.SQUARES && S.mode === 'auto') { $('#list').focus(); return toast('Add some names first, one per line.'); }
  if (!S.seed && empty) {
    const some = empty === 1 ? '1 square is' : `${empty} squares are`;
    if (S.mode === 'auto') {
      if (!confirm(`${some} empty, and an empty square could win. Share them out evenly between everyone and draw?`)) { save(); return render(); }
      S.cells = Q.shareEvenly(S.cells, [...new Set(S.cells.filter(Boolean))], rand);
    } else if (!confirm(`${empty === Q.SQUARES ? 'All 100 squares are' : some} empty. You can’t add names after the draw. Draw the numbers anyway?`)) { save(); return render(); }
  }
  rolling = true;
  await lock();
  digits = await Q.drawDigits(S.seed, S.gHash, S.salt);
  S.made = Date.now();
  reveal = 0;
  save();
  $('#stage').scrollIntoView({ block: 'start', behavior: calm() ? 'auto' : 'smooth' });
  if (!calm()) {
    render();
    const spots = [...document.querySelectorAll('#grid .sq-num')];
    for (shown = 0; shown < 20; shown++) {
      for (let k = 0; k < 4; k++) { spots[shown].textContent = Math.floor(Math.random() * 10); await new Promise(r => setTimeout(r, 45)); }
      spots[shown].textContent = shown < 10 ? digits.cols[shown] : digits.rows[shown - 10];
      spots[shown].classList.add('on', 'pop');
      sound.tick();
      await new Promise(r => setTimeout(r, 90));
    }
  }
  shown = 20; rolling = false;
  if (S.mode === 'auto') await playOut(); else sound.tada();
  confetti();
  track('draw_complete', { mode: 'squares', winners: S.mode === 'auto' ? 4 : 0, theme: 'none' });
  render();
}

async function link() {
  const p = { k: 'squares', title: S.title.trim(), teams: S.teams, grid: Q.packGrid(S.cells), seed: S.seed, salt: S.salt, mode: S.mode, ...(S.mode === 'real' ? { scores: S.ended } : {}), lockedAt: S.lockedAt, made: S.made };
  return new URL(`/verify.html#d=${await encodePayload(p)}`, location.origin).href;
}

function printGrid(blank) {
  document.body.classList.toggle('print-blank', blank);
  const keep = digits, n = shown;
  if (blank) {
    renderGrid($('#grid'), { cells: Q.emptyGrid(), digits: null, teams: teams() });
    $('#sheetFoot').textContent = 'spindraw.online/football-squares';
  }
  window.print();
  document.body.classList.remove('print-blank');
  digits = keep; shown = n; render();
}

const people = () => buildEntries(parseText($('#list').value, 'lines')).entries;

// ---------- events ----------
for (const [id, set] of [['#title', v => { S.title = v; }], ['#top', v => { S.teams[0] = v; }], ['#side', v => { S.teams[1] = v; }], ['#brush', v => { S.brush = v; }], ['#list', v => { S.list = v; }], ['#salt', v => { S.salt = v.trim(); }]]) $(id).addEventListener('input', e => { set(e.target.value); save(); if (id !== '#list' && id !== '#brush') render(); });
$('#grid').addEventListener('click', e => {
  const cell = e.target.closest('.sq-cell');
  if (!cell || rolling) return;
  if (S.seed) return toast(describe(+cell.dataset.i, { cells: S.cells, digits: S.made ? digits : null, teams: teams() }));
  const i = +cell.dataset.i, name = Q.cleanName(S.brush);
  if (S.cells[i] && (S.cells[i] === name || !name)) S.cells[i] = '';
  else if (S.cells[i]) return toast(`${S.cells[i]} already has that square. Clear it first to give it to someone else.`);
  else if (!name) { $('#brush').focus(); return toast('Type a name first, then tap squares to claim them.'); }
  else S.cells[i] = name;
  save(); render();
  document.querySelector(`#grid [data-i="${i}"]`)?.focus({ preventScroll: true });
});
$('#placeBtn').addEventListener('click', () => {
  const list = people();
  if (!list.length) return toast('Add some names first, one per line.');
  const r = Q.placeNames(S.cells, list, rand);
  if (!r.placed) return toast('The grid is already full.');
  S.cells = r.cells; save(); render();
  toast(`${r.placed} square${r.placed === 1 ? '' : 's'} filled${r.left ? `. ${r.left} didn’t fit` : ''}`);
});
$('#evenBtn').addEventListener('click', () => {
  const list = people().map(p => p.name);
  if (!list.length) return toast('Add some names first, one per line.');
  if (list.length > Q.SQUARES) return toast('There are more than 100 names for 100 squares.');
  S.cells = Q.shareEvenly(S.cells, list, rand); save(); render();
  toast('Every square is taken, shared as evenly as possible.');
});
$('#clearBtn').addEventListener('click', () => { if (taken() && confirm('Clear every square?')) { S.cells = Q.emptyGrid(); save(); render(); } });
$('#lockBtn').addEventListener('click', async () => { await lock(); toast('Grid locked. The code on screen fixes the names and the numbers to come.'); });
$('#drawBtn').addEventListener('click', draw);
$('#printBtn').addEventListener('click', () => printGrid(false));
$('#printBlank').addEventListener('click', () => printGrid(true));
$('#copyLink').addEventListener('click', async () => {
  const url = await link();
  try { await navigator.clipboard.writeText(url); toast('Verify link copied'); } catch { prompt('Copy this link:', url); }
  track('copy_verify_link', { mode: 'squares' });
});
function restart(keep) {
  if ((S.made || taken()) && !confirm(keep ? 'Start a new game with the same names? These numbers and scores go away.' : 'Clear the names, numbers and scores?')) return;
  const old = S;
  S = { ...fresh(), mode: old.mode }; digits = null; game = null; live = null; reveal = 4; shown = 0;
  if (keep) Object.assign(S, { cells: old.cells, list: old.list, title: old.title, teams: old.teams });
  save(); render();
}
document.querySelector('.sq-mode').addEventListener('click', async e => {
  const b = e.target.closest('button');
  if (!b || rolling || b.dataset.mode === S.mode) return;
  S.mode = b.dataset.mode; save();
  if (S.made && S.mode === 'auto') { await playOut(); confetti(); }
  render();
});
// Real game: every tap can be undone, and the winning square follows the score.
const remember = () => { S.past = [...S.past, [S.ended.map(x => [...x]), [...S.now]]].slice(-60); };
$('#taps').addEventListener('click', e => {
  const b = e.target.closest('[data-pts]');
  if (!b) return;
  remember();
  S.now[+b.closest('.sq-team').dataset.team] += +b.dataset.pts;
  save(); render();
});
$('#endQuarter').addEventListener('click', () => {
  sound.unlock();
  remember();
  S.ended.push([...S.now]);
  save(); render(); sound.tada();
  if (S.ended.length === 4) confetti();
});
$('#undoBtn').addEventListener('click', () => { const last = S.past.pop(); if (!last) return; [S.ended, S.now] = last; save(); render(); });
$('#againBtn').addEventListener('click', () => restart(true));
$('#newBtn').addEventListener('click', () => restart(false));

(async () => {
  if (S.made) { digits = await Q.drawDigits(S.seed, S.gHash, S.salt); game = await Q.playGame(S.seed, S.gHash, S.salt); shown = 20; }
  render();
})();
