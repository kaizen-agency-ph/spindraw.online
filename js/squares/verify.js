// The verify page for football squares: rebuild the numbers from the revealed seed and the locked grid.
import * as Q from './core.js';
import { renderGrid, describe } from './grid.js';
import { linkExpiresAt } from '../fair.js';

const $ = s => document.querySelector(s);
const el = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };

export async function renderSquares(p, fromLink) {
  if (!/^[0-9a-f]{64}$/.test(p.seed) || !Array.isArray(p.teams) || p.teams.length !== 2) throw new Error('bad squares link');
  const teams = p.teams.map(String), cells = Q.unpackGrid(p.grid), salt = typeof p.salt === 'string' ? p.salt : '';
  const gHash = await Q.gridHash(teams, cells), commit = await Q.squaresCommit(p.seed, gHash), digits = await Q.drawDigits(p.seed, gHash, salt);
  const title = String(p.title || 'Football squares').slice(0, 60), held = cells.filter(Boolean).length;
  document.title = `Verify: ${title} · SpinDraw`;
  $('#title').textContent = title;
  let meta = `${teams.join(' vs ')} · locked ${new Date(p.lockedAt).toLocaleString()} · ${held} of 100 squares taken`;
  const expires = fromLink ? linkExpiresAt(p) : null;
  if (expires) meta += ` · This link works until ${new Date(expires).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`;
  $('#meta').textContent = meta;

  const v = $('#verdict');
  v.hidden = false; v.className = 'verdict ok'; v.innerHTML = '';
  v.append('These are the numbers this seed and grid produce');
  v.append(el('small', 'Your browser just drew them again. Now check the code below against the one shown before the draw: if it matches, the names and numbers were fixed before anyone saw them.'));
  $('#facts').hidden = $('#compareSec').hidden = false;
  $('#fHash').previousElementSibling.textContent = 'Grid hash';
  $('#fCommit').textContent = commit; $('#fHash').textContent = gHash; $('#fSeed').textContent = p.seed; $('#fSalt').textContent = salt ? `"${salt}"` : '(none)';
  $('#compare').addEventListener('input', e => {
    const typed = e.target.value.toLowerCase().replace(/[^0-9a-f]/g, ''), out = $('#compareResult');
    if (typed.length < 8) { out.textContent = ''; return; }
    const match = commit.startsWith(typed);
    out.textContent = match ? `✓ Matches the first ${typed.length} characters of the commitment` : '✗ Doesn’t match. The names or the seed differ from what was locked before the draw.';
    out.style.color = match ? 'var(--ok)' : 'var(--coral)';
  });

  // A made-up game is rebuilt from the seed. Scores from a real one are whatever the host entered.
  const auto = p.mode === 'auto', scores = auto ? await Q.playGame(p.seed, gHash, salt) : Array.isArray(p.scores) ? p.scores : [];
  const wins = new Map(), rows = [];
  scores.slice(0, 4).forEach((s, k) => {
    const [a, b] = (Array.isArray(s) ? s : []).map(x => (/^\d{1,3}$/.test(x) ? +x : NaN)), i = Q.winningSquare(digits, a, b);
    if (i < 0) return;
    wins.set(i, [...(wins.get(i) ?? []), Q.PERIODS[k]]);
    rows.push([Q.PERIODS[k], `${teams[0]} ${a}, ${teams[1]} ${b}`, cells[i] || 'Empty square']);
  });
  const sec = $('#matchesSec');
  sec.hidden = false;
  sec.querySelector('h2').textContent = 'The grid';
  $('#matchesNote').textContent = 'Find your square, then read its two numbers: one from the top, one from the side. ' + (auto ? 'The four scores come from the same seed as the numbers. It’s a made-up game, not a real match.' : 'The scores were entered by the host.');
  const box = $('#matches'); box.innerHTML = '';
  const sheet = el('div', null, 'sq-sheet'), board = el('div', null, 'sq-board'), side = el('div', null, 'sq-side'), grid = el('div', null, 'sq-grid');
  side.append(el('span', teams[1]));
  board.append(el('div', teams[0], 'sq-top'), side, grid); sheet.append(board);
  renderGrid(grid, { cells, digits, wins, teams });
  const tip = el('p', 'Tap a square to see its full name and numbers.', 'muted small');
  grid.addEventListener('click', e => { const c = e.target.closest('.sq-cell'); if (c) tip.textContent = describe(+c.dataset.i, { cells, digits, teams }); });
  sheet.append(tip);
  if (rows.length) {
    const t = el('table'), tb = el('tbody');
    rows.forEach(r => { const tr = el('tr'); r.forEach(c => tr.append(el('td', c))); tb.append(tr); });
    t.append(tb); const w = el('div', null, 'table-wrap'); w.append(t); box.append(w);
  }
  box.append(sheet);
}
