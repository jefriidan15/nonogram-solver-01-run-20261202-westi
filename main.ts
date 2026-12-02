// Nonogram solver v3: kit's algorithm (probe every cell + DFS) on a fast DP line solver.
// Deterministic: budget counted in line solves, never the wall clock.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const UNKNOWN = 0, FILLED = 1, EMPTY = 2;
const MAXL = 80, MAXK = 40;

const eb = new Int32Array(MAXL + 1);
const fb = new Int32Array(MAXL + 1);
const fwd = new Uint8Array((MAXK + 1) * (MAXL + 1));
const bwd = new Uint8Array((MAXK + 1) * (MAXL + 2));
const canEmpty = new Uint8Array(MAXL);
const fillMark = new Int32Array(MAXL + 1);
const lineBuf = new Int8Array(MAXL);
const lineOut = new Int8Array(MAXL);

function solveLine(line, clue, out) {
  const L = line.length, k = clue.length;
  const W1 = L + 1, W2 = L + 2;
  // Shared scratch: zero exactly the region this call reads (kit allocates fresh
  // arrays per call; positions never written here must read 0, not stale values).
  fwd.fill(0, 0, (k + 1) * W1);
  bwd.fill(0, 0, (k + 1) * W2);
  canEmpty.fill(0, 0, L);
  for (let i = 0; i < L; i++) {
    eb[i + 1] = eb[i] + (line[i] === EMPTY ? 1 : 0);
    fb[i + 1] = fb[i] + (line[i] === FILLED ? 1 : 0);
  }
  const noEmpty = (a, b) => eb[b] - eb[a] === 0;
  const noFilled = (a, b) => fb[b] - fb[a] === 0;
  for (let i = 0; i <= L; i++) fwd[i] = noFilled(0, i) ? 1 : 0;
  for (let j = 1; j <= k; j++) {
    const len = clue[j - 1], base = j * W1, prev = (j - 1) * W1;
    for (let i = 1; i <= L; i++) {
      let ok = fwd[base + i - 1] === 1 && line[i - 1] !== FILLED;
      const s = i - len;
      if (!ok && s >= 0 && noEmpty(s, i)) {
        if (j === 1) ok = fwd[s] === 1;
        else ok = s >= 1 && line[s - 1] !== FILLED && fwd[prev + s - 1] === 1;
      }
      fwd[base + i] = ok ? 1 : 0;
    }
  }
  if (fwd[k * W1 + L] !== 1) return false;
  for (let i = 0; i <= L; i++) bwd[k * W2 + i] = noFilled(i, L) ? 1 : 0;
  for (let j = k - 1; j >= 0; j--) {
    const len = clue[j], base = j * W2, next = (j + 1) * W2;
    for (let i = L - 1; i >= 0; i--) {
      let ok = line[i] !== FILLED && bwd[base + i + 1] === 1;
      const e = i + len;
      if (!ok && e <= L && noEmpty(i, e)) {
        if (j === k - 1) ok = bwd[k * W2 + e] === 1;
        else ok = e < L && line[e] !== FILLED && bwd[next + e + 1] === 1;
      }
      bwd[base + i] = ok ? 1 : 0;
    }
  }
  for (let c = 0; c < L; c++) {
    if (line[c] === FILLED) { canEmpty[c] = 0; continue; }
    canEmpty[c] = 0;
    for (let j = 0; j <= k; j++) {
      if (fwd[j * W1 + c] === 1 && bwd[j * W2 + c + 1] === 1) { canEmpty[c] = 1; break; }
    }
  }
  for (let i = 0; i <= L; i++) fillMark[i] = 0;
  for (let j = 0; j < k; j++) {
    const len = clue[j];
    for (let s = 0; s + len <= L; s++) {
      if (!noEmpty(s, s + len)) continue;
      const left = j === 0 ? fwd[s] === 1 : s >= 1 && line[s - 1] !== FILLED && fwd[j * W1 + s - 1] === 1;
      if (!left) continue;
      const e = s + len;
      const right = j === k - 1 ? bwd[k * W2 + e] === 1 : e < L && line[e] !== FILLED && bwd[(j + 1) * W2 + e + 1] === 1;
      if (!right) continue;
      fillMark[s]++; fillMark[e]--;
    }
  }
  let run = 0;
  for (let c = 0; c < L; c++) {
    run += fillMark[c];
    const f = run > 0, e = canEmpty[c] === 1;
    if (!f && !e) return false;
    out[c] = f && e ? UNKNOWN : f ? FILLED : EMPTY;
  }
  return true;
}

function readPuzzle(text) {
  const lines = text.trim().split('\n');
  const [width, height] = lines[0].split(' ').map(Number);
  const clue = (l) => (l.trim() === '0' ? [] : l.trim().split(/\s+/).map(Number));
  const rows = lines.slice(1, 1 + height).map(clue);
  const cols = lines.slice(1 + height, 1 + height + width).map(clue);
  return { width, height, rows, cols };
}

function gridText(p, grid) {
  const out = [];
  for (let y = 0; y < p.height; y++) {
    let row = '';
    for (let x = 0; x < p.width; x++) row += grid[y * p.width + x] === FILLED ? '#' : '.';
    out.push(row);
  }
  return out.join('\n') + '\n';
}

function verify(p, grid) {
  const clueOf = (cells) => {
    const out = []; let r = 0;
    for (const c of cells) {
      if (c === FILLED) r++;
      else if (r > 0) { out.push(r); r = 0; }
    }
    if (r > 0) out.push(r);
    return out;
  };
  const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
  for (let y = 0; y < p.height; y++)
    if (!same(clueOf(grid.subarray(y * p.width, (y + 1) * p.width)), p.rows[y])) return false;
  for (let x = 0; x < p.width; x++) {
    const col = new Int8Array(p.height);
    for (let y = 0; y < p.height; y++) col[y] = grid[y * p.width + x];
    if (!same(clueOf(col), p.cols[x])) return false;
  }
  return true;
}

// Propagation; dirty rows/cols optionally seeded (trial starts). Counts line solves in ctx.work.
function propagate(p, grid, ctx, dR = null, dC = null) {
  const W = p.width, H = p.height;
  const rowDirty = dR ?? new Uint8Array(H).fill(1);
  const colDirty = dC ?? new Uint8Array(W).fill(1);
  for (let more = true; more;) {
    more = false;
    for (let y = 0; y < H; y++) {
      if (!rowDirty[y]) continue;
      rowDirty[y] = 0;
      let unk = 0;
      for (let x = 0; x < W; x++) { lineBuf[x] = grid[y * W + x]; if (lineBuf[x] === UNKNOWN) unk++; }
      if (unk === 0) continue;
      if (++ctx.work > ctx.budget) return 'budget';
      if (!solveLine(lineBuf.subarray(0, W), p.rows[y], lineOut)) return 'contradiction';
      for (let x = 0; x < W; x++) {
        if (lineOut[x] !== lineBuf[x]) { grid[y * W + x] = lineOut[x]; colDirty[x] = 1; more = true; }
      }
    }
    for (let x = 0; x < W; x++) {
      if (!colDirty[x]) continue;
      colDirty[x] = 0;
      let unk = 0;
      for (let y = 0; y < H; y++) { lineBuf[y] = grid[y * W + x]; if (lineBuf[y] === UNKNOWN) unk++; }
      if (unk === 0) continue;
      if (++ctx.work > ctx.budget) return 'budget';
      if (!solveLine(lineBuf.subarray(0, H), p.cols[x], lineOut)) return 'contradiction';
      for (let y = 0; y < H; y++) {
        if (lineOut[y] !== lineBuf[y]) { grid[y * W + x] = lineOut[y]; rowDirty[y] = 1; more = true; }
      }
    }
  }
  for (let i = 0; i < grid.length; i++) if (grid[i] === UNKNOWN) return 'stuck';
  return verify(p, grid) ? 'solved' : 'contradiction';
}

// Trial: set one cell, propagate from its row/col only.
function trial(p, grid, cell, value, ctx) {
  const g = grid.slice();
  g[cell] = value;
  const W = p.width, H = p.height;
  const dr = new Uint8Array(H), dc = new Uint8Array(W);
  dr[(cell / W) | 0] = 1; dc[cell % W] = 1;
  const r = propagate(p, g, ctx, dr, dc);
  return { grid: g, status: r };
}

// Full probing: try every unknown cell both ways.
function probe(p, grid, ctx) {
  let r = propagate(p, grid, ctx);
  if (r !== 'stuck' || ctx.work > ctx.budget) return r;
  for (let moved = true; moved;) {
    moved = false;
    for (let cell = 0; cell < grid.length; cell++) {
      if (grid[cell] !== UNKNOWN) continue;
      const a = trial(p, grid, cell, FILLED, ctx);
      if (a.status === 'solved') { grid.set(a.grid); return 'solved'; }
      const b = trial(p, grid, cell, EMPTY, ctx);
      if (ctx.work > ctx.budget) return 'budget';
      if (b.status === 'solved' && a.status === 'contradiction') { grid.set(b.grid); return 'solved'; }
      if (a.status === 'contradiction' && b.status === 'contradiction') return 'contradiction';
      let changed = false;
      if (a.status === 'contradiction') { grid.set(b.grid); changed = true; }
      else if (b.status === 'contradiction') { grid.set(a.grid); changed = true; }
      else {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] === UNKNOWN && a.grid[i] !== UNKNOWN && a.grid[i] === b.grid[i]) {
            grid[i] = a.grid[i]; changed = true;
          }
        }
        if (changed) {
          r = propagate(p, grid, ctx);
          if (r !== 'stuck') return r;
        }
      }
      if (changed) moved = true;
    }
  }
  return 'stuck';
}

function branchCell(p, grid) {
  const W = p.width, H = p.height;
  let best = -1, bestCount = Infinity;
  for (let y = 0; y < H; y++) {
    let n = 0, first = -1;
    for (let x = 0; x < W; x++) if (grid[y * W + x] === UNKNOWN) { n++; if (first < 0) first = y * W + x; }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  for (let x = 0; x < W; x++) {
    let n = 0, first = -1;
    for (let y = 0; y < H; y++) if (grid[y * W + x] === UNKNOWN) { n++; if (first < 0) first = y * W + x; }
    if (n > 0 && n < bestCount) { bestCount = n; best = first; }
  }
  return best;
}

function dfs(p, grid, ctx) {
  const st = probe(p, grid, ctx);
  if (st === 'solved') return grid;
  if (st !== 'stuck') return null;
  const cell = branchCell(p, grid);
  if (cell < 0) return null;
  for (const v of [FILLED, EMPTY]) {
    const g = grid.slice();
    g[cell] = v;
    const r = dfs(p, g, ctx);
    if (r) return r;
    if (ctx.work > ctx.budget) return null;
  }
  return null;
}

function solvePuzzle(p, ctx) {
  const grid = new Int8Array(p.width * p.height);
  const sol = dfs(p, grid, ctx);
  return { grid: sol ?? grid, solved: !!sol, work: ctx.work };
}

// ---- driver ----
// Deterministic: all budgets counted in line solves (work), never the wall clock.
// One global work budget for the whole set, with per-instance caps by size, so the
// run finishes well inside the harness's 60-second wall on 1 CPU.
const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const GLOBAL_BUDGET = 700000;
const gctx = { work: 0, budget: GLOBAL_BUDGET };
const ids = readdirSync(I).sort();
for (const id of ids) {
  const p = readPuzzle(readFileSync(join(I, id, 'puzzle.txt'), 'utf8'));
  const cells = p.width * p.height;
  const cap = cells <= 900 ? 25000 : cells <= 2500 ? 110000 : 100000;
  const allowance = Math.min(cap, Math.max(0, GLOBAL_BUDGET - gctx.work));
  gctx.budget = gctx.work + allowance;
  const r = solvePuzzle(p, gctx);
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), gridText(p, r.grid));
}
// solvePuzzle uses the shared global ctx (work accumulates across instances).
