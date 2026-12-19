// Football squares: the parts with no DOM, so Node tests can check them.
//
// The grid (team names and who holds which square) is locked first. Its hash goes into the
// commitment with a secret 256-bit seed, and only then are the numbers drawn from that seed and an
// optional public word. So nobody can see the numbers and then move a name, or move a name and
// then keep the same numbers.
const VERSION = 'spindraw-squares-v1';
const enc = new TextEncoder();
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
const fromHex = h => new Uint8Array(h.match(/../g).map(x => parseInt(x, 16)));
const sha256 = async str => hex(await crypto.subtle.digest('SHA-256', enc.encode(str)));

export const SIZE = 10, SQUARES = SIZE * SIZE;
export const PERIODS = ['1st quarter', 'Halftime', '3rd quarter', 'Final score'];
export const emptyGrid = () => Array(SQUARES).fill('');
export const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 40);

export const gridHash = (teams, cells) => sha256(JSON.stringify([teams, cells]));
export const squaresCommit = (seed, gHash) => sha256(`${VERSION}|${seed}|${gHash}`);

// The digits 0-9 along the top (cols) and down the side (rows): a Fisher-Yates shuffle each, where
// every step takes its number from HMAC-SHA256(seed, version|grid|public word|axis|step).
export async function drawDigits(seed, gHash, salt = '') {
  if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error('bad seed');
  const key = await crypto.subtle.importKey('raw', fromHex(seed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const axis = async name => {
    const d = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    for (let i = 9; i > 0; i--) {
      const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${VERSION}|${gHash}|${salt}|${name}|${i}`)));
      let r = 0n;
      for (let k = 0; k < 8; k++) r = (r << 8n) | BigInt(mac[k]);
      const j = Number(r % BigInt(i + 1));
      [d[i], d[j]] = [d[j], d[i]];
    }
    return d;
  };
  return { cols: await axis('top'), rows: await axis('side') };
}

// Which square wins for a score: the last digit of each team's points.
export function winningSquare(digits, top, side) {
  if (![top, side].every(n => Number.isInteger(n) && n >= 0)) return -1;
  return digits.rows.indexOf(side % 10) * SIZE + digits.cols.indexOf(top % 10);
}

// "Winners now": a made-up game, so a group can get its four winners without waiting for a real one.
// Every score comes from the same locked seed as the numbers, so it's fixed before the draw too.
// Points a team adds in a quarter, out of 100: mostly nothing, a field goal or a touchdown.
const POINTS = [[0, 38], [7, 25], [3, 19], [10, 6], [6, 4], [14, 4], [8, 2], [2, 1], [13, 1]];
export async function playGame(seed, gHash, salt = '') {
  if (!/^[0-9a-f]{64}$/.test(seed)) throw new Error('bad seed');
  const key = await crypto.subtle.importKey('raw', fromHex(seed), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const roll = async (what, n) => {
    const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(`${VERSION}|${gHash}|${salt}|game|${what}`)));
    let r = 0n;
    for (let k = 0; k < 8; k++) r = (r << 8n) | BigInt(mac[k]);
    return Number(r % BigInt(n));
  };
  // A quarter that would land on a square that has already won is played again, so there are always
  // four different winning squares. It only looks at the scores, never at who holds a square, so
  // with the numbers shuffled every square still has the same chance.
  const out = [], used = new Set();
  for (let q = 0, now = [0, 0]; q < 4; q++) {
    for (let take = 0; ; take++) {
      const next = [...now];
      for (const t of [0, 1]) { let r = await roll(`${q}|${t}|${take}`, 100); next[t] += POINTS.find(([, w]) => (r -= w) < 0)[0]; }
      if (q === 3 && next[0] === next[1]) next[await roll(`overtime|${take}`, 2)] += 3; // settled by a field goal
      const digits = `${next[0] % 10}${next[1] % 10}`;
      if (used.has(digits)) continue;
      used.add(digits); now = next; out.push(next);
      break;
    }
  }
  return out;
}

const shuffled = (list, rand) => {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
};

// Puts people on random empty squares. people: [{ name, weight }], weight = squares they get.
export function placeNames(cells, people, rand = Math.random) {
  const free = shuffled(cells.map((c, i) => (c ? -1 : i)).filter(i => i >= 0), rand), out = [...cells];
  const want = people.flatMap(p => Array(p.weight).fill(p.name));
  want.slice(0, free.length).forEach((name, k) => { out[free[k]] = name; });
  return { cells: out, placed: Math.min(want.length, free.length), left: Math.max(0, want.length - free.length) };
}

// Fills every empty square so everyone ends up with as equal a share as possible. When 100 doesn't
// divide evenly, who gets the spare squares is random.
export function shareEvenly(cells, names, rand = Math.random) {
  const out = [...cells], count = new Map(names.map(n => [n, 0]));
  for (const c of cells) if (count.has(c)) count.set(c, count.get(c) + 1);
  for (const i of shuffled(cells.map((c, k) => (c ? -1 : k)).filter(k => k >= 0), rand)) {
    const least = Math.min(...count.values()), pick = shuffled([...count].filter(([, v]) => v === least).map(([n]) => n), rand)[0];
    out[i] = pick; count.set(pick, least + 1);
  }
  return out;
}

// Verify links: each name once, then 100 small indexes.
export function packGrid(cells) {
  const names = [...new Set(cells.filter(Boolean))];
  return { names, at: cells.map(c => (c ? names.indexOf(c) + 1 : 0)) };
}
export function unpackGrid({ names, at }) {
  if (!Array.isArray(names) || !Array.isArray(at) || at.length !== SQUARES) throw new Error('bad grid');
  return at.map(i => (i === 0 ? '' : (() => { if (typeof names[i - 1] !== 'string') throw new Error('bad grid'); return names[i - 1]; })()));
}
