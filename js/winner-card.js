// The winner image people share: portrait, 1080 × 1350, dressed for the season.
const W = 1080, H = 1350;
const LOOKS = {
  none: { band: '#18181b', stripe: ['#ffd23f', '#ff5d73', '#2ec4b6', '#3a86ff'], tag: '', eyebrow: '#a16207' },
  christmas: { band: '#0f4a30', stripe: ['#c1121f', '#f4f1e8'], tag: 'MERRY CHRISTMAS', eyebrow: '#c1121f' },
  newyear: { band: '#14131f', stripe: ['#ffd23f', '#f4f1e8'], tag: 'HAPPY NEW YEAR', eyebrow: '#a16207' },
};
const SANS = "'Geist', system-ui, sans-serif", MONO = "'Geist Mono', ui-monospace, monospace";

export function drawWinnerCard(c, { title, winner, prize, names, season, mode, frame }) {
  const look = LOOKS[season] ?? LOOKS.none, g = c.getContext('2d');
  c.width = W; c.height = H;
  g.textBaseline = 'alphabetic';
  g.fillStyle = '#f4f1e8'; g.fillRect(0, 0, W, H);

  // Season band with a striped edge and, at Christmas and New Year, square pixel snow or confetti.
  g.fillStyle = look.band; g.fillRect(0, 0, W, 132);
  if (look.tag) {
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + (i % 4) * 0.15})`; g.fillRect((i * 197) % W, (i * 53) % 120, 6, 6); }
  }
  for (let x = 0, i = 0; x < W; x += 36, i++) { g.fillStyle = look.stripe[i % look.stripe.length]; g.fillRect(x, 132, 36, 16); }
  g.textAlign = 'left';
  g.fillStyle = '#fff'; g.font = `700 44px ${SANS}`; g.fillText('SpinDraw', 72, 84);
  if (look.tag) { g.textAlign = 'right'; g.fillStyle = '#ffd23f'; g.font = `700 30px ${MONO}`; g.fillText(look.tag, W - 72, 82); g.textAlign = 'left'; }

  // The last frame of the game, or of the wheel, in an ink border with a hard shadow.
  const bx = 72, by = 206, bw = W - 144, bh = 560;
  let y = 420;
  if (frame?.width) {
    g.fillStyle = '#18181b'; g.beginPath(); g.roundRect(bx + 14, by + 14, bw, bh, 26); g.fill();
    g.save(); g.beginPath(); g.roundRect(bx, by, bw, bh, 26); g.clip();
    g.fillStyle = mode === 'wheel' ? '#fffdf6' : '#0d0e12'; g.fillRect(bx, by, bw, bh);
    const fit = mode === 'wheel' ? Math.min : Math.max, pad = mode === 'wheel' ? 0.94 : 1;
    const k = fit(bw / frame.width, bh / frame.height) * pad, fw = frame.width * k, fh = frame.height * k;
    g.drawImage(frame, bx + (bw - fw) / 2, by + (bh - fh) / 2, fw, fh);
    g.restore();
    g.strokeStyle = '#18181b'; g.lineWidth = 8; g.beginPath(); g.roundRect(bx, by, bw, bh, 26); g.stroke();
    y = 866;
  }

  const size = (text, max, px, weight, min, family = SANS) => {
    do g.font = `${weight} ${px}px ${family}`; while (g.measureText(text).width > max && (px -= 4) > min);
    return px;
  };
  const clip = (text, max) => { if (g.measureText(text).width <= max) return text; while (text && g.measureText(`${text}…`).width > max) text = text.slice(0, -1); return `${text.trimEnd()}…`; };
  const eyebrow = `WINNER · ${title}`.toUpperCase();
  size(eyebrow, W - 144, 32, 600, 24, MONO); g.fillStyle = look.eyebrow; g.fillText(clip(eyebrow, W - 144), 72, y);

  // The name, with the yellow marker the homepage headline uses. Long names take two lines.
  let lines = [winner], px = size(winner, W - 160, 150, 800, 84);
  if (g.measureText(winner).width > W - 160 && winner.includes(' ')) {
    const words = winner.split(' ');
    let cut = 1, best = Infinity;
    for (let i = 1; i < words.length; i++) { const m = Math.max(words.slice(0, i).join(' ').length, words.slice(i).join(' ').length); if (m < best) { best = m; cut = i; } }
    lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
    px = Math.min(...lines.map(l => size(l, W - 160, 104, 800, 56)));
  }
  g.font = `800 ${px}px ${SANS}`;
  y += 34;
  for (const line of lines) {
    const text = clip(line, W - 160);
    y += px * 0.96;
    g.fillStyle = '#ffd23f'; g.fillRect(64, y - px * 0.3, g.measureText(text).width + 20, px * 0.38);
    g.fillStyle = '#18181b'; g.fillText(text, 72, y);
  }
  const sub = prize ? `Wins ${prize}` : `Picked from ${names.toLocaleString('en')} name${names === 1 ? '' : 's'}`;
  y += 78; size(sub, W - 144, 42, 500, 28); g.fillStyle = '#52525b'; g.fillText(clip(sub, W - 144), 72, y);

  g.font = `600 28px ${MONO}`;
  const chip = 'Locked fair draw', cw = g.measureText(chip).width + 84, cy = H - 130;
  g.fillStyle = '#18181b'; g.beginPath(); g.roundRect(72, cy, cw, 62, 31); g.fill();
  g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(106, cy + 31, 8, 0, 6.2832); g.fill(); g.fillText(chip, 128, cy + 41);
  g.fillStyle = '#18181b'; g.textAlign = 'right'; g.font = `600 32px ${MONO}`; g.fillText('spindraw.online', W - 72, cy + 42);
}
