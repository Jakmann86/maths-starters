// Graphs of functions — Haese 20F, 23A, 23D and 28B.
//
//   transforming-graphs   20F  g(x) in terms of f(x), from both graphs
//   stretching-graphs     20F  the same, by a stretch (Beyond IGCSE)
//   recognising-graphs    E3.1b which of four equations the graph is
//   graph-constants       E3.1b the constants of an equation, from its graph
//   cubic-graphs          23A  a cubic's intercepts, and its equation
//   tangent-gradient      23D  the gradient of a curve, from its tangent
//   exponential-graphs    28B  values, then the equation from a graph
//
// Every graph is a `coordinate-grid` with a `window`, to scale like every
// coordinate-grid: anything the question reads off sits on a gridline.
// Each curve is built from its answer (a vertex, roots, a gradient, k and
// c), so every printed number is whole and every answer exact.

import _ from 'lodash';

const NL = '\n';

const nonZero = (lo, hi) => { for (;;) { const n = _.random(lo, hi); if (n) return n; } };
const signed = (n) => (n < 0 ? `- ${-n}` : `+ ${n}`);
/** (x - r), or x when r is 0. */
const factor = (r) => (r === 0 ? 'x' : `(x ${r < 0 ? '+' : '-'} ${Math.abs(r)})`);
const pt = (x, y) => `(${x}, ${y})`;
/** A point's coordinates for a figure label, which is plain text: a real minus. */
const ptLabel = (x, y) => pt(x, y).replace(/-(?=\d)/g, '−');

/** A square-ish window covering every x and y given, padded by one. */
function windowFor(xs, ys, min = 6) {
  let x0 = Math.floor(Math.min(...xs)) - 1;
  let x1 = Math.ceil(Math.max(...xs)) + 1;
  let y0 = Math.floor(Math.min(...ys)) - 1;
  let y1 = Math.ceil(Math.max(...ys)) + 1;
  x0 = Math.min(x0, -1); x1 = Math.max(x1, 1); y0 = Math.min(y0, -1); y1 = Math.max(y1, 1);
  while (x1 - x0 < min) { x0 -= 1; x1 += 1; }
  while (y1 - y0 < min) { y0 -= 1; y1 += 1; }
  return [x0, x1, y0, y1];
}

/* ------------------------------------------------ 20F transforming graphs */
//   Foundation  a translation one way: f(x) + k, or f(x - h)
//   Core        a translation both ways, f(x - h) + k, or a reflection in
//               the x-axis, -f(x)
//   Stretch     a reflection and a translation: -f(x) + k, or -f(x - h)
//
// stretching-graphs (Beyond IGCSE: the 0607 syllabus has translations, and
// the user keeps reflections with them; stretches are for other courses)
//   Foundation  a stretch from the x-axis, 2f(x) or 3f(x)
//   Core        a stretch by a half, or by 2 with a reflection, -2f(x)
//   Stretch     a stretch and a translation, af(x) + k
//
// f is a parabola (x - p)^2 + q, drawn in ink and labelled f; g, its image,
// is drawn in the slot colour and labelled g. Each vertex is marked with its
// coordinates, so a class that cannot count squares can still read the
// move. A parabola is symmetric, so f(-x) would be a translation of it and
// is left out, as are stretches parallel to the x-axis (f(2x) is also
// 4f(x - h) + k): every g here has one right answer.

/** a(x - h)^2 + k as { a, b, c }. */
const parabola = (a, h, k) => ({ a, b: -2 * a * h, c: a * h * h + k });

// Widths, in ems, of the characters in a coordinate label, set in KaTeX_Main.
const EM = { '(': 0.39, ')': 0.39, '−': 0.78, ',': 0.28, ' ': 0.25 };
const textEm = (t) => [...t].reduce((w, ch) => w + (EM[ch] ?? 0.5), 0);

/**
 * The coordinate grid's lettering in a window, in grid squares, mirroring
 * Figure.jsx: 26 units a square, padded 34 / 32 / 24 / 30; scaled into a
 * 696 x 309 box; numbers at the larger of 16 a ten-square window and the
 * 20px label floor, every square while a square shows 34px or more, every
 * other square after. A vertex's coordinates are the size of a number
 * (a point with `small: true`).
 */
function lettering([x0, x1, y0, y1]) {
  const [sx, sy] = [x1 - x0, y1 - y0];
  const zoom = Math.max(1, Math.max(sx, sy) / 10);
  const fit = Math.min(696 / (sx * 26 + 66), 309 / (sy * 26 + 54));
  const num = Math.max(16 * zoom, 20.1 / fit);
  return { num: num / 26, label: num / 26, step: 26 * fit >= 34 ? 1 : 2 };
}

/** Where the axis numbers sit, as boxes in grid squares. */
function numberBoxes(win) {
  const [x0, x1, y0, y1] = win;
  const { num, step } = lettering(win);
  const out = [];
  const width = (n) => textEm(String(n).replace('-', '−')) * num;
  for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) {
    if (x) out.push({ x0: x - width(x) / 2, x1: x + width(x) / 2, y0: -(3 / 26 + num), y1: -(3 / 26 + 0.25 * num) });
  }
  for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) {
    if (y) out.push({ x0: -6 / 26 - width(y), x1: -6 / 26, y0: y - 0.36 * num, y1: y + 0.36 * num });
  }
  return out;
}

/**
 * The box a vertex's coordinates take, in grid units, for a `labelDir`
 * [ux, uy] as Figure.jsx draws it: under a vertex that is a minimum, over
 * one that is a maximum, where the curve leaves room; centred on it (ux 0)
 * or off to one side from a corner (ux ±1).
 */
function vertexBox(win, [h, k], [ux, uy], text = ptLabel(h, k), size = 1) {
  const em = lettering(win).label * size;
  const w = textEm(text) * em, u = 26;
  // Top and bottom of the text below its baseline: brackets reach 0.75 em
  // up and 0.25 em down.
  const base = ux === 0 ? (uy < 0 ? 12 + 0.72 * em * u : -12 - 0.22 * em * u) : -uy * 11 + 6;
  const [top, bottom] = [base - 0.75 * em * u, base + 0.25 * em * u];
  const [x0, x1] = ux === 0 ? [h - w / 2, h + w / 2] : ux > 0 ? [h + 11 / u, h + 11 / u + w] : [h - 11 / u - w, h - 11 / u];
  return { x0, x1, y0: k - bottom / u, y1: k - top / u, dir: [ux, uy] };
}

/** Space between two boxes, in grid squares: negative where they overlap. */
const between = (a, b) => Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1);

/**
 * How far a box is from everything it could be misread against, in grid
 * units (negative is a clash): the edge of the grid, the axis numbers, the
 * curves, and the other boxes. It may cross an axis or a gridline: the
 * label is haloed in the ground colour (Figure.jsx).
 */
function boxSlack(box, win, curves, others) {
  const [x0, x1, y0, y1] = win;
  const gaps = [box.x0 - x0 - 0.2, x1 - box.x1 - 0.2, box.y0 - y0 - 0.2, y1 - box.y1 - 0.2];
  numberBoxes(win).forEach((n) => gaps.push(between(box, n) - 0.25));
  // A curve is a parabola [a, h, k] or any function of x.
  curves.forEach((c) => {
    const f = typeof c === 'function' ? c : (x) => c[0] * (x - c[1]) ** 2 + c[2];
    for (let x = box.x0; x <= box.x1 + 1e-9; x += 0.05) {
      const y = f(x);
      if (Number.isFinite(y)) gaps.push(Math.max(box.y0 - y, y - box.y1) - 0.15);
    }
  });
  others.forEach((o) => gaps.push(between(box, o) - 0.3));
  return Math.min(...gaps);
}

/**
 * Where a marked point's label goes: below or above it, to one side or
 * centred, whichever is furthest from the curves, the axis numbers and the
 * `others` (boxes: other labels, dots, a dashed asymptote). Null if none is
 * clear. `text` and `size` (against an axis number) default to the point's
 * coordinates at an axis number's size.
 */
function placeLabel(win, [x, y], curves, others, text, size) {
  let best = null, most = 0;
  [[1, -1], [-1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]].forEach((d) => {
    const b = vertexBox(win, [x, y], d, text, size);
    const slack = boxSlack(b, win, curves, others);
    if (slack >= most) { most = slack; best = b; }
  });
  return best;
}

/** A dot's own room, so a label keeps off it. */
const dotBox = ([x, y]) => ({ x0: x - 0.25, x1: x + 0.25, y0: y - 0.25, y1: y + 0.25 });
/** A dashed asymptote's room: a line across the grid. */
const lineBox = (l) => (l.x !== undefined
  ? { x0: l.x - 0.1, x1: l.x + 0.1, y0: -1e9, y1: 1e9 }
  : { x0: -1e9, x1: 1e9, y0: l.c - 0.1, y1: l.c + 0.1 });

/**
 * Where to write f and g. Each label goes beside one arm of its parabola,
 * 0.6 out from a point a little way up (or down) it from the vertex. Of the
 * ways to choose an arm and a height for each, the one whose labels sit
 * furthest from everything they could be misread against: the other label,
 * the other curve, the axes and their numbers, the vertices' coordinates
 * (`boxes`), and the edge of the grid. Null when none is clear, and the
 * question is drawn again.
 */
function labelSpots([x0, x1, y0, y1], curves, boxes = []) {
  const quad = ([a, h, k], x) => a * (x - h) ** 2 + k;
  const options = ([a, h, k]) => [2.25, 1.5, 3].flatMap((rise) => [-1, 1].map((side) => {
    const dx = Math.sqrt(rise / Math.abs(a));
    return [h + side * (dx + 0.6), k + Math.sign(a) * rise];
  }));
  // Slack, in grid units, between a label and what it must keep clear of:
  // negative is a clash.
  // A letter's own box, about half a square wide and two-thirds tall.
  const numbers = numberBoxes([x0, x1, y0, y1]);
  const slack = ([x, y], other) => {
    const me = { x0: x - 0.3, x1: x + 0.3, y0: y - 0.35, y1: y + 0.35 };
    return Math.min(
      Math.abs(y - quad(other, x)) - 0.6,
      Math.abs(x) - 0.45, Math.abs(y) - 0.45, // off the axes themselves
      x - x0 - 0.3, x1 - x - 0.3, y - y0 - 0.4, y1 - y - 0.4,
      ...numbers.map((n) => between(me, n) - 0.15),
      ...boxes.map((b) => between(me, b) - 0.3),
    );
  };
  let best = null;
  options(curves[0]).forEach((s0) => options(curves[1]).forEach((s1) => {
    const worst = Math.min(slack(s0, curves[1]), slack(s1, curves[0]), Math.hypot(s0[0] - s1[0], s0[1] - s1[1]) - 1.2);
    if (worst >= 0 && (!best || worst > best.worst)) best = { worst, spots: [s0, s1] };
  }));
  return best && best.spots;
}

const scale = (a) => (a === 0.5 ? '\\frac{1}{2}' : a === -0.5 ? '-\\frac{1}{2}' : a === -1 ? '-' : a === 1 ? '' : String(a));
const scaleWords = (a) => (a === 0.5 ? '\\frac{1}{2}' : String(Math.abs(a)));

/**
 * g(x) = a·f(x - h) + k drawn against f(x) = (x - p)^2 + q, with both
 * vertices marked. Null when the two do not fit a countable window with
 * every label clear, and the question is drawn again.
 */
function transformQuestion({ topic, difficulty, p, q, a, h, k, say, marked = true }) {
  const [gp, gq] = [p + h, a * q + k];
  // The vertices apart, so the two curves are told apart.
  if (Math.hypot(gp - p, gq - q) < 2) return null;
  // Room for each curve's arms to rise 3, and for its vertex's coordinates
  // on the other side of it.
  const s = Math.sign(a);
  const ys = [q, q + 3, q - 1.6, gq, gq + 3 * s, gq - 1.6 * s];
  const win = windowFor([p - 2.5, p + 2.5, gp - 2.5, gp + 2.5], ys);
  if (win[1] - win[0] > 12 || win[3] - win[2] > 12) return null;
  const curves = [[1, p, q], [a, gp, gq]];
  // A vertex's dot never sits on an axis number.
  const dots = curves.map(([, x, y]) => ({ x0: x - 0.25, x1: x + 0.25, y0: y - 0.25, y1: y + 0.25 }));
  const numbers = numberBoxes(win);
  if (marked && dots.some((d) => numbers.some((n) => between(d, n) < 0.05))) return null;
  // Each vertex's coordinates outside its curve, centred on it or off to
  // either side, or centred inside the cup where the curve has opened wide
  // enough: of the sixteen ways, the one furthest from everything else.
  const ways = ([ca, x, y]) => {
    const out = ca > 0 ? -1 : 1;
    return [[0, out], [-1, out], [1, out], [0, -out]].map((d) => vertexBox(win, [x, y], d));
  };
  let boxes = null, most = 0;
  ways(curves[0]).forEach((b0) => ways(curves[1]).forEach((b1) => {
    const worst = Math.min(boxSlack(b0, win, curves, [b1, dots[1]]), boxSlack(b1, win, curves, [b0, dots[0]]));
    if (worst >= most) { most = worst; boxes = [b0, b1]; }
  }));
  if (marked && !boxes) return null;
  const spot = labelSpots(win, curves, marked ? boxes : []);
  if (!spot) return null;
  const inside = (h === 0 ? 'x' : `x ${signed(-h)}`);
  const answer = `g(x) = ${scale(a)}f(${inside})${k ? ` ${signed(k)}` : ''}`;
  return {
    instruction: 'Write g(x) in terms of f(x)',
    answer,
    workingOut: [`\\text{vertex } ${pt(p, q)} \\to ${pt(gp, gq)}`, say, answer].join(NL),
    visualization: {
      type: 'coordinate-grid', window: win,
      curves: [
        { ...parabola(1, p, q), ink: true, label: 'f', labelAt: spot[0] },
        { ...parabola(a, gp, gq), label: 'g', labelAt: spot[1] },
      ],
      // Each vertex marked with its coordinates.
      ...(marked ? { points: curves.map(([, x, y], i) => ({ x, y, label: ptLabel(x, y), labelDir: boxes[i].dir, small: true })) } : {}),
    },
    metadata: { topic, difficulty },
  };
}

const lr = (v) => (v > 0 ? 'right' : 'left'), ud = (v) => (v > 0 ? 'up' : 'down');
/** How a translation moves the graph, in words: across, up, or both. */
const moved = (h, k) => (h && k
  ? `\\text{translated ${lr(h)} } ${Math.abs(h)} \\text{ and ${ud(k)} } ${Math.abs(k)}`
  : h ? `\\text{translated ${lr(h)} } ${Math.abs(h)}` : `\\text{translated ${ud(k)} } ${Math.abs(k)}`);

export const generateTransformingGraphs = (options = {}) => {
  const { difficulty = 'core' } = options;
  for (;;) {
    // Vertices off the y-axis as often as on it, so their coordinates have
    // room clear of its numbers.
    const p = _.random(-3, 3), q = _.random(-4, 2);
    let h = 0, k = 0, a = 1, say;
    if (difficulty === 'foundation') {
      if (_.sample(['up', 'across']) === 'up') k = nonZero(-4, 4); else h = nonZero(-3, 3);
      say = moved(h, k);
    } else if (difficulty === 'core') {
      if (_.sample(['both', 'reflect']) === 'both') { h = nonZero(-3, 3); k = nonZero(-4, 4); say = moved(h, k); } else { a = -1; say = '\\text{reflected in the } x\\text{-axis}'; }
    } else {
      a = -1;
      const kind = _.sample(['up', 'across', 'both']);
      if (kind !== 'across') k = nonZero(-4, 4);
      if (kind !== 'up') h = nonZero(-3, 3);
      say = `\\text{reflected in the } x\\text{-axis, then } ${moved(h, k)}`;
    }
    const out = transformQuestion({ topic: 'transforming-graphs', difficulty, p, q, a, h, k, say });
    if (out) return out;
  }
};

export const generateStretchingGraphs = (options = {}) => {
  const { difficulty = 'core' } = options;
  for (;;) {
    // q up to 4 either way, so a half of it still moves the vertex 2.
    const p = _.random(-2, 2), q = _.random(-4, 4);
    const a = { foundation: _.sample([2, 3]), core: _.sample([0.5, -2]), stretch: _.sample([2, 0.5, -2]) }[difficulty];
    const k = difficulty === 'stretch' ? nonZero(-4, 4) : 0;
    // g's vertex on a gridline crossing.
    if (!Number.isInteger(a * q)) continue;
    const stretch = `\\text{stretched from the } x\\text{-axis, scale factor } ${scaleWords(a)}${a < 0 ? '\\text{, and reflected in it}' : ''}`;
    const say = k ? `${stretch}\\text{, then translated ${ud(k)} } ${Math.abs(k)}` : stretch;
    // Unmarked: a stretch keeps the vertices one above the other, and the
    // coordinates of one land on the other curve.
    const out = transformQuestion({ topic: 'stretching-graphs', difficulty, p, q, a, h: 0, k, say, marked: false });
    if (out) return out;
  }
};

/* ------------------------------------------------- recognising graphs */
// E3.1b of the 0607 syllabus: recognise a graph's family from its shape.
// One graph, four equations, choose the one it is.
//   Foundation  one equation from each family: quadratic, cubic,
//               reciprocal, exponential
//   Core        two families, each both ways up (y = x^3 and y = -x^3)
//   Stretch     one family, moved: the four ways of signing the move,
//               y = (x - 1)^3 + 2 against (x + 1)^3 + 2, and so on
// Trigonometric graphs are left out: their x-axis is in degrees, not
// squares, and wait for a figure of their own.

const FAMILIES = ['quadratic', 'cubic', 'reciprocal', 'exponential'];

/**
 * One member of a family as { tex, curve, say }: s turns it the other way
 * up (for the exponential, the power's sign), (h, k) moves it.
 */
function member(family, s, h, k) {
  const tail = k ? ` ${signed(k)}` : '';
  const xh = h ? `x ${signed(-h)}` : 'x';
  const neg = s < 0 ? '-' : '';
  if (family === 'quadratic') {
    return { tex: `y = ${neg}${h ? `(${xh})` : 'x'}^2${tail}`, curve: parabola(s, h, k), say: `\\text{a parabola, vertex } ${pt(h, k)}${s < 0 ? '\\text{, upside down}' : ''}` };
  }
  if (family === 'cubic') {
    return {
      tex: `y = ${neg}${h ? `(${xh})` : 'x'}^3${tail}`,
      curve: { cubic: [s, -3 * s * h, 3 * s * h * h, -s * h ** 3 + k] },
      say: `\\text{a cubic, centred on } ${pt(h, k)}\\text{, ${s < 0 ? 'falling' : 'rising'}}`,
    };
  }
  if (family === 'reciprocal') {
    return {
      // \\tfrac, a fraction at text height: four stacked \\frac lines are
      // too tall for the box.
      tex: `y = ${neg}\\tfrac{1}{${xh}}${tail}`,
      curve: { recip: [s, h, k] },
      say: `\\text{a reciprocal graph, asymptotes } x = ${h} \\text{ and } y = ${k}${s < 0 ? '\\text{, turned over}' : ''}`,
    };
  }
  // y = 2^x or 2^-x, up or down k: h plays no part.
  return {
    tex: `y = 2^{${s < 0 ? '-x' : 'x'}}${tail}`,
    curve: { exp: [1, s < 0 ? 0.5 : 2, k] },
    say: `\\text{an exponential graph, asymptote } y = ${k}\\text{, ${s < 0 ? 'falling' : 'rising'}}`,
  };
}

const LETTERS = ['A', 'B', 'C', 'D'];
const sgn = () => _.sample([1, -1]);

export const generateRecognisingGraphs = (options = {}) => {
  const { difficulty = 'core' } = options;
  let options4, window;
  if (difficulty === 'foundation') {
    options4 = FAMILIES.map((fam) => member(fam, sgn(), 0, 0));
    window = [-4, 4, -6, 6];
  } else if (difficulty === 'core') {
    options4 = _.sampleSize(FAMILIES, 2).flatMap((fam) => [member(fam, 1, 0, 0), member(fam, -1, 0, 0)]);
    window = [-4, 4, -6, 6];
  } else {
    const fam = _.sample(FAMILIES);
    const s = sgn(), h = _.sample([1, 2]), k = _.sample([1, 2, 3]);
    // The four ways of signing the move; the exponential's are the power's
    // sign and k's, as it has no h.
    options4 = fam === 'exponential'
      ? [[1, k], [-1, k], [1, -k], [-1, -k]].map(([e, kk]) => member(fam, e, 0, kk))
      : [[h, k], [-h, k], [h, -k], [-h, -k]].map(([hh, kk]) => member(fam, s, hh, kk));
    window = [-5, 5, -6, 6];
  }
  options4 = _.shuffle(options4);
  const i = _.random(0, 3);
  const right = options4[i];
  const answer = `\\text{${LETTERS[i]}:} \\ ${right.tex}`;
  return {
    instruction: 'Which equation is the graph?',
    questionMath: options4.map((o, j) => `\\text{${LETTERS[j]}} \\quad ${o.tex}`).join(NL),
    answer,
    workingOut: [right.say, answer].join(NL),
    visualization: { type: 'coordinate-grid', window, curves: [right.curve] },
    metadata: { topic: 'recognising-graphs', difficulty },
  };
};

/* ------------------------------------------------ constants from a graph */
// E3.1b of the 0607 syllabus: find a, b, c, d from a graph. The equation's
// form is given; its constants are read off marked points, each with its
// coordinates, so a class need not count squares.
//   Foundation  one constant from one point: y = ax^2, or y = a/x
//   Core        two: y = ax^2 + c from the y-intercept and a point, or
//               y = a/x + c from the dashed asymptote and a point
//   Stretch     the whole equation: y = a(x - p)^2 + q from the vertex and
//               a point, or y = a(x - p)(x - q)(x - r) from the roots and
//               the y-intercept

const sq = (n) => (n < 0 ? `(${n})` : `${n}`);
/** a written in front of a bracket or a power: 1 and -1 as signs. */
const coeff = (a) => (a === 1 ? '' : a === -1 ? '-' : String(a));
/** (x - p), or x when p is 0. */
const xMinus = (p) => (p ? `(x ${signed(-p)})` : 'x');

/**
 * A marked-points question, or null if a label cannot be placed clear. Each
 * point is lettered on the graph, P then Q, and its coordinates given under
 * the equation's form: on a grid of a dozen squares, coordinates written
 * beside the points crowd the curve and the axis numbers (and for most
 * questions found no room), where one letter always does.
 */
function marked({ difficulty, instruction, questionMath, answer, working, win, curve, fn, lines = [], points, dots = [] }) {
  const marks = [];
  for (const [i, p] of points.entries()) {
    // Clear of the asymptote, every other dot, and the labels placed so far.
    const others = [...lines.map(lineBox), ...[...points, ...dots].filter((o) => o !== p).map(dotBox)];
    const box = placeLabel(win, p, [fn], [...others, ...marks.map((m) => m.box)], 'PQ'[i], 1.15);
    if (!box) return null;
    marks.push({ box, p, name: 'PQ'[i] });
  }
  // A dot never on an axis number.
  if ([...points, ...dots].some((p) => numberBoxes(win).some((n) => between(dotBox(p), n) < 0.05))) return null;
  return {
    instruction,
    questionMath: [questionMath, marks.map(({ name, p }) => `${name}${pt(...p)}`).join(', \\quad ')].join(NL),
    answer,
    workingOut: [...working, answer].join(NL),
    visualization: {
      type: 'coordinate-grid', window: win, curves: [curve],
      ...(lines.length ? { lines } : {}),
      points: [...marks.map(({ box, p, name }) => ({ x: p[0], y: p[1], label: name, labelDir: box.dir })), ...dots.map(([x, y]) => ({ x, y }))],
    },
    metadata: { topic: 'graph-constants', difficulty },
  };
}

function constantsFoundation(difficulty, kind) {
  const win = [-4, 4, -6, 6];
  if (kind === 0) {
    const a = nonZero(-3, 3), x = nonZero(-2, 2), y = a * x * x;
    if (Math.abs(y) > 5) return null;
    return marked({
      difficulty, instruction: 'Find a', questionMath: 'y = ax^2', answer: `a = ${a}`,
      working: [`${pt(x, y)}: \\ ${y} = a \\times ${sq(x)}^2`, `${y} = ${x * x}a`],
      win, curve: parabola(a, 0, 0), fn: (t) => a * t * t, points: [[x, y]],
    });
  }
  const a = _.sample([2, 3, 4, 6, -2, -3, -4, -6]);
  const x = _.sample([1, 2, 3, 6].filter((d) => a % d === 0)) * _.sample([1, -1]);
  const y = a / x;
  if (Math.abs(x) > 3 || Math.abs(y) > 5 || Math.abs(y) < 1) return null;
  return marked({
    difficulty, instruction: 'Find a', questionMath: 'y = \\frac{a}{x}', answer: `a = ${a}`,
    working: [`${pt(x, y)}: \\ ${y} = \\frac{a}{${x}}`, `a = ${sq(y)} \\times ${sq(x)}`],
    win, curve: { recip: [a, 0, 0] }, fn: (t) => a / t, points: [[x, y]],
  });
}

function constantsCore(difficulty, kind) {
  const win = [-4, 4, -6, 6];
  const c = nonZero(-3, 3);
  if (kind === 0) {
    const a = nonZero(-2, 2), x = nonZero(-2, 2), y = a * x * x + c;
    if (Math.abs(y) > 5 || y === c) return null;
    return marked({
      difficulty, instruction: 'Find a and c', questionMath: 'y = ax^2 + c', answer: `a = ${a}, \\ c = ${c}`,
      working: [`${pt(0, c)}: \\ c = ${c}`, `${pt(x, y)}: \\ ${y} = a \\times ${sq(x)}^2 ${signed(c)}`, `${x * x}a = ${y - c}`],
      win, curve: parabola(a, 0, c), fn: (t) => a * t * t + c, points: [[0, c], [x, y]],
    });
  }
  const a = _.sample([1, 2, 3, 4, -1, -2, -3, -4]);
  const x = _.sample([1, 2, 4].filter((d) => a % d === 0)) * _.sample([1, -1]);
  const y = a / x + c;
  if (Math.abs(y) > 5 || !y || y === c) return null;
  const asym = { m: 0, c, dashed: true, ink: true };
  return marked({
    difficulty, instruction: 'Find a and c', questionMath: 'y = \\frac{a}{x} + c', answer: `a = ${a}, \\ c = ${c}`,
    working: [`\\text{asymptote } y = ${c}, \\text{ so } c = ${c}`, `${pt(x, y)}: \\ ${y} = \\frac{a}{${x}} ${signed(c)}`, `\\frac{a}{${x}} = ${y - c}`],
    win, curve: { recip: [a, 0, c] }, fn: (t) => a / t + c, lines: [asym], points: [[x, y]],
  });
}

function constantsStretch(difficulty, kind) {
  if (kind === 0) {
    const win = [-5, 5, -6, 6];
    const a = nonZero(-2, 2), p = nonZero(-3, 3), q = nonZero(-4, 4);
    const x = p + _.sample([1, -1, 2, -2]), y = a * (x - p) ** 2 + q;
    if (Math.abs(y) > 5 || !x) return null;
    const answer = `y = ${coeff(a)}${xMinus(p)}^2 ${signed(q)}`;
    return marked({
      difficulty, instruction: 'Find the equation of the curve', questionMath: 'y = a(x - p)^2 + q', answer,
      working: [`\\text{vertex } ${pt(p, q)}: \\ p = ${p}, \\ q = ${q}`, `${pt(x, y)}: \\ ${y} = a \\times ${sq(x - p)}^2 ${signed(q)}`, `a = ${a}`],
      win, curve: parabola(a, p, q), fn: (t) => a * (t - p) ** 2 + q, points: [[p, q], [x, y]],
    });
  }
  // Three whole roots, dotted on the x-axis to be read off it, and one more
  // point on the curve, off it, to find a from.
  const win = [-4, 4, -6, 6];
  const roots = _.sortBy(_.sampleSize([-3, -2, -1, 0, 1, 2, 3], 3));
  const a = _.sample([1, 2, -1, -2]);
  const [p, q, r] = roots;
  const f = (t) => a * (t - p) * (t - q) * (t - r);
  const x = _.sample([-3, -2, -1, 0, 1, 2, 3].filter((t) => !roots.includes(t) && Math.abs(f(t)) <= 5));
  if (x === undefined) return null;
  const y = f(x);
  // A root at 0 is the bare x, written first: y = 2x(x - 1)(x + 3).
  const answer = `y = ${coeff(a)}${_.sortBy(roots, (t) => t !== 0).map(xMinus).join('')}`;
  const cubic = [a, -a * (p + q + r), a * (p * q + q * r + r * p), -a * p * q * r];
  return marked({
    difficulty, instruction: 'Find the equation of the curve', questionMath: 'y = a(x - p)(x - q)(x - r)', answer,
    working: [`\\text{roots } ${p}, ${q}, ${r}`, `${pt(x, y)}: \\ ${y} = a \\times ${sq(x - p)} \\times ${sq(x - q)} \\times ${sq(x - r)}`, `a = ${a}`],
    win, curve: { cubic }, fn: f, points: [[x, y]], dots: roots.map((t) => [t, 0]),
  });
}

export const generateGraphConstants = (options = {}) => {
  const { difficulty = 'core' } = options;
  const make = { foundation: constantsFoundation, core: constantsCore, stretch: constantsStretch }[difficulty];
  // The kind is chosen once, so a kind that is harder to place still comes
  // up half the time.
  const kind = _.random(0, 1);
  for (;;) {
    const q = make(difficulty, kind);
    if (q) return q;
  }
};

/* ------------------------------------------------------ 23A cubic graphs */
//   Foundation  y = (x - p)(x - q)(x - r): where it meets the axes
//   Core        y = a(x - p)^2(x - q): the same, and where it touches
//   Stretch     the graph, with its x-intercepts and y-intercept marked:
//               the equation, a found from the y-intercept (Haese
//               Example 2)

/** a(x - p)(x - q)(x - r) as [a, b, c, d] for ax^3 + bx^2 + cx + d. */
const expandCubic = (a, p, q, r) => [a, -a * (p + q + r), a * (p * q + q * r + r * p), -a * p * q * r];
const lead = (a) => (a === 1 ? '' : a === -1 ? '-' : a === 0.5 ? '\\frac{1}{2}' : a === -0.5 ? '-\\frac{1}{2}' : String(a));
/** The factors, x first when a root is 0, then in order of the roots. */
const factors = (roots) => _.sortBy(roots, (r) => (r === 0 ? -Infinity : r)).map(factor).join('');
/** A factor with 0 put in for x: (0 - 3), or (0) where the factor is x. */
const atZero = (r) => (r === 0 ? '(0)' : `(0 ${r > 0 ? '-' : '+'} ${Math.abs(r)})`);

export const generateCubicGraphs = (options = {}) => {
  const { difficulty = 'core' } = options;
  const topic = 'cubic-graphs';

  if (difficulty !== 'stretch') {
    for (;;) {
      const core = difficulty === 'core';
      const a = core ? _.sample([1, 1, -1, 2, -2]) : 1;
      const roots = core ? (() => { const [p, q] = _.sampleSize(_.range(-4, 5), 2); return [p, p, q]; })() : _.sampleSize(_.range(-5, 6), 3);
      const d = expandCubic(a, ...roots)[3];
      const xs = _.sortBy(_.uniq(roots));
      const touch = core ? roots[0] : null;
      const cut = core ? roots[2] : null;
      // The y-intercept worked out only where it is not simply a root at 0.
      const square = touch === 0 ? 'x^2' : `${factor(touch)}^2`;
      // x leads when it is a factor of its own, as everywhere on the board.
      const eq = core
        ? `y = ${lead(a)}${cut === 0 ? `x${square}` : `${square}${factor(cut)}`}`
        : `y = ${factors(roots)}`;
      const sub = core
        ? `${lead(a)}${cut === 0 ? `(0)${atZero(touch)}^2` : `${atZero(touch)}^2${atZero(cut)}`}`
        : _.sortBy(roots, (r) => (r === 0 ? -Infinity : r)).map(atZero).join('');
      // A negative number straight after a word is braced, so it reads as
      // minus four, not as a subtraction.
      const n = (v) => (v < 0 ? `{${v}}` : String(v));
      const answer = core
        ? `\\text{touches at } x = ${touch}, \\ \\text{cuts at } x = ${cut}; \\ y\\text{-intercept } ${n(d)}`
        : `x\\text{-intercepts } ${xs.map(n).join(', ')}; \\ y\\text{-intercept } ${n(d)}`;
      return {
        instruction: core ? 'Where does the graph of this cubic meet each axis? Where does it touch the x-axis?' : 'Where does the graph of this cubic meet each axis?',
        questionMath: eq,
        answer,
        workingOut: [
          `y = 0: \\ x = ${xs.join(', ')}`,
          `x = 0: \\ y = ${sub} = ${d}`,
          answer,
        ].join(NL),
        metadata: { topic, difficulty },
      };
    }
  }

  for (;;) {
    const a = _.sample([1, -1, 2, -2, 0.5, -0.5]);
    const roots = _.sortBy(_.sampleSize([-4, -3, -2, -1, 1, 2, 3, 4], 3));
    const coef = expandCubic(a, ...roots);
    const d = coef[3];
    if (!Number.isInteger(d) || Math.abs(d) > 5 || d === 0) continue;
    // Taller than wide draws every square too small: the curve is clipped
    // top and bottom, as any graph is, and the intercepts stay on screen.
    const win = [Math.min(-1, roots[0] - 1), Math.max(1, roots[2] + 1), -6, 6];
    if (win[1] - win[0] > 10) continue;
    // The y-intercept's label right of the axis, clear of its numbers, and
    // on the side the curve leaves empty: below it where the curve climbs.
    const up = coef[2] > 0 ? -1 : 1;
    if (up === 1 && d === -1) continue; // up from -1 is onto the x-axis numbers
    const answer = `y = ${lead(a)}${factors(roots)}`;
    return {
      instruction: 'Find the equation of the cubic, in factorised form',
      answer,
      workingOut: [
        `y = a${factors(roots)}`,
        `x = 0: \\ ${d} = a${roots.map((r) => `(${-r})`).join('')}`,
        `${d} = ${-roots[0] * -roots[1] * -roots[2]}a, \\ a = ${lead(a) === '' ? '1' : lead(a) === '-' ? '-1' : lead(a)}`,
        answer,
      ].join(NL),
      visualization: {
        type: 'coordinate-grid', window: win,
        curves: [{ cubic: coef }],
        points: [...roots.map((r) => ({ x: r, y: 0 })), { x: 0, y: d, label: ptLabel(0, d), labelDir: [1, up] }],
      },
      metadata: { topic, difficulty },
    };
  }
};

/* ------------------------------------------------ 23D gradient of a curve */
//   Foundation  the tangent at P drawn: a positive whole-number gradient,
//               read off the grid
//   Core        the same, the gradient negative or a half
//   Stretch     the equation of the tangent, y = mx + c
//
// The curve is a parabola, in ink, through P on a gridline crossing; the
// tangent is in the slot colour, and a second point on it, Q, sits on a
// gridline crossing too, so the gradient can be counted as rise over run.

/**
 * Whether a point's letter, at corner dir of the point, would land on an
 * axis or its numbers: a point on an axis; one square right of the y-axis
 * with its letter to the left, or one left with it to the right; one square
 * below the x-axis with its letter above.
 */
const labelClash = (x, y, [ux, uy]) => x === 0 || y === 0 || (ux === -1 && x === 1) || (ux === 1 && x === -1) || (uy === 1 && y === -1);

export const generateTangentGradient = (options = {}) => {
  const { difficulty = 'core' } = options;
  const topic = 'tangent-gradient';
  for (;;) {
    // Built from the answer: P, the gradient there and how sharply the curve
    // bends (a), then b and c to fit. Only P, Q and the gradient are read,
    // so b and c need not be whole.
    const a = _.sample([1, -1, 0.5, -0.5, 0.25, -0.25]);
    const x0 = _.random(-3, 3), y0 = _.random(-3, 3);
    const m = {
      foundation: () => _.random(1, 3),
      core: () => (Math.random() < 0.5 ? -_.random(1, 3) : nonZero(-5, 5) / 2),
      stretch: () => (Math.random() < 0.5 ? nonZero(-3, 3) : nonZero(-5, 5) / 2),
    }[difficulty]();
    const b = m - 2 * a * x0;
    const c = y0 - a * x0 * x0 - b * x0;
    const half = !Number.isInteger(m);
    if (difficulty === 'core' && !half && m > 0) continue;
    if (Math.abs(m) > 3) continue;
    const run = half ? 2 : 1;
    const Q = [x0 + run, y0 + m * run];
    // P's and Q's letters on the far side of the tangent from the curve, so
    // neither sits on a line; and the points placed so neither letter lands
    // on an axis or its numbers.
    const dir = a > 0 ? [Math.sign(m), -1] : [-Math.sign(m), 1];
    if ([[x0, y0], Q].some(([x, y]) => labelClash(x, y, dir))) continue;
    const cInt = y0 - m * x0;
    const win = windowFor([x0 - 2, x0 + 2, Q[0]], [y0 - 2, y0 + 2, Q[1]]);
    if (win[1] - win[0] > 10 || win[3] - win[2] > 10) continue;
    const mTex = half ? `${m < 0 ? '-' : ''}\\frac{${Math.abs(2 * m)}}{2}` : String(m);
    const grad = [`m = \\frac{${Q[1]} - ${y0 < 0 ? `(${y0})` : y0}}{${Q[0]} - ${x0 < 0 ? `(${x0})` : x0}} = ${mTex}`];
    const line = `y = ${Math.abs(m) === 1 ? (m < 0 ? '-' : '') : mTex}x${cInt ? ` ${signed(cInt)}` : ''}`;
    const stretch = difficulty === 'stretch';
    if (stretch && !Number.isInteger(cInt)) continue;
    return {
      instruction: stretch ? 'The line is the tangent to the curve at P. Find its equation' : 'The line is the tangent to the curve at P. Find the gradient of the curve at P',
      answer: stretch ? line : mTex,
      workingOut: (stretch
        ? [...grad, `${y0} = ${mTex} \\times ${x0 < 0 ? `(${x0})` : x0} + c, \\ c = ${cInt}`, line]
        : grad).join(NL),
      visualization: {
        type: 'coordinate-grid', window: win,
        curves: [{ a, b, c, ink: true }],
        lines: [{ m, c: cInt }],
        points: [{ x: x0, y: y0, label: 'P', labelDir: dir }, { x: Q[0], y: Q[1], label: 'Q', labelDir: dir }],
      },
      metadata: { topic, difficulty },
    };
  }
};

/* -------------------------------------------------- 28B exponential graphs */
//   Foundation  f(x) = k·b^x + c at a whole x from 0 to 3
//   Core        the same at a negative x, a fraction (Haese Example 3c)
//   Stretch     the graph of y = k·b^x + c with its asymptote dashed and its
//               y-intercept marked: k and c (Haese 28B Q5: the y-intercept
//               and the horizontal asymptote)

const fracTex = (n, d) => (d === 1 ? String(n) : n < 0 ? `-\\frac{${-n}}{${d}}` : `\\frac{${n}}{${d}}`);
const gcd = (x, y) => { x = Math.abs(x); y = Math.abs(y); while (y) [x, y] = [y, x % y]; return x; };
const expTex = (k, b, c) => `${k === 1 ? '' : `${k} \\times `}${b}^x${c ? ` ${signed(c)}` : ''}`;

export const generateExponentialGraphs = (options = {}) => {
  const { difficulty = 'core' } = options;
  const topic = 'exponential-graphs';

  if (difficulty !== 'stretch') {
    const b = _.sample([2, 3, 4, 5]);
    const k = _.sample([1, 1, 2, 3]);
    const c = _.random(-5, 5);
    const n = difficulty === 'foundation' ? _.random(0, 3) : -_.random(1, b > 3 ? 2 : 3);
    // k·b^n + c as an exact fraction over b^|n|.
    const den = n < 0 ? b ** -n : 1;
    const num = n < 0 ? k + c * den : k * b ** n + c;
    const g = gcd(num, den) || 1;
    const value = fracTex(num / g, den / g);
    const power = n < 0 ? `\\frac{1}{${den}}` : String(b ** n);
    return {
      instruction: 'Find the value',
      questionMath: `f(x) = ${expTex(k, b, c)}${NL}f(${n})`,
      answer: `f(${n}) = ${value}`,
      workingOut: [
        `f(${n}) = ${k === 1 ? '' : `${k} \\times `}${b}^{${n}}${c ? ` ${signed(c)}` : ''}`,
        `= ${k === 1 ? '' : `${k} \\times `}${power}${c ? ` ${signed(c)}` : ''}`,
        `= ${value}`,
      ].join(NL),
      metadata: { topic, difficulty },
    };
  }

  const b = _.sample([2, 3]);
  const k = _.sample([1, 2, 3, 4]);
  // The y-intercept off the origin, where its label would sit on the axes.
  const c = _.sample(_.range(-3, 4).filter((v) => v !== -k));
  const top = k + c;
  const win = [-4, 2, Math.min(-1, c - 2), Math.max(top + 2, c + 3, 1)];
  return {
    instruction: 'The graph has the equation given. Find k and c',
    questionMath: `y = k \\times ${b}^x + c`,
    answer: `k = ${k}, \\ c = ${c}`,
    workingOut: [
      `\\text{asymptote } y = ${c}, \\text{ so } c = ${c}`,
      `x = 0: \\ ${top} = k \\times 1 ${signed(c)}, \\text{ so } k = ${k}`,
      `k = ${k}, \\ c = ${c}`,
    ].join(NL),
    visualization: {
      type: 'coordinate-grid', window: win,
      curves: [{ exp: [k, b, c] }],
      lines: [{ m: 0, c, ink: true, dashed: true }],
      // Down and right of the y-intercept: the curve climbs away above it.
      points: [{ x: 0, y: top, label: ptLabel(0, top), labelDir: [1, -1] }],
      // The equation sits beside the graph: hug, so it keeps its width.
    },
    metadata: { topic, difficulty },
  };
};
