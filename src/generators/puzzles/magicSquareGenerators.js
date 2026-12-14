// src/generators/puzzles/magicSquareGenerators.js
//
// Magic squares — retrieval-pool puzzle.
//
// The board's Figure `magic-square` branch reads a flat, row-major contract:
//   { type: 'magic-square', n, cells, solution }
// where cells has null for blanks (given cells show in ink) and solution is the
// completed grid (blanks fill in the slot hue on reveal). The magic square is
// the one figure that does NOT shrink on reveal — the grid is what's read after.
//
// Bands change the shape, not just the numbers:
//   Foundation  3x3, every number positive
//   Core        3x3, negatives and positives   negative-number arithmetic
//   Stretch     4x4                             larger grid, more deduction
//
// Every square is generated, not listed (the difficulty band audit, December
// 2026, found Stretch gave four puzzles): one 3x3 and one 4x4 built by rule,
// turned and reflected eight ways, the 4x4 also reordered by the row-and-
// column swaps that keep its diagonals, then scaled and shifted (k × m + c
// keeps every line equal). The blanks are one per row and per column, so each
// is found from a single line once the total is known, and only patterns
// whose blanks and total are fixed by the visible cells are used: that is a
// property of the pattern alone, checked once below.

import _ from 'lodash';

// Lo Shu by the Siamese method; the 4x4 by complementing its diagonals.
const BASE3 = (() => {
  const g = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let [r, c] = [0, 1];
  for (let k = 1; k <= 9; k += 1) {
    g[r][c] = k;
    const [nr, nc] = [(r + 2) % 3, (c + 1) % 3];
    if (g[nr][nc]) r = (r + 1) % 3; else [r, c] = [nr, nc];
  }
  return g;
})();
const BASE4 = [0, 1, 2, 3].map((i) => [0, 1, 2, 3].map((j) => (i === j || i + j === 3 ? 17 - (4 * i + j + 1) : 4 * i + j + 1)));

const rotate = (g) => g[0].map((_v, j) => g.map((row) => row[j]).reverse());
const reflect = (g) => g.map((row) => [...row].reverse());
const symmetries = (g) => {
  const out = [];
  let cur = g;
  for (let k = 0; k < 4; k += 1) { out.push(cur, reflect(cur)); cur = rotate(cur); }
  return out;
};
// Row and column permutations p with p(3 - i) = 3 - p(i) keep both diagonals.
const PERMS4 = [[0, 1, 2, 3], [1, 0, 3, 2], [0, 2, 1, 3], [2, 3, 0, 1], [3, 2, 1, 0], [2, 0, 3, 1], [1, 3, 0, 2], [3, 1, 2, 0]]
  .filter((p) => p.every((v, i) => p[3 - i] === 3 - v));
const permute = (g, p) => p.map((i) => p.map((j) => g[i][j]));

const key = (g) => g.flat().join(',');
const uniq = (gs) => _.uniqBy(gs, key);
const SQUARES3 = uniq(symmetries(BASE3));
const SQUARES4 = uniq(PERMS4.flatMap((p) => symmetries(permute(BASE4, p))));

// Every row, column and diagonal as flat indices.
const linesOf = (n) => {
  const r = _.range(n);
  return [
    ...r.map((i) => r.map((j) => i * n + j)),
    ...r.map((j) => r.map((i) => i * n + j)),
    r.map((i) => i * n + i),
    r.map((i) => i * n + (n - 1 - i)),
  ];
};

// The rank of the lines as equations in the blanks and the total: full rank
// means the visible cells fix every blank and the total.
const solvable = (hidden, n) => {
  const vars = [...hidden, 'S'];
  const rows = linesOf(n).map((line) => vars.map((v) => (v === 'S' ? -1 : line.includes(v) ? 1 : 0)));
  let rank = 0;
  for (let col = 0; col < vars.length; col += 1) {
    const piv = rows.findIndex((r, i) => i >= rank && Math.abs(r[col]) > 1e-9);
    if (piv < 0) continue;
    [rows[rank], rows[piv]] = [rows[piv], rows[rank]];
    rows.forEach((r, i) => {
      if (i === rank) return;
      const f = r[col] / rows[rank][col];
      for (let c = 0; c < vars.length; c += 1) r[c] -= f * rows[rank][c];
    });
    rank += 1;
  }
  return rank === vars.length;
};
// One blank per row and per column: a permutation of the columns.
const permutations = (xs) => (xs.length <= 1 ? [xs] : xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])));
const patterns = (n) => permutations(_.range(n)).map((p) => p.map((c, r) => r * n + c)).filter((h) => solvable(h, n));
const HIDDEN = { 3: patterns(3), 4: patterns(4) };

const build = (grid, k, c, difficulty) => {
  const n = grid.length;
  const solution = grid.flat().map((m) => k * m + c);
  const magicSum = solution.slice(0, n).reduce((s, v) => s + v, 0);
  const hidden = new Set(_.sample(HIDDEN[n]));
  return {
    instruction: 'Complete the magic square',
    // Braced, so a negative total reads −21, not a binary "− 21".
    answer: `\\text{Each line totals } {${magicSum}}`,
    workingOut: `\\text{Rows, columns and diagonals all sum to } ${magicSum}`,
    visualization: { type: 'magic-square', n, cells: solution.map((v, i) => (hidden.has(i) ? null : v)), solution },
    metadata: { topic: 'magic-square', difficulty },
  };
};

export const generateMagicSquare = (options = {}) => {
  const { difficulty = 'core' } = options;
  if (difficulty === 'foundation') return build(_.sample(SQUARES3), _.random(1, 3), _.random(0, 10), difficulty);
  if (difficulty === 'stretch') return build(_.sample(SQUARES4), _.random(1, 2), _.random(-5, 10), difficulty);
  // Core: entries k·m + c for m from 1 to 9, with some below zero and some above.
  const k = _.random(1, 2);
  return build(_.sample(SQUARES3), k, -_.random(k + 1, 9 * k - 1), difficulty);
};

export const __test = { SQUARES3, SQUARES4, HIDDEN };

export const magicSquareGenerators = { generateMagicSquare };
export default magicSquareGenerators;
