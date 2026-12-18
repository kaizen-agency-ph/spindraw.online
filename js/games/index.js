// Ball Race and Pixel Battle views. Both replay a pre-run simulation in real time, with the
// fair winner's name on the slot that came out on top. Nothing is steered during playback.
import { makeRng, assignSlots, MAX_PLAYERS, MAX_WINNERS, LENGTHS } from './rng.js';
import { RaceSim, preRunRace, WORLD_W } from './race-sim.js';
import { BattleSim, preRunBattle, BATTLE_DT, DODGE_TIME } from './battle-sim.js';
import { HorseSim, preRunHorse } from './horse-sim.js';
import { BracketSim, preRunBracket, BRACKET_MAX, BRACKET_WINNERS } from './bracket-sim.js';
import { framesFor, paintArena, horseFrames } from './sprites.js';
import { seasonOf } from './seasons.js';

export { MAX_PLAYERS, MAX_WINNERS, LENGTHS, BRACKET_MAX, BRACKET_WINNERS };

const BALL_COLORS = ['#ffd23f', '#ff5d73', '#2ec4b6', '#3a86ff', '#ff9f1c'];
// Each course picks one of these looks (index from the course itself). Seasonal themes keep theirs.
const COURSE_LOOKS = [
  {},
  { bg: '#141b26', depth: '#1a2433', peg: '#7d8ba3', wall: '#46587a', bump: '#ff9f1c', ring: '#ffd23f', rot: '#a78bfa', mover: '#2ec4b6', pin: '#e8e4d8' },
  { bg: '#1b1621', depth: '#241d2c', peg: '#8b7f99', wall: '#5b4a6e', bump: '#2ec4b6', ring: '#ffd23f', rot: '#ff5d73', mover: '#ffd23f', pin: '#f4f1e8' },
  { bg: '#121c1b', depth: '#182624', peg: '#7c9690', wall: '#3f6460', bump: '#ff5d73', ring: '#f4f1e8', rot: '#ffd23f', mover: '#3a86ff', pin: '#e8e4d8' },
];
const FOOT = { race: 'The locked draw decides. The race reveals it.', battle: 'The locked draw decides. The battle reveals it.', slot: 'The locked draw decides. The reels reveal it.', bracket: 'The locked draw decides. The bracket reveals it.' };
const COUNT_STEP = 0.8, GO_SECS = 0.95, SCENE_SECS = 3.4;
const STAGE = {
  race: { go: 'LET’S ROLL!', color: '#ffd23f' },
  horse: { go: 'AND THEY’RE OFF!', color: '#ffe9a0' },
  battle: { go: 'LET’S BATTLE!', color: '#ff5d73' },
  slot: { go: 'JACKPOT!', color: '#ffd23f' },
  bracket: { go: 'FIGHT!', color: '#ff5d73' },
};
const ordinal = n => { const t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'); };

function plate(g, x, y, w, h, r, fill = 'rgba(15,16,19,.86)') {
  if (!(w > 0 && h > 0)) return; // a canvas still sizing up can ask for empty boxes
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  g.fill();
}

function ink(hex) {
  const n = parseInt(hex.slice(1), 16), l = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
  return l > 150 ? '#14151a' : '#fdfcf7';
}

// Initials for people. A ticket number is shown whole: "43" for ticket 437 would be a different ticket.
const isNumber = name => /^\d+$/.test(String(name).trim());
const initials = name => { if (isNumber(name)) return String(name).trim(); const p = String(name).trim().split(/\s+/); return (p.length > 1 ? p[0][0] + p[p.length - 1][0] : String(name).slice(0, 2)).toUpperCase(); };

// Shrinks the current font so a long ticket number stays inside its ball or coin.
function shrinkTo(g, text, max) {
  const w = g.measureText(text).width;
  if (w > max) g.font = g.font.replace(/([\d.]+)px/, (_, px) => `${Math.max(1, px * max / w)}px`);
}

function fit(g, text, max) {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  return `${t}…`;
}

// A ball's body in the current theme. It's the same size and position in every theme.
function ballBody(g, x, y, R, col, shape, lineW, lineCol) {
  const ring = () => { g.lineWidth = lineW; g.strokeStyle = lineCol; g.stroke(); };
  if (shape === 'heart') {
    g.beginPath();
    g.moveTo(x, y + R * 1.05);
    g.bezierCurveTo(x - R * 1.5, y + R * 0.1, x - R * 1.05, y - R * 1.15, x, y - R * 0.45);
    g.bezierCurveTo(x + R * 1.05, y - R * 1.15, x + R * 1.5, y + R * 0.1, x, y + R * 1.05);
    g.closePath();
    g.fillStyle = col; g.fill(); ring();
    return;
  }
  if (shape === 'egg') {
    g.beginPath(); g.ellipse(x, y, R * 0.86, R * 1.06, 0, 0, 6.2832);
    g.fillStyle = col; g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x - R, y - R * 0.7, R * 2, R * 0.22); g.fillRect(x - R, y + R * 0.5, R * 2, R * 0.22);
    g.restore();
    ring();
    return;
  }
  g.beginPath(); g.arc(x, y, R, 0, 6.2832);
  g.fillStyle = col; g.fill();
  if (shape === 'pumpkin') {
    g.save(); g.lineWidth = Math.max(1, R * 0.08); g.strokeStyle = 'rgba(0,0,0,.25)';
    for (const k of [-0.5, 0.5]) { g.beginPath(); g.ellipse(x, y, R * Math.abs(k) * 1.3, R, 0, 0, 6.2832); g.stroke(); }
    g.restore();
    g.fillStyle = '#2f9e44'; g.fillRect(x - R * 0.14, y - R * 1.3, R * 0.28, R * 0.42);
  } else if (shape === 'ornament') {
    g.fillStyle = '#d4af37'; g.fillRect(x - R * 0.28, y - R * 1.24, R * 0.56, R * 0.34);
    g.strokeStyle = '#d4af37'; g.lineWidth = Math.max(1, R * 0.08);
    g.beginPath(); g.arc(x, y - R * 1.34, R * 0.14, 0, 6.2832); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.5)'; g.beginPath(); g.arc(x - R * 0.42, y - R * 0.42, R * 0.17, 0, 6.2832); g.fill();
  } else if (shape === 'party') {
    g.fillStyle = 'rgba(255,255,255,.75)';
    g.fillRect(x - R * 0.68, y - R * 0.52, R * 0.3, R * 0.08); g.fillRect(x - R * 0.57, y - R * 0.63, R * 0.08, R * 0.3);
    g.fillRect(x + R * 0.38, y + R * 0.46, R * 0.26, R * 0.07); g.fillRect(x + R * 0.47, y + R * 0.37, R * 0.07, R * 0.26);
  } else if (shape === 'beach') {
    g.save(); g.beginPath(); g.arc(x, y, R, 0, 6.2832); g.clip();
    g.fillStyle = 'rgba(255,255,255,.8)';
    for (let k = 0; k < 3; k++) { const a = -1.57 + k * 2.094; g.beginPath(); g.moveTo(x, y); g.arc(x, y, R, a - 0.35, a + 0.35); g.fill(); }
    g.restore();
  }
  g.beginPath(); g.arc(x, y, R, 0, 6.2832);
  ring();
}

class View {
  constructor(canvas, theme) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.theme = theme;
    this.pool = [];
    this.sim = null;
    this.slots = [];
    this.playing = false;
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
    this.resize();
  }
  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(2, Math.round(r.width * dpr)), h = Math.max(2, Math.round(r.height * dpr));
    if (w !== this.canvas.width || h !== this.canvas.height) { this.canvas.width = w; this.canvas.height = h; }
    this.px = this.canvas.width / Math.max(r.width, 1);
    if (!this.playing) this.paint();
  }
  // Whatever should be on screen when nothing is playing.
  paint() { if (this.scene) this.drawScene((performance.now() - this.scene.t0) / 1000); else this.draw(); }
  destroy() { this.ro.disconnect(); this.dead = true; }
  setTheme(theme) {
    const before = this.season;
    this.theme = theme;
    if (this.season !== before) this.seasonChanged?.();
    if (!this.playing) this.paint();
  }
  // Themes are drawing only: nothing about them ever reaches a simulation.
  get season() { const id = this.theme?.season; return seasonOf(id) === seasonOf('none') ? 'none' : id; }
  get look() { return seasonOf(this.season); }
  get colors() { return this.look.colors ?? (this.theme?.colors?.length ? this.theme.colors : BALL_COLORS); }

  // Seasonal weather, drawn behind the players so it never hides them.
  drawWeather(t) {
    const kind = this.look.weather;
    if (!kind) return;
    const { g, canvas: c } = this, u = Math.max(3, Math.min(c.width, c.height) * 0.0075);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    const n = kind === 'sun' ? 16 : 34;
    for (let i = 0; i < n; i++) {
      const a = (i * 0.61803) % 1, b = (i * 0.37139) % 1, speed = 0.05 + b * 0.09;
      const y = (((t * speed + a) % 1) + 1) % 1, x = ((b + Math.sin(t * 0.7 + i) * 0.015) % 1 + 1) % 1;
      const px = x * c.width, py = y * c.height, sz = u * (0.6 + (i % 3) * 0.3);
      if (kind === 'snow') {
        g.fillStyle = 'rgba(255,255,255,.85)';
        g.fillRect(px, py, sz, sz);
      } else if (kind === 'confetti') {
        g.fillStyle = ['#ffc72c', '#7c3aed', '#60a5fa', '#f4f1e8', '#fb7185'][i % 5];
        g.fillRect(px, py, sz * 1.5, sz * (i % 2 ? 0.7 : 1.4));
      } else if (kind === 'hearts') {
        g.fillStyle = i % 2 ? 'rgba(225,29,72,.75)' : 'rgba(255,255,255,.7)';
        g.fillRect(px, py, sz, sz); g.fillRect(px + sz * 1.3, py, sz, sz);
        g.fillRect(px - sz * 0.15, py + sz * 0.6, sz * 2.6, sz); g.fillRect(px + sz * 0.55, py + sz * 1.5, sz, sz * 0.8);
      } else if (kind === 'petals') {
        g.fillStyle = ['#fbcfe8', '#fde68a', '#bae6fd', '#ffffff'][i % 4];
        g.fillRect(px, py, sz * 1.3, sz * 0.8);
      } else if (kind === 'bats') {
        if (i % 2) continue;
        const bx = (((t * speed * (i % 4 ? 1 : -1) + b) % 1) + 1) % 1 * c.width, by = a * c.height * 0.55, flap = Math.floor(t * 8 + i) % 2 ? 0 : sz;
        g.fillStyle = '#100a18';
        g.fillRect(bx - sz * 0.5, by, sz, sz);
        g.fillRect(bx - sz * 2, by - flap, sz * 1.5, sz * 0.7);
        g.fillRect(bx + sz * 0.5, by - flap, sz * 1.5, sz * 0.7);
      } else {                                     // sun: sparkles on the air
        const on = (t * 1.5 + i * 0.3) % 2 < 1;
        if (on) { g.fillStyle = 'rgba(255,255,255,.65)'; g.fillRect(px - sz, py, sz * 2, sz * 0.4); g.fillRect(px - sz * 0.2, py - sz, sz * 0.4, sz * 2); }
      }
    }
    g.restore();
  }
  name(slot) { return this.pool[this.slots[slot]]?.name ?? ''; }

  // Advance the sim from the clock. A timer also ends the run, because rAF pauses in
  // background tabs and a host switching tabs must not leave the draw unrecorded.
  run(duration, onFrame) {
    this.playing = true;
    return new Promise(resolve => {
      const t0 = performance.now();
      let done = false, last = t0;
      const finish = () => {
        if (done) return;
        done = true;
        this.playing = false;
        if (!this.dead) onFrame(duration, 1);
        resolve();
      };
      const frame = now => {
        if (done || this.dead) return;
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const t = (now - t0) / 1000;
        if (t >= duration) return finish();
        onFrame(t, dt);
        if (this.goText && t < GO_SECS) this.bigText(this.goText, t / GO_SECS, this.stageColor, true);
        requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
      setTimeout(finish, (duration + 0.2) * 1000);
    });
  }

  get stageColor() { return this.season === 'none' ? STAGE[this.mode].color : this.look.accent; }

  // 3, 2, 1 over the waiting field, so everyone can find their name. Then the start word
  // rides over the first moments of the game itself.
  async countdown(sound) {
    this.goText = null;
    let shown = 0;
    await this.run(COUNT_STEP * 3, (time, dt) => {
      // A frame's timestamp can fall just before the start, which would briefly show a 4.
      const t = Math.max(0, time), left = Math.max(1, 3 - Math.floor(t / COUNT_STEP));
      if (left !== shown) { shown = left; sound?.beep?.(false); }
      this.drawField(Math.min(dt, 0.1));
      this.bigText(String(left), (t % COUNT_STEP) / COUNT_STEP, this.stageColor, false);
    });
    if (this.dead) return;
    sound?.beep?.(true);
    sound?.startMusic?.(this.mode);
    this.goText = STAGE[this.mode].go;
  }

  bigText(text, u, color, fades) {
    const { g, canvas: c } = this, m = Math.min(c.width, c.height);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = `rgba(13,14,18,${fades ? 0.34 * (1 - u) : 0.38})`;
    g.fillRect(0, 0, c.width, c.height);
    const pop = 1 + 0.55 * Math.max(0, 1 - u / 0.22) ** 2;
    let size = text.length > 1 ? m * 0.15 : m * 0.42;
    g.font = `800 ${size}px 'Geist', system-ui, sans-serif`;
    const w = g.measureText(text).width;
    if (w > c.width * 0.86) { size *= c.width * 0.86 / w; g.font = `800 ${size}px 'Geist', system-ui, sans-serif`; }
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.translate(c.width / 2, c.height / 2);
    g.scale(pop, pop);
    g.globalAlpha = Math.min(1, (fades ? 2.4 : 7) * (1 - u));
    g.lineJoin = 'round';
    g.lineWidth = size * 0.09;
    g.strokeStyle = '#0d0e12';
    g.strokeText(text, 0, 0);
    g.fillStyle = color;
    g.fillText(text, 0, 0);
    g.restore();
  }

  // The themed winner's scene. It plays out before the winner card, then keeps moving behind it
  // until the board changes.
  async celebrate(sound, winSlots) {
    const c = this.canvas;
    sound?.stopMusic?.();
    sound?.fanfare?.(this.mode);
    this.goText = null;
    const snap = document.createElement('canvas');
    snap.width = c.width; snap.height = c.height;
    snap.getContext('2d').drawImage(c, 0, 0);
    this.scene = { t0: performance.now(), snap, slots: winSlots };
    const scene = this.scene;
    await this.run(SCENE_SECS, t => this.drawScene(t));
    const loop = () => {
      if (this.dead || this.scene !== scene || this.playing) return;
      this.drawScene((performance.now() - scene.t0) / 1000);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  drawScene(t) {
    const { g, canvas: c, scene } = this;
    if (!scene) return;
    const m = Math.min(c.width, c.height);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha = 1;
    g.imageSmoothingEnabled = false;
    g.drawImage(scene.snap, 0, 0, c.width, c.height);
    g.fillStyle = `rgba(13,14,18,${Math.min(0.88, t * 3)})`;
    g.fillRect(0, 0, c.width, c.height);
    const appear = Math.min(1, t / 0.3);
    g.globalAlpha = appear;
    this.sceneBack(t);
    this.drawWeather(t);
    g.globalAlpha = 1;

    const slots = scene.slots, shown = slots.slice(0, 5), extra = slots.length - shown.length;
    const colW = c.width / shown.length, size = Math.min(colW * 0.62, c.height * (shown.length > 1 ? 0.27 : 0.3));
    const baseY = c.height * 0.67, nameF = Math.max(11 * this.px, Math.min(colW * 0.105, m * (shown.length > 1 ? 0.05 : 0.075)));
    shown.forEach((slot, i) => {
      const drop = Math.max(0, 1 - (t - i * 0.08) / 0.32);
      const x = colW * (i + 0.5), y = baseY - drop * drop * c.height * 0.7;
      this.sceneActor(slot, x, y, size, t + i * 0.27, i);
      const label = (slots.length > 1 ? `${ordinal(i + 1)} · ` : '') + this.name(slot);
      g.font = `700 ${nameF}px 'Geist', system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const text = fit(g, label, colW * 0.92), w = g.measureText(text).width + nameF;
      const ny = baseY + nameF * 1.1;
      plate(g, x - w / 2, ny - nameF * 0.8, w, nameF * 1.6, nameF * 0.3, '#ffd23f');
      g.fillStyle = '#14151a';
      g.fillText(text, x, ny + nameF * 0.04);
      const note = this.sceneNote?.(slot);
      if (note) {
        g.font = `600 ${nameF * 0.62}px 'Geist Mono', monospace`;
        g.fillStyle = '#f4f4f5';
        g.fillText(note, x, ny + nameF * 1.5);
      }
    });
    if (extra > 0) {
      g.font = `600 ${nameF * 0.8}px 'Geist', system-ui, sans-serif`;
      g.fillStyle = '#f4f4f5';
      g.textAlign = 'center';
      g.fillText(`and ${extra} more`, c.width / 2, baseY + nameF * 3.1);
    }
    const title = this.sceneTitle(slots.length), pop = 1 + 0.4 * Math.max(0, 1 - t / 0.25) ** 2;
    let tf = m * 0.085;
    g.font = `800 ${tf}px 'Geist', system-ui, sans-serif`;
    const tw = g.measureText(title).width;
    if (tw > c.width * 0.9) { tf *= c.width * 0.9 / tw; g.font = `800 ${tf}px 'Geist', system-ui, sans-serif`; }
    g.save();
    g.translate(c.width / 2, c.height * 0.17);
    g.scale(pop, pop);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.lineWidth = tf * 0.14; g.strokeStyle = '#0d0e12';
    g.strokeText(title, 0, 0);
    g.fillStyle = this.stageColor;
    g.fillText(title, 0, 0);
    g.restore();
    this.footer(FOOT[this.mode] ?? FOOT.race);
  }

  // Who's-winning board shared by the two races. `left` > 0 gives it its own column.
  board(rank, left, progress, ready) {
    const { g, canvas: c, sim } = this;
    const f = Math.max(11, Math.min(c.width, c.height * 1.6) * 0.017), m = f * 0.8, rowH = f * 1.75;
    const w = left ? c.width - left - m * 2 : Math.max(c.width * 0.3, f * 13), x = c.width - w - m, y = m;
    g.textAlign = 'left'; g.textBaseline = 'middle';
    if (!this.live) {
      plate(g, x, y, w, f * 2.2, f * 0.6);
      g.font = `600 ${f * 0.9}px 'Geist', system-ui, sans-serif`;
      g.fillStyle = '#f4f4f5';
      g.fillText(ready, x + f * 0.8, y + f * 1.12);
      return;
    }
    const count = this.count ?? 1, done = sim.order.length, maxRows = left ? Math.floor((c.height - f * 5) / rowH) : 8;
    const rows = Math.min(sim.n, Math.max(5, Math.min(count, maxRows))), h = rowH * rows + f * 2.3;
    plate(g, x, y, w, h, f * 0.7);
    g.font = `600 ${f * 0.72}px 'Geist Mono', monospace`;
    g.fillStyle = '#a1a1aa';
    g.fillText(!done ? 'WHO’S WINNING' : count > 1 ? `${Math.min(done, count)} OF ${count} ACROSS` : 'FINISHED', x + f * 0.8, y + f * 1.05);
    rank.slice(0, rows).forEach((slot, i) => {
      const ry = y + f * 2.1 + i * rowH + rowH / 2 - f * 0.25, gold = i < count && (i === 0 || i < done);
      g.font = `600 ${f * 0.85}px 'Geist Mono', monospace`;
      g.fillStyle = gold ? '#ffd23f' : '#a1a1aa';
      g.fillText(String(i + 1), x + f * 0.8, ry);
      g.font = `600 ${f}px 'Geist', system-ui, sans-serif`;
      g.fillStyle = gold ? '#ffd23f' : '#f4f4f5';
      g.fillText(fit(g, this.name(slot), w - f * 3.2), x + f * 2.3, ry);
    });
    plate(g, x + f * 0.8, y + h - f * 0.55, w - f * 1.6, f * 0.22, f * 0.1, '#2a2e37');
    plate(g, x + f * 0.8, y + h - f * 0.55, Math.max(f * 0.3, (w - f * 1.6) * progress), f * 0.22, f * 0.1, '#ffd23f');
  }

  footer(text) {
    const { g, canvas: c } = this, f = Math.max(11, c.width * 0.0125);
    g.font = `500 ${f}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const w = g.measureText(text).width + f * 1.6;
    plate(g, (c.width - w) / 2, c.height - f * 2.4, w, f * 1.9, f * 0.5, 'rgba(15,16,19,.72)');
    g.fillStyle = '#d4d4d8';
    g.fillText(text, c.width / 2, c.height - f * 1.45);
  }
}

// ---------- Ball Race ----------
class RaceView extends View {
  setEntries(pool) {
    this.pool = pool;
    // The preview shows a fresh random course; the real race builds its own from the draw.
    this.sim = pool.length ? new RaceSim(pool.length, `preview-${Math.random()}`, 'quick') : null;
    this.slots = pool.map((_, i) => i);
    this.cam = 0;
    this.live = false;
    this.scene = null;
    if (!this.playing) this.draw();
  }

  async play({ seed, winnerIdxs, length, onLeader, sound }) {
    const n = this.pool.length, pre = preRunRace(n, seed, length, winnerIdxs.length);
    this.sim = new RaceSim(n, seed, length);
    this.slots = assignSlots(n, winnerIdxs, pre.winSlots, makeRng(`${seed}|slots`));
    this.count = winnerIdxs.length;
    this.cam = 0;
    this.live = true;
    this.scene = null;
    await this.countdown(sound);
    if (this.dead) return;
    let lead = -1, leadTick = 0;
    await this.run(pre.finishAt + 1.4, (t, dt) => {
      while (this.sim.t < t) this.sim.step();
      const rank = this.sim.ranking();
      if (this.sim.t - leadTick > 0.25 && rank[0] !== lead) { lead = rank[0]; leadTick = this.sim.t; onLeader?.(this.name(lead)); sound?.tick(); }
      if (this.sim.b[rank[0]].y / this.sim.course.finishY > 0.75) sound?.tension?.();
      this.draw(dt, rank);
    });
    if (!this.dead) await this.celebrate(sound, pre.winSlots);
  }

  drawField(dt) { this.draw(dt, this.sim.ranking()); }

  sceneTitle(n) { return n > 1 ? `FIRST ${n} ACROSS THE LINE!` : 'FIRST ACROSS THE LINE!'; }

  sceneBack(t) {
    const { g, canvas: c } = this, sq = Math.max(8, Math.min(c.width, c.height) * 0.035), shift = (t * 90 * this.px) % (sq * 2);
    const colors = this.colors;
    for (let i = 0; i < 26; i++) {                  // balls raining and bouncing off the floor
      const r = sq * (0.3 + (i % 3) * 0.14), x = (i + 0.5) / 26 * c.width;
      const period = 0.8 + (i % 5) * 0.14, u = ((t + i * 0.19) % period) / period;
      const y = c.height - sq * 2 - r - Math.abs(Math.sin(u * Math.PI)) * c.height * (0.28 + (i % 4) * 0.08);
      g.fillStyle = colors[i % colors.length];
      g.beginPath(); g.arc(x, y, r, 0, 6.2832); g.fill();
    }
    for (const y of [0, c.height - sq * 2]) for (let row = 0; row < 2; row++) for (let x = -sq * 2; x < c.width + sq * 2; x += sq) {
      const k = Math.round((x + sq * 2) / sq) + row;
      g.fillStyle = k % 2 ? '#f4f4f5' : '#14151a';
      g.fillRect(x + shift, y + row * sq, sq + 1, sq + 1);
    }
  }

  sceneActor(slot, x, y, size, t) {
    const { g } = this, r = size / 2, colors = this.colors;
    const hop = Math.abs(Math.sin(t * 5)), lift = hop * size * 0.34, squash = 1 + (1 - Math.min(1, hop * 4)) * 0.16;
    const col = colors[this.slots[slot] % colors.length];
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.beginPath(); g.ellipse(x, y, r * (1 - hop * 0.3), r * 0.16, 0, 0, 6.2832); g.fill();
    g.save();
    g.translate(x, y - r * (2 - squash) * 1 - lift);
    g.scale(squash, 2 - squash);
    ballBody(g, 0, 0, r, col, this.look.race.ball, r * 0.12, '#ffd23f');
    g.font = `800 ${r * 0.72}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = ink(col);
    shrinkTo(g, initials(this.name(slot)), r * 1.6);
    g.fillText(initials(this.name(slot)), 0, r * 0.03);
    g.restore();
  }

  draw(dt = 1, rank) {
    const { g, canvas: c, sim } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d0e12';
    g.fillRect(0, 0, c.width, c.height);
    if (!sim) return this.empty('Add names to race');
    rank ??= sim.ranking();
    const wide = c.width / c.height > 1.2;
    const s = Math.min((wide ? c.width * 0.74 : c.width) / WORLD_W, c.height / 760);
    const ox = wide ? 0 : (c.width - WORLD_W * s) / 2, viewH = c.height / s;
    // Follow the leader down; once someone finishes, hold on the line for the next ones.
    const leaderY = sim.order.length ? sim.course.finishY + viewH * 0.1 : sim.b[rank[0]].y;
    const want = Math.max(0, Math.min(sim.course.height - viewH, leaderY - viewH * 0.48));
    this.cam += (want - this.cam) * Math.min(1, 1 - Math.exp(-dt * 6));
    const cam = this.cam, top = cam - 60, bot = cam + viewH + 60;

    g.save();
    g.translate(ox, -cam * s);
    g.scale(s, s);
    const look = this.season === 'none' ? { ...this.look.race, ...COURSE_LOOKS[sim.course.palette % COURSE_LOOKS.length] } : this.look.race;
    g.fillStyle = look.bg;
    g.fillRect(0, cam - 10, WORLD_W, viewH + 20);
    // subtle depth markers so motion reads even in empty stretches
    g.fillStyle = look.depth;
    for (let y = Math.floor(cam / 120) * 120; y < bot; y += 120) g.fillRect(0, y, WORLD_W, 2);

    g.lineCap = 'round';
    for (const o of sim.course.statics) {
      if (o.k === 'c') {
        if (o.y + o.r < top || o.y - o.r > bot) continue;
        g.beginPath(); g.arc(o.x, o.y, o.r, 0, 6.2832);
        if (o.kind === 'bumper') { g.fillStyle = look.bump; g.fill(); g.lineWidth = 6; g.strokeStyle = look.ring; g.stroke(); }
        else { g.fillStyle = look.peg; g.fill(); }
      } else {
        if (Math.max(o.ay, o.by) < top || Math.min(o.ay, o.by) > bot) continue;
        g.beginPath(); g.moveTo(o.ax, o.ay); g.lineTo(o.bx, o.by); g.lineWidth = o.t * 2; g.strokeStyle = o.kind === 'pad' ? look.bump : look.wall; g.stroke();
        if (o.kind === 'pad') { g.lineWidth = 3; g.strokeStyle = look.ring; g.stroke(); }
      }
    }
    for (const m of sim.course.movers) {
      if (m.cy < top - 200 || m.cy > bot + 200) continue;
      const q = sim.moverSeg(m);
      g.beginPath(); g.moveTo(q.ax, q.ay); g.lineTo(q.bx, q.by); g.lineWidth = m.t * 2; g.strokeStyle = m.k === 'rot' ? look.rot : look.mover; g.stroke();
      if (m.k === 'rot') { g.beginPath(); g.arc(m.cx, m.cy, 11, 0, 6.2832); g.fillStyle = look.pin; g.fill(); }
    }
    // checkered finish
    const fy = sim.course.finishY;
    const { chuteL, chuteR } = sim.course;
    if (fy > top && fy < bot + 40) for (let i = 0; i < 2; i++) for (let x = chuteL; x < chuteR; x += 20) {
      g.fillStyle = ((x - chuteL) / 20 + i) % 2 ? '#0f1013' : '#f4f4f5';
      g.fillRect(x, fy - 20 + i * 20, 20, 20);
    }

    this.drawWeather(performance.now() / 1000);
    const colors = this.colors;
    const R = sim.R;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (let i = sim.n - 1; i >= 0; i--) {
      const p = sim.b[i];
      if (p.y < top || p.y > bot) continue;
      const col = colors[this.slots[i] % colors.length];
      const leads = this.live && i === rank[0];
      ballBody(g, p.x, p.y, R, col, look.ball, leads ? 5 : 2.5, leads ? '#ffffff' : '#0f1013');
      g.font = `700 ${R * 0.92}px 'Geist', system-ui, sans-serif`;
      g.fillStyle = ink(col);
      shrinkTo(g, initials(this.name(i)), R * 1.7);
      g.fillText(initials(this.name(i)), p.x, p.y + 1);
    }
    // Every ball keeps a name; labels shrink when it's crowded, and the leaders' go on top.
    const crowd = sim.n > 50 ? 0.66 : sim.n > 24 ? 0.8 : 1, nameF = Math.max(8.5 * this.px / s, Math.max(20, 15 / s) * crowd), nameH = nameF * 1.4;
    g.font = `600 ${nameF}px 'Geist', system-ui, sans-serif`;
    for (const i of rank.slice().reverse()) {
      const p = sim.b[i];
      if (p.y < top || p.y > bot) continue;
      const label = fit(g, this.name(i), nameF * 12), w = g.measureText(label).width + nameF * 0.8;
      const lx = Math.max(w / 2 + 4, Math.min(WORLD_W - w / 2 - 4, p.x));   // keep labels on the course
      plate(g, lx - w / 2, p.y - R - nameH - 4, w, nameH, nameF * 0.3);
      g.fillStyle = this.live && i === rank[0] ? '#ffd23f' : '#f4f4f5';
      g.fillText(label, lx, p.y - R - nameH / 2 - 3);
    }
    g.restore();

    this.board(rank, wide ? WORLD_W * s : 0, Math.min(1, sim.b[rank[0]].y / sim.course.finishY), `${sim.n} ball${sim.n === 1 ? '' : 's'} ready`);
    this.footer(FOOT.race);
  }

  empty(text) {
    const { g, canvas: c } = this;
    g.fillStyle = '#a1a1aa';
    g.font = `600 ${c.width * 0.025}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(text, c.width / 2, c.height / 2);
  }
}

// ---------- Pixel Battle ----------
class BattleView extends View {
  setEntries(pool) {
    this.pool = pool;
    this.sim = pool.length ? new BattleSim(pool.length, 'idle', 'quick') : null;
    this.slots = pool.map((_, i) => i);
    this.arenaSeed = this.sim ? `arena|${this.sim.W}` : null;
    this.arena = this.sim ? paintArena(this.sim.W, this.sim.H, makeRng(this.arenaSeed), this.season) : null;
    this.zoom = 1; this.fx = 0; this.fy = 0;
    this.live = false;
    this.scene = null;
    if (!this.playing) this.draw();
  }

  async play({ seed, winnerIdxs, length, onLeader, sound }) {
    const n = this.pool.length, count = winnerIdxs.length, pre = preRunBattle(n, seed, length, count);
    this.sim = new BattleSim(n, seed, length, count);
    this.slots = assignSlots(n, winnerIdxs, pre.winSlots, makeRng(`${seed}|slots`));
    this.arenaSeed = `arena|${seed}`;
    this.arena = paintArena(this.sim.W, this.sim.H, makeRng(this.arenaSeed), this.season);
    this.zoom = 1; this.fx = 0; this.fy = 0;
    this.live = true;
    let seen = 0, alive = n;
    onLeader?.(`${n} fighters`);
    this.scene = null;
    await this.countdown(sound);
    if (this.dead) return;
    await this.run(pre.finishAt + 1.8, (t, dt) => {
      while (this.sim.t < t && !this.sim.winners) this.sim.step();
      if (this.sim.alive !== alive) { alive = this.sim.alive; onLeader?.(this.sim.winners ? this.sim.winners.map(w => this.name(w)).join(', ') : `${alive} left standing`); }
      if ((alive <= count + 2 && alive < n) || this.sim.t > this.sim.target * 0.75) sound?.tension?.();
      const ev = this.sim.events;
      for (; seen < ev.length; seen++) if (ev[seen].type === 'ko' || ev[seen].type === 'zone') sound?.tick();
      if (seen > ev.length) seen = ev.length;
      this.draw(dt, t);
    });
    if (!this.dead) await this.celebrate(sound, pre.winSlots);
  }

  drawField(dt) { this.draw(dt); }

  seasonChanged() { if (this.sim) this.arena = paintArena(this.sim.W, this.sim.H, makeRng(this.arenaSeed), this.season); }

  sceneTitle(n) { return n > 1 ? `LAST ${n} STANDING!` : 'LAST ONE STANDING!'; }

  sceneNote(slot) { const k = this.sim.f[slot].kills; return `${k} KO${k === 1 ? '' : 's'}`; }

  sceneBack(t) {
    const { g, canvas: c } = this, cx = c.width / 2, cy = c.height * 0.5, R = Math.hypot(c.width, c.height);
    for (let i = 0; i < 14; i++) {                 // a slow sunburst behind the champion
      const a = t * 0.35 + i * Math.PI / 7;
      g.fillStyle = i % 2 ? 'rgba(255,93,115,.14)' : 'rgba(255,210,63,.13)';
      g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); g.lineTo(cx + Math.cos(a + 0.22) * R, cy + Math.sin(a + 0.22) * R); g.fill();
    }
    const px = Math.max(3, Math.min(c.width, c.height) * 0.012);
    for (let b = 0; b < 5; b++) {                  // pixel sparks bursting around the arena
      const period = 1.5 + b * 0.17, u = ((t + b * 0.43) % period) / period;
      const bx = c.width * (0.12 + ((b * 0.37) % 1) * 0.76), by = c.height * (0.2 + ((b * 0.61) % 1) * 0.5);
      g.globalAlpha = Math.max(0, 1 - u);
      g.fillStyle = ['#ffd23f', '#ff5d73', '#7dd3fc', '#4ade80', '#f4f4f5'][b];
      for (let i = 0; i < 12; i++) {
        const a = i * Math.PI / 6 + b, d = u * Math.min(c.width, c.height) * 0.2;
        g.fillRect(Math.round((bx + Math.cos(a) * d) / px) * px, Math.round((by + Math.sin(a) * d + u * u * px * 6) / px) * px, px, px);
      }
    }
    g.globalAlpha = 1;
  }

  sceneActor(slot, x, y, size, t, place) {
    const { g } = this, fr = framesFor(this.name(slot), this.season), s = size / 16, swing = Math.floor(t * 2.5) % 2 === 0;
    const hop = Math.abs(Math.sin(t * 5)) * size * 0.08, px = s;
    g.fillStyle = 'rgba(0,0,0,.4)';
    g.fillRect(x - size * 0.34, y - px, size * 0.68, px * 1.6);
    g.imageSmoothingEnabled = false;
    g.drawImage(swing ? fr.attack : fr.idle, x - size / 2, y - size - hop, size, size);
    if (place > 0 && this.sim.count > 1) return;   // the crown is for first place
    const by = y - size - hop - px * 2 + Math.sin(t * 6) * px * 0.6, cx = x - px * 0.5;
    g.fillStyle = '#ffd23f';
    g.fillRect(cx - px * 3, by, px * 7, px * 2);
    for (const d of [-3, 0, 3]) g.fillRect(cx + d * px, by - px * (d ? 1 : 2), px, px * (d ? 1 : 2));
    g.fillStyle = '#ff5d73';
    g.fillRect(cx, by + px * 0.5, px, px);
  }

  draw(dt = 1, clock) {
    const { g, canvas: c, sim } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    g.fillStyle = '#0d0e12';
    g.fillRect(0, 0, c.width, c.height);
    if (!sim) {
      g.fillStyle = '#a1a1aa';
      g.font = `600 ${c.width * 0.025}px 'Geist', system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Add names to battle', c.width / 2, c.height / 2);
      return;
    }
    const now = clock ?? sim.t;
    const base = Math.min(c.width / sim.W, c.height / sim.H);
    const living = sim.aliveList();
    // The sim ticks at 30Hz; draw between ticks so fast moves stay smooth at 60fps.
    const blend = clock == null ? 1 : Math.max(0, Math.min(1, 1 - (sim.t - clock) / BATTLE_DT));
    const drawX = p => p.px + (p.x - p.px) * blend, drawY = p => p.py + (p.y - p.py) * blend;

    // Zoom in on the last two (or the survivor), framed so the arena edge stays on screen.
    let tz = 1, tx = sim.W / 2, ty = sim.H / 2;
    if (living.length <= Math.max(2, sim.count + 1) && sim.n > living.length) {
      const xs = living.map(i => sim.f[i].x), ys = living.map(i => sim.f[i].y);
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      tz = Math.max(1, Math.min(2.4, sim.W * 0.7 / (x1 - x0 + 70), sim.H * 0.7 / (y1 - y0 + 70)));
      tx = (x0 + x1) / 2;
      ty = (y0 + y1) / 2;
    }
    const lerp = Math.min(1, 1 - Math.exp(-dt * 2.5));
    this.zoom += (tz - this.zoom) * lerp;
    this.fx = (this.fx || tx) + (tx - (this.fx || tx)) * lerp;
    this.fy = (this.fy || ty) + (ty - (this.fy || ty)) * lerp;
    const s = base * this.zoom;
    const vw = c.width / s, vh = c.height / s;
    const cx = vw >= sim.W ? sim.W / 2 : Math.max(vw / 2, Math.min(sim.W - vw / 2, this.fx));
    const cy = vh >= sim.H ? sim.H / 2 : Math.max(vh / 2, Math.min(sim.H - vh / 2, this.fy));
    g.save();
    g.translate(c.width / 2 - cx * s, c.height / 2 - cy * s);
    g.scale(s, s);
    if (this.arena) g.drawImage(this.arena, 0, 0);
    g.save(); this.drawWeather(performance.now() / 1000); g.restore();

    // The shrinking zone: everything outside the ring is dimmed and hurts.
    const r = sim.zone();
    if (r < Math.hypot(sim.W, sim.H)) {
      g.save();
      g.beginPath(); g.rect(0, 0, sim.W, sim.H); g.clip();
      g.beginPath(); g.rect(0, 0, sim.W, sim.H); g.moveTo(sim.zx + r, sim.zy); g.arc(sim.zx, sim.zy, r, 0, 6.2832, true);
      g.fillStyle = 'rgba(120,20,40,.42)'; g.fill();
      g.beginPath(); g.arc(sim.zx, sim.zy, r, 0, 6.2832);
      g.lineWidth = 2; g.strokeStyle = '#ff5d73'; g.setLineDash([6, 4]); g.stroke(); g.setLineDash([]);
      g.restore();
    }

    const order = sim.f.map((_, i) => i).sort((a, b) => sim.f[a].y - sim.f[b].y || a - b);
    for (const i of order) {           // the fallen first, so they lie under the living
      const p = sim.f[i];
      if (!p.dead) continue;
      const age = sim.t - p.deadAt;
      if (age > 5) continue;
      g.globalAlpha = Math.max(0, 1 - age / 5);
      g.drawImage(framesFor(this.name(i), this.season).dead, Math.round(p.x - 8), Math.round(p.y - 13));
      g.globalAlpha = 1;
    }
    const topKills = living.slice().sort((a, b) => sim.f[b].kills - sim.f[a].kills || a - b).slice(0, 5);
    for (const i of order) {
      const p = sim.f[i];
      if (p.dead) continue;
      const fr = framesFor(this.name(i), this.season);
      const swinging = sim.t - p.swing < 0.18, dodging = p.dodge > 0, windup = p.wind > 0;
      const img = swinging ? fr.attack : p.moving && !dodging ? (Math.floor(sim.t * (6 + Math.hypot(p.vx, p.vy) * 0.08) + i) % 2 ? fr.walk1 : fr.walk2) : fr.idle;
      const won = sim.winners?.includes(i);
      const bob = won ? Math.abs(Math.sin(now * 7)) * 5 : 0;
      const roll = dodging ? 1 - p.dodge / DODGE_TIME : 0, hop = dodging ? Math.sin(roll * Math.PI) * 5 : 0;
      const x = drawX(p), y = drawY(p);
      // shadow keeps fighters grounded when they hop or roll
      g.fillStyle = 'rgba(15,16,19,.28)';
      g.fillRect(x - 5 + hop * 0.4, y + 1, 10 - hop * 0.8, 2);
      if (dodging) {            // afterimages trail the roll
        for (let k = 2; k >= 1; k--) {
          g.globalAlpha = 0.3 / k;
          g.drawImage(img, x - p.vx * 0.035 * k - 8, y - p.vy * 0.035 * k - 14);
        }
        g.globalAlpha = 1;
      }
      g.save();
      g.translate(x, y - bob - hop);
      g.scale(p.face, 1);
      if (dodging) { g.translate(0, -6); g.rotate(roll * Math.PI * 2); g.translate(0, 6); }
      else if (windup) { g.translate(-1.5, 0); g.rotate(-0.24); }      // the tell: leaning back to swing
      else if (swinging) { g.translate(1.5, 0); g.rotate(0.16); }
      else if (p.stun > 0) g.translate(Math.sin(sim.t * 70) * 0.9, 0);
      else if (p.moving) g.rotate(Math.sin(sim.t * 13 + i) * 0.07);
      if (sim.t - p.hurt < 0.1) g.filter = 'brightness(2.2)';
      g.drawImage(img, -8, -14);
      g.restore();
      if (windup) {             // a glint on the weapon just before it comes down
        g.fillStyle = '#ffe9a0';
        g.fillRect(x - p.face * 3, y - 16 - bob, 2, 2);
      }
      if (swinging) {           // slash arc; grey when it cuts air
        g.globalAlpha = 1 - (sim.t - p.swing) / 0.18;
        g.lineWidth = 2;
        g.strokeStyle = p.whiff ? '#b8bcc6' : '#ffffff';
        g.beginPath(); g.arc(x, y - 6, 13, p.aim - 0.9, p.aim + 0.9); g.stroke();
        g.globalAlpha = 1;
      }
      if (p.guard > 0) {        // raised guard
        const a = p.face > 0 ? 0 : Math.PI;
        g.lineWidth = 1.5;
        g.strokeStyle = '#9ad8ff';
        g.beginPath(); g.arc(x, y - 6, 10, a - 0.85, a + 0.85); g.stroke();
      }
      // HP bar
      const w = 14, hp = Math.max(0, p.hp / p.max);
      const barH = Math.max(1.2, 2 / this.zoom), barY = y - 18 - bob;   // stays slim when zoomed in
      g.fillStyle = 'rgba(22,23,29,.55)'; g.fillRect(x - w / 2 - 0.5, barY - 0.5, w + 1, barH + 1);
      g.fillStyle = hp > 0.5 ? '#4ade80' : hp > 0.25 ? '#ffd23f' : '#ff5d73';
      g.fillRect(x - w / 2, barY, Math.max(hp > 0 ? 1 : 0, w * hp), barH);
    }
    g.restore();

    // Name labels, drawn in screen space so they stay readable at any scale.
    // Every fighter keeps a name; labels shrink as the arena gets crowded.
    const n = living.length, crowd = n > 50 ? 0.66 : n > 24 ? 0.8 : 1;
    const f = Math.round(Math.max(8.5 * this.px, Math.max(10.5 * this.px, Math.min(c.width, c.height * 1.6) * 0.0135) * crowd) * 2) / 2;
    g.font = `600 ${f}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    this.labelCache ??= new Map();
    const labels = living.map(i => {
      const p = sim.f[i], name = this.name(i), key = `${f}|${name}`;
      let m = this.labelCache.get(key);
      if (!m) { const text = fit(g, name, f * 9); m = { text, tw: g.measureText(text).width }; this.labelCache.set(key, m); }
      return { i, text: m.text, w: m.tw + f * 0.8, sx: c.width / 2 + (drawX(p) - cx) * s, sy: c.height / 2 + (drawY(p) - 21 - (sim.winners?.includes(i) ? Math.abs(Math.sin(now * 7)) * 5 : 0) - cy) * s };
    }).sort((a, b) => b.sy - a.sy);
    // Stack labels that would collide, lowest first, so close fighters stay readable.
    // In a big crowd they stay on their fighters instead, lowest drawn on top.
    if (n <= 30) labels.forEach((l, k) => {
      for (let m = 0; m < k; m++) {
        const o = labels[m];
        if (Math.abs(l.sx - o.sx) < (l.w + o.w) / 2 && l.sy > o.sy - f * 1.45) l.sy = o.sy - f * 1.45;
      }
    });
    for (const { i, text, w, sx, sy } of labels.slice().reverse()) {
      plate(g, sx - w / 2, sy - f * 1.45, w, f * 1.35, f * 0.3, 'rgba(15,16,19,.78)');
      g.fillStyle = sim.winners?.includes(i) ? '#ffd23f' : topKills[0] === i && sim.f[i].kills ? '#ffb4bf' : '#f4f4f5';
      g.fillText(text, sx, sy - f * 0.75);
    }
    // Damage numbers and DODGE/BLOCK/MISS rise above the labels so they're never hidden.
    const WORDS = { dodge: ['DODGE', '#7dd3fc'], block: ['BLOCK', '#c7d2fe'], miss: ['MISS', '#b8bcc6'] };
    const pop = Math.max(5, 7 / this.zoom) * s;
    g.font = `700 ${pop}px 'Geist Mono', monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    let shown = 0;
    for (let e = sim.events.length - 1; e >= 0 && shown < 12; e--) {
      const ev = sim.events[e], age = sim.t - ev.t;
      if (age > 0.55) break;
      if (ev.type === 'ko' || ev.type === 'zone') continue;
      shown++;
      const word = WORDS[ev.type], text = word ? word[0] : ev.dmg;
      const tx = c.width / 2 + (ev.x - cx) * s, ty = c.height / 2 + (ev.y - 26 - age * 22 - cy) * s;
      g.globalAlpha = 1 - age / 0.55;
      g.fillStyle = '#16171d'; g.fillText(text, tx + s * 0.7, ty + s * 0.7);
      g.fillStyle = word ? word[1] : '#ffd23f'; g.fillText(text, tx, ty);
      g.globalAlpha = 1;
    }
    this.hud(living, topKills, p => ({ x: c.width / 2 + (drawX(p) - cx) * s, y: c.height / 2 + (drawY(p) - 14 - cy) * s }), Math.min(dt, 0.1));
    this.footer(FOOT.battle);
  }

  // Deliberately slim, so it never hides the fight: one line each side of the top edge, which
  // fades away whenever a fighter is underneath it. The full story is in the match report.
  hud(living, topKills, toScreen, dt) {
    const { g, canvas: c, sim } = this, f = Math.max(11, Math.min(c.width, c.height * 1.6) * 0.0145), m = f * 0.6, h = f * 1.75;
    const label = !this.live ? `${sim.n} READY` : sim.winners ? (sim.count > 1 ? `LAST ${sim.count} STANDING` : 'LAST ONE STANDING') : living.length === sim.count + 1 && sim.n > living.length ? `FINAL ${living.length}` : `${living.length} ALIVE`;
    const big = `700 ${f}px 'Geist Mono', monospace`, small = `600 ${f * 0.82}px 'Geist', system-ui, sans-serif`, mono = `600 ${f * 0.72}px 'Geist Mono', monospace`;
    g.textBaseline = 'middle'; g.textAlign = 'left';
    g.font = big;
    const lw = g.measureText(label).width + f * 1.4;

    // Most KOs, plus the latest knockout for a moment when there's room.
    const leader = topKills.find(i => sim.f[i].kills);
    let latest = '';
    for (let e = sim.events.length - 1; e >= 0; e--) {
      const ev = sim.events[e];
      if (ev.type !== 'ko' && ev.type !== 'zone') continue;
      if (sim.t - ev.t < 2.5) latest = ev.type === 'ko' ? `${this.name(ev.a)} KO’d ${this.name(ev.b)}` : `The zone took ${this.name(ev.b)}`;
      break;
    }
    const room = c.width - lw - m * 3 - f * 1.4;
    const parts = [];
    g.font = small;
    if (leader != null) {
      const kills = String(sim.f[leader].kills);
      g.font = mono; const tag = g.measureText('MOST KOs').width;
      g.font = small; const kw = g.measureText(kills).width;
      const name = fit(g, this.name(leader), Math.min(f * 9, room - tag - kw - f * 1.4));
      parts.push({ tag, name, nw: g.measureText(name).width, kills, kw });
    }
    const used = parts[0] ? parts[0].tag + parts[0].nw + parts[0].kw + f * 1.4 : 0;
    const left = room - used - (parts[0] ? f * 1.2 : 0);
    let tail = '';
    if (latest && left > f * 8) tail = fit(g, latest, left);
    const tw = tail ? g.measureText(tail).width : 0;
    const w = used + tw + (parts[0] && tail ? f * 1.2 : 0) + (used || tail ? f * 1.4 : 0);
    const x = c.width - m - w;

    // Fade out while anyone is under either plate.
    const under = (x0, x1) => living.some(i => { const p = toScreen(sim.f[i]); return p.x > x0 && p.x < x1 && p.y > 0 && p.y < m + h + f * 2.5; });
    const lerp = Math.min(1, dt * 7);
    this.hudL = (this.hudL ?? 1) + ((under(m, m + lw) ? 0.28 : 0.9) - (this.hudL ?? 1)) * lerp;
    this.hudR = (this.hudR ?? 1) + ((under(x, x + w) ? 0.18 : 0.8) - (this.hudR ?? 1)) * lerp;

    g.globalAlpha = this.hudL;
    plate(g, m, m, lw, h, f * 0.45, 'rgba(15,16,19,.72)');
    g.font = big;
    g.fillStyle = this.live && (sim.winners || living.length === sim.count + 1) ? '#ffd23f' : '#f4f4f5';
    g.fillText(label, m + f * 0.7, m + h / 2 + f * 0.04);
    if (w > 0 && (parts[0] || tail)) {
      g.globalAlpha = this.hudR;
      plate(g, x, m, w, h, f * 0.45, 'rgba(15,16,19,.72)');
      let tx = x + f * 0.7;
      const y = m + h / 2 + f * 0.04;
      if (parts[0]) {
        const { tag, name, nw, kills, kw } = parts[0];
        g.font = mono; g.fillStyle = '#a1a1aa'; g.fillText('MOST KOs', tx, y); tx += tag + f * 0.5;
        g.font = small; g.fillStyle = '#f4f4f5'; g.fillText(name, tx, y); tx += nw + f * 0.4;
        g.fillStyle = '#ffd23f'; g.fillText(kills, tx, y); tx += kw;
      }
      if (tail) {
        if (parts[0]) tx += f * 1.2;
        g.font = small; g.fillStyle = '#d4d4d8'; g.fillText(tail, tx, y);
      }
    }
    g.globalAlpha = 1;
  }
}

// ---------- Horse Race ----------
const TRACK_TOP = 104, TRACK_BOTTOM = 284, VIEW_H = 300;

class HorseView extends View {
  setEntries(pool) {
    this.pool = pool;
    this.sim = pool.length ? new HorseSim(pool.length, 'idle', 'quick') : null;
    this.slots = pool.map((_, i) => i);
    this.cam = null;
    this.live = false;
    this.scene = null;
    if (!this.playing) this.draw();
  }

  async play({ seed, winnerIdxs, length, onLeader, sound }) {
    const n = this.pool.length, pre = preRunHorse(n, seed, length, winnerIdxs.length);
    this.sim = new HorseSim(n, seed, length);
    this.slots = assignSlots(n, winnerIdxs, pre.winSlots, makeRng(`${seed}|slots`));
    this.count = winnerIdxs.length;
    this.cam = null;
    this.live = true;
    this.scene = null;
    await this.countdown(sound);
    if (this.dead) return;
    let lead = -1, tick = 0;
    await this.run(pre.finishAt + 1.6, (t, dt) => {
      while (this.sim.t < t) this.sim.step();
      const rank = this.sim.ranking();
      if (this.sim.t - tick > 0.4 && rank[0] !== lead) { lead = rank[0]; tick = this.sim.t; onLeader?.(this.name(lead)); sound?.tick(); }
      if (this.sim.h[rank[0]].x / this.sim.finishX > 0.75) sound?.tension?.();
      this.draw(dt, rank);
    });
    if (!this.dead) await this.celebrate(sound, pre.winSlots);
  }

  drawField(dt) { this.draw(dt, this.sim.ranking()); }

  sceneTitle() { return 'WINNER’S CIRCLE!'; }

  sceneBack(t) {
    const { g, canvas: c } = this, look = this.look.horse, turf = c.height * 0.56, post = Math.max(12, c.width * 0.05);
    g.fillStyle = look.turf;
    g.fillRect(0, turf, c.width, c.height - turf);
    g.fillStyle = 'rgba(255,255,255,.06)';
    for (let x = 0; x < c.width; x += post * 3) g.fillRect(x, turf, post * 1.5, c.height - turf);
    const railH = Math.max(3, c.height * 0.012);
    g.fillStyle = look.rail;
    g.fillRect(0, turf, c.width, railH);
    for (let x = post / 2; x < c.width; x += post) g.fillRect(x, turf, railH, c.height * 0.045);
    for (let i = 0; i < 9; i++) {                  // camera flashes from the stands
      const on = ((t * 3 + i * 0.37) * 7) % 5 < 0.5;
      if (!on) continue;
      const x = (i + 0.5) / 9 * c.width, y = turf * (0.32 + ((i * 0.53) % 1) * 0.6), r = Math.min(c.width, c.height) * 0.018;
      g.fillStyle = 'rgba(255,255,255,.9)';
      g.fillRect(x - r, y - r * 0.2, r * 2, r * 0.4);
      g.fillRect(x - r * 0.2, y - r, r * 0.4, r * 2);
    }
    if (this.season !== 'none') return;            // themes bring their own weather
    const petal = Math.max(3, Math.min(c.width, c.height) * 0.012);
    for (let i = 0; i < 34; i++) {                 // falling rose petals
      const period = 2.2 + (i % 5) * 0.3, u = ((t + i * 0.27) % period) / period;
      g.fillStyle = i % 3 ? '#e11d48' : '#fb7185';
      g.fillRect((i + 0.5) / 34 * c.width + Math.sin(t * 2 + i) * petal * 3, u * c.height, petal, petal * (i % 2 ? 1 : 0.6));
    }
  }

  sceneActor(slot, x, y, size, t, place) {
    const { g } = this, frames = horseFrames(this.name(slot), this.season), w = size * 1.4, h = w * 20 / 28, px = w / 28;
    const hop = Math.abs(Math.sin(t * 9)) * px * 1.2;
    g.fillStyle = 'rgba(0,0,0,.28)';
    g.fillRect(x - w * 0.4, y - px, w * 0.8, px * 1.6);
    g.imageSmoothingEnabled = false;
    g.drawImage(frames[Math.floor(t * 9) % frames.length], x - w / 2, y - h - hop, w, h);
    // winner's rosette on the horse's shoulder
    const rx = x + px * 5, ry = y - h * 0.5 - hop, r = px * 2.6;
    g.fillStyle = place === 0 ? '#e11d48' : '#3a86ff';
    g.fillRect(rx - r * 0.7, ry, r * 0.5, r * 1.8);
    g.fillRect(rx + r * 0.2, ry, r * 0.5, r * 1.8);
    g.fillStyle = '#ffd23f';
    g.beginPath(); g.arc(rx, ry, r, 0, 6.2832); g.fill();
    g.fillStyle = '#14151a';
    g.font = `800 ${r * 1.1}px 'Geist Mono', monospace`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(String(place + 1), rx, ry + r * 0.05);
  }

  seasonChanged() { this.crowd = null; }

  // Something in the sky behind the hills, set in the same units as the track.
  skyFeature(kind, viewW, cam) {
    const { g } = this;
    if (kind === 'moon') {
      g.fillStyle = '#f2e8cf'; g.beginPath(); g.arc(viewW * 0.2, 24, 13, 0, 6.2832); g.fill();
      g.fillStyle = '#d9cfb4'; g.fillRect(viewW * 0.2 - 5, 18, 3, 3); g.fillRect(viewW * 0.2 + 3, 26, 3, 2);
    } else if (kind === 'sun') {
      g.fillStyle = '#ffe066'; g.beginPath(); g.arc(viewW * 0.2, 24, 14, 0, 6.2832); g.fill();
    } else if (kind === 'fireworks') {
      const t = performance.now() / 1000;
      for (let b = 0; b < 3; b++) {
        const period = 2 + b * 0.4, u = ((t + b * 0.7) % period) / period, bx = viewW * (0.18 + b * 0.3), by = 20 + b * 7;
        g.globalAlpha = Math.max(0, 1 - u);
        g.fillStyle = ['#ffc72c', '#fb7185', '#60a5fa'][b];
        for (let i = 0; i < 10; i++) { const a = i * 0.628; g.fillRect(bx + Math.cos(a) * u * 18, by + Math.sin(a) * u * 18, 2, 2); }
      }
      g.globalAlpha = 1;
    } else if (kind === 'pines') {
      for (let x = -((cam * 0.15) % 46) - 46; x < viewW + 46; x += 46) {
        g.fillStyle = '#1f5a3a';
        for (let k = 0; k < 3; k++) g.fillRect(x + 8 - k * 4, 26 + k * 7, 8 + k * 8, 7);
      }
    }
  }

  crowdTile() {
    if (this.crowd) return this.crowd;
    const look = this.look.horse;
    const cv = document.createElement('canvas');
    cv.width = 320; cv.height = 44;
    const g = cv.getContext('2d'), rng = makeRng('crowd');
    g.fillStyle = look.stand; g.fillRect(0, 0, 320, 44);
    g.fillStyle = look.roof[0]; g.fillRect(0, 0, 320, 5);
    g.fillStyle = look.roof[1];
    for (let x = 0; x < 320; x += 16) g.fillRect(x, 0, 8, 5);
    const shirts = look.shirts, skins = ['#ffd9b3', '#d9a06b', '#8a5a34'];
    for (let y = 9; y < 42; y += 7) for (let x = 2 + (y % 2) * 3; x < 318; x += 5) {
      g.fillStyle = shirts[Math.floor(rng() * shirts.length)]; g.fillRect(x, y + 2, 3, 3);
      g.fillStyle = skins[Math.floor(rng() * skins.length)]; g.fillRect(x + 1, y, 2, 2);
    }
    return (this.crowd = cv);
  }

  draw(dt = 1, rank) {
    const { g, canvas: c, sim } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    const look = this.look.horse;
    g.fillStyle = look.sky;
    g.fillRect(0, 0, c.width, c.height);
    if (!sim) {
      g.fillStyle = '#16171d';
      g.font = `600 ${c.width * 0.025}px 'Geist', system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('Add names to race', c.width / 2, c.height / 2);
      return;
    }
    rank ??= sim.ranking();
    const s = Math.min(c.height / VIEW_H, c.width / 340), viewW = c.width / s, oy = Math.round((c.height - VIEW_H * s) * 0.55);
    g.fillStyle = look.turf;
    g.fillRect(0, oy + 96 * s, c.width, c.height);
    // The camera runs with the leader, then waits at the post for the next finishers.
    const lead = sim.h[rank[0]].x;
    const want = Math.min(lead - viewW * 0.66, sim.finishX - viewW * 0.48);
    this.cam = this.cam == null ? want : this.cam + (want - this.cam) * Math.min(1, 1 - Math.exp(-dt * 5));
    const cam = this.cam;

    g.save();
    g.translate(0, oy);
    g.scale(s, s);
    // Far hills drift slowly; the stands and the rail move faster, so speed reads clearly.
    this.skyFeature(look.feature, viewW, cam);
    g.fillStyle = look.hill;
    for (let x = -4; x < viewW + 8; x += 4) { const wx = x + cam * 0.15; g.fillRect(x, 44 + Math.sin(wx * 0.021) * 8 + Math.sin(wx * 0.007) * 10, 4, 50); }
    const tile = this.crowdTile(), off = ((cam * 0.55) % 320 + 320) % 320;
    for (let x = -off; x < viewW; x += 320) g.drawImage(tile, Math.round(x), 52);
    g.fillStyle = look.turf;
    g.fillRect(0, 96, viewW, VIEW_H - 96);
    // mown stripes on the turf
    const stripe = 90, first = Math.floor(cam / stripe) * stripe;
    for (let wx = first - stripe; wx < cam + viewW + stripe; wx += stripe) {
      g.fillStyle = Math.round(wx / stripe) % 2 ? look.stripes[0] : look.stripes[1];
      g.fillRect(wx - cam, TRACK_TOP, stripe, TRACK_BOTTOM - TRACK_TOP);
    }
    // white rails with posts
    for (const y of [TRACK_TOP - 8, TRACK_BOTTOM + 2]) {
      g.fillStyle = look.rail; g.fillRect(0, y, viewW, 2);
      for (let wx = Math.floor(cam / 36) * 36; wx < cam + viewW + 36; wx += 36) g.fillRect(wx - cam, y, 2, 8);
    }
    // starting stalls
    if (cam < 40) {
      g.fillStyle = look.stall; g.fillRect(-cam + 2, TRACK_TOP - 14, 4, TRACK_BOTTOM - TRACK_TOP + 18);
      g.fillStyle = '#f4f1e8'; g.fillRect(-cam + 3, TRACK_TOP - 14, 2, TRACK_BOTTOM - TRACK_TOP + 18);
    }
    // finish: checkered line and post
    const fx = sim.finishX - cam;
    if (fx > -30 && fx < viewW + 30) {
      for (let y = TRACK_TOP; y < TRACK_BOTTOM; y += 6) for (let i = 0; i < 2; i++) { g.fillStyle = (Math.floor(y / 6) + i) % 2 ? '#16171d' : '#f4f1e8'; g.fillRect(fx + i * 6, y, 6, 6); }
      g.fillStyle = '#16171d'; g.fillRect(fx + 4, TRACK_TOP - 44, 4, 44);
      g.fillStyle = '#ffd23f'; g.fillRect(fx - 20, TRACK_TOP - 58, 52, 16);
      g.fillStyle = '#16171d'; g.font = `700 10px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText('FINISH', fx + 6, TRACK_TOP - 49.5);
    }

    g.save(); this.drawWeather(performance.now() / 1000); g.restore();
    const n = sim.n, gap = n > 1 ? Math.min(32, (TRACK_BOTTOM - TRACK_TOP - 34) / (n - 1)) : 0, mid = (TRACK_TOP + TRACK_BOTTOM + 16) / 2;
    const laneY = lane => mid + (lane - (n - 1) / 2) * gap;
    const order = sim.h.map((_, i) => i).sort((a, b) => sim.h[a].lane - sim.h[b].lane);
    const visible = [];
    for (const i of order) {
      const p = sim.h[i], x = p.x - cam, y = laneY(p.lane);
      if (x < -40 || x > viewW + 40) continue;
      visible.push(i);
      const frames = horseFrames(this.name(i), this.season), fr = Math.floor(p.phase) % 4, moving = p.v > 1;
      const img = frames[moving ? fr : 0], hop = moving && fr === 3 ? 1 : 0;
      g.fillStyle = 'rgba(15,16,19,.22)'; g.fillRect(Math.round(x - 21), Math.round(y - 2), 26, 3);
      if (moving && p.v > 30) { g.fillStyle = look.dust; g.fillRect(Math.round(x - 30 - fr * 2), Math.round(y - 4 - fr), 3, 2); }
      g.drawImage(img, Math.round(x - 24), Math.round(y - 20 - hop));
    }
    g.restore();

    // Every horse keeps a name, trailing behind it.
    const crowded = n > 40 ? 0.66 : n > 20 ? 0.8 : 1;
    const f = Math.round(Math.max(8.5 * this.px, Math.max(10.5 * this.px, Math.min(c.width, c.height * 1.6) * 0.0135) * crowded) * 2) / 2;
    g.font = `600 ${f}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    const places = new Map(sim.order.slice(0, this.count ?? 1).map((slot, k) => [slot, k + 1]));
    // Back of the field first, so the leaders' names stay on top in a crowd.
    const seen = new Set(visible);
    for (const i of rank.slice().reverse()) {
      if (!seen.has(i)) continue;
      const p = sim.h[i], place = places.get(i), text = (place ? `${ordinal(place)} · ` : '') + fit(g, this.name(i), f * 9);
      const w = g.measureText(text).width + f * 0.8, sx = (p.x - cam - 25) * s - w / 2, sy = oy + (laneY(p.lane) - 8) * s;
      plate(g, sx - w / 2, sy - f * 0.68, w, f * 1.36, f * 0.3, 'rgba(15,16,19,.8)');
      g.fillStyle = place ? '#ffd23f' : this.live && i === rank[0] ? '#ffe9a0' : '#f4f4f5';
      g.fillText(text, sx, sy);
    }
    this.board(rank, 0, Math.min(1, lead / sim.finishX), `${n} ${look.noun}${n === 1 || look.noun === 'reindeer' ? '' : 's'} ready`);
    this.footer(FOOT.race);
  }
}

// ---------- Slot Machine ----------
// No simulation: the reels are pure animation from the draw's seed, so the app and the overlay
// spin identically, and the name reel always stops on the drawn winner.
const SLOT_SECS = { quick: 4.2, normal: 6, epic: 8.5 };
const SYMBOLS = ['seven', 'cherry', 'bell', 'star', 'bar', 'gem'];

function drawSymbol(g, kind, x, y, s) {
  g.save();
  g.translate(x, y);
  if (kind === 'seven') {
    g.font = `900 ${s * 0.95}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = s * 0.1; g.strokeStyle = '#0f1013'; g.strokeText('7', 0, s * 0.04);
    g.fillStyle = '#e63946'; g.fillText('7', 0, s * 0.04);
  } else if (kind === 'cherry') {
    g.strokeStyle = '#2f9e44'; g.lineWidth = s * 0.07;
    g.beginPath(); g.moveTo(-s * 0.18, s * 0.05); g.quadraticCurveTo(-s * 0.05, -s * 0.35, s * 0.15, -s * 0.38); g.moveTo(s * 0.18, s * 0.1); g.quadraticCurveTo(s * 0.2, -s * 0.2, s * 0.15, -s * 0.38); g.stroke();
    g.fillStyle = '#d7263d';
    for (const [cx, cy] of [[-s * 0.2, s * 0.15], [s * 0.18, s * 0.2]]) { g.beginPath(); g.arc(cx, cy, s * 0.19, 0, 6.2832); g.fill(); }
  } else if (kind === 'bell') {
    g.fillStyle = '#ffd23f'; g.strokeStyle = '#b98900'; g.lineWidth = s * 0.05;
    g.beginPath(); g.moveTo(-s * 0.32, s * 0.22); g.quadraticCurveTo(-s * 0.3, -s * 0.38, 0, -s * 0.38); g.quadraticCurveTo(s * 0.3, -s * 0.38, s * 0.32, s * 0.22); g.closePath(); g.fill(); g.stroke();
    g.beginPath(); g.arc(0, s * 0.28, s * 0.08, 0, 6.2832); g.fill();
  } else if (kind === 'star') {
    g.fillStyle = '#ffd23f'; g.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? s * 0.18 : s * 0.4; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
    g.closePath(); g.fill();
  } else if (kind === 'bar') {
    g.fillStyle = '#0f1013'; g.fillRect(-s * 0.36, -s * 0.16, s * 0.72, s * 0.32);
    g.font = `800 ${s * 0.24}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f4f1e8'; g.fillText('BAR', 0, s * 0.01);
  } else {
    g.fillStyle = '#3a86ff'; g.beginPath(); g.moveTo(0, -s * 0.36); g.lineTo(s * 0.3, -s * 0.08); g.lineTo(0, s * 0.36); g.lineTo(-s * 0.3, -s * 0.08); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,255,255,.45)'; g.beginPath(); g.moveTo(0, -s * 0.36); g.lineTo(s * 0.12, -s * 0.08); g.lineTo(-s * 0.12, -s * 0.08); g.closePath(); g.fill();
  }
  g.restore();
}

class SlotView extends View {
  setEntries(pool) {
    this.pool = pool;
    this.slots = pool.map((_, i) => i);
    this.strip = this.makeStrip(makeRng('slot-idle'));
    this.pos = 0; this.side = [0, 0]; this.lever = 0;
    this.won = []; this.live = false; this.scene = null;
    if (!this.playing) this.draw();
  }

  // The reel order: every name once in a seeded order, repeated so short lists still fill a reel.
  makeStrip(rng) {
    const ids = this.pool.map((_, i) => i);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    let strip = ids.slice();
    while (strip.length && strip.length < 9) strip = strip.concat(ids);
    return strip;
  }

  async play({ seed, winnerIdxs, length, onLeader, sound }) {
    this.strip = this.makeStrip(makeRng(`${seed}|strip`));
    this.won = []; this.live = true; this.scene = null;
    const count = winnerIdxs.length, base = SLOT_SECS[length] ?? SLOT_SECS.normal;
    const per = count === 1 ? base : Math.max(1.6, Math.min(base * 0.7, 30 / count));
    const L = this.strip.length;
    sound?.startMusic?.(this.mode);
    onLeader?.('Pull!');
    for (let j = 0; j < count && !this.dead; j++) {
      const rng = makeRng(`${seed}|pull${j}`), target = this.strip.indexOf(winnerIdxs[j]);
      const from = this.pos, loops = (count === 1 ? 3 : 1) + Math.floor(rng() * 2);
      const dist = loops * L + ((target - (from % L)) % L + L) % L, nearMiss = rng() < 0.65 ? 0.55 + rng() * 0.3 : 0;
      const sides = [[this.side[0], 2 + Math.floor(rng() * 3)], [this.side[1], 3 + Math.floor(rng() * 3)]];
      let lastName = Math.floor(from);
      if (j === count - 1 && count === 1) sound?.tension?.();
      await this.run(per + 0.35, (t) => {
        const u = Math.min(1, t / per);
        this.lever = Math.max(0, 1 - Math.abs(t - 0.18) / 0.18);
        // Name reel: fast, then a long ease out; with a near miss it crawls just past and settles back.
        let e = 1 - (1 - u) ** 4;
        if (nearMiss) { const back = Math.max(0, (u - 0.86) / 0.14); e = Math.min(1, 1 - (1 - Math.min(1, u / 0.86)) ** 4) * (1 + nearMiss / dist) - (nearMiss / dist) * (back * back * (3 - 2 * back)); }
        this.pos = from + dist * e;
        sides.forEach(([s0, turns], k) => {
          const stop = per * (0.5 + 0.18 * k), w = Math.min(1, t / stop), land = ((0 - (s0 % SYMBOLS.length)) % SYMBOLS.length + SYMBOLS.length) % SYMBOLS.length;
          this.side[k] = s0 + (turns * SYMBOLS.length + land) * (1 - (1 - w) ** 3);
        });
        const cur = Math.floor(this.pos + 0.5);
        if (cur !== lastName) { lastName = cur; sound?.tick(); }
        this.draw();
      });
      this.pos = from + dist; this.side = this.side.map(Math.round);
      this.won.push(winnerIdxs[j]);
      onLeader?.(this.name(winnerIdxs[j]));
    }
    if (!this.dead) await this.celebrate(sound, winnerIdxs);
  }

  drawField() { this.draw(); }
  sceneTitle(n) { return n > 1 ? `${n} JACKPOTS!` : 'JACKPOT!'; }

  sceneBack(t) {
    const { g, canvas: c } = this, r = Math.max(6, Math.min(c.width, c.height) * 0.022);
    for (let i = 0; i < 30; i++) {
      const period = 1.4 + (i % 5) * 0.2, u = ((t + i * 0.23) % period) / period, x = (i + 0.5) / 30 * c.width + Math.sin(t * 2 + i) * r;
      g.fillStyle = '#ffd23f'; g.beginPath(); g.ellipse(x, u * c.height, r * Math.abs(Math.cos(t * 4 + i)) + 1, r, 0, 0, 6.2832); g.fill();
    }
  }

  sceneActor(slot, x, y, size, t) {
    const { g } = this, r = size * 0.42, spin = Math.abs(Math.cos(t * 3));
    g.save(); g.translate(x, y - r - Math.abs(Math.sin(t * 5)) * size * 0.1);
    g.scale(0.35 + 0.65 * spin, 1);
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(0, 0, r, 0, 6.2832); g.fill();
    g.lineWidth = r * 0.12; g.strokeStyle = '#b98900'; g.stroke();
    g.font = `800 ${r * 0.7}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    shrinkTo(g, initials(this.name(slot)), r * 1.6);
    g.fillStyle = '#7a5a00'; g.fillText(initials(this.name(slot)), 0, r * 0.04);
    g.restore();
  }

  draw() {
    const { g, canvas: c } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = '#0d0e12'; g.fillRect(0, 0, c.width, c.height);
    if (!this.pool.length) return this.empty('Add names to spin');
    const t = performance.now() / 1000, seasonal = this.season !== 'none';
    const body = seasonal ? this.look.colors[0] : '#d7263d', trim = seasonal ? this.look.accent : '#ffd23f';
    const glow = g.createRadialGradient(c.width / 2, c.height * 0.45, 0, c.width / 2, c.height * 0.45, Math.max(c.width, c.height) * 0.7);
    glow.addColorStop(0, '#24202b'); glow.addColorStop(1, '#0d0e12');
    g.fillStyle = glow; g.fillRect(0, 0, c.width, c.height);
    this.drawWeather(t);

    // Cabinet
    const W = Math.min(c.width * 0.8, c.height * 1.25), H = Math.min(c.height * 0.84, W * 0.78);
    const x0 = (c.width - W) / 2 - W * 0.03, y0 = (c.height - H) / 2 - c.height * 0.02, R = W * 0.04;
    plate(g, x0, y0, W, H, R, body);
    plate(g, x0 + W * 0.02, y0 + W * 0.02, W * 0.96, H - W * 0.04, R * 0.8, 'rgba(0,0,0,.18)');
    // Marquee with chasing bulbs
    const mh = H * 0.2;
    plate(g, x0 + W * 0.06, y0 + H * 0.05, W * 0.88, mh, R * 0.6, '#0f1013');
    const bulbs = 18, br = Math.max(2, W * 0.009);
    for (let i = 0; i < bulbs; i++) {
      const on = (Math.floor(t * 6) + i) % 3 === 0 || (this.won.length && !this.playing);
      g.fillStyle = on ? trim : 'rgba(255,255,255,.18)';
      const bx = x0 + W * 0.08 + (i + 0.5) / bulbs * W * 0.84;
      for (const by of [y0 + H * 0.05 + br * 2.2, y0 + H * 0.05 + mh - br * 2.2]) { g.beginPath(); g.arc(bx, by, br, 0, 6.2832); g.fill(); }
    }
    let mf = mh * 0.42;
    g.font = `900 ${mf}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = mf * 0.12; g.strokeStyle = '#0f1013';
    g.fillStyle = trim; g.fillText('JACKPOT', x0 + W / 2, y0 + H * 0.05 + mh / 2 + mf * 0.04);

    // Reel window: symbol reel, name reel, symbol reel
    const wy = y0 + H * 0.31, wh = H * 0.46, wx = x0 + W * 0.06, ww = W * 0.88;
    plate(g, wx - W * 0.012, wy - W * 0.012, ww + W * 0.024, wh + W * 0.024, R * 0.5, trim);
    const sideW = ww * 0.19, gap = ww * 0.015, nameW = ww - sideW * 2 - gap * 2, rowH = wh / 3;
    const reels = [[wx, sideW, 'side', 0], [wx + sideW + gap, nameW, 'name'], [wx + sideW * 2 + gap * 2 + nameW - sideW, sideW, 'side', 1]];
    reels[2][0] = wx + ww - sideW;
    for (const [rx, rw, kind, k] of reels) {
      plate(g, rx, wy, rw, wh, R * 0.3, '#f8f6ef');
      g.save(); g.beginPath(); g.rect(rx, wy, rw, wh); g.clip();
      const p = kind === 'name' ? this.pos : this.side[k], base = Math.floor(p), frac = p - base;
      for (let row = -2; row <= 2; row++) {
        const cy = wy + wh / 2 + (row - frac) * rowH;
        if (kind === 'name') {
          const L = this.strip.length, slot = this.strip[(((base + row) % L) + L) % L];
          const nf = Math.min(rowH * 0.34, nameW * 0.075);
          g.font = `700 ${nf}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.fillStyle = this.won.includes(slot) && this.playing ? '#a1a1aa' : '#0f1013';
          g.fillText(fit(g, this.name(slot), nameW * 0.9), rx + rw / 2, cy);
        } else {
          const n = SYMBOLS.length, sym = SYMBOLS[(((base + row) % n) + n) % n];
          drawSymbol(g, sym, rx + rw / 2, cy, Math.min(rowH * 0.8, rw * 0.8));
        }
      }
      // shading so it reads as a drum
      const sh = g.createLinearGradient(0, wy, 0, wy + wh);
      sh.addColorStop(0, 'rgba(0,0,0,.45)'); sh.addColorStop(0.3, 'rgba(0,0,0,0)'); sh.addColorStop(0.7, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,.45)');
      g.fillStyle = sh; g.fillRect(rx, wy, rw, wh);
      g.restore();
    }
    // Pay line
    g.fillStyle = trim;
    g.fillRect(wx - W * 0.03, wy + wh / 2 - 1.5 * this.px, W * 0.018, 3 * this.px);
    g.fillRect(wx + ww + W * 0.012, wy + wh / 2 - 1.5 * this.px, W * 0.018, 3 * this.px);
    g.strokeStyle = 'rgba(230,57,70,.85)'; g.lineWidth = 2.5 * this.px;
    g.strokeRect(wx, wy + wh / 2 - rowH / 2, ww, rowH);

    // Lever
    const lx = x0 + W + W * 0.035, ly = y0 + H * 0.42, pull = this.lever;
    g.fillStyle = '#5b6170'; g.fillRect(lx - W * 0.012, ly - H * 0.04, W * 0.03, H * 0.12);
    g.strokeStyle = '#c9ccd1'; g.lineWidth = W * 0.014; g.lineCap = 'round';
    const tipY = ly - H * 0.3 + pull * H * 0.42;
    g.beginPath(); g.moveTo(lx + W * 0.003, ly); g.lineTo(lx + W * 0.003, tipY); g.stroke();
    g.fillStyle = '#e63946'; g.beginPath(); g.arc(lx + W * 0.003, tipY, W * 0.032, 0, 6.2832); g.fill();

    // Tray: winners so far, or a prompt
    const ty = y0 + H * 0.83, tf = Math.max(11 * this.px, H * 0.045);
    plate(g, x0 + W * 0.06, ty, W * 0.88, H * 0.12, R * 0.4, '#0f1013');
    g.font = `600 ${tf}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = '#f4f4f5';
    const tray = this.won.length ? (this.won.length > 1 ? `Winners: ${this.won.map(s => this.name(s)).join(', ')}` : `Winner: ${this.name(this.won[0])}`)
      : this.live ? 'Good luck!' : `${this.pool.length} ${this.pool.every(e => isNumber(e.name)) ? 'ticket' : 'name'}${this.pool.length === 1 ? '' : 's'} on the reel`;
    g.fillText(fit(g, tray, W * 0.84), x0 + W / 2, ty + H * 0.06);
    this.footer(FOOT.slot);
  }

  empty(text) {
    const { g, canvas: c } = this;
    g.fillStyle = '#a1a1aa'; g.font = `600 ${c.width * 0.025}px 'Geist', system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, c.width / 2, c.height / 2);
  }
}

// ---------- Elimination Bracket ----------
const roundName = (size, r, rounds) => {
  const left = size >> r;
  return r === rounds - 1 ? 'FINAL' : left === 4 ? 'SEMI-FINALS' : left === 8 ? 'QUARTER-FINALS' : `ROUND OF ${left}`;
};

class BracketView extends View {
  setEntries(pool) {
    this.pool = pool;
    this.sim = pool.length >= 2 ? new BracketSim(Math.min(pool.length, BRACKET_MAX), 'idle', 'quick', 1) : null;
    this.slots = pool.map((_, i) => i);
    this.t = 0; this.live = false; this.scene = null;
    if (!this.playing) this.draw();
  }

  async play({ seed, winnerIdxs, length, onLeader, sound }) {
    const n = this.pool.length, count = winnerIdxs.length, pre = preRunBracket(n, seed, length, count);
    this.sim = new BracketSim(n, seed, length, count);
    this.slots = assignSlots(n, winnerIdxs, pre.winSlots, makeRng(`${seed}|slots`));
    this.t = 0; this.live = true; this.scene = null;
    onLeader?.(`${n} in the bracket`);
    await this.countdown(sound);
    if (this.dead) return;
    let lastStep = -1, hits = 0;
    await this.run(pre.finishAt + 1.4, (t, dt) => {
      this.t = t;
      const i = this.stepIndex(t), step = this.sim.steps[i];
      if (i !== lastStep) {
        lastStep = i; hits = 0;
        if (step.kind === 'duel') onLeader?.(`${this.duelTitle(step.match)}: ${this.name(step.match.a)} vs ${this.name(step.match.b)}`);
        else onLeader?.(roundName(this.sim.size, step.round, this.sim.roundCount).toLowerCase().replace(/^./, ch => ch.toUpperCase()));
        if (step.kind === 'duel' && !step.match.third && step.match.round === this.sim.roundCount - 1) sound?.tension?.();
      }
      if (step.kind === 'duel') {
        const done = this.scriptAt(step, t).done;
        for (; hits < done; hits++) sound?.tick();
        if (t >= step.end - 0.05 && hits >= step.match.script.length) onLeader?.(`${this.name(step.match.winner)} wins the ${this.duelTitle(step.match).toLowerCase()}`);
      }
      this.draw(dt);
    });
    if (!this.dead) await this.celebrate(sound, pre.winSlots);
  }

  stepIndex(t) {
    const s = this.sim.steps;
    for (let i = 0; i < s.length; i++) if (t < s[i].end) return i;
    return s.length - 1;
  }

  duelTitle(m) {
    if (m.third) return 'Third-place match';
    return m.round === this.sim.roundCount - 1 ? 'Final' : m.round === this.sim.roundCount - 2 ? 'Semi-final' : 'Match';
  }

  // How far through a duel's script we are: moves happen between 15% and 85% of the slot.
  scriptAt(step, t) {
    const s = step.match.script, u = (t - step.start) / (step.end - step.start), a = 0.15, b = 0.85;
    const per = (b - a) / Math.max(1, s.length), k = Math.floor((u - a) / per);
    return { done: Math.max(0, Math.min(s.length, k + 1)), cur: k >= 0 && k < s.length ? k : -1, phase: ((u - a) / per) - k, u };
  }

  drawField() { this.draw(); }
  sceneTitle(n) { return n > 1 ? `TOP ${n}!` : 'CHAMPION!'; }
  sceneNote(slot) { return ['Champion', 'Runner-up', 'Third place', 'Fourth place'][this.sim.winSlots.indexOf(slot)] ?? ''; }
  sceneBack(t) { BattleView.prototype.sceneBack.call(this, t); }
  sceneActor(slot, x, y, size, t, place) { BattleView.prototype.sceneActor.call(this, slot, x, y, size, t, place); }

  draw() {
    const { g, canvas: c, sim } = this;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.imageSmoothingEnabled = false;
    const ground = this.look.arena.ground;
    g.fillStyle = '#0d0e12'; g.fillRect(0, 0, c.width, c.height);
    if (!sim) {
      g.fillStyle = '#a1a1aa'; g.font = `600 ${c.width * 0.025}px 'Geist', system-ui, sans-serif`;
      g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('Add at least 2 names for a bracket', c.width / 2, c.height / 2);
      return;
    }
    const step = this.live ? sim.steps[this.stepIndex(this.t)] : { kind: 'round', round: 0, start: 0, end: 1, idle: true };
    if (step.kind === 'duel') this.drawDuel(step, ground); else this.drawRound(step, ground);
    if (this.live && this.t >= sim.finishAt) {
      // Hold on the final result until the winner's scene takes over.
    }
    this.footer(FOOT.bracket);
  }

  header(text, sub) {
    const { g, canvas: c } = this, f = Math.max(16 * this.px, Math.min(c.width, c.height * 1.6) * 0.03);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `800 ${f}px 'Geist', system-ui, sans-serif`;
    g.lineJoin = 'round'; g.lineWidth = f * 0.16; g.strokeStyle = '#0d0e12';
    g.strokeText(text, c.width / 2, f * 1.1);
    g.fillStyle = this.stageColor; g.fillText(text, c.width / 2, f * 1.1);
    if (sub) { g.font = `600 ${f * 0.48}px 'Geist Mono', monospace`; g.fillStyle = '#d4d4d8'; g.fillText(sub, c.width / 2, f * 2.05); }
    return f * 2.6;
  }

  drawRound(step, ground) {
    const { g, canvas: c, sim } = this, r = step.round, matches = sim.rounds[r];
    const t = performance.now() / 1000;
    g.fillStyle = ground[1]; g.fillRect(0, 0, c.width, c.height);
    for (let y = 0; y < c.height; y += 24 * this.px) { g.fillStyle = ground[0]; g.fillRect(0, y, c.width, 12 * this.px); }
    g.fillStyle = 'rgba(13,14,18,.55)'; g.fillRect(0, 0, c.width, c.height);
    this.drawWeather(t);
    const top = this.header(step.idle ? `${sim.n} READY` : roundName(sim.size, r, sim.roundCount), step.idle ? `Bracket of ${sim.size}${sim.size > sim.n ? ` · ${sim.size - sim.n} bye${sim.size - sim.n === 1 ? '' : 's'}` : ''}` : `Round ${r + 1} of ${sim.roundCount}`);
    const n = matches.length, aspect = c.width / Math.max(1, c.height - top - 40 * this.px);
    const cols = Math.max(1, Math.min(n, Math.round(Math.sqrt(n * aspect * 0.55)))), rows = Math.ceil(n / cols);
    const pad = 8 * this.px, gw = (c.width - pad * 2) / cols, gh = (c.height - top - 34 * this.px) / rows;
    const u = step.idle ? 0 : (this.t - step.start) / (step.end - step.start), decided = u > 0.72;
    const f = Math.max(9 * this.px, Math.min(gh * 0.17, gw * 0.085));
    matches.forEach((m, i) => {
      const x = pad + (i % cols) * gw, y = top + Math.floor(i / cols) * gh, w = gw - pad, h = gh - pad;
      plate(g, x, y, w, h, Math.min(w, h) * 0.08, 'rgba(15,16,19,.82)');
      const sprite = Math.min(h * 0.42, w * 0.16);
      [[m.a, 0], [m.b, 1]].forEach(([slot, k]) => {
        const ry = y + h * (k ? 0.72 : 0.28);
        if (slot < 0) { g.font = `500 ${f * 0.9}px 'Geist', system-ui, sans-serif`; g.textAlign = 'left'; g.fillStyle = '#71717a'; g.fillText('bye', x + w * 0.08 + sprite * 1.2, ry); return; }
        const lost = decided && !m.bye && m.loser === slot, wonIt = decided && m.winner === slot;
        const fr = framesFor(this.name(slot), this.season), swing = !decided && !step.idle && Math.floor(t * 4 + i + k) % 3 === 0;
        g.globalAlpha = lost ? 0.35 : 1;
        g.drawImage(lost ? fr.dead : swing ? fr.attack : fr.idle, x + w * 0.05, ry - sprite * 0.6, sprite, sprite);
        g.font = `${wonIt ? 700 : 600} ${f}px 'Geist', system-ui, sans-serif`; g.textAlign = 'left'; g.textBaseline = 'middle';
        g.fillStyle = wonIt ? '#ffd23f' : '#f4f4f5';
        const label = fit(g, this.name(slot), w - sprite * 1.4 - w * 0.12);
        g.fillText(label, x + w * 0.08 + sprite * 1.2, ry);
        if (lost) { const lw = g.measureText(label).width; g.fillStyle = '#ff5d73'; g.fillRect(x + w * 0.08 + sprite * 1.2, ry, lw, Math.max(1, this.px)); }
        g.globalAlpha = 1;
      });
      g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x + w * 0.05, y + h / 2, w * 0.9, Math.max(1, this.px));
    });
  }

  drawDuel(step, ground) {
    const { g, canvas: c } = this, m = step.match, t = performance.now() / 1000;
    g.fillStyle = ground[0]; g.fillRect(0, 0, c.width, c.height);
    const floorY = c.height * 0.72;
    g.fillStyle = ground[1]; g.fillRect(0, floorY, c.width, c.height - floorY);
    g.fillStyle = 'rgba(13,14,18,.35)'; g.fillRect(0, 0, c.width, floorY);
    const spot = g.createRadialGradient(c.width / 2, floorY, 0, c.width / 2, floorY, c.width * 0.45);
    spot.addColorStop(0, 'rgba(255,255,255,.16)'); spot.addColorStop(1, 'rgba(0,0,0,.35)');
    g.fillStyle = spot; g.fillRect(0, 0, c.width, c.height);
    this.drawWeather(t);
    const top = this.header(this.duelTitle(m).toUpperCase(), m.third ? 'For third and fourth place' : `Round ${m.round + 1} of ${this.sim.roundCount}`);
    const s = this.scriptAt(step, this.t), size = Math.min(c.height * 0.38, c.width * 0.22);
    const hp = { w: 3, l: 3 };
    for (let i = 0; i < s.done; i++) { const e = m.script[i]; if (e.move === 'hit') { if (e.by === 'w') hp.l--; else hp.w--; } }
    const over = s.done >= m.script.length && s.u > 0.88;
    const sides = [[m.a, -1], [m.b, 1]];
    for (const [slot, dir] of sides) {
      const isW = slot === m.winner, who = isW ? 'w' : 'l';
      const ev = s.cur >= 0 ? m.script[s.cur] : null, ph = Math.max(0, Math.min(1, s.phase));
      let dx = 0, dy = 0, img = 'idle', flash = false, rot = 0;
      if (ev && ev.by === who) { dx = -dir * Math.sin(ph * Math.PI) * c.width * 0.09; img = ph > 0.35 && ph < 0.7 ? 'attack' : 'idle'; }
      if (ev && ev.by !== who) {
        if (ev.move === 'hit' && ph > 0.45 && ph < 0.75) { flash = true; dx = dir * c.width * 0.02; }
        if (ev.move === 'dodge' && ph > 0.3 && ph < 0.8) { dx = dir * c.width * 0.05; dy = -Math.sin((ph - 0.3) / 0.5 * Math.PI) * size * 0.25; rot = dir * Math.sin((ph - 0.3) / 0.5 * Math.PI) * 0.3; }
      }
      if (over && !isW) img = 'dead';
      const bob = over && isW ? Math.abs(Math.sin(t * 7)) * size * 0.08 : 0;
      const x = c.width / 2 + dir * c.width * 0.18 + dx, y = floorY - dy - bob;
      g.save(); g.translate(x, y); g.scale(-dir, 1); g.rotate(rot);
      if (flash) g.filter = 'brightness(2.4)';
      const fr = framesFor(this.name(slot), this.season);
      g.drawImage(fr[img], -size / 2, -size, size, size);
      g.restore();
      if (ev && ev.by !== who && (ev.move === 'block' || ev.move === 'dodge') && ph > 0.4 && ph < 0.95) {
        const f = size * 0.16; g.font = `800 ${f}px 'Geist Mono', monospace`; g.textAlign = 'center';
        g.fillStyle = ev.move === 'block' ? '#c7d2fe' : '#7dd3fc'; g.fillText(ev.move.toUpperCase(), x, y - size * 1.1);
      }
      // name plate and hearts
      const f = Math.max(12 * this.px, size * 0.14), lives = Math.max(0, isW ? hp.w : hp.l);
      g.font = `700 ${f}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
      const label = fit(g, this.name(slot), c.width * 0.36), w = g.measureText(label).width + f;
      const ny = floorY + f * 1.4;
      plate(g, x - w / 2, ny - f * 0.75, w, f * 1.5, f * 0.3, over && isW ? '#ffd23f' : 'rgba(15,16,19,.85)');
      g.fillStyle = over && isW ? '#14151a' : '#f4f4f5'; g.fillText(label, x, ny);
      for (let k = 0; k < 3; k++) { g.fillStyle = k < lives ? '#ff5d73' : 'rgba(255,255,255,.2)'; g.fillRect(x + (k - 1) * f * 0.9 - f * 0.3, ny + f * 1.05, f * 0.6, f * 0.5); }
    }
    g.font = `900 ${size * 0.3}px 'Geist', system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillStyle = 'rgba(255,255,255,.85)'; if (!over) g.fillText('VS', c.width / 2, floorY - size * 0.5);
  }
}

const VIEWS = { race: RaceView, horse: HorseView, battle: BattleView, slot: SlotView, bracket: BracketView };
export const GAME_MODES = Object.keys(VIEWS);

export function createGame(mode, canvas, theme) {
  const key = VIEWS[mode] ? mode : 'race';
  const view = new VIEWS[key](canvas, theme);
  view.mode = key;
  return view;
}
