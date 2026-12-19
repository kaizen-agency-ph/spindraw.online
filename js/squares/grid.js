// Draws a squares grid. Shared by the host page and the verify page.
import { SIZE } from './core.js';

// A light tint per person, spread round the colour wheel so neighbours in the list never match.
const tints = cells => new Map([...new Set(cells.filter(Boolean))].sort().map((n, i) => [n, `hsl(${Math.round(i * 137.5) % 360} ${i % 2 ? 62 : 82}% ${i % 3 === 1 ? 76 : 84}%)`]));
const short = name => { const p = name.split(' '); return (p.length > 1 ? [...p[0]][0] + [...p.at(-1)][0] : [...name].slice(0, 3).join('')); };

// shown: how many of the 20 numbers are visible (top row first). wins: square -> ['Halftime', …].
export function renderGrid(box, { cells, digits, shown = 20, wins = new Map(), leading = -1, button = false, teams }) {
  box.innerHTML = '';
  const tint = tints(cells);
  const add = (tag, cls, text) => { const e = document.createElement(tag); e.className = cls; if (text != null) e.textContent = text; box.append(e); return e; };
  const num = (d, on) => add('span', `sq-num${on ? ' on' : ''}`, on ? d : '?');
  add('span', 'sq-corner');
  for (let c = 0; c < SIZE; c++) num(digits?.cols[c], digits && c < shown);
  for (let r = 0; r < SIZE; r++) {
    num(digits?.rows[r], digits && SIZE + r < shown);
    for (let c = 0; c < SIZE; c++) {
      const i = r * SIZE + c, name = cells[i], won = wins.get(i);
      const e = add(button ? 'button' : 'span', `sq-cell${name ? ' taken' : ''}${won ? ' won' : ''}${i === leading ? ' leading' : ''}`);
      if (button) e.type = 'button';
      e.dataset.i = i;
      if (name) { e.style.setProperty('--tint', tint.get(name)); e.title = name; }
      const full = document.createElement('span'); full.className = 'full'; full.textContent = name;
      const ini = document.createElement('span'); ini.className = 'ini'; ini.textContent = name ? short(name) : ''; ini.setAttribute('aria-hidden', 'true');
      e.append(full, ini);
      const at = digits && shown >= 20 ? `, ${teams[0]} ${digits.cols[c]}, ${teams[1]} ${digits.rows[r]}` : `, row ${r + 1}, column ${c + 1}`;
      e.setAttribute('aria-label', `${name || 'Empty square'}${at}${won ? `, winner: ${won.join(' and ')}` : i === leading ? ', winning now' : ''}`);
    }
  }
}

// What a square is, in words: for phones, where only initials fit.
export function describe(i, { cells, digits, teams }) {
  const who = cells[i] || 'Empty square';
  return digits ? `${who}: ${teams[0]} ${digits.cols[i % SIZE]}, ${teams[1]} ${digits.rows[Math.floor(i / SIZE)]}` : who;
}
