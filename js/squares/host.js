// Football squares host page: fill the grid, lock it, draw the numbers, check each quarter.
import * as Q from './core.js';
import { renderGrid, describe } from './grid.js';
import { parseText, buildEntries } from '../intake.js';
import { encodePayload, newSeed } from '../fair.js';
import { sound, confetti } from '../fx.js';

const $ = s => document.querySelector(s);
const KEY = 'spindraw:squares';
const fresh = () => ({ v: 1, title: '', teams: ['Home', 'Away'], cells: Q.emptyGrid(), list: '', brush: '', seed: null, commit: null, gHash: '', salt: '', lockedAt: null, made: null, scores: Q.PERIODS.map(() => ['', '']) });
let S;
try { S = JSON.parse(localStorage.getItem(KEY)); } catch {}
if (S?.v !== 1 || !Array.isArray(S.cells) || S.cells.length !== Q.SQUARES) S = fresh();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch {} };

let digits = null, shown = 0, rolling = false;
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

const num = v => (/^\d{1,3}$/.test(v) ? +v : NaN);
function wins() {
  const out = new Map();
  if (S.made) S.scores.forEach(([a, b], k) => { const i = Q.winningSquare(digits, num(a), num(b)); if (i >= 0) out.set(i, [...(out.get(i) ?? []), Q.PERIODS[k]]); });
  return out;
}

function render() {
  const locked = !!S.seed, done = !!S.made, [top, side] = teams();
  $('#sheetTitle').textContent = S.title.trim() || 'Football squares';
  $('#teamTop').textContent = top; $('#teamSide').textContent = side;
  renderGrid($('#grid'), { cells: S.cells, digits, shown, wins: rolling ? new Map() : wins(), button: !locked, teams: [top, side] });
  for (const [id, v] of [['#title', S.title], ['#top', S.teams[0]], ['#side', S.teams[1]], ['#brush', S.brush], ['#list', S.list], ['#salt', S.salt]]) if (document.activeElement !== $(id)) $(id).value = v;
  ['#top', '#side', '#title', '#brush', '#list', '#placeBtn', '#evenBtn', '#clearBtn', '#lockBtn'].forEach(id => { $(id).disabled = locked; });
  $('#lockBtn').textContent = locked ? 'Grid locked' : 'Lock the grid';
  $('#salt').disabled = !locked || done || rolling;
  $('#drawBtn').hidden = done; $('#drawBtn').disabled = rolling;
  $('#drawBtn').textContent = rolling ? 'Drawing…' : 'Draw the numbers';
  const n = taken();
  $('#status').textContent = rolling ? 'Drawing the numbers' : done ? 'Numbers drawn. Type each quarter’s score to find the winners.' : locked ? 'Locked. Ready to draw.' : n === Q.SQUARES ? 'All 100 squares are taken.' : `${n} of 100 squares taken`;
  $('#code').hidden = !locked;
  $('#code').textContent = locked ? `Code: ${S.commit.slice(0, 16)}` : '';
  $('#copyLink').disabled = !done || rolling;
  $('#sheetFoot').textContent = done ? `Numbers drawn ${new Date(S.made).toLocaleString()} · code ${S.commit.slice(0, 16)} · spindraw.online/football-squares` : 'spindraw.online/football-squares';
  $('#scoreHint').hidden = done;
  $('.squares-app').classList.toggle('is-done', done && !rolling);
  renderScores(done && !rolling);
}

function renderScores(on) {
  const box = $('#scores'), [top, side] = teams();
  if (!box.children.length) {
    Q.PERIODS.forEach((name, k) => {
      const row = document.createElement('div'); row.className = 'sq-score';
      row.innerHTML = `<span class="sq-period">${name}</span><input inputmode="numeric" maxlength="3"><input inputmode="numeric" maxlength="3"><span class="sq-win"></span>`;
      row.querySelectorAll('input').forEach((inp, j) => inp.addEventListener('input', () => { S.scores[k][j] = inp.value.trim(); save(); render(); }));
      box.append(row);
    });
  }
  [...box.children].forEach((row, k) => {
    const [a, b] = S.scores[k], i = on ? Q.winningSquare(digits, num(a), num(b)) : -1;
    row.querySelectorAll('input').forEach((inp, j) => {
      inp.disabled = !on; inp.placeholder = [top, side][j]; inp.setAttribute('aria-label', `${Q.PERIODS[k]}, ${[top, side][j]} points`);
      if (document.activeElement !== inp) inp.value = S.scores[k][j];
    });
    row.querySelector('.sq-win').textContent = i < 0 ? '' : S.cells[i] ? `${S.cells[i]} wins` : 'Empty square';
  });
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
  const empty = Q.SQUARES - taken();
  if (!S.seed && empty && !confirm(`${empty === Q.SQUARES ? 'All 100 squares are' : empty === 1 ? '1 square is' : `${empty} squares are`} empty. You can’t add names after the draw. Draw the numbers anyway?`)) return;
  rolling = true;
  await lock();
  digits = await Q.drawDigits(S.seed, S.gHash, S.salt);
  S.made = Date.now();
  save();
  $('#stage').scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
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
  sound.tada(); confetti();
  track('draw_complete', { mode: 'squares', winners: 0, theme: 'none' });
  render();
}

async function link() {
  const p = { k: 'squares', title: S.title.trim(), teams: S.teams, grid: Q.packGrid(S.cells), seed: S.seed, salt: S.salt, scores: S.scores, lockedAt: S.lockedAt, made: S.made };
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
  S = fresh(); digits = null; shown = 0;
  if (keep) Object.assign(S, { cells: old.cells, list: old.list, title: old.title, teams: old.teams });
  save(); render();
}
$('#againBtn').addEventListener('click', () => restart(true));
$('#newBtn').addEventListener('click', () => restart(false));

(async () => {
  if (S.made) { digits = await Q.drawDigits(S.seed, S.gHash, S.salt); shown = 20; }
  render();
})();
