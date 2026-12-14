import { cloneElement, isValidElement } from 'react';
import './Figure.css';
import { polygonFromInteriorAngles } from '../lib/polygonFromAngles.js';
import { cellLines, slotPx, tableLayout, TABLE_LINE, TABLE_TEXT } from '../lib/tableSize.js';
import { SLOT_HEIGHT } from '../lib/typeSizing.js';

// Every branch returns its drawing through svgWrap: a viewBox and nothing
// else. Its size on the board is the figure box (DESIGN.md, sizing standard,
// rule 5), set by Figure below, and on paper by print.css; no branch sets
// its own. `drop` (in cqh) moves a drawing down clear of the instruction, and
// comes out of the box's height.
function svgWrap(children, w, h, key, { drop = 0 } = {}) {
  return (
    <svg
      key={key}
      className="fig-svg"
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="xMidYMid meet"
      style={drop ? { marginTop: `${drop}cqh` } : undefined}
    >
      {children}
    </svg>
  );
}

// A 3D solid: dropped clear of the instruction above it. Labels on a solid's
// top face sit right at the top of the viewBox, where they otherwise run up
// against the instruction's last line.
const solidWrap = (nodes, w, h, key) => svgWrap(nodes, w, h, key, { drop: 3 });

// How far a line drawn on its own reaches from the origin in `coordinate-grid`.
const GRID_REACH = 5;

function figLine(key, x1, y1, x2, y2, extra) {
  return <line key={key} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeWidth={3} strokeLinecap="square" {...extra} />;
}

// A lone letter is a variable or a point (x, 2x, h, A, "0 ≤ x < 20") unless it
// follows a number or a letter and a space, or a degree sign, where it is a
// unit ("5 m", "x m", "°C").
const LABEL_TOKEN = /(?<![A-Za-z°]|[A-Za-z\d] )[A-Za-z](?![A-Za-z])|°/g;

// Sets each variable in maths italic (.fig-var), as KaTeX does in the
// question. KaTeX_Main has no ° glyph, so a degree sign is drawn as KaTeX
// draws ^\circ: a raised ∘ (.fig-deg), with the text after it dropped back
// to the baseline. The dy values are in each tspan's own em, and .fig-deg is
// 0.7em, so both move by 0.35 of the label size.
function labelRuns(label) {
  // A number passed straight through (a magic square's cells) is a label too.
  if (typeof label === 'number') label = String(label);
  if (typeof label !== 'string') return label;
  // A minus sign, not a hyphen: "-2" is set as "−2", as KaTeX sets it in the
  // question and answer beside the figure.
  const text = label.replace(/(^|[\s(=,])-(?=[\d.])/g, '$1\u2212');
  const out = [];
  let last = 0;
  let raised = false;
  const plain = (str, key) => {
    if (!str) return;
    out.push(raised ? <tspan key={key} dy="0.35em">{str}</tspan> : str);
    raised = false;
  };
  for (const m of text.matchAll(LABEL_TOKEN)) {
    plain(text.slice(last, m.index), `t${m.index}`);
    if (m[0] === '°') {
      out.push(<tspan key={m.index} className="fig-deg" dy={raised ? 0 : '-0.5em'}>∘</tspan>);
      raised = true;
    } else {
      out.push(<tspan key={m.index} className="fig-var" dy={raised ? '0.35em' : undefined}>{m[0]}</tspan>);
      raised = false;
    }
    last = m.index + 1;
  }
  if (!out.length) return text;
  plain(text.slice(last), 'end');
  return out;
}

// The label floor for the drawing in progress, in its own units (0 while a
// figure is first drawn to learn its size). Set by Figure around the second
// draw, so every label, and every placement that allows for a label's size,
// works at the size the label will show at. See LABEL_FLOOR below.
let floorNow = 0;

function figLabel(key, x, y, text, anchor = 'middle', color = 'var(--ink)', fontSize) {
  const fs = Math.max(fontSize ?? 0, floorNow);
  return (
    <text key={key} x={x} y={y} textAnchor={anchor} className="fig-label" fill={color} style={fs ? { fontSize: fs } : undefined}>
      {labelRuns(text)}
    </text>
  );
}

// A vector's name, set as the question sets \mathbf{a}: bold and upright
// in KaTeX's own serif (.fig-vec), not the maths italic of a lone letter.
function vecLabel(key, x, y, text, anchor = 'middle', color = 'var(--ink)', size = 20) {
  const fontSize = Math.max(size, floorNow);
  return (
    <text key={key} x={x} y={y} textAnchor={anchor} className="fig-label fig-vec" fill={color} style={{ fontSize }}>
      {text}
    </text>
  );
}

// A filled arrowhead with its tip at (x, y), pointing along (ux, uy).
function arrowHead(key, x, y, ux, uy, color, size = 13) {
  const [px, py] = [-uy, ux];
  const bx = x - ux * size, by = y - uy * size;
  const pts = [[x, y], [bx + px * size * 0.45, by + py * size * 0.45], [bx - px * size * 0.45, by - py * size * 0.45]];
  return <polygon key={key} points={pts.map((q) => q.join(',')).join(' ')} fill={color} />;
}

// Figure labels are plain SVG text, not KaTeX (see fig.a etc. above, e.g.
// '3 cm') — so an angleLabel written in LaTeX-ish form ('35\circ') needs its
// degree command swapped for the literal symbol before it can be drawn. The
// spaced hyphen of a Stretch expression ('3x - 18') becomes a true minus
// sign, as KaTeX sets it in the question beside the figure.
const plainAngleLabel = (label) => String(label).replace(/\^?\\circ/g, '°').replace(/ - /g, ' − ');

// An axis value as printed: up to two decimal places with no float noise
// (1.4 + 0.05 x 3 is 1.5500000000000003), and no trailing zeros.
const fmtAxis = (v) => String(Number(v.toFixed(2)));

// Gridded first-quadrant axes for a figure drawn to its data (`scatter`,
// `travel-graph`): light gridlines every `step`, numbered every `every`
// steps, heavier axes, and titles. Wide and short: in a slot these figures
// are bound by height, so every unit of plot height costs text size. At 156
// high the numbers draw at about 17px on a 1080p board, and still about
// 11px at 1366 x 768.
function gridAxes(xa, ya, FS, PW = 400, PH = 156) {
  const CHAR = 10.5;           // a tick number's width per character at FS
  const yNums = [];
  for (let v = ya.min; v <= ya.max + 1e-9; v += ya.step * (ya.every || 1)) yNums.push(fmtAxis(v));
  const LEFT = Math.max(...yNums.map((s) => s.length)) * CHAR + 16;
  const TOP = 34, BOTTOM = 58, RIGHT = 18;
  const W = LEFT + PW + RIGHT;
  const H = TOP + PH + BOTTOM;
  const X = (x) => LEFT + ((x - xa.min) / (xa.max - xa.min)) * PW;
  const Y = (y) => TOP + PH - ((y - ya.min) / (ya.max - ya.min)) * PH;

  const nodes = [];
  const nx = Math.round((xa.max - xa.min) / xa.step);
  const ny = Math.round((ya.max - ya.min) / ya.step);
  for (let i = 0; i <= nx; i += 1) {
    const v = xa.min + i * xa.step;
    const major = i % (xa.every || 1) === 0;
    nodes.push(figLine(`gx${i}`, X(v), TOP, X(v), TOP + PH, { strokeWidth: 1, strokeOpacity: major ? 0.26 : 0.12 }));
    if (major) nodes.push(figLabel(`nx${i}`, X(v), TOP + PH + 21, fmtAxis(v), 'middle', 'var(--ink)', FS));
  }
  for (let j = 0; j <= ny; j += 1) {
    const v = ya.min + j * ya.step;
    const major = j % (ya.every || 1) === 0;
    nodes.push(figLine(`gy${j}`, LEFT, Y(v), LEFT + PW, Y(v), { strokeWidth: 1, strokeOpacity: major ? 0.26 : 0.12 }));
    if (major) nodes.push(figLabel(`ny${j}`, LEFT - 7, Y(v) + 6, fmtAxis(v), 'end', 'var(--ink)', FS));
  }
  nodes.push(figLine('ax', LEFT, TOP + PH, LEFT + PW, TOP + PH, { strokeWidth: 2.5 }));
  nodes.push(figLine('ay', LEFT, TOP - 6, LEFT, TOP + PH, { strokeWidth: 2.5 }));
  if (xa.title) nodes.push(figLabel('xt', LEFT + PW / 2, TOP + PH + 50, xa.title, 'middle', 'var(--ink)', FS));
  if (ya.title) nodes.push(figLabel('yt', 4, TOP - 14, ya.title, 'start', 'var(--ink)', FS));
  return { nodes, X, Y, W, H, LEFT, TOP, PW, PH };
}

function unitVec(dx, dy) {
  const len = Math.hypot(dx, dy) || 1;
  return [dx / len, dy / len];
}

// Rough advance width of a figure label, in em, as figLabel sets it in
// KaTeX_Main (digits 0.5em, a variable letter a little wider, + and − much
// wider, the raised ∘ narrow). Only used to keep an angle label's box clear
// of the lines around it, so a slight overestimate is the safe side.
function labelWidthEm(text) {
  let w = 0;
  for (const ch of text) {
    if (/\d/.test(ch)) w += 0.5;
    else if (ch === '°') w += 0.42;
    else if (ch === ' ') w += 0.25;
    else if ('+-−=×'.includes(ch)) w += 0.78;
    else if (/[A-Za-z]/.test(ch)) w += 0.56;
    else w += 0.5;
  }
  return w;
}

// Where an angle's label goes: the point nearest the vertex at which the
// label's box sits wholly inside the angle, clear of the arc and of both arms.
// The angle runs from direction `startDeg`, sweeping `sweepDeg` (signed, in
// SVG's y-down degrees). A sharp angle pushes its label further out and an
// obtuse one lets it sit close in, so the label always reads as belonging to
// its arc. `prefer` (0 = toward the start arm, 1 = toward the end arm, 0.5 =
// the bisector) breaks near-ties: a triangle's base corners lean toward the
// base, so their labels sit low in the corner rather than riding up the
// side. `k` is how hard `prefer` pulls against "nearest the vertex", and
// `PAD` the clearance from the arms and the arc. Returns the label's
// baseline position for figLabel.
function fitAngleLabel(vx, vy, startDeg, sweepDeg, text, size, arcR, prefer = 0.5, k = 0.35, PAD = 3, ring = null) {
  const fontSize = Math.max(size, floorNow);
  const hw = (labelWidthEm(text) * fontSize) / 2 + 1;
  const hh = 0.38 * fontSize;
  const sup = (nx, ny) => Math.abs(nx) * hw + Math.abs(ny) * hh;
  const rad = (d) => (d * Math.PI) / 180;
  const gap = Math.abs(sweepDeg);
  const arms = [startDeg, startDeg + sweepDeg];
  let best = null;
  for (let f = 0.08; f <= 0.921; f += 0.02) {
    const phi = startDeg + sweepDeg * f;
    const u = [Math.cos(rad(phi)), Math.sin(rad(phi))];
    let d = arcR + PAD + sup(u[0], u[1]);
    [gap * f, gap * (1 - f)].forEach((alpha, i) => {
      if (alpha >= 89) return; // the label is beside this arm, not over it
      const a = [Math.cos(rad(arms[i])), Math.sin(rad(arms[i]))];
      // The arm's normal on the label's side.
      const dot = u[0] * a[0] + u[1] * a[1];
      const n = unitVec(u[0] - dot * a[0], u[1] - dot * a[1]);
      d = Math.max(d, (sup(n[0], n[1]) + PAD) / Math.sin(rad(alpha)));
    });
    // `ring` [cx, cy, r]: a circle the label must not sit on. An angle with a
    // tangent or an extended chord for an arm has the circle's own curve
    // running through its wedge; the label moves out along its direction
    // until its box is wholly inside the circle or wholly outside it.
    if (ring) {
      const [cx, cy, cr] = ring;
      const clear = (dd) => {
        const [bx, by] = [vx + u[0] * dd - cx, vy + u[1] * dd - cy];
        const near = Math.hypot(Math.max(0, Math.abs(bx) - hw), Math.max(0, Math.abs(by) - hh));
        const far = Math.hypot(Math.abs(bx) + hw, Math.abs(by) + hh);
        return far < cr - PAD || near > cr + PAD;
      };
      const d0 = d;
      while (!clear(d) && d < d0 + 90) d += 1;
      // Never clear: a last resort, kept only if nothing else is.
      if (!clear(d)) d = d0 + 1000;
    }
    const score = d * (1 + k * Math.abs(f - prefer));
    if (d > 999) { if (!best) best = { score: Infinity, x: vx + u[0] * (d - 1000), y: vy + u[1] * (d - 1000) }; continue; }
    if (!best || score < best.score) best = { score, x: vx + u[0] * d, y: vy + u[1] * d };
  }
  // Baseline sits below the box's centre: digits and x have no descender.
  return [best.x, best.y + 0.36 * fontSize];
}

// A triangle corner's label leans toward its lower neighbour, so a base
// corner's label sits low in the corner. Level neighbours (an apex over a
// horizontal base) keep it on the bisector.
const preferLower = (p1, p2) => {
  if (Math.abs(p1[1] - p2[1]) < 5) return 0.5;
  return p1[1] > p2[1] ? 0 : 1;
};

// A small arc + label at `vertex`, spanning the angle between the rays to
// p1 and p2 — the label always takes the slot colour, same as an 'x' side
// does.
//
// `opts.fit` places the label with fitAngleLabel (opts.prefer, opts.k and
// opts.pad as there, opts.fontSize to override the default 15) and ignores
// the nudges below.
function angleMarker(vertex, p1, p2, label, keyBase, color, opts = {}, r = 20) {
  const [vx, vy] = vertex;
  const u1 = unitVec(p1[0] - vx, p1[1] - vy);
  const u2 = unitVec(p2[0] - vx, p2[1] - vy);
  const A = [vx + u1[0] * r, vy + u1[1] * r];
  const B = [vx + u2[0] * r, vy + u2[1] * r];
  const sweep = u1[0] * u2[1] - u1[1] * u2[0] > 0 ? 1 : 0;
  const bis = unitVec(u1[0] + u2[0], u1[1] + u2[1]);
  const text = plainAngleLabel(label);
  if (opts.fit) {
    const fs = opts.fontSize ?? 15;
    const startDeg = (Math.atan2(u1[1], u1[0]) * 180) / Math.PI;
    const gapDeg = (Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1]))) * 180) / Math.PI;
    const [lx, ly] = fitAngleLabel(vx, vy, startDeg, sweep ? gapDeg : -gapDeg, text, fs, r, opts.prefer ?? 0.5, opts.k ?? 0.35, opts.pad ?? 3, opts.ring);
    return [
      <path key={`${keyBase}-arc`} d={`M ${A[0]} ${A[1]} A ${r} ${r} 0 0 ${sweep} ${B[0]} ${B[1]}`} fill="none" stroke={color} strokeWidth={3} />,
      figLabel(`${keyBase}-lbl`, lx, ly, text, 'middle', color, fs),
    ];
  }
  // The wedge here is a fixed ~38-52 deg regardless of what the label says,
  // so a longer string ('76°', or an algebraic '3x - 25' at Stretch) still
  // needs pushing out a little further than 'x' does or its sides spill
  // past the triangle's edges — that widening is automatic, based purely on
  // text length, regardless of any directional nudge below.
  //
  // `horizScale`/`vShift` (short labels) and `longHorizScale`/`longVShift`
  // (long ones) are an explicit per-call push, independent of each other —
  // a figure can want its short numeric labels nudged one way and its long
  // algebraic ones nudged differently (e.g. a triangle's base vertices pull
  // in a little for an ordinary numeric label, but pull in much more *and*
  // drop further down for a long algebraic one, since two long labels on
  // adjacent base vertices would otherwise collide over the base). Default
  // is a plain bisector push either way — no change from the original
  // behaviour for a caller that doesn't set them.
  const long = text.length > 4;
  const { horizScale = 1, vShift = 0, longHorizScale = 0.35, longVShift = 0, bisFrac = 0.5 } = opts;
  const hs = long ? longHorizScale : horizScale;
  const vs = long ? longVShift : vShift;
  // bisFrac !== 0.5 replaces the plain bisector with a weighted blend of the
  // two rays — used where a third ray (drawn elsewhere in the same figure)
  // sits near the true bisector and would otherwise run straight through the
  // label; weighting the label toward one ray moves it clear without moving
  // the arc, which still spans the full angle.
  const skewedBis = bisFrac === 0.5 ? bis : unitVec(u1[0] * (1 - bisFrac) + u2[0] * bisFrac, u1[1] * (1 - bisFrac) + u2[1] * bisFrac);
  const labelDir = hs === 1 ? skewedBis : unitVec(skewedBis[0] * hs, skewedBis[1]);
  const labelR = r + 12 + Math.max(0, text.length - 1) * (long ? 4 : 6);
  const lx = vx + labelDir[0] * labelR - 2;
  const ly = vy + labelDir[1] * labelR + 3 + vs;
  return [
    <path key={`${keyBase}-arc`} d={`M ${A[0]} ${A[1]} A ${r} ${r} 0 0 ${sweep} ${B[0]} ${B[1]}`} fill="none" stroke={color} strokeWidth={3} />,
    figLabel(`${keyBase}-lbl`, lx, ly, text, 'middle', color, 15),
  ];
}

// A short tick mark crossing the midpoint of p1-p2, perpendicular to that
// side — the standard "these two sides are equal" convention, matching
// isosceles-triangle's and isosceles-angles' existing tick marks.
function tickMark(p1, p2, keySuffix) {
  const mx = (p1[0] + p2[0]) / 2, my = (p1[1] + p2[1]) / 2;
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const len = Math.hypot(dx, dy) || 1;
  const px = -dy / len, py = dx / len;
  const half = 6;
  return <line key={`tick-${keySuffix}`} x1={mx - px * half} y1={my - py * half} x2={mx + px * half} y2={my + py * half} stroke="var(--ink)" strokeWidth={3} />;
}

// Same arc-+-label idea as angleMarker, but for a wedge between two rays
// that both radiate from a shared point (angle-rays), given as absolute
// directions in degrees rather than as points on a fixed triangle.
//
// `gapDeg` is the wedge's true size in degrees, always supplied by the
// generator — it can't be recovered reliably from deg1/deg2 alone once a
// wedge wraps past 180°, since the two generators that build reflex-capable
// ray sets sweep in different rotational directions. The arc always spans
// the wedge's full true size (a reflex angle already reads as visually much
// bigger than an acute one once it sweeps that much of the circle — no
// right-angle corner mark needed, and a real one can't be drawn here
// anyway: unlike right-triangle's, this wedge's only two real sides are its
// two rays, so any split into a "first 90° + remainder" invents a corner
// edge that has no ray under it and reads as a floating, disconnected
// square). The real bug this fixes is the SVG large-arc-flag: it must come
// from gapDeg itself, not be assumed 0, or any wedge over 180° draws the
// wrong, complementary-sized notch. The label sits at the wedge's true
// angular midpoint (interpolating degrees directly, which stays correct
// past 180° — unlike averaging the two end unit vectors).
function pointAngleMarker(cx, cy, deg1, deg2, gapDeg, label, keyBase, labelColor = 'var(--ink)', prefer = 0.5) {
  const r = 26;
  const raw = ((deg2 - deg1) % 360 + 360) % 360;
  const dir = Math.abs(raw - gapDeg) < Math.abs(360 - raw - gapDeg) ? 1 : -1;
  const toXY = (deg, rad) => [cx + Math.cos((deg * Math.PI) / 180) * rad, cy + Math.sin((deg * Math.PI) / 180) * rad];
  const armEnd = deg1 + dir * gapDeg;
  const A = toXY(deg1, r);
  const B = toXY(armEnd, r);
  const sweep = dir > 0 ? 1 : 0;
  const largeArc = gapDeg > 180 ? 1 : 0;
  const nodes = [
    <path key={`${keyBase}-arc`} d={`M ${A[0]} ${A[1]} A ${r} ${r} 0 ${largeArc} ${sweep} ${B[0]} ${B[1]}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
  ];

  // Placed by fitAngleLabel, held near the bisector (k = 0.8): close in for
  // an obtuse or reflex angle, further out for a sharp one. A fixed radius
  // grown only by text length left a 120° label floating far from its arc.
  const text = plainAngleLabel(label);
  const [lx, ly] = fitAngleLabel(cx, cy, deg1, dir * gapDeg, text, 16, r, prefer, 0.8);
  nodes.push(figLabel(`${keyBase}-lbl`, lx, ly, text, 'middle', labelColor, 16));
  return nodes;
}

// The wedges as drawn, from their true sizes. Below MIN_DRAWN_ANGLE a wedge
// has no room for its label, so it is drawn at the minimum and the extra is
// taken from the larger wedges. The label still carries the true value: like
// every figure here it is schematic. Nothing changes class: an acute wedge
// stays acute, an obtuse one stays obtuse and a reflex one reflex, and the
// total is unchanged so a straight line stays straight.
const MIN_DRAWN_ANGLE = 30;
function drawnGaps(gaps) {
  const floorOf = (g) => {
    if (g <= MIN_DRAWN_ANGLE) return MIN_DRAWN_ANGLE;
    if (g < 90) return MIN_DRAWN_ANGLE;
    if (g === 90) return 90;
    if (g < 180) return Math.min(g, 100);
    if (g === 180) return 180;
    return Math.min(g, 190);
  };
  const out = gaps.map((g) => Math.max(g, MIN_DRAWN_ANGLE));
  let deficit = out.reduce((s, g) => s + g, 0) - gaps.reduce((s, g) => s + g, 0);
  if (deficit <= 0) return gaps;
  const slack = gaps.map((g, i) => (g > MIN_DRAWN_ANGLE ? Math.max(0, out[i] - floorOf(g)) : 0));
  const total = slack.reduce((s, v) => s + v, 0);
  if (total < deficit) return gaps; // nowhere to take it from: draw true
  return out.map((g, i) => g - (deficit * slack[i]) / total);
}

// Shared by the three circle-theorem figures below (semicircle, angle at the
// centre, cyclic quadrilateral): one circle, and every configuration point on
// it placed by SVG angle rather than by hand — `rotate` (0/90/180/270, chosen
// per question) is added to each point's angle before the coordinate is
// computed, so the whole configuration turns as a rigid shape and nothing
// else about a branch needs to change.
const CIRC = { cx: 110, cy: 110, r: 88 };
const onCircle = (degrees, rotate = 0) => {
  const t = ((degrees + rotate) * Math.PI) / 180;
  return [CIRC.cx + CIRC.r * Math.cos(t), CIRC.cy + CIRC.r * Math.sin(t)];
};
const circleOutline = () => (
  <circle key="o" cx={CIRC.cx} cy={CIRC.cy} r={CIRC.r} fill="none" stroke="var(--ink)" strokeWidth={3} />
);
// Circle-theorem figures are drawn to their true angles (from the
// generator's `drawn` field), so a 128° angle looks obtuse and a 20° one
// sharp, held within a range where every arc keeps room for its label.
const clampAngle = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
// An angle mark on a circle-theorem figure: its label placed clear of both
// arms (fitAngleLabel) at 17px, a little larger than the default.
// `ring` [cx, cy, r] keeps the label off the circle, for an angle whose arm
// is a tangent or an extended chord (fitAngleLabel).
const circleAngle = (vertex, p1, p2, label, key, color, r = 22, prefer = 0.5, ring = null) => angleMarker(vertex, p1, p2, label, key, color, { fit: true, fontSize: 17, prefer, pad: 4, ring }, r);
// Three angles of a triangle as drawn: none under `lo`, the extra taken from
// the largest, so the drawing stays a triangle with room for every label.
const drawnTriangle = (angles, lo = 32) => {
  const out = angles.map((v) => Math.max(v, lo));
  const over = out.reduce((a, b) => a + b, 0) - 180;
  const big = out.indexOf(Math.max(...out));
  out[big] -= over;
  return out;
};
// The text in a Venn diagram's regions, shared by the two- and three-set
// branches. `regions` is drawn in ink, except the `unknown` region in the slot
// colour. `solution` is the reveal, as `magic-square` does it: a region's
// lines there are drawn in the slot colour only once the answer is shown, so
// a "place the elements" question starts empty and fills on reveal. Both are
// measured into `ext` whether drawn or not, so the reveal never reflows the
// figure. Each value is a string or an array of lines.
function vennRegionLabels(fig, AT, color, shown, ext) {
  const LINE = 21, CHAR = 9.5, ASCENT = 14, DESCENT = 5;
  const nodes = [];
  const each = (source, fn) => Object.entries(AT).forEach(([key, [x, y]]) => {
    const raw = source?.[key];
    if (raw == null || raw === '') return;
    const lines = Array.isArray(raw) ? raw : [raw];
    lines.forEach((line, i) => fn(key, i, x, y + (i - (lines.length - 1) / 2) * LINE + 6, String(line)));
  });
  const measure = (key, i, x, ly, line) => {
    const w = line.length * CHAR;
    ext.x0 = Math.min(ext.x0, x - w / 2);
    ext.x1 = Math.max(ext.x1, x + w / 2);
    ext.y0 = Math.min(ext.y0, ly - ASCENT);
    ext.y1 = Math.max(ext.y1, ly + DESCENT);
  };
  each(fig.regions, (key, i, x, ly, line) => {
    nodes.push(figLabel(`r${key}${i}`, x, ly, line, 'middle', fig.unknown === key ? color : 'var(--ink)'));
    measure(key, i, x, ly, line);
  });
  each(fig.solution, (key, i, x, ly, line) => {
    if (shown) nodes.push(figLabel(`s${key}${i}`, x, ly, line, 'middle', color));
    measure(key, i, x, ly, line);
  });
  return nodes;
}

// The figure box (DESIGN.md "Sizing standard", rule 5): every drawing is
// fitted into one box on the board, 580 × 309px at 1920 × 1080, or 696 ×
// 309px for graphs, charts, grids and number lines, in cqh of the slot so it
// scales with the screen. The box hugs the drawing (a tall shape is as wide
// as it needs, not 580px), and a row too short for it (an answer showing)
// holds it in. A table is drawn to the table standard instead.
const BOX_H = 309;
const BOX_W = 580;
const BOX_WIDE = 696;
const WIDE_FIGURES = new Set([
  'coordinate-grid', 'transform-grid', 'vector-grid', 'scatter', 'travel-graph',
  'bar-chart', 'box-plot', 'number-line',
]);

// How much a drawing W × H is scaled to fill its box at 1920 × 1080. A
// figure whose labels crowd once they are lifted to the floor uses this to
// draw fewer of them (axis numbers every other square, say).
const boxScale = (type, W, H, drop = 0) => Math.min((WIDE_FIGURES.has(type) ? BOX_WIDE : BOX_W) / W, (BOX_H - drop) / H);

// The label floor: no text in a figure shows under 22px at 1920 × 1080
// (DESIGN.md, sizing standard, rule 6). It is met here, in one place, so no
// figure has to know its own scale: the figure is drawn once to learn its
// size, then again with every label (figLabel, vecLabel) at least the floor
// in its own units, and anything placed round a label's size (fitAngleLabel)
// placed for the lifted size. A label drawn bigger keeps its size. Text a
// branch draws itself is lifted after, by liftLabels, as a backstop.
// 22px since December 2026 (from 20), at the user's request: figure labels
// a touch bigger. Tables keep their own standard (24px text, rule 3).
const LABEL_FLOOR = 22.1;
const DEFAULT_LABEL = 22; // .fig-label in Figure.css
// Figures with few labels and room round them draw their labels bigger than
// the floor (in px at 1920 × 1080), at the user's request: a 22px number
// looked lost beside a shape that fills the box. Crowded figures (grids,
// charts, Venn diagrams, circle theorems) stay at the floor, and so do the
// kite, sector and pyramid, whose labels met their lines when bigger. Each
// entry was checked on a board before and after reveal.
const ROOMY = 27;
const LABEL_SIZE = Object.fromEntries([
  'rectangle', 'right-triangle', 'right-triangle-pair', 'triangle-area', 'parallelogram',
  'trapezium-area', 'isosceles-triangle', 'l-shape', 'circle',
  'cuboid', 'cylinder', 'cone', 'sphere', 'prism', 'compound-solid',
  'oblique-triangle', 'triangle', 'isosceles-angles', 'angle-rays',
].map((t) => [t, ROOMY]));
const liftLabels = (node, floor) => {
  if (Array.isArray(node)) return node.map((n) => liftLabels(n, floor));
  if (!isValidElement(node)) return node;
  if (node.type === 'text' && String(node.props.className ?? '').includes('fig-label')) {
    const fs = parseFloat(node.props.style?.fontSize ?? DEFAULT_LABEL);
    return fs >= floor ? node : cloneElement(node, { style: { ...node.props.style, fontSize: floor } });
  }
  if (node.props.children == null) return node;
  return cloneElement(node, { children: liftLabels(node.props.children, floor) });
};

export default function Figure({ fig, color, shown }) {
  const first = drawFigure({ fig, color, shown });
  if (!first || first.type !== 'svg' || !String(first.props.className).includes('fig-svg') || String(first.props.className).includes('fig-svg--table')) return first;
  const [, , w0, h0] = String(first.props.viewBox).split(/\s+/).map(Number);
  // A solid drops below the instruction (svgWrap's `drop`, in cqh): that
  // comes out of the box's height, so its labels are scaled for what is left.
  const dropOf = (e) => parseFloat(e.props.style?.marginTop ?? 0) * (SLOT_HEIGHT / 100);
  const target = Math.max(LABEL_FLOOR, LABEL_SIZE[fig.type] ?? 0);
  floorNow = target / boxScale(fig.type, w0, h0, dropOf(first));
  let el;
  try { el = drawFigure({ fig, color, shown }); } finally { floorNow = 0; }
  const [, , w, h] = String(el.props.viewBox).split(/\s+/).map(Number);
  const boxW = WIDE_FIGURES.has(fig.type) ? BOX_WIDE : BOX_W;
  const { marginTop } = el.props.style ?? {};
  const scale = boxScale(fig.type, w, h, dropOf(el));
  return cloneElement(el, {
    children: liftLabels(el.props.children, target / scale),
    style: {
      width: `min(${slotPx(boxW)}, calc(${slotPx(BOX_H)} * ${(w / h).toFixed(4)}))`,
      maxHeight: marginTop ? `min(${slotPx(BOX_H)}, calc(100% - ${marginTop}))` : `min(${slotPx(BOX_H)}, 100%)`,
      ...(marginTop ? { marginTop } : {}),
    },
  });
}

function drawFigure({ fig, color, shown }) {
  if (!fig) return null;

  if (fig.type === 'magic-square') {
    const { n, cells: given, solution } = fig;
    if (!Array.isArray(given) || !Array.isArray(solution)) return null;

    const cellSize = 56;
    const inset = 2;
    const w = n * cellSize + inset * 2;
    const h = n * cellSize + inset * 2;
    const nodes = [];
    for (let i = 0; i < n * n; i += 1) {
      const row = Math.floor(i / n);
      const col = i % n;
      const x = inset + col * cellSize;
      const y = inset + row * cellSize;
      const isBlank = given[i] === null;
      const value = isBlank ? (shown ? solution[i] : null) : given[i];
      nodes.push(
        <rect key={`b${i}`} x={x} y={y} width={cellSize} height={cellSize} fill="none" stroke="var(--ink)" strokeWidth={3} />
      );
      if (value !== null) {
        const cx = inset + (col + 0.5) * cellSize;
        // The numbers are the question, so they are sized to the cell, not
        // to the label floor: about 42px in a 3x3 at 1920 × 1080, 32px in a 4x4.
        const fs = 0.42 * cellSize;
        const cy = inset + (row + 0.5) * cellSize + 0.36 * fs;
        nodes.push(figLabel(`v${i}`, cx, cy, value, 'middle', isBlank ? color : 'var(--ink)', fs));
      }
    }
    return svgWrap(nodes, w, h, 'ms');
  }

  if (fig.type === 'right-triangle') {
    // Whichever side the generator marks unknown gets the slot colour; the
    // other two stay ink. Defaults to 'c' so pythagoras-hypotenuse (which
    // predates this field) is unaffected.
    const unknown = fig.unknown ?? 'c';
    const labelColor = (side) => (side === unknown ? color : 'var(--ink)');
    const TOP = [64, 20], RIGHT_ANGLE = [64, 132], BOTTOM_RIGHT = [208, 132];
    const nodes = [
      <polygon key="p" points="64,132 64,20 208,132" fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      <path key="r" d="M64 112 h20 v20" fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLabel('a', 54, 80, fig.a, 'end', labelColor('a')),
      figLabel('b', 136, 156, fig.b, 'middle', labelColor('b')),
      figLabel('c', 150, 66, fig.c, 'start', labelColor('c')),
    ];
    if (fig.angleAt && fig.angleLabel) {
      if (fig.angleAt === 'top') nodes.push(...angleMarker(TOP, RIGHT_ANGLE, BOTTOM_RIGHT, fig.angleLabel, 'ang', color));
      else if (fig.angleAt === 'bottomRight') nodes.push(...angleMarker(BOTTOM_RIGHT, RIGHT_ANGLE, TOP, fig.angleLabel, 'ang', color));
    }
    return svgWrap(nodes, 230, 168, 'rt');
  }

  if (fig.type === 'right-triangle-pair') {
    // Two right-angled triangles side by side, sharing the vertical side BD,
    // both right angles at its foot D: A — D — C along the base, B above D.
    // For problems solved one triangle at a time (find BD in one, then use
    // it in the other). Schematic and fixed, like right-triangle:
    //   AB, AD, BC, DC   side labels, or omitted
    //   BD               the shared side's label ('h'), or omitted
    //   angleA, angleC   angle labels ('40^\circ'), drawn with angleMarker
    //   unknown          'AB' | 'AD' | 'BC' | 'DC': that label in the slot colour
    //   mirror           flip left to right
    // Drawn, the angle at A is 47° and at C 56°; the generator keeps both
    // acute, which is all the drawing promises.
    const W = 330;
    const pt = { A: [24, 196], D: [176, 196], C: [290, 196], B: [176, 34] };
    if (fig.mirror) Object.keys(pt).forEach((k) => { pt[k] = [W - pt[k][0], pt[k][1]]; });
    const { A, B, C, D } = pt;
    const side = fig.mirror ? -1 : 1; // +1 when A is on the left
    const tint = (k) => (fig.unknown === k ? color : 'var(--ink)');
    const mid = (P, Q) => [(P[0] + Q[0]) / 2, (P[1] + Q[1]) / 2];
    const nodes = [
      <polygon key="t" points={[A, B, C].map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      <line key="bd" x1={B[0]} y1={B[1]} x2={D[0]} y2={D[1]} stroke="var(--ink)" strokeWidth={3} />,
      <path key="ra" d={`M${D[0] - side * 18} ${D[1]} v-18 h${side * 18}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      <path key="rc" d={`M${D[0] + side * 18} ${D[1]} v-18 h${-side * 18}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
    ];
    const [ab, bc, ad, dc] = [mid(A, B), mid(B, C), mid(A, D), mid(D, C)];
    const outer = (anchorLeft) => (anchorLeft ? 'end' : 'start');
    if (fig.AB) nodes.push(figLabel('ab', ab[0] - side * 14, ab[1] - 6, fig.AB, outer(side > 0), tint('AB')));
    if (fig.BC) nodes.push(figLabel('bc', bc[0] + side * 14, bc[1] - 6, fig.BC, outer(side < 0), tint('BC')));
    if (fig.AD) nodes.push(figLabel('ad', ad[0], ad[1] + 26, fig.AD, 'middle', tint('AD')));
    if (fig.DC) nodes.push(figLabel('dc', dc[0], dc[1] + 26, fig.DC, 'middle', tint('DC')));
    if (fig.BD) nodes.push(figLabel('bdl', D[0] - side * 10, D[1] - 62, fig.BD, outer(side > 0), 'var(--ink)'));
    if (fig.angleA) nodes.push(...angleMarker(A, B, D, fig.angleA, 'aa', color));
    if (fig.angleC) nodes.push(...angleMarker(C, B, D, fig.angleC, 'ac', color));
    return svgWrap(nodes, W, 228, 'rtp');
  }

  if (fig.type === 'cuboid') {
    // Cabinet oblique: the front face is drawn as a true rectangle, and depth
    // recedes up-right at 45 degrees at half scale. Isometric was the
    // alternative and was rejected because figLabel only draws horizontal
    // text — isometric puts all three edge directions on a slant, leaving
    // every dimension label floating with nothing to align against. Here two
    // of the three sit against a genuinely horizontal or vertical edge.
    //
    // Geometry is fixed regardless of the label values, the same schematic
    // convention parallel-transversal uses: a 20 x 3 x 2 box drawn to scale
    // is an unreadable sliver, so only the labels vary.
    //
    // F = front face, B = back face; T/B = top/bottom, L/R = left/right.
    // Back is the front offset by (+45, -45) — that offset IS the projection.
    const FBL = [58, 158], FBR = [208, 158], FTR = [208, 63], FTL = [58, 63];
    // Given the area of that front face, the depth is drawn shallower, so the
    // three hidden edges clear the middle of the face and the area can sit in
    // its true centre.
    const OFF = fig.crossSectionLabel ? 30 : 45;
    const BBL = [58 + OFF, 158 - OFF], BBR = [208 + OFF, 158 - OFF], BTR = [208 + OFF, 63 - OFF], BTL = [58 + OFF, 63 - OFF];
    const edge = (key, p, q, extra) => figLine(key, p[0], p[1], q[0], q[1], extra);

    // Whichever dimension the generator marks unknown gets the slot colour.
    // Defaults to null, not 'l' — unlike right-triangle, the usual case here
    // is that the unknown is the volume or the surface area, i.e. not a
    // labelled edge at all, so nothing should be coloured.
    const unknown = fig.unknown ?? null;
    const labelColor = (dim) => (dim === unknown ? color : 'var(--ink)');

    const nodes = [];

    // A tint on the front face, for questions that give the cross-sectional
    // area rather than two separate dimensions ("area of cross-section x
    // length", Haese 11B). Drawn first so every edge sits over it.
    if (fig.crossSection) {
      nodes.push(
        <polygon
          key="xs"
          points={`${FBL.join(',')} ${FBR.join(',')} ${FTR.join(',')} ${FTL.join(',')}`}
          fill={color}
          fillOpacity={0.12}
          stroke="none"
        />
      );
      // In the true centre of the face. It is given information rather than
      // the unknown, so it takes ink, not the slot colour — the tint alone is
      // enough to tie it to the face.
      if (fig.crossSectionLabel) {
        nodes.push(figLabel('xsl', 137, 117, fig.crossSectionLabel, 'middle'));
      }
    }

    // Nine visible edges. The three that meet at BBL (the back-bottom-left
    // vertex) are the only occluded ones on a solid box.
    nodes.push(
      edge('e1', FBL, FBR),
      edge('e2', FBR, FTR),
      edge('e3', FTR, FTL),
      edge('e4', FTL, FBL),
      edge('e5', FBR, BBR),
      edge('e6', FTR, BTR),
      edge('e7', FTL, BTL),
      edge('e8', BTL, BTR),
      edge('e9', BBR, BTR),
    );

    // The three edges at BBL. On a closed box they are hidden, so they are
    // dashed, matching isosceles-triangle's hidden height and trapezium's
    // internal height line. On an open box (`open`, for the five-face
    // Stretch band) you are genuinely looking down into it through the
    // missing lid and those same three edges are the visible inside corner,
    // so they become solid. The instruction text still carries the "no lid"
    // wording — the figure supports it rather than being sole evidence, the
    // same way isosceles-angles' tick marks support rather than replace the
    // word "isosceles".
    const hidden = fig.open ? undefined : { strokeDasharray: '6 6', strokeWidth: 2 };
    nodes.push(
      edge('h1', FBL, BBL, hidden),
      edge('h2', BBL, BBR, hidden),
      edge('h3', BBL, BTL, hidden),
    );

    // Three dimension labels. A cube is not a special case here — the
    // generator simply passes the same value for l, h and d, and all three
    // are drawn. That repetition is the point: it is the visual cue that
    // makes 6s^2 obvious rather than something to be recalled, the same
    // argument as the tick marks on the isosceles figures.
    if (fig.l) nodes.push(figLabel('l', 133, 181, fig.l, 'middle', labelColor('l')));
    if (fig.h) nodes.push(figLabel('h', 48, 116, fig.h, 'end', labelColor('h')));
    // Sits just outside the midpoint of the bottom-right receding edge,
    // pushed along that edge's outward normal into clear space. .fig-svg has
    // overflow: visible, so a long label here is not clipped.
    if (fig.d) nodes.push(figLabel('d', 223 + OFF / 2, 172 - OFF / 2, fig.d, 'start', labelColor('d')));

    // The space diagonal, front-bottom-left to back-top-right (Haese 8E), and
    // with `baseDiagonal` the floor's diagonal under it, dashed as the
    // construction line it is: the first of the two right triangles. Every
    // part of the front face has a hidden edge or a diagonal near it, so
    // the label takes the narrow strip above the diagonal, right of the
    // hidden vertical edge, with a halo in case a long label grazes a line.
    if (fig.baseDiagonal) nodes.push(edge('bd', FBL, BBR, { strokeDasharray: '6 6', strokeWidth: 2 }));
    if (fig.diagonal) {
      nodes.push(edge('sd', FBL, BTR, { strokeWidth: 2.5 }));
      nodes.push(
        <g key="sdh" stroke="var(--ground)" strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
          {figLabel('sdl', 112, 84, fig.diagonal, 'start', labelColor('diagonal'))}
        </g>
      );
    }

    return solidWrap(nodes, 300, 195, 'cb');
  }

  if (fig.type === 'number-line') {
    // A number line, Haese 2C: integers from `min` to `max`, ticked and
    // numbered, arrows at both ends.
    //   set  { parts: [{ from, to, fromIn, toIn }] }, real intervals drawn
    //        thick on the line. An end is a filled circle when included
    //        (fromIn / toIn) and an open one when not; `from: null` or
    //        `to: null` runs the interval off that end, to the arrow.
    // Drawn to the data, like the other data displays: the circles sit on
    // the numbers they stand for.
    // The right margin is wider, for the x that names the line.
    const W = 480, H = 92, PADL = 26, PADR = 46, AY = 40;
    const span = Math.max(1, fig.max - fig.min);
    const u = (W - PADL - PADR) / span;
    const X = (v) => PADL + (v - fig.min) * u;
    const nodes = [
      figLine('ax', 6, AY, W - 6, AY, { strokeWidth: 2.5 }),
      arrowHead('al', 2, AY, -1, 0, 'var(--ink)', 12),
      arrowHead('ar', W - 2, AY, 1, 0, 'var(--ink)', 12),
    ];
    for (let v = fig.min; v <= fig.max; v += 1) {
      nodes.push(figLine(`t${v}`, X(v), AY - 7, X(v), AY + 7, { strokeWidth: 2 }));
      nodes.push(figLabel(`n${v}`, X(v), AY + 32, String(v).replace('-', '−'), 'middle'));
    }
    const drawSet = (s, ink, key) => {
      if (!s) return;
      (s.parts ?? []).forEach((p, i) => {
        const x1 = p.from === null || p.from === undefined ? 10 : X(p.from);
        const x2 = p.to === null || p.to === undefined ? W - 10 : X(p.to);
        nodes.push(figLine(`${key}p${i}`, x1, AY, x2, AY, { stroke: ink, strokeWidth: 7 }));
        if (p.from === null || p.from === undefined) nodes.push(arrowHead(`${key}pl${i}`, 2, AY, -1, 0, ink, 16));
        if (p.to === null || p.to === undefined) nodes.push(arrowHead(`${key}pr${i}`, W - 2, AY, 1, 0, ink, 16));
        [[p.from, p.fromIn], [p.to, p.toIn]].forEach(([v, inc], j) => {
          if (v === null || v === undefined) return;
          nodes.push(<circle key={`${key}c${i}${j}`} cx={X(v)} cy={AY} r={8} fill={inc ? ink : 'var(--ground)'} stroke={ink} strokeWidth={3} />);
        });
      });
    };
    drawSet(fig.set, 'var(--ink)', 's');
    nodes.push(figLabel('xl', W - 10, AY + 32, 'x', 'end'));
    // A long thin drawing: given nearly the slot's full width, or its
    // numbers are too small to read.
    return svgWrap(nodes, W, H, 'nl');
  }

  if (fig.type === 'cylinder') {
    // Upright, following Haese p235 rather than Rayner's horizontal p143
    // drawing: standing on end puts h against a true vertical edge, which is
    // the same reason the cuboid uses oblique — figLabel only draws
    // horizontal text.
    const RX = 62, RY = 18, CX = 105, TOP = 42, BOT = 195;
    const L = CX - RX, R = CX + RX;
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      // Far half of the base, hidden behind the body.
      <path key="bb" d={`M ${L} ${BOT} A ${RX} ${RY} 0 0 1 ${R} ${BOT}`} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 6" />,
      <path key="bf" d={`M ${L} ${BOT} A ${RX} ${RY} 0 0 0 ${R} ${BOT}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('sl', L, TOP, L, BOT),
      figLine('sr', R, TOP, R, BOT),
      <ellipse key="top" cx={CX} cy={TOP} rx={RX} ry={RY} fill="none" stroke="var(--ink)" strokeWidth={3} />,
    ];
    // An inner rim ellipse is how both textbooks show a cylinder that is open
    // at the top (hollow, or a can with one end). The instruction still says
    // so in words — this supports it rather than replacing it.
    if (fig.openTop) {
      nodes.push(<ellipse key="rim" cx={CX} cy={TOP} rx={RX * 0.84} ry={RY * 0.84} fill="none" stroke="var(--ink)" strokeWidth={2} />);
    }
    // The label sits above the ellipse's own crest (TOP - RY), not just above
    // the diameter line at TOP — at font-size 20 a fixed 8-unit offset from
    // the line lands the text on top of the curve itself.
    if (fig.diameter) {
      nodes.push(figLine('dl', L, TOP, R, TOP, { strokeWidth: 2 }));
      nodes.push(figLabel('dv', CX, TOP - RY - 8, fig.diameter, 'middle', col('diameter')));
    } else if (fig.r) {
      nodes.push(figLine('rl', CX, TOP, R, TOP, { strokeWidth: 2 }));
      nodes.push(<circle key="rc" cx={CX} cy={TOP} r={3} fill="var(--ink)" />);
      nodes.push(figLabel('rv', CX + RX / 2, TOP - RY - 8, fig.r, 'middle', col('r')));
    }
    if (fig.h) nodes.push(figLabel('hv', L - 10, (TOP + BOT) / 2 + 5, fig.h, 'end', col('h')));
    // A rod from the bottom rim on the left to the top rim on the right
    // (Haese 8E Example 17): the longest straight line inside. Its label sits
    // inside, above-left of the line, where it clears both sides (below-right
    // of it, the body is too narrow for "24 cm" before the right side).
    if (fig.diagonal) {
      nodes.push(figLine('dg', L, BOT, R, TOP, { strokeWidth: 2.5 }));
      nodes.push(figLabel('dgl', CX - 23, (TOP + BOT) / 2 - 18, fig.diagonal, 'middle', col('diagonal')));
    }
    return solidWrap(nodes, 210, 240, 'cy');
  }

  if (fig.type === 'compound-solid') {
    // Two solids joined, Haese 11E, drawn upright like the cylinder and
    // cone figures, every circular face an ellipse with its hidden half
    // dashed. `shape` picks the pair:
    //   cylinder-cone        a cone on a cylinder (Haese Example 14)
    //   cylinder-hemisphere  a hemisphere on a cylinder (the observatory)
    //   cylinder-cylinder    a narrower cylinder on a wider one
    //   cone-hemisphere      a hemisphere on an upside-down cone (an ice
    //                        cream, Haese 11E Q4)
    //   tube                 a cylinder with a cylinder taken out of it
    //                        (the tank, Haese Example 15)
    // Labels, each a plain string, drawn when present:
    //   r, diameter  the radius (or diameter) of the main circular face
    //   h            the cylinder's height
    //   coneH        the cone's perpendicular height, dashed, with a right angle
    //   slant        the cone's slant height, beside its right side
    //   r2, h2       the narrow cylinder's radius and height
    //   inner        the hole's radius (tube)
    //   thickness    the tube's wall, across the rim on the right
    // `unknown` names the label in the slot colour. Schematic: the drawing
    // is the same whatever the numbers.
    const RX = 62, RY = 18, CX = 115;
    const L = CX - RX, R = CX + RX;
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [];
    const dashed = { strokeDasharray: '6 6', strokeWidth: 2 };
    /** An ellipse of half-width rx at y, its back half dashed. */
    const ring = (key, y, rx, ry, backHidden = true) => [
      <path key={`${key}b`} d={`M ${CX - rx} ${y} A ${rx} ${ry} 0 0 1 ${CX + rx} ${y}`} fill="none" stroke="var(--ink)" strokeWidth={backHidden ? 2 : 3} strokeDasharray={backHidden ? '6 6' : undefined} />,
      <path key={`${key}f`} d={`M ${CX - rx} ${y} A ${rx} ${ry} 0 0 0 ${CX + rx} ${y}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
    ];
    /** A cylinder's body between top and bot, with its base drawn. */
    const body = (key, top, bot, rx, ry) => [
      ...ring(`${key}base`, bot, rx, ry),
      figLine(`${key}l`, CX - rx, top, CX - rx, bot),
      figLine(`${key}r`, CX + rx, top, CX + rx, bot),
    ];
    const radiusAt = (key, y, rx, text, labelY, k) => {
      nodes.push(figLine(`${key}l`, CX, y, CX + rx, y, { strokeWidth: 2 }));
      nodes.push(<circle key={`${key}c`} cx={CX} cy={y} r={3} fill="var(--ink)" />);
      nodes.push(figLabel(`${key}v`, CX + rx / 2, labelY, text, 'middle', col(k)));
    };
    const baseLabel = (bot) => {
      if (fig.diameter) {
        nodes.push(figLine('dl', L, bot, R, bot, { strokeWidth: 2 }));
        nodes.push(figLabel('dv', CX, bot + RY + 21, fig.diameter, 'middle', col('diameter')));
      } else if (fig.r) radiusAt('r', bot, RX, fig.r, bot + RY + 21, 'r');
    };
    const heightLabel = (key, x, top, bot, text) => nodes.push(figLabel(key, x - 10, (top + bot) / 2 + 5, text, 'end', col(key === 'hv' ? 'h' : key === 'h2v' ? 'h2' : 'coneH')));
    let H;

    if (fig.shape === 'cylinder-cone' || fig.shape === 'cylinder-hemisphere') {
      const APEX = 24;
      const JOIN = fig.shape === 'cylinder-cone' ? 104 : APEX + RX;
      const BOT = JOIN + 110;
      nodes.push(...body('c', JOIN, BOT, RX, RY), ...ring('j', JOIN, RX, RY));
      if (fig.shape === 'cylinder-cone') {
        nodes.push(figLine('s1', CX, APEX, L, JOIN), figLine('s2', CX, APEX, R, JOIN));
        if (fig.coneH) {
          nodes.push(figLine('ch', CX, APEX, CX, JOIN, dashed));
          nodes.push(<path key="ra" d={`M ${CX} ${JOIN - 12} L ${CX + 12} ${JOIN - 12} L ${CX + 12} ${JOIN}`} fill="none" stroke="var(--ink)" strokeWidth={2} />);
          heightLabel('chv', CX - RX / 2 - 6, APEX, JOIN, fig.coneH);
        }
        if (fig.slant) nodes.push(figLabel('sv', (CX + R) / 2 + 14, (APEX + JOIN) / 2, fig.slant, 'start', col('slant')));
      } else {
        nodes.push(<path key="dome" d={`M ${L} ${JOIN} A ${RX} ${RX} 0 0 1 ${R} ${JOIN}`} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      }
      if (fig.h) heightLabel('hv', L, JOIN, BOT, fig.h);
      baseLabel(BOT);
      H = BOT + RY + 30;
    } else if (fig.shape === 'cone-hemisphere') {
      const JOIN = 24 + RX, TIP = JOIN + 130;
      nodes.push(<path key="dome" d={`M ${L} ${JOIN} A ${RX} ${RX} 0 0 1 ${R} ${JOIN}`} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      nodes.push(...ring('j', JOIN, RX, RY, false));
      nodes.push(figLine('s1', L, JOIN, CX, TIP), figLine('s2', R, JOIN, CX, TIP));
      if (fig.r) radiusAt('r', JOIN, RX, fig.r, JOIN - 10, 'r');
      if (fig.coneH) {
        nodes.push(figLine('ch', CX, JOIN, CX, TIP, dashed));
        nodes.push(<path key="ra" d={`M ${CX} ${JOIN + 12} L ${CX - 12} ${JOIN + 12} L ${CX - 12} ${JOIN}`} fill="none" stroke="var(--ink)" strokeWidth={2} />);
        heightLabel('chv', L, JOIN, TIP, fig.coneH);
      }
      if (fig.slant) nodes.push(figLabel('sv', (CX + R) / 2 + 14, (JOIN + TIP) / 2 + 10, fig.slant, 'start', col('slant')));
      H = TIP + 20;
    } else if (fig.shape === 'cylinder-cylinder') {
      const RX2 = 40, RY2 = 12;
      const TOP2 = 40, JOIN = 116, BOT = 216;
      // The ledge where they meet: the wide top, all of it seen, with the
      // narrow cylinder standing on it.
      nodes.push(...body('c', JOIN, BOT, RX, RY));
      nodes.push(<ellipse key="ledge" cx={CX} cy={JOIN} rx={RX} ry={RY} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      nodes.push(...body('n', TOP2, JOIN, RX2, RY2));
      nodes.push(<ellipse key="ntop" cx={CX} cy={TOP2} rx={RX2} ry={RY2} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      if (fig.r2) radiusAt('r2', TOP2, RX2, fig.r2, TOP2 - RY2 - 8, 'r2');
      if (fig.h2) heightLabel('h2v', CX - RX2, TOP2, JOIN, fig.h2);
      if (fig.h) heightLabel('hv', L, JOIN, BOT, fig.h);
      baseLabel(BOT);
      H = BOT + RY + 30;
    } else {
      // tube
      const TOP = 52, BOT = 205, RXI = 38, RYI = 11;
      nodes.push(...body('c', TOP, BOT, RX, RY));
      nodes.push(<ellipse key="top" cx={CX} cy={TOP} rx={RX} ry={RY} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      nodes.push(<ellipse key="hole" cx={CX} cy={TOP} rx={RXI} ry={RYI} fill="none" stroke="var(--ink)" strokeWidth={3} />);
      if (fig.inner) radiusAt('in', TOP, RXI, fig.inner, TOP - RY - 8, 'inner');
      if (fig.thickness) {
        nodes.push(figLine('tk', CX + RXI, TOP, R, TOP, { strokeWidth: 2 }));
        nodes.push(figLabel('tkv', R + 10, TOP + 6, fig.thickness, 'start', col('thickness')));
      }
      if (fig.h) heightLabel('hv', L, TOP, BOT, fig.h);
      baseLabel(BOT);
      H = BOT + RY + 30;
    }
    return solidWrap(nodes, 260, H, 'cs');
  }


  if (fig.type === 'cone') {
    const RX = 62, RY = 17, CX = 105, BASE = 178, APEX_Y = 28;
    const L = CX - RX, R = CX + RX;
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <path key="bb" d={`M ${L} ${BASE} A ${RX} ${RY} 0 0 1 ${R} ${BASE}`} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 6" />,
      <path key="bf" d={`M ${L} ${BASE} A ${RX} ${RY} 0 0 0 ${R} ${BASE}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('s1', CX, APEX_Y, L, BASE),
      figLine('s2', CX, APEX_Y, R, BASE),
    ];
    // The perpendicular height is a construction line, not an edge, so it is
    // dashed and carries a right-angle mark where it meets the base — the
    // detail that tells a student which length Pythagoras actually uses.
    if (fig.h) {
      nodes.push(figLine('hl', CX, APEX_Y, CX, BASE, { strokeDasharray: '6 6', strokeWidth: 2 }));
      nodes.push(<path key="ra" d={`M ${CX} ${BASE - 12} L ${CX + 12} ${BASE - 12} L ${CX + 12} ${BASE}`} fill="none" stroke="var(--ink)" strokeWidth={2} />);
      // Sitting next to the dashed line, between it and the left slant,
      // doesn't work — the two lines are only ~60 units apart at their
      // widest and a label is routinely wider than that. Outside the base,
      // past L, is the only place with guaranteed clearance from both.
      nodes.push(figLabel('hv', L - 10, (APEX_Y + BASE) / 2 + 5, fig.h, 'end', col('h')));
    }
    // Same reasoning as the cylinder's top label: clear the base ellipse's
    // own lowest point (BASE + RY), not just the diameter line at BASE. The
    // label's own ascent (~18 units at this font size) has to fit in that
    // gap too, not just its baseline.
    if (fig.diameter) {
      nodes.push(figLine('dl', L, BASE, R, BASE, { strokeWidth: 2 }));
      nodes.push(figLabel('dv', CX, BASE + RY + 21, fig.diameter, 'middle', col('diameter')));
    } else if (fig.r) {
      nodes.push(figLine('rl', CX, BASE, R, BASE, { strokeWidth: 2 }));
      nodes.push(figLabel('rv', CX + RX / 2, BASE + RY + 21, fig.r, 'middle', col('r')));
    }
    // Slant height sits just outside the right-hand slant, pushed along that
    // edge's outward normal.
    if (fig.l) nodes.push(figLabel('lv', 151, 97, fig.l, 'start', col('l')));
    return solidWrap(nodes, 210, 220, 'cn');
  }

  if (fig.type === 'sphere') {
    // A plain circle would be indistinguishable from the existing 'circle'
    // figure, which matters because both live in this app. The dashed far
    // half of the equator is what makes it read as a solid.
    const CX = 94, CY = 94, RAD = 72, ERY = 20;
    const L = CX - RAD, R = CX + RAD;
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <circle key="o" cx={CX} cy={CY} r={RAD} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      <path key="eb" d={`M ${L} ${CY} A ${RAD} ${ERY} 0 0 1 ${R} ${CY}`} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 6" />,
      <path key="ef" d={`M ${L} ${CY} A ${RAD} ${ERY} 0 0 0 ${R} ${CY}`} fill="none" stroke="var(--ink)" strokeWidth={2} />,
    ];
    // Clears the sphere's own outline (its topmost point is CY - RAD, well
    // above the equator line at CY) rather than just the equator line.
    if (fig.diameter) {
      nodes.push(figLine('dl', L, CY, R, CY, { strokeWidth: 2 }));
      nodes.push(figLabel('dv', CX, CY - RAD - 8, fig.diameter, 'middle', col('diameter')));
    } else if (fig.r) {
      nodes.push(figLine('rl', CX, CY, R, CY, { strokeWidth: 2 }));
      nodes.push(<circle key="c" cx={CX} cy={CY} r={4} fill="var(--ink)" />);
      nodes.push(figLabel('rv', CX + RAD / 2, CY - RAD - 8, fig.r, 'middle', col('r')));
    }
    return solidWrap(nodes, 190, 190, 'sp');
  }

  if (fig.type === 'prism') {
    // Cross-section on the front face, length receding — the orientation both
    // textbooks use (Haese p241, Rayner p142). `shape` picks the cross-section:
    // a right-angled triangle, or a trapezium for the Cambridge exam version
    // (Haese p155 Q3, the gold bar).
    const OFF = [45, -45];
    const back = (p) => [p[0] + OFF[0], p[1] + OFF[1]];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const isTrap = fig.shape === 'trapezium';

    // Front face, anticlockwise from bottom-left. The triangle is right-angled
    // at its bottom-left corner so b and ht sit on true horizontal/vertical
    // edges; the trapezium's parallel sides are its top and bottom.
    const front = isTrap
      ? [[45, 165], [175, 165], [160, 90], [60, 90]]
      : [[55, 165], [165, 165], [55, 75]];
    const rear = front.map(back);
    const pts = (ps) => ps.map((p) => p.join(',')).join(' ');
    const nodes = [];

    if (fig.crossSection) {
      nodes.push(<polygon key="xs" points={pts(front)} fill={color} fillOpacity={0.12} stroke="none" />);
    }

    // Front outline is always whole. Of the rear outline, only the edges that
    // touch the hidden vertex are dashed — that vertex is front[0]'s partner,
    // the one the body sits in front of.
    nodes.push(<polygon key="fp" points={pts(front)} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />);
    for (let i = 0; i < rear.length; i++) {
      const j = (i + 1) % rear.length;
      const hiddenEdge = i === 0 || j === 0;
      nodes.push(figLine(`r${i}`, rear[i][0], rear[i][1], rear[j][0], rear[j][1],
        hiddenEdge ? { strokeDasharray: '6 6', strokeWidth: 2 } : undefined));
    }
    front.forEach((p, i) => {
      const q = rear[i];
      nodes.push(figLine(`c${i}`, p[0], p[1], q[0], q[1],
        i === 0 ? { strokeDasharray: '6 6', strokeWidth: 2 } : undefined));
    });

    if (!isTrap) {
      // Right-angle mark at the triangle's corner, so it is clear which two
      // lengths Pythagoras applies to.
      nodes.push(<path key="ra" d="M55 151 L69 151 L69 165" fill="none" stroke="var(--ink)" strokeWidth={2} />);
    }

    if (isTrap) {
      // On the top face, right of the hidden edge that crosses it.
      if (fig.a) nodes.push(figLabel('la', 138, 80, fig.a, 'middle', col('a')));
      if (fig.b) nodes.push(figLabel('lb', 110, 188, fig.b, 'middle', col('b')));
      // Below the hidden back edge (y = 120), the one clear part of the face.
      if (fig.ht) nodes.push(figLine('hl', 88, 90, 88, 165, { strokeDasharray: '6 6', strokeWidth: 2 }));
      if (fig.ht) nodes.push(figLabel('lh', 95, 148, fig.ht, 'start', col('ht')));
      if (fig.L) nodes.push(figLabel('lL', 211, 157, fig.L, 'start', col('L')));
    } else {
      if (fig.b) nodes.push(figLabel('lb', 110, 188, fig.b, 'middle', col('b')));
      if (fig.ht) nodes.push(figLabel('lh', 45, 126, fig.ht, 'end', col('ht')));
      if (fig.hyp) nodes.push(figLabel('ly', 122, 112, fig.hyp, 'start', col('hyp')));
      if (fig.L) nodes.push(figLabel('lL', 201, 157, fig.L, 'start', col('L')));
    }
    if (fig.crossSectionLabel) {
      const cx = front.reduce((s, p) => s + p[0], 0) / front.length;
      const cy = front.reduce((s, p) => s + p[1], 0) / front.length;
      nodes.push(figLabel('xsl', cx, cy + 5, fig.crossSectionLabel, 'middle'));
    }
    return solidWrap(nodes, 280, 205, 'pr');
  }

  if (fig.type === 'pyramid') {
    // Square or rectangular base in oblique, apex above the base centre.
    const FL = [60, 175], FR = [200, 175], BR = [240, 135], BL = [100, 135];
    const CENTRE = [150, 155], APEX = [150, 30];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const dash = { strokeDasharray: '6 6', strokeWidth: 2 };
    const e = (k, p, q, extra) => figLine(k, p[0], p[1], q[0], q[1], extra);
    // BL is the occluded corner, so its three edges are the dashed ones.
    const nodes = [
      e('b1', FL, FR), e('b2', FR, BR),
      e('b3', BR, BL, dash), e('b4', BL, FL, dash),
      e('e1', FL, APEX), e('e2', FR, APEX), e('e3', BR, APEX),
      e('e4', BL, APEX, dash),
    ];
    if (fig.h) {
      nodes.push(e('hl', APEX, CENTRE, dash));
      nodes.push(<path key="ra" d={`M ${CENTRE[0]} ${CENTRE[1] - 13} L ${CENTRE[0] + 13} ${CENTRE[1] - 13} L ${CENTRE[0] + 13} ${CENTRE[1]}`} fill="none" stroke="var(--ink)" strokeWidth={2} />);
      nodes.push(figLabel('lh', 141, 100, fig.h, 'end', col('h')));
    }
    if (fig.l) {
      // Slant height runs to the midpoint of the RIGHT base edge, not the
      // front one — on the front edge its label would collide with h.
      const MID = [(FR[0] + BR[0]) / 2, (FR[1] + BR[1]) / 2];
      nodes.push(e('sl', APEX, MID));
      nodes.push(figLabel('ll', 202, 88, fig.l, 'start', col('l')));
    }
    if (fig.base) nodes.push(figLabel('lb', 130, 196, fig.base, 'middle', col('base')));
    if (fig.baseSide) nodes.push(figLabel('lbs', 232, 168, fig.baseSide, 'start', col('baseSide')));
    return solidWrap(nodes, 285, 215, 'py');
  }

  if (fig.type === 'angle-rays') {
    // 2-5 rays fanning out from a shared point (Haese 4A: angles on a line,
    // at a point, vertically opposite). `wrap` decides whether the gap
    // between the last ray and the first also gets an arc (closed, e.g.
    // angles at a point / vertically opposite) or not (open, e.g. a
    // straight line, whose two ends aren't "adjacent"). A falsy label
    // skips that gap's arc entirely — used when only some of the angles at
    // an intersection are actually part of the question.
    const { gapDegrees = [], labels = [], unknownIndex, wrap } = fig;
    let { rays } = fig;
    if (!Array.isArray(rays) || rays.length < 2) return null;
    // Same ray geometry, tighter box (182 vs 200) — ~10% bigger on screen
    // for the same reason the previous 230->200 tightening was: the SVG's
    // on-screen size is set by CSS (svgWrap's width/maxHeight), not by the
    // viewBox, so shrinking the box just lets the same geometry fill more
    // of that fixed on-screen area. .fig-svg has overflow: visible, so the
    // ~1px a ray's rounded cap can poke past the box at the four cardinal
    // directions isn't clipped.
    const cx = 91, cy = 91, R = 90;
    const toXY = (deg) => [cx + R * Math.cos((deg * Math.PI) / 180), cy + R * Math.sin((deg * Math.PI) / 180)];
    const nodes = [<circle key="pt" cx={cx} cy={cy} r={3} fill="var(--ink)" />];
    // Redraw the rays from the drawn gap sizes (drawnGaps), keeping the first
    // ray where the generator put it and turning the same way it does.
    const gaps = wrap ? rays.length : rays.length - 1;
    const trueGaps = gapDegrees.slice(0, gaps);
    const shownGaps = trueGaps.length === gaps ? drawnGaps(trueGaps) : trueGaps;
    if (shownGaps !== trueGaps) {
      const raw = ((rays[1] - rays[0]) % 360 + 360) % 360;
      const turn = Math.abs(raw - trueGaps[0]) < Math.abs(360 - raw - trueGaps[0]) ? 1 : -1;
      let at = rays[0];
      rays = [rays[0], ...shownGaps.slice(0, rays.length - 1).map((g) => (at += turn * g))];
    }
    rays.forEach((deg, i) => {
      const [x, y] = toXY(deg);
      nodes.push(<line key={`ray${i}`} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />);
    });
    for (let i = 0; i < gaps; i++) {
      const label = labels[i];
      if (!label) continue;
      const next = (i + 1) % rays.length;
      const labelColor = i === unknownIndex ? color : 'var(--ink)';
      nodes.push(...pointAngleMarker(cx, cy, rays[i], rays[next], shownGaps[i], label, `g${i}`, labelColor));
    }
    return svgWrap(nodes, 182, 182, 'ar');
  }

  if (fig.type === 'triangle') {
    // A plain scalene outline — distinct from right-triangle (no right-angle
    // mark) and isosceles-triangle (no symmetry) — for Haese 4B's angle sum
    // and exterior angle theorems. Reuses angleMarker for each vertex's
    // interior angle; a falsy label skips that vertex, same convention as
    // angle-rays. An optional exterior extension beyond B (drawn only when
    // exteriorLabel is given) covers the exterior-angle-theorem figure.
    // Default shape reads as acute/isosceles-ish regardless of the actual
    // angle values. `obtuseIndex` (numeric bands only — see the generator)
    // swaps in a second shape with one genuinely obtuse corner instead, so
    // an obtuse answer doesn't always get drawn as if it were acute; the
    // labelled vertex named by obtuseIndex lands on that obtuse corner, the
    // other two on the shape's two acute corners in index order.
    const ACUTE_TRI = [[20, 158], [215, 158], [130, 25]];
    const OBTUSE_CORNER = [250, 150], OBTUSE_ACUTE_A = [20, 150], OBTUSE_ACUTE_B = [280, 40];
    const { labels = [], unknownIndex, exteriorLabel, exteriorUnknown, obtuseIndex } = fig;
    let vertices = ACUTE_TRI;
    if (obtuseIndex === 0 || obtuseIndex === 1 || obtuseIndex === 2) {
      const acuteSlots = [OBTUSE_ACUTE_A, OBTUSE_ACUTE_B];
      vertices = [0, 1, 2].map((i) => (i === obtuseIndex ? OBTUSE_CORNER : acuteSlots.shift()));
    }
    const [TA, TB, TC] = vertices;
    const adjacent = [[TC, TB], [TA, TC], [TA, TB]];
    const nodes = [
      <polygon key="p" points={`${TA.join(',')} ${TB.join(',')} ${TC.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];
    // Tick-marking the two sides into the apex is the one visual cue that
    // tells the student the isosceles base-angles theorem even applies —
    // without it the figure looks like an ordinary scalene triangle with a
    // blank third corner. Only generateAnglesProblemSolving's
    // isosceles-exterior chain sets this; the ordinary triangle-angle-sum
    // and exterior-angle-theorem uses of this same figure never do.
    if (fig.isosceles) nodes.push(tickMark(TA, TC, 'l'), tickMark(TB, TC, 'r'));
    vertices.forEach((v, i) => {
      const label = labels[i];
      if (!label) return;
      const labelColor = i === unknownIndex ? color : 'var(--ink)';
      // Each label sits where its box fits inside the corner (fitAngleLabel),
      // leaning toward the lower side: a base corner's label stays low and
      // well inside the triangle instead of riding up into the sloping side,
      // which a sharp corner or a long Stretch expression used to cut off.
      const [p1, p2] = adjacent[i];
      nodes.push(...angleMarker(v, p1, p2, label, `tv${i}`, labelColor, { fit: true, prefer: preferLower(p1, p2), pad: 5 }));
    });
    if (exteriorLabel) {
      const dir = unitVec(TB[0] - TA[0], TB[1] - TA[1]);
      const D = [TB[0] + dir[0] * 60, TB[1] + dir[1] * 60];
      nodes.push(<line key="ext" x1={TB[0]} y1={TB[1]} x2={D[0]} y2={D[1]} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />);
      // Pulled hard toward the extended base (k = 1.5), so the label sits
      // down beside the line it is measured from rather than up by the side.
      nodes.push(...angleMarker(TB, D, TC, exteriorLabel, 'text', exteriorUnknown ? color : 'var(--ink)', { fit: true, prefer: 0, k: 1.5, pad: 5 }));
    }
    return svgWrap(nodes, 300, 180, 'tr');
  }

  // Any triangle, for the sine and cosine rules and the sine area formula
  // (Haese 29B-F). Sides and angles are both labelled, and either may be the
  // unknown.
  //
  //   angles        the triangle's true angles in degrees, [A, B, C]: used
  //                 only to choose the shape, never to scale it
  //   sides         labels for a, b, c (a is opposite A), or null
  //   angleLabels   labels for A, B, C ('38°', 'x'), or null
  //   vertices      vertex letters (['P', 'Q', 'R']), or omitted
  //   unknown       { side: i } or { angle: i }: that label in the slot colour
  //   mirror        flip left to right, for variety
  //
  // Schematic, like every figure here (CLAUDE.md 7), with one honesty rule.
  // There are two outlines, acute and obtuse, and the triangle's corners are
  // placed on them by size: the largest angle on the outline's largest
  // corner, and so on. So an obtuse angle is never drawn acute, and the
  // longest side is always drawn longest. Students use exactly those cues
  // (the largest angle faces the longest side), so the drawing must not
  // contradict them.
  if (fig.type === 'oblique-triangle') {
    const ACUTE = [[28, 172], [292, 172], [120, 28]];   // about 57°, 40°, 83°
    const OBTUSE = [[112, 170], [300, 170], [22, 42]];  // about 124°, 25°, 31°
    const W = 320;
    const angleAt = (P, i) => {
      const [a, b] = [P[(i + 1) % 3], P[(i + 2) % 3]];
      const u = unitVec(a[0] - P[i][0], a[1] - P[i][1]), v = unitVec(b[0] - P[i][0], b[1] - P[i][1]);
      return (Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) * 180) / Math.PI;
    };
    const truth = fig.angles ?? [60, 60, 60];
    const outline = Math.max(...truth) > 90 ? OBTUSE : ACUTE;
    // Corners of the outline, largest angle first; the triangle's vertices,
    // largest angle first; pair them off.
    const byOutline = [0, 1, 2].sort((i, j) => angleAt(outline, j) - angleAt(outline, i));
    const byTruth = [0, 1, 2].sort((i, j) => truth[j] - truth[i] || i - j);
    const P = [];
    byTruth.forEach((v, k) => { P[v] = outline[byOutline[k]]; });
    if (fig.mirror) P.forEach((p, i) => { P[i] = [W - p[0], p[1]]; });

    const G = [(P[0][0] + P[1][0] + P[2][0]) / 3, (P[0][1] + P[1][1] + P[2][1]) / 3];
    const tint = (kind, i) => (fig.unknown?.[kind] === i ? color : 'var(--ink)');
    const nodes = [
      <polygon key="t" points={P.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];

    // Side labels: at the midpoint of the side, pushed outward, further for
    // a side running up and down, since the text runs across it.
    const CHAR = 10.5;
    (fig.sides ?? []).forEach((text, i) => {
      if (!text) return;
      const [p, q] = [P[(i + 1) % 3], P[(i + 2) % 3]];
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      let [nx, ny] = unitVec(-(q[1] - p[1]), q[0] - p[0]);
      if (nx * (m[0] - G[0]) + ny * (m[1] - G[1]) < 0) { nx = -nx; ny = -ny; }
      const off = 13 + Math.abs(nx) * (String(text).length * CHAR) / 2;
      nodes.push(figLabel(`s${i}`, m[0] + nx * off, m[1] + ny * off + 7, text, 'middle', tint('side', i)));
    });

    // Angle arcs and labels inside each corner. A narrow corner gets a
    // wider arc and its label further in, or the label sits on the sides.
    (fig.angleLabels ?? []).forEach((text, i) => {
      if (!text) return;
      const V = P[i];
      const [a, b] = [P[(i + 1) % 3], P[(i + 2) % 3]];
      const u = unitVec(a[0] - V[0], a[1] - V[1]), v = unitVec(b[0] - V[0], b[1] - V[1]);
      const drawn = angleAt(P, i);
      const r = drawn < 35 ? 34 : drawn > 100 ? 20 : 26;
      const A = [V[0] + u[0] * r, V[1] + u[1] * r], B = [V[0] + v[0] * r, V[1] + v[1] * r];
      const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0;
      nodes.push(<path key={`a${i}`} d={`M ${A[0]} ${A[1]} A ${r} ${r} 0 0 ${sweep} ${B[0]} ${B[1]}`} fill="none" stroke={tint('angle', i)} strokeWidth={2.5} />);
      const bis = unitVec(u[0] + v[0], u[1] + v[1]);
      const label = plainAngleLabel(text);
      const d = r + 12 + label.length * (drawn < 35 ? 6 : 4.5);
      nodes.push(figLabel(`al${i}`, V[0] + bis[0] * d, V[1] + bis[1] * d + 6, label, 'middle', tint('angle', i), 18));
    });

    // Vertex letters, just outside each corner.
    (fig.vertices ?? []).forEach((text, i) => {
      if (!text) return;
      const out = unitVec(P[i][0] - G[0], P[i][1] - G[1]);
      nodes.push(figLabel(`v${i}`, P[i][0] + out[0] * 16, P[i][1] + out[1] * 16 + 7, text, 'middle', 'var(--ink)'));
    });

    return svgWrap(nodes, W, 200, 'ot');
  }

  // Two triangles sharing a side: quadrilateral ABCD cut by the diagonal BD,
  // for problems solved one triangle at a time (Haese 29F). Positions are
  // fixed and named A to D whatever letters are printed:
  //   vertices   letters printed at A, B, C, D (['P', 'Q', 'R', 'S'])
  //   sides      { AB, BC, CD, DA, BD }: labels, or omitted
  //   angles     { A, ABD, ADB, C, CBD, CDB }: labels, the corners at B and
  //              D split by the diagonal
  //   unknown    { side: 'CD' } or { angle: 'C' }: that label in the slot colour
  //   mirror     flip left to right
  //
  // Schematic, so the generator owns the honesty rule the single triangle
  // keeps for itself: within each triangle the true angles must rank as the
  // drawn ones do, and none may be obtuse. Drawn, they are
  //   ABD:  A 75.5 > ADB 57.4 > ABD 47.2
  //   BCD:  CBD 79.6 > C 58.4 > CDB 42.0
  if (fig.type === 'two-triangles') {
    const W = 340;
    const at = { A: [20, 186], B: [210, 196], C: [320, 64], D: [70, 28] };
    if (fig.mirror) Object.keys(at).forEach((k) => { at[k] = [W - at[k][0], at[k][1]]; });
    const tint = (kind, k) => (fig.unknown?.[kind] === k ? color : 'var(--ink)');
    const { A, B, C, D } = at;
    const nodes = [
      <polygon key="q" points={[A, B, C, D].map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      <line key="bd" x1={B[0]} y1={B[1]} x2={D[0]} y2={D[1]} stroke="var(--ink)" strokeWidth={3} />,
    ];

    // Side labels, pushed away from the centroid of the side's own triangle
    // (BD's away from ABD, so into BCD).
    const centroid = (...ps) => [ps.reduce((s, p) => s + p[0], 0) / ps.length, ps.reduce((s, p) => s + p[1], 0) / ps.length];
    const SIDES = { AB: [A, B, D], BC: [B, C, D], CD: [C, D, B], DA: [D, A, B], BD: [B, D, A] };
    Object.entries(SIDES).forEach(([k, [p, q, r]]) => {
      const text = fig.sides?.[k];
      if (!text) return;
      const G = centroid(p, q, r);
      const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      let [nx, ny] = unitVec(-(q[1] - p[1]), q[0] - p[0]);
      if (nx * (m[0] - G[0]) + ny * (m[1] - G[1]) < 0) { nx = -nx; ny = -ny; }
      const off = 13 + Math.abs(nx) * (String(text).length * 10.5) / 2;
      nodes.push(figLabel(`s${k}`, m[0] + nx * off, m[1] + ny * off + 7, text, 'middle', tint('side', k)));
    });

    // Angle arcs, each between the two rays that bound it.
    const CORNERS = { A: [A, B, D], ABD: [B, A, D], ADB: [D, A, B], C: [C, B, D], CBD: [B, C, D], CDB: [D, C, B] };
    Object.entries(CORNERS).forEach(([k, [V, p, q]]) => {
      const text = fig.angles?.[k];
      if (!text) return;
      const u = unitVec(p[0] - V[0], p[1] - V[1]), v = unitVec(q[0] - V[0], q[1] - V[1]);
      const drawn = (Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))) * 180) / Math.PI;
      const r = drawn < 50 ? 32 : 26;
      const P1 = [V[0] + u[0] * r, V[1] + u[1] * r], P2 = [V[0] + v[0] * r, V[1] + v[1] * r];
      const sweep = u[0] * v[1] - u[1] * v[0] > 0 ? 1 : 0;
      nodes.push(<path key={`a${k}`} d={`M ${P1[0]} ${P1[1]} A ${r} ${r} 0 0 ${sweep} ${P2[0]} ${P2[1]}`} fill="none" stroke={tint('angle', k)} strokeWidth={2.5} />);
      const bis = unitVec(u[0] + v[0], u[1] + v[1]);
      const label = plainAngleLabel(text);
      const d = r + 12 + label.length * (drawn < 50 ? 6 : 4.5);
      nodes.push(figLabel(`al${k}`, V[0] + bis[0] * d, V[1] + bis[1] * d + 6, label, 'middle', tint('angle', k), 18));
    });

    // Vertex letters, outside each corner.
    const G = centroid(A, B, C, D);
    ['A', 'B', 'C', 'D'].forEach((k, i) => {
      const text = fig.vertices?.[i];
      if (!text) return;
      const out = unitVec(at[k][0] - G[0], at[k][1] - G[1]);
      nodes.push(figLabel(`v${k}`, at[k][0] + out[0] * 16, at[k][1] + out[1] * 16 + 7, text, 'middle', 'var(--ink)'));
    });

    return svgWrap(nodes, W, 220, 'tt');
  }

  // Two similar shapes side by side (Similarity, Haese 18A-B, Rayner 7.4):
  //   shape     'triangle' or 'rectangle'
  //   left, right  { sides, vertices?, area?, big? } for each shape. A
  //             triangle's sides[i] is opposite vertices[i]; a rectangle's
  //             sides are [width, height]. `big` marks the larger one, drawn
  //             larger. `area` is written inside.
  //   turn      how the right shape is turned: 'none', 'rotate' (half a
  //             turn), 'flip' (reflected) or, for a rectangle, 'quarter'
  //   unknown   { side: 'left' | 'right', index } or { area: 'left' | 'right' }
  // Schematic: one outline, its sides ranked as the generator ranks the
  // true sides (triangle: side 1 longest, then 0, then 2; rectangle: width
  // longer). Triangle corners carry matching angle marks, one arc at vertex
  // 1 and two at vertex 2, so a turned copy still shows which corners match.
  if (fig.type === 'similar-pair') {
    const tri = fig.shape === 'triangle';
    const UNIT = tri ? [[0.35, 0], [0, 1], [1.2, 1]] : [[0, 0], [1, 0], [1, 0.6], [0, 0.6]];
    const nodes = [];
    const placed = [];
    let xCursor = 64;   // room for a side label left of the first shape
    // A rectangle is drawn wide enough to hold its area label, the larger of
    // the pair still visibly larger. A triangle's area sits underneath.
    const areaLen = tri ? 0 : Math.max(0, ...['left', 'right'].map((k) => String(fig[k]?.area ?? '').length));
    const areaW = areaLen ? areaLen * 10.5 + 30 : 0;
    const sizes = ['left', 'right'].map((k) => (fig[k]?.big ? Math.max(150, areaW * 1.3) : Math.max(92, areaW)));
    const baseY = 30 + Math.max(...sizes) * (tri ? 1 : 0.6) + (fig.turn === 'quarter' ? 60 : 0);
    ['left', 'right'].forEach((which, w) => {
      const s = fig[which] ?? {};
      const sz = sizes[w];
      let pts = UNIT.map(([x, y]) => [x * sz, y * sz]);
      const turn = which === 'right' ? (fig.turn ?? 'none') : 'none';
      const cx = (Math.min(...pts.map((p) => p[0])) + Math.max(...pts.map((p) => p[0]))) / 2;
      const cy = (Math.min(...pts.map((p) => p[1])) + Math.max(...pts.map((p) => p[1]))) / 2;
      if (turn === 'rotate') pts = pts.map(([x, y]) => [2 * cx - x, 2 * cy - y]);
      if (turn === 'flip') pts = pts.map(([x, y]) => [2 * cx - x, y]);
      if (turn === 'quarter') pts = pts.map(([x, y]) => [cx - (y - cy), cy + (x - cx)]);
      const minX = Math.min(...pts.map((p) => p[0])), maxY = Math.max(...pts.map((p) => p[1]));
      pts = pts.map(([x, y]) => [x - minX + xCursor, y - maxY + baseY]);
      // Room between the shapes for a side label on either.
      xCursor = Math.max(...pts.map((p) => p[0])) + 100;
      placed.push({ which, pts, s });
    });
    const tint = (kind, which, index) => {
      const u = fig.unknown ?? {};
      if (kind === 'side') return u.side === which && u.index === index ? color : 'var(--ink)';
      return u.area === which ? color : 'var(--ink)';
    };
    placed.forEach(({ which, pts, s }) => {
      const G = [pts.reduce((t, p) => t + p[0], 0) / pts.length, pts.reduce((t, p) => t + p[1], 0) / pts.length];
      nodes.push(<polygon key={`${which}p`} points={pts.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />);
      // Side k of a triangle joins the two vertices other than k; a
      // rectangle's width is its first edge (and opposite), height its second.
      const sideEnds = tri ? [[1, 2], [2, 0], [0, 1]] : [[3, 2], [0, 3]];
      (s.sides ?? []).forEach((text, k) => {
        if (!text) return;
        const [p, q] = sideEnds[k].map((i) => pts[i]);
        const m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        let [nx, ny] = unitVec(-(q[1] - p[1]), q[0] - p[0]);
        if (nx * (m[0] - G[0]) + ny * (m[1] - G[1]) < 0) { nx = -nx; ny = -ny; }
        const off = 13 + Math.abs(nx) * (String(text).length * 10.5) / 2;
        nodes.push(figLabel(`${which}s${k}`, m[0] + nx * off, m[1] + ny * off + 7, text, 'middle', tint('side', which, k)));
      });
      if (tri) {
        // Matching corners: one arc at vertex 1, two at vertex 2.
        [[1, [24]], [2, [22, 29]]].forEach(([v, radii]) => {
          const V = pts[v];
          const [a, b] = [pts[(v + 1) % 3], pts[(v + 2) % 3]];
          const u = unitVec(a[0] - V[0], a[1] - V[1]), t = unitVec(b[0] - V[0], b[1] - V[1]);
          const sweep = u[0] * t[1] - u[1] * t[0] > 0 ? 1 : 0;
          radii.forEach((r, j) => nodes.push(<path key={`${which}a${v}${j}`} d={`M ${V[0] + u[0] * r} ${V[1] + u[1] * r} A ${r} ${r} 0 0 ${sweep} ${V[0] + t[0] * r} ${V[1] + t[1] * r}`} fill="none" stroke="var(--ink)" strokeWidth={2.5} />));
        });
        (s.vertices ?? []).forEach((text, v) => {
          const out = unitVec(pts[v][0] - G[0], pts[v][1] - G[1]);
          nodes.push(figLabel(`${which}v${v}`, pts[v][0] + out[0] * 16, pts[v][1] + out[1] * 16 + 7, text, 'middle', 'var(--ink)'));
        });
      }
      // An area sits inside a rectangle; a triangle is too narrow for it, so
      // there it goes underneath, below any label on the bottom side.
      if (s.area) {
        const maxY = Math.max(...pts.map((p) => p[1]));
        nodes.push(tri
          ? figLabel(`${which}ar`, G[0], maxY + 48, s.area, 'middle', tint('area', which))
          : figLabel(`${which}ar`, G[0], G[1] + 7, s.area, 'middle', tint('area', which)));
      }
    });
    const W = xCursor - 40, H = baseY + (tri && (fig.left?.area || fig.right?.area) ? 64 : 40);
    return svgWrap(nodes, Math.round(W), Math.round(H), 'sp');
  }

  // One triangle inside another (the A shape) or two meeting at a point (the
  // X shape), with a pair of parallel sides (Similarity, Haese 18B):
  //   kind      'A': D on AB, E on AC, DE parallel to BC
  //             'X': AD and BE cross at C, AB parallel to ED
  //   vertices  letters for A, B, C, D, E, in that order
  //   labels    by segment: A shape AD, DB, AB, AE, EC, AC, DE, BC;
  //             X shape AC, CD, BC, CE, AB, DE. A whole side of the A shape
  //             (AB, AC) is labelled on a dimension line further out than
  //             its parts.
  //   unknown   the segment whose label takes the slot colour
  // Schematic: fixed outlines, mirrored at random.
  if (fig.type === 'similar-triangles') {
    const W = 330, H = 230;
    // X: C divides AD and BE in the ratio 1 : 1.8, so ED is AB enlarged.
    const P = fig.kind === 'X'
      ? { A: [40, 28], B: [150, 28], C: [118, 88], D: [258.4, 196], E: [60.4, 196] }
      : { A: [150, 22], B: [40, 204], C: [292, 204], D: [100, 105], E: [216, 105] };
    if (fig.mirror) Object.keys(P).forEach((k) => { P[k] = [W - P[k][0], P[k][1]]; });
    const seg = (a, b, key) => <line key={key} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" />;
    const nodes = fig.kind === 'X'
      ? [seg('A', 'B', 'ab'), seg('E', 'D', 'ed'), seg('A', 'D', 'ad'), seg('B', 'E', 'be')]
      : [seg('A', 'B', 'ab'), seg('A', 'C', 'ac'), seg('B', 'C', 'bc'), seg('D', 'E', 'de')];
    // Parallel arrows on the two parallel sides.
    // On the X shape the parallel sides' labels sit at their middles, so
    // the arrows go a third of the way along instead.
    const at = fig.kind === 'X' ? 0.3 : 0.5;
    const arrow = (a, b, key) => {
      const m = [P[a][0] + (P[b][0] - P[a][0]) * at, P[a][1] + (P[b][1] - P[a][1]) * at];
      const u = unitVec(P[b][0] - P[a][0], P[b][1] - P[a][1]);
      const tip = [m[0] + u[0] * 7, m[1] + u[1] * 7];
      const n = [-u[1], u[0]];
      return <path key={key} d={`M ${tip[0] - u[0] * 11 + n[0] * 7} ${tip[1] - u[1] * 11 + n[1] * 7} L ${tip[0]} ${tip[1]} L ${tip[0] - u[0] * 11 - n[0] * 7} ${tip[1] - u[1] * 11 - n[1] * 7}`} fill="none" stroke="var(--ink)" strokeWidth={2.5} />;
    };
    const flipDir = fig.mirror ? -1 : 1;
    if (fig.kind === 'X') nodes.push(arrow(flipDir > 0 ? 'A' : 'B', flipDir > 0 ? 'B' : 'A', 'pa1'), arrow(flipDir > 0 ? 'E' : 'D', flipDir > 0 ? 'D' : 'E', 'pa2'));
    else nodes.push(arrow(flipDir > 0 ? 'D' : 'E', flipDir > 0 ? 'E' : 'D', 'pa1'), arrow(flipDir > 0 ? 'B' : 'C', flipDir > 0 ? 'C' : 'B', 'pa2'));

    const tint = (k) => (fig.unknown === k ? color : 'var(--ink)');
    // A label beside a segment, pushed away from a reference point by `push`.
    const G = fig.kind === 'X' ? P.C : [(P.A[0] + P.B[0] + P.C[0]) / 3, (P.A[1] + P.B[1] + P.C[1]) / 3];
    const beside = (key, a, b, text, push = 13, away = G) => {
      const m = [(P[a][0] + P[b][0]) / 2, (P[a][1] + P[b][1]) / 2];
      let [nx, ny] = unitVec(-(P[b][1] - P[a][1]), P[b][0] - P[a][0]);
      if (nx * (m[0] - away[0]) + ny * (m[1] - away[1]) < 0) { nx = -nx; ny = -ny; }
      const off = push + Math.abs(nx) * (String(text).length * 10.5) / 2;
      return figLabel(key, m[0] + nx * off, m[1] + ny * off + 7, text, 'middle', tint(key));
    };
    const L = fig.labels ?? {};
    if (fig.kind === 'X') {
      const away = { AB: P.C, DE: P.C };
      ['AC', 'CD', 'BC', 'CE'].forEach((k) => {
        if (!L[k]) return;
        // Along a crossing line, push to the side away from the other line.
        const other = k === 'AC' ? P.B : k === 'CD' ? P.E : k === 'BC' ? P.A : P.D;
        nodes.push(beside(k, k[0], k[1], L[k], 13, other));
      });
      ['AB', 'DE'].forEach((k) => { if (L[k]) nodes.push(beside(k, k[0], k[1], L[k], 13, away[k])); });
    } else {
      // Parts first, then whole sides on a dimension line further out.
      ['AD', 'DB', 'AE', 'EC'].forEach((k) => { if (L[k]) nodes.push(beside(k, k[0], k[1], L[k])); });
      ['AB', 'AC'].forEach((k) => {
        if (!L[k]) return;
        const [a, b] = [P[k[0]], P[k[1]]];
        const u = unitVec(b[0] - a[0], b[1] - a[1]);
        let n = [-u[1], u[0]];
        const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
        if (n[0] * (m[0] - G[0]) + n[1] * (m[1] - G[1]) < 0) n = [-n[0], -n[1]];
        const partsLabelled = (k === 'AB' ? L.AD || L.DB : L.AE || L.EC);
        const d = partsLabelled ? 64 : 18;
        const a2 = [a[0] + n[0] * d, a[1] + n[1] * d], b2 = [b[0] + n[0] * d, b[1] + n[1] * d];
        nodes.push(<line key={`${k}dim`} x1={a2[0]} y1={a2[1]} x2={b2[0]} y2={b2[1]} stroke="var(--ink)" strokeWidth={1.5} />);
        [a2, b2].forEach((p, j) => nodes.push(<line key={`${k}t${j}`} x1={p[0] - n[0] * 6} y1={p[1] - n[1] * 6} x2={p[0] + n[0] * 6} y2={p[1] + n[1] * 6} stroke="var(--ink)" strokeWidth={1.5} />));
        const mm = [(a2[0] + b2[0]) / 2, (a2[1] + b2[1]) / 2];
        const off = 12 + Math.abs(n[0]) * (String(L[k]).length * 10.5) / 2;
        nodes.push(figLabel(k, mm[0] + n[0] * off, mm[1] + n[1] * off + 7, L[k], 'middle', tint(k)));
      });
      // DE inside, just above the line; BC below.
      if (L.DE) nodes.push(figLabel('DE', (P.D[0] + P.E[0]) / 2, P.D[1] + 24, L.DE, 'middle', tint('DE')));
      if (L.BC) nodes.push(figLabel('BC', (P.B[0] + P.C[0]) / 2, P.B[1] + 26, L.BC, 'middle', tint('BC')));
    }
    // Vertex letters.
    const VC = fig.kind === 'X' ? P.C : G;
    ['A', 'B', 'C', 'D', 'E'].forEach((k, i) => {
      const text = fig.vertices?.[i];
      if (!text) return;
      let out = unitVec(P[k][0] - VC[0], P[k][1] - VC[1]);
      // The crossing point's letter goes in the narrow wedge below it, where
      // no side's label is.
      if (fig.kind === 'X' && k === 'C') out = [0, 1.9];
      if (fig.kind !== 'X' && (k === 'D' || k === 'E')) out = [k === 'D' ? -1 : 1, 0].map((v, j) => (j === 0 ? v * (fig.mirror ? -1 : 1) : -0.3));
      nodes.push(figLabel(`v${k}`, P[k][0] + out[0] * 16, P[k][1] + out[1] * 16 + 7, text, 'middle', 'var(--ink)'));
    });
    return svgWrap(nodes, W, H + 20, 'st');
  }

  // Two similar solids, small and large (Similarity, Haese 18D):
  //   solid    'cylinder', 'cuboid' or 'cone'
  //   left, right  { length, value, big }: `length` labels the height,
  //            `value` (an area or volume, or 'x') is written underneath;
  //            two values joined by ', ' go one under the other
  //   unknown  'left' | 'right' | 'left-length' | 'right-length'
  if (fig.type === 'similar-solids') {
    const nodes = [];
    const line = (key, a, b, extra = {}) => <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink)" strokeWidth={3} strokeLinecap="round" {...extra} />;
    const hidden = { strokeDasharray: '6 6', strokeWidth: 2 };
    let x = 20;
    const base = 230;
    const tint = (k) => (fig.unknown === k ? color : 'var(--ink)');
    ['left', 'right'].forEach((which) => {
      const s = fig[which] ?? {};
      const k = s.big ? 1 : 0.62;
      let width = 0, top = 0, hx = 0;
      if (fig.solid === 'cuboid') {
        const w = 120 * k, h = 90 * k, d = 40 * k;
        const FBL = [x, base], FBR = [x + w, base], FTR = [x + w, base - h], FTL = [x, base - h];
        const o = [d, -d];
        const B = (p) => [p[0] + o[0], p[1] + o[1]];
        nodes.push(line(`${which}1`, FBL, FBR), line(`${which}2`, FBR, FTR), line(`${which}3`, FTR, FTL), line(`${which}4`, FTL, FBL),
          line(`${which}5`, FBR, B(FBR)), line(`${which}6`, FTR, B(FTR)), line(`${which}7`, FTL, B(FTL)), line(`${which}8`, B(FTL), B(FTR)), line(`${which}9`, B(FBR), B(FTR)),
          line(`${which}h1`, FBL, B(FBL), hidden), line(`${which}h2`, B(FBL), B(FBR), hidden), line(`${which}h3`, B(FBL), B(FTL), hidden));
        width = w + d; top = base - h - d; hx = x - 10;
      } else {
        const RX = 50 * k, RY = 14 * k, h = (fig.solid === 'cone' ? 130 : 110) * k;
        const CX = x + RX;
        nodes.push(
          <path key={`${which}bb`} d={`M ${CX - RX} ${base} A ${RX} ${RY} 0 0 1 ${CX + RX} ${base}`} fill="none" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 6" />,
          <path key={`${which}bf`} d={`M ${CX - RX} ${base} A ${RX} ${RY} 0 0 0 ${CX + RX} ${base}`} fill="none" stroke="var(--ink)" strokeWidth={3} />,
        );
        if (fig.solid === 'cone') {
          nodes.push(line(`${which}s1`, [CX, base - h], [CX - RX, base]), line(`${which}s2`, [CX, base - h], [CX + RX, base]));
        } else {
          nodes.push(line(`${which}s1`, [CX - RX, base - h], [CX - RX, base]), line(`${which}s2`, [CX + RX, base - h], [CX + RX, base]),
            <ellipse key={`${which}t`} cx={CX} cy={base - h} rx={RX} ry={RY} fill="none" stroke="var(--ink)" strokeWidth={3} />);
        }
        width = 2 * RX; top = base - h - RY; hx = CX - RX - 10;
      }
      const h0 = fig.solid === 'cuboid' ? base - (90 * k) / 2 : base - ((fig.solid === 'cone' ? 130 : 110) * k) / 2;
      if (s.length) nodes.push(figLabel(`${which}len`, hx, h0 + 6, s.length, 'end', tint(`${which}-length`)));
      // A surface area and a volume together go one under the other, so the
      // small solid's pair does not run into the large one's.
      if (s.value) s.value.split(', ').forEach((part, i) => nodes.push(figLabel(`${which}val${i}`, x + width / 2, base + 38 + i * 24, part, 'middle', tint(which))));
      x += width + 90;
      void top;
    });
    const stacked = ['left', 'right'].some((w) => (fig[w]?.value ?? '').includes(', '));
    return svgWrap(nodes, Math.round(x - 40), stacked ? 300 : 280, 'ss');
  }

  if (fig.type === 'isosceles-angles') {
    // Same outline as isosceles-triangle, but labels the three angles
    // (Haese 4C: base angles are equal) instead of gating a hidden-height
    // reveal behind `shown` — kept as a sibling type rather than overloading
    // isosceles-triangle so pythagoras-isosceles's rendering is untouched.
    const APEX = [100, 24], BASE_L = [15, 140], BASE_R = [185, 140];
    const { apexLabel, baseLabel, unknownIsApex } = fig;
    const apexColor = unknownIsApex === true ? color : 'var(--ink)';
    const baseColor = unknownIsApex === false ? color : 'var(--ink)';
    // A single matching tick at the midpoint of each of the two equal
    // sides — the usual "these sides are equal" convention, and the thing
    // that told isosceles-triangle apart from a plain scalene one; this
    // sibling type needs its own pair since it draws angle labels instead.
    const tick = (key, p1, p2) => {
      const [mx, my] = [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2];
      const [ux, uy] = unitVec(p2[0] - p1[0], p2[1] - p1[1]);
      const [px, py] = [-uy * 7, ux * 7];
      return <line key={key} x1={mx - px} y1={my - py} x2={mx + px} y2={my + py} stroke="var(--ink)" strokeWidth={3} />;
    };
    const nodes = [
      <polygon key="p" points="100,24 185,140 15,140" fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      tick('t1', APEX, BASE_L),
      tick('t2', APEX, BASE_R),
    ];
    // Placed as the 'triangle' figure's are: inside each corner, the base
    // labels leaning down toward the base.
    if (apexLabel) nodes.push(...angleMarker(APEX, BASE_L, BASE_R, apexLabel, 'ia', apexColor, { fit: true, pad: 5 }));
    if (baseLabel) {
      nodes.push(...angleMarker(BASE_L, APEX, BASE_R, baseLabel, 'ib1', baseColor, { fit: true, prefer: 1, pad: 5 }));
      nodes.push(...angleMarker(BASE_R, APEX, BASE_L, baseLabel, 'ib2', baseColor, { fit: true, prefer: 1, pad: 5 }));
    }
    return svgWrap(nodes, 220, 170, 'ia');
  }

  if (fig.type === 'isosceles-triangle') {
    if (!fig.base || !fig.side) return null;
    const nodes = [
      <polygon key="p" points="100,24 170,140 30,140" fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      <line key="tl" x1={59.9} y1={78.9} x2={70.1} y2={85.1} stroke="var(--ink)" strokeWidth={3} />,
      <line key="tr" x1={129.9} y1={85.1} x2={140.1} y2={78.9} stroke="var(--ink)" strokeWidth={3} />,
      figLabel('sl', 52, 80, fig.side, 'end'),
      figLabel('sr', 148, 80, fig.side, 'start'),
      figLabel('b', 100, 158, fig.base, 'middle'),
    ];
    if (shown) {
      nodes.push(
        <line key="h" x1={100} y1={24} x2={100} y2={140} stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 6" />,
        <path key="r" d="M100 128 L112 128 L112 140" fill="none" stroke="var(--ink)" strokeWidth={2} />,
        figLabel('x', 108, 90, 'x', 'start', color),
      );
    }
    return svgWrap(nodes, 200, 170, 'it');
  }

  if (fig.type === 'circle') {
    const CX = 88, CY = 88, RAD = 72;
    // Defaults to 'r' so pythagoras-circle-problems, which predates this
    // field and always asks for the radius, is unaffected.
    const unknown = fig.unknown ?? 'r';
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <circle key="c" cx={CX} cy={CY} r={RAD} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      <circle key="d" cx={CX} cy={CY} r={4} fill="var(--ink)" />,
    ];
    if (fig.diameter) {
      nodes.push(figLine('dl', CX - RAD, CY, CX + RAD, CY));
      nodes.push(figLabel('dv', CX, CY - 10, fig.diameter, 'middle', col('diameter')));
    } else if (fig.r) {
      nodes.push(figLine('rl', CX, CY, CX + RAD, CY));
      nodes.push(figLabel('rv', CX + 36, CY - 10, fig.r, 'middle', col('r')));
    }
    // A given circumference or area is not a length on the figure, so it sits
    // below the centre where it cannot collide with the radius line.
    if (fig.given) nodes.push(figLabel('gv', CX, CY + 34, fig.given, 'middle'));
    return svgWrap(nodes, 176, 176, 'ci');
  }

  if (fig.type === 'sector') {
    // A sector drawn to its true angle (within 25-160 deg, so an obtuse one
    // never looks acute), standing symmetric about the vertical. `angle` is
    // the drawn size in degrees, `angleLabel` what the centre says ('72^\circ'
    // or 'θ'), `r` the radius label. `unknown` ('arc', 'area', 'r', 'angle')
    // takes the slot colour; 'area' also tints the sector. `major` draws the
    // whole circle and tints the major sector instead: the angle marked is
    // still the minor one, so the question is what is left of 360.
    // A whole circle drawn smaller, so its labels stay the size of a
    // sector's in the same slot.
    const R = fig.major ? 66 : 84;
    const th = Math.max(25, Math.min(160, Number(fig.angle) || 60));
    const rad = (d) => (d * Math.PI) / 180;
    const start = 90 - th / 2, end = 90 + th / 2;
    const at = (d) => [R * Math.cos(rad(d)), -R * Math.sin(rad(d))];
    const A = at(start), B = at(end);
    // The extent: the whole circle for a major sector, otherwise the centre,
    // the two ends and the top of the arc (which always passes 90 deg).
    const pts = fig.major ? [[-R, -R], [R, R]] : [[0, 0], A, B, [0, -R]];
    const PAD = fig.major ? 46 : 34;
    const x0 = Math.min(...pts.map((p) => p[0])) - PAD, x1 = Math.max(...pts.map((p) => p[0])) + PAD;
    const y0 = Math.min(...pts.map((p) => p[1])) - PAD, y1 = Math.max(...pts.map((p) => p[1])) + PAD;
    const sh = ([x, y]) => [x - x0, y - y0];
    const [O, Ps, Pe] = [sh([0, 0]), sh(A), sh(B)];
    const col = (k) => (fig.unknown === k ? color : 'var(--ink)');
    const f2 = (v) => v.toFixed(2);
    const nodes = [];
    if (fig.major) {
      // The major sector: from B round the long way to A.
      nodes.push(<path key="maj" d={`M ${f2(O[0])} ${f2(O[1])} L ${f2(Pe[0])} ${f2(Pe[1])} A ${R} ${R} 0 1 0 ${f2(Ps[0])} ${f2(Ps[1])} Z`} fill={color} fillOpacity={0.18} stroke="none" />);
      nodes.push(<circle key="c" cx={f2(O[0])} cy={f2(O[1])} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />);
    } else {
      // Counter-clockwise on the page from A to B: sweep 0, the short way.
      nodes.push(<path key="sec" d={`M ${f2(O[0])} ${f2(O[1])} L ${f2(Ps[0])} ${f2(Ps[1])} A ${R} ${R} 0 0 0 ${f2(Pe[0])} ${f2(Pe[1])} Z`} fill={fig.unknown === 'area' ? color : 'none'} fillOpacity={fig.unknown === 'area' ? 0.18 : 0} stroke="var(--ink)" strokeWidth={3} />);
      if (fig.unknown === 'arc') nodes.push(<path key="arc" d={`M ${f2(Ps[0])} ${f2(Ps[1])} A ${R} ${R} 0 0 0 ${f2(Pe[0])} ${f2(Pe[1])}`} fill="none" stroke={color} strokeWidth={5} />);
    }
    nodes.push(figLine('ra', O[0], O[1], Ps[0], Ps[1]), figLine('rb', O[0], O[1], Pe[0], Pe[1]));
    nodes.push(<circle key="o" cx={f2(O[0])} cy={f2(O[1])} r={4} fill="var(--ink)" />);
    if (fig.angleLabel) nodes.push(...angleMarker(O, Ps, Pe, fig.angleLabel, 'sa', col('angle'), {}, 24));
    if (fig.r && fig.major) {
      // Just outside the circle, off the end of the right-hand radius: inside
      // it there is only the tint to sit on.
      const u = unitVec(Ps[0] - O[0], Ps[1] - O[1]);
      nodes.push(figLabel('rv', Ps[0] + u[0] * 12, Ps[1] + u[1] * 12 + 2, fig.r, 'start', col('r')));
    } else if (fig.r) {
      // Beside the right-hand radius, outside it, halfway along.
      const mid = [(O[0] + Ps[0]) / 2, (O[1] + Ps[1]) / 2];
      const n = unitVec(Math.sin(rad(start)), Math.cos(rad(start)));
      nodes.push(figLabel('rv', mid[0] + n[0] * 22, mid[1] + n[1] * 22 + 6, fig.r, 'start', col('r')));
    }
    return svgWrap(nodes, x1 - x0, y1 - y0, 'sec');
  }

  if (fig.type === 'circle-semicircle') {
    // AB is a diameter through the centre, C is elsewhere on the circle, so
    // angle ACB is a right angle and the two remaining angles sum to 90. That
    // right angle is deliberately never marked on the figure — recalling it
    // from "AB is a diameter" is the theorem being tested, not something the
    // diagram should hand over. C sits where the angle at A is its true size
    // (`drawn.A`, held to 30°–60°): angle CAB is half the arc CB.
    const rot = fig.rotate ?? 0;
    const a = clampAngle(fig.drawn?.A ?? 30, 30, 60);
    const A = onCircle(180, rot), B = onCircle(0, rot), C = onCircle(2 * a, rot);
    const O = [CIRC.cx, CIRC.cy];
    const colA = fig.unknown === 'A' || fig.unknown === 'both' ? color : 'var(--ink)';
    const colB = fig.unknown === 'B' || fig.unknown === 'both' ? color : 'var(--ink)';
    const nodes = [
      circleOutline(),
      figLine('ab', A[0], A[1], B[0], B[1], { strokeWidth: 2 }),
      figLine('ac', A[0], A[1], C[0], C[1]),
      figLine('cb', C[0], C[1], B[0], B[1]),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
    ];
    if (fig.angleA) nodes.push(...circleAngle(A, C, B, fig.angleA, 'sa', colA, 26));
    if (fig.angleB) nodes.push(...circleAngle(B, C, A, fig.angleB, 'sb', colB, 26));
    return svgWrap(nodes, 220, 220, 'csc');
  }

  if (fig.type === 'circle-semicircle-exterior') {
    // Stretch case: AB is a diameter, extended past whichever end carries
    // the given (`fig.given`) to D. The exterior angle at that end plus
    // "angles on a straight line" recovers the interior angle there; the
    // semicircle's hidden right angle at C closes the triangle so x, at the
    // far end, comes out as two theorems chained rather than one algebraic
    // equation. Own coordinate frame (not the shared CIRC) so the extension
    // beyond the circle has room within the viewBox on every rotation.
    const CX = 140, CY = 140, R = 88, EXT = 40;
    const pt = (d) => [CX + R * Math.cos((d * Math.PI) / 180), CY + R * Math.sin((d * Math.PI) / 180)];
    const rot = fig.rotate ?? 0;
    const givenAtA = fig.given === 'A';
    // C sits where the angle at the far end U is its true size (`drawn.x`,
    // held to 30°–60°): the angle at U is half the arc from C to G.
    const ux = clampAngle(fig.drawn?.x ?? 30, 30, 60);
    const A = pt(180 + rot), B = pt(0 + rot), C = pt((givenAtA ? 180 - 2 * ux : 2 * ux) + rot);
    const O = [CX, CY];
    const G = givenAtA ? A : B;
    const U = givenAtA ? B : A;
    const D = [O[0] + (G[0] - O[0]) * ((R + EXT) / R), O[1] + (G[1] - O[1]) * ((R + EXT) / R)];
    const nodes = [
      <circle key="o" cx={CX} cy={CY} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('ab', A[0], A[1], B[0], B[1], { strokeWidth: 2 }),
      figLine('gd', G[0], G[1], D[0], D[1], { strokeWidth: 2 }),
      figLine('ac', A[0], A[1], C[0], C[1]),
      figLine('cb', C[0], C[1], B[0], B[1]),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
    ];
    // Leaning toward the extension, outside the circle, which crosses the
    // other half of the wedge.
    nodes.push(...circleAngle(G, D, C, fig.exterior, 'ext', 'var(--ink)', 28, 0.15, [CX, CY, R]));
    nodes.push(...circleAngle(U, C, G, 'x', 'unk', color, 26));
    return svgWrap(nodes, 280, 280, 'csce');
  }

  if (fig.type === 'circle-angle-centre') {
    // A and B on the circle, P on the major arc, drawn to the true angle at P
    // (`drawn.P`, held to 25°–75°): A and B sit either side of the point
    // opposite P, 2P apart, so the angle at O really is twice the angle at
    // P. The triangle ABP is then acute and O is inside it. The centre is a
    // dot, as on the semi-circle figure, with no letter to crowd the arcs.
    const rot = fig.rotate ?? 0;
    // A reflex question keeps P's angle wide (70°–80°), so the chords from P
    // stand far enough off O for the reflex label to sit between them.
    const th = fig.reflex ? clampAngle(fig.drawn?.P ?? 75, 70, 80) : clampAngle(fig.drawn?.P ?? 60, 25, 75);
    const A = onCircle(90 + th, rot), B = onCircle(90 - th, rot), P = onCircle(270, rot);
    const O = [CIRC.cx, CIRC.cy];
    const colC = fig.unknown === 'centre' ? color : 'var(--ink)';
    const colP = fig.unknown === 'circumference' ? color : 'var(--ink)';
    const nodes = [
      circleOutline(),
      figLine('oa', O[0], O[1], A[0], A[1]),
      figLine('ob', O[0], O[1], B[0], B[1]),
      figLine('pa', P[0], P[1], A[0], A[1]),
      figLine('pb', P[0], P[1], B[0], B[1]),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
    ];
    if (fig.centre) {
      if (fig.reflex) {
        // The reflex angle sweeps the long way round, past P, so the chords
        // from P cross it. A small arc, and the label in the clear space
        // between OA, the chord AP and the line toward P.
        const r = 14, rad = (d) => ((d + rot) * Math.PI) / 180;
        const from = [O[0] + r * Math.cos(rad(90 + th)), O[1] + r * Math.sin(rad(90 + th))];
        const to = [O[0] + r * Math.cos(rad(90 - th)), O[1] + r * Math.sin(rad(90 - th))];
        nodes.push(<path key="ac-arc" d={`M ${from[0]} ${from[1]} A ${r} ${r} 0 1 1 ${to[0]} ${to[1]}`} fill="none" stroke={colC} strokeWidth={3} />);
        const mid = rad((90 + th + 270) / 2);
        nodes.push(figLabel('ac-lbl', O[0] + 33 * Math.cos(mid), O[1] + 33 * Math.sin(mid) + 6, plainAngleLabel(fig.centre), 'middle', colC, 16));
      } else {
        nodes.push(...pointAngleMarker(O[0], O[1], 90 + th + rot, 90 - th + rot, 2 * th, fig.centre, 'ac', colC));
      }
    }
    if (fig.circumference) nodes.push(...circleAngle(P, A, B, fig.circumference, 'ap', colP, 30));
    return svgWrap(nodes, 220, 220, 'cac');
  }

  if (fig.type === 'cyclic-quadrilateral') {
    // Four points in order round the circle, so a is opposite c and b is
    // opposite d. Drawn to the true angles at A and B (`drawn.a`, `drawn.b`,
    // held to 60°–120°, so acute stays acute and no side shrinks away): with arcs AB = p, BC = q, CD = r, DA = s, the angle
    // at A is (q + r) / 2 and at B (r + s) / 2. r is chosen to keep the
    // shortest arc as long as it can be, so no side shrinks to nothing.
    const rot = fig.rotate ?? 0;
    const a = clampAngle(fig.drawn?.a ?? 90, 60, 120), b = clampAngle(fig.drawn?.b ?? 90, 60, 120);
    let best = null;
    for (let r = 10; r < Math.min(2 * a, 2 * b); r += 1) {
      const arcs = [360 - 2 * a - 2 * b + r, 2 * a - r, r, 2 * b - r];
      if (!best || Math.min(...arcs) > Math.min(...best)) best = arcs;
    }
    const [p, q, r] = best;
    // A at the lower left, then round clockwise on the page.
    const start = 135 + rot;
    const V = [0, p, p + q, p + q + r].map((d) => onCircle(start + d));
    const keys = ['a', 'b', 'c', 'd'];
    const unknown = fig.unknown ?? [];
    const nodes = [
      circleOutline(),
      <polygon key="q" points={V.map((pt) => pt.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];
    V.forEach((v, i) => {
      const label = fig[keys[i]];
      if (!label) return;
      const prev = V[(i + 3) % 4], next = V[(i + 1) % 4];
      const col = unknown.includes(keys[i]) ? color : 'var(--ink)';
      nodes.push(...circleAngle(v, prev, next, label, `cq${i}`, col, 22));
    });
    return svgWrap(nodes, 220, 220, 'cqd');
  }

  if (fig.type === 'cyclic-quadrilateral-centre') {
    // A composite Stretch case: the given is a centre angle on diagonal AC,
    // and the unknown is an opposite-pair angle of the quadrilateral —
    // solving it chains the centre-angle theorem into the opposite-angles
    // rule, rather than testing either alone. A, B, C, D sit at uneven gaps
    // (20/100/130/110), not the 90-90-90-90 square `cyclic-quadrilateral`
    // uses — a diagonal there is a true diameter, which would make radii OA
    // and OC collinear and the centre-angle wedge degenerate into a straight
    // line no matter what it's labelled. B specifically sits off the AC arc's
    // true bisector (not at its midpoint, local 260) — a vertex exactly at
    // that midpoint has its own interior-angle bisector run straight back
    // through O, landing its "x" label on top of the centre label.
    //
    // The diagonal AC itself is never drawn: the chain only needs angle AOC
    // (radii OA/OC, already on the figure) and the quadrilateral's own angle
    // at B or D, so a construction line for AC adds clutter without adding
    // information the student needs.
    const rot = fig.rotate ?? 0;
    // Drawn to the true centre angle (`drawn.m`, held to 70°–160°): A and C
    // sit m apart across the top, B on that arc off its middle, D on the
    // other arc off its middle, so no vertex's label lands on O's.
    const m = clampAngle(fig.drawn?.m ?? 120, 70, 160);
    const A = onCircle(270 - m / 2, rot), B = onCircle(270 - m / 2 + m * 0.3, rot), C = onCircle(270 + m / 2, rot);
    const D = onCircle(90 + (360 - m) * 0.12, rot);
    const O = [CIRC.cx, CIRC.cy];
    const colB = fig.unknown === 'B' ? color : 'var(--ink)';
    const colD = fig.unknown === 'D' ? color : 'var(--ink)';
    const nodes = [
      circleOutline(),
      <polygon key="q" points={[A, B, C, D].map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      figLine('oa', O[0], O[1], A[0], A[1]),
      figLine('oc', O[0], O[1], C[0], C[1]),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
    ];
    nodes.push(...pointAngleMarker(O[0], O[1], 270 - m / 2 + rot, 270 + m / 2 + rot, m, fig.centreAngle, 'cqc-o', 'var(--ink)'));
    // A and B are only 20° apart, so chord BA is short (~30 units at this
    // radius) — angleMarker's usual radius pushes the label past A into the
    // cluster of lines meeting there (AB, AC, AD all converge on that one
    // nearby point). A smaller radius keeps the label well inside segment
    // BA instead of spilling past it. D has no such neighbour, so it keeps
    // the normal radius.
    if (fig.unknown === 'B') nodes.push(...circleAngle(B, A, C, 'x', 'cqc-b', colB, 18));
    else nodes.push(...circleAngle(D, C, A, 'x', 'cqc-d', colD, 24));
    return svgWrap(nodes, 240, 240, 'cqc');
  }

  if (fig.type === 'circle-same-segment') {
    // AB is a chord; C and D both sit on the same arc, so angle ACB equals
    // angle ADB (angles subtended by the same arc). Drawn to the true angle
    // (`drawn.C`, held to 30°–140°): A and B sit 2C apart across the
    // bottom, C and D on the arc above. At Stretch the triangle ABT is drawn
    // to its true angles too (`drawn.A`, `drawn.B`): the angle at B is half
    // the arc from A to T, which places T, and the other apex sits in the
    // larger gap left.
    // Foundation/Core label only angleC and angleD — the theorem alone.
    // Stretch also labels angleA and/or angleB (angle BAD / angle ABD) to
    // chain the theorem into a triangle angle sum; whichever of C/D isn't
    // the Stretch source stays unlabelled.
    const rot = fig.rotate ?? 0;
    const stretch = fig.drawn?.A !== undefined;
    const [ta, , angB] = stretch
      ? drawnTriangle([fig.drawn.C, fig.drawn.A, fig.drawn.B])
      : [clampAngle(fig.drawn?.C ?? 50, 30, 140), 0, 0];
    const phiA = 90 + ta, phiB = 90 - ta + 360;
    let phiC, phiD;
    if (stretch) {
      const phiT = phiA + 2 * angB;
      // The other apex: the middle of the larger gap either side of T.
      const phiS = phiT - phiA > phiB - phiT ? (phiA + phiT) / 2 : (phiT + phiB) / 2;
      [phiC, phiD] = fig.target === 'C' ? [phiT, phiS] : [phiS, phiT];
    } else {
      const spread = (180 - ta) * 0.5;
      phiC = 270 + spread;
      phiD = 270 - spread;
    }
    const [A, B, C, D] = [phiA, phiB, phiC, phiD].map((d) => onCircle(d, rot));
    const col = (key) => (fig.unknown === key ? color : 'var(--ink)');
    const T = fig.target === 'C' ? C : D;
    const nodes = [
      circleOutline(),
      figLine('ab', A[0], A[1], B[0], B[1], { strokeWidth: 2 }),
      figLine('ac', A[0], A[1], C[0], C[1]),
      figLine('cb', C[0], C[1], B[0], B[1]),
      figLine('ad', A[0], A[1], D[0], D[1]),
      figLine('db', D[0], D[1], B[0], B[1]),
    ];
    if (fig.angleC) nodes.push(...circleAngle(C, A, B, fig.angleC, 'ssc', col('C'), 24));
    if (fig.angleD) nodes.push(...circleAngle(D, A, B, fig.angleD, 'ssd', col('D'), 24));
    // angleA/angleB (Stretch only) span from the chord AB to the target
    // apex, a wedge the other apex's line can cross; leaning the label
    // toward AB keeps it off that line.
    if (fig.angleA) nodes.push(...circleAngle(A, B, T, fig.angleA, 'ssa', col('A'), 24, 0.25));
    if (fig.angleB) nodes.push(...circleAngle(B, A, T, fig.angleB, 'ssb', col('B'), 24, 0.25));
    return svgWrap(nodes, 220, 220, 'css');
  }

  if (fig.type === 'circle-tangent-kite') {
    // PA and PB are tangents to the circle from external point P, touching
    // at A and B; O is the centre. OA is perpendicular to PA and OB to PB —
    // a tangent meets a radius at 90° — deliberately never marked, the same
    // convention circle-semicircle uses for its hidden right angle, since
    // recalling that fact is the theorem being tested. Those two right
    // angles are what make angle AOB and angle APB add to 180° in
    // quadrilateral OAPB. AB (the chord joining the two points of contact)
    // plays no part in Foundation/Core, so it's only drawn at all for the
    // Stretch chain, where it's the base of isosceles triangle OAB (OA = OB,
    // both radii) and genuinely needs to be visible, not dashed: unlike a
    // construction line the student never needs to see (cyclic-quadrilateral-
    // centre's AC diagonal, not drawn at all), this one is itself a labelled
    // side of the triangle being used. `rotate` only ever lands the axis of
    // symmetry on a cardinal direction here (up/right/down/left), so unlike
    // the shared-CIRC figures the viewBox doesn't need to be a fixed square
    // sized for the worst case of all four rotations at once — that would
    // waste most of the box on the three directions P *isn't* pointing in.
    // Instead the box is built tight around whichever direction P actually
    // lands in for this question, computed from O at the local origin, so
    // the kite fills it fully at every rotation. THETA is wide and R modest
    // so P sits unmistakably clear of the circle (about three-quarters of a
    // radius beyond it), not crowding the tangent points.
    // PAD is generous enough for the point letters the length questions add
    // outside A, B and P; the angle questions label nothing out there and
    // simply get a little more air.
    //
    // The length layout needs a bigger circle. An angle label is short
    // ('124°' is 48 units at the 20px .fig-label size); a length label is up
    // to 72 ('100 cm'), and the radius label has nowhere to go but inside the
    // circle, where a 72-unit box centred anywhere on OA crosses the outline
    // at R = 70 no matter how it is pushed or anchored. R = 90 is the
    // smallest value that clears it at all four rotations. The aspect ratio
    // barely moves (272x339 against 232x284), so the figure still fills its
    // slot the same way and the labels land at about 85% of the angle
    // figure's on-screen size.
    // An angle question is drawn to the true angle at P (`drawn.P`, held to
    // 50°–110°, so an acute angle stays acute and an obtuse one obtuse while
    // P stays near the circle): half the angle at O is 90 − P/2.
    const R = fig.lengths === true ? 90 : 70, PAD = 46;
    const THETA = fig.lengths === true || fig.drawn?.P === undefined ? 55 : 90 - clampAngle(fig.drawn.P, 50, 110) / 2;
    const rot = fig.rotate ?? 0;
    const axisRad = ((270 + rot) * Math.PI) / 180;
    const ptLocal = (d) => [R * Math.cos((d * Math.PI) / 180), R * Math.sin((d * Math.PI) / 180)];
    const opLen = R / Math.cos((THETA * Math.PI) / 180);
    const aLocal = ptLocal(270 + rot - THETA), bLocal = ptLocal(270 + rot + THETA);
    const pLocal = [opLen * Math.cos(axisRad), opLen * Math.sin(axisRad)];
    const minX = Math.min(-R, pLocal[0]) - PAD, maxX = Math.max(R, pLocal[0]) + PAD;
    const minY = Math.min(-R, pLocal[1]) - PAD, maxY = Math.max(R, pLocal[1]) + PAD;
    const shift = ([x, y]) => [x - minX, y - minY];
    const O = shift([0, 0]), A = shift(aLocal), B = shift(bLocal), P = shift(pLocal);
    const col = (key) => (fig.unknown === key ? color : 'var(--ink)');
    const nodes = [
      <circle key="o" cx={O[0]} cy={O[1]} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('oa', O[0], O[1], A[0], A[1]),
      // The B side is the whole kite. `single` drops it to triangle OAP,
      // which is what a length question needs — tangents-are-equal plays no
      // part there, and a second tangent would only invite the reader to
      // look for a label on it. Spread in place rather than pushed after the
      // array so the angle questions' node order is untouched.
      ...(fig.single === true ? [] : [figLine('ob', O[0], O[1], B[0], B[1])]),
      figLine('ap', A[0], A[1], P[0], P[1]),
      ...(fig.single === true ? [] : [figLine('bp', B[0], B[1], P[0], P[1])]),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
    ];
    if (fig.lengths === true) {
      // `op` draws the line OP; `opLabel` is the text on it. Two fields
      // rather than one so that `unknown` always names a label field and
      // never a draw flag, as it does in every other branch.
      if (fig.op) nodes.push(figLine('op', O[0], O[1], P[0], P[1], { strokeWidth: 2 }));

      // A label centred on its own push vector still straddles the line it
      // labels unless the push clears half the text width — which depends on
      // how long the label happens to be. Anchoring by the push direction
      // removes that dependence: pushed right, the text starts there; pushed
      // left, it ends there.
      const anchorFor = (nx) => (nx > 0.35 ? 'start' : nx < -0.35 ? 'end' : 'middle');
      // Each length label sits on the outward normal of its own segment,
      // pushed away from the third point of the triangle it belongs to. That
      // is what keeps placement correct at all four rotations instead of
      // hand-tuning an offset per label per rotation.
      //
      // The normal is the true perpendicular of the segment, with only its
      // sign taken from the third point — not the direction from that point
      // to the midpoint. OAP is a thin triangle (the angle at O is THETA,
      // 55 deg, and the one at P is 35), so that direction runs close enough
      // to along the segment that a 20-unit push leaves the label still lying
      // across the line, and a half-width of 36 then reaches back over the
      // vertex as well.
      //
      // `frac` moves the anchor off the midpoint along the segment, which OP
      // needs: its midpoint is 78 units from O against a radius of 90, so a
      // label there sits astride the circle outline whichever way it is
      // pushed. `anchor` overrides anchorFor, which the radius label needs
      // for the opposite reason — it is the one label boxed in by the circle
      // on every side, so extending it in the push direction is exactly
      // wrong and only centring it fits.
      const away = (u, v, from, dist, frac = 0.5, anchor = null) => {
        const m = [u[0] + (v[0] - u[0]) * frac, u[1] + (v[1] - u[1]) * frac];
        const [px, py] = unitVec(-(v[1] - u[1]), v[0] - u[0]);
        const sign = (m[0] - from[0]) * px + (m[1] - from[1]) * py < 0 ? -1 : 1;
        const [nx, ny] = [px * sign, py * sign];
        return [m[0] + nx * dist, m[1] + ny * dist + 6, anchor ?? anchorFor(nx)];
      };
      const outward = (pt, dist) => {
        const [nx, ny] = unitVec(pt[0] - O[0], pt[1] - O[1]);
        return [pt[0] + nx * dist, pt[1] + ny * dist + 6];
      };
      const centre = fig.single === true
        ? [(O[0] + A[0] + P[0]) / 3, (O[1] + A[1] + P[1]) / 3]
        : O;

      // The O letter is pushed directly away from P, so it never lands inside
      // the triangle or on the OP line at any rotation.
      const [ox, oy] = unitVec(O[0] - P[0], O[1] - P[1]);
      nodes.push(figLabel('po', O[0] + ox * 22, O[1] + oy * 22 + 6, 'O', 'middle'));
      const la = outward(A, 18);
      nodes.push(figLabel('pa', la[0], la[1], 'A', 'middle'));
      const lp = outward(P, 16);
      nodes.push(figLabel('pp', lp[0], lp[1], 'P', 'middle'));
      if (fig.single !== true) {
        const lb = outward(B, 18);
        nodes.push(figLabel('pb', lb[0], lb[1], 'B', 'middle'));
      }

      // The three distances below are not free choices: each sits mid-band in
      // the range that clears the circle, all three lines, the point letters
      // and the other two labels at every rotation and every label length the
      // generators produce. The radius label's floor is the highest of them
      // because OA runs at 35 degrees to horizontal, so a centred 72-unit box
      // needs 33 units of perpendicular clearance before it stops lying
      // across the very line it labels.
      if (fig.radius) {
        const q = away(O, A, fig.single === true ? P : centre, 37, 0.35, 'middle');
        nodes.push(figLabel('lr', q[0], q[1], fig.radius, q[2], col('radius')));
      }
      if (fig.tangent) {
        const q = away(A, P, O, 30, 0.55);
        nodes.push(figLabel('lt', q[0], q[1], fig.tangent, q[2], col('tangent')));
      }
      if (fig.opLabel) {
        // Third side of triangle OAP, so the same rule applies — but taken
        // most of the way out to P, past where OP leaves the circle, for
        // the reason given on `frac` above. Note that this only
        // works for the single-tangent case: on the full kite OP is the axis
        // of symmetry, and at half its length there are about 42 units of
        // clearance to each tangent while a "25 cm" label needs 50. That is
        // why the length questions never use the kite.
        const q = away(O, P, A, 30, 0.82);
        nodes.push(figLabel('lop', q[0], q[1], fig.opLabel, q[2], col('opLabel')));
      }
    }
    if (fig.base) nodes.push(figLine('ab', A[0], A[1], B[0], B[1], { strokeWidth: 2 }));
    // O and P sit on the same axis with A/B symmetric between them, so the
    // centre and external wedges' bisectors point straight at each other —
    // a bigger radius here (as elsewhere) pushes both labels toward that
    // same midpoint and they collide. A small radius keeps each label
    // hugging its own vertex instead.
    if (fig.centre) nodes.push(...circleAngle(O, A, B, fig.centre, 'tkc', col('centre'), 16));
    if (fig.external) nodes.push(...circleAngle(P, A, B, fig.external, 'tke', col('external'), 22, 0.5, [O[0], O[1], R]));
    // Angle OAB is fixed by THETA at 90-55 = 35° regardless of what the
    // label says (schematic geometry, SPEC #7) — a shallow angle with AB
    // sitting close to the bisector. The usual small radius puts the label
    // close enough to the AB line that it visually crosses it; a bigger
    // radius here buys the vertical clearance that shallow angle needs.
    if (fig.base) nodes.push(...circleAngle(A, O, B, fig.base, 'tka', col('base'), 22, 0.5, [O[0], O[1], R]));
    return svgWrap(nodes, maxX - minX, maxY - minY, 'tk');
  }

  if (fig.type === 'circle-alternate-segment') {
    // The tangent touches the circle at A; B and C are on the circle, so AB
    // and AC are chords. The angle between the tangent and chord AB (at A,
    // on the side nearer B) equals angle ACB — the angle in the alternate
    // segment. Foundation/Core label only the tangent-chord angle and angle
    // ACB — the theorem alone. Stretch instead labels the tangent-chord
    // angle and angle ABC (a plain inscribed angle, not a tangent-chord
    // one), and asks for angle BAC: the alternate-segment theorem hands
    // over angle ACB, then the triangle's own angle sum closes it — angle
    // ACB itself is never drawn at Stretch, only used in the working, the
    // same convention the other composite Stretch cases use for their
    // intermediate value. Own coordinate frame, the same reason
    // circle-semicircle-exterior uses one — the tangent line needs room to
    // extend past the circle on every rotation.
    const CX = 140, CY = 140, R = 88, L = 95;
    const rot = fig.rotate ?? 0;
    const pt = (d) => [CX + R * Math.cos((d * Math.PI) / 180), CY + R * Math.sin((d * Math.PI) / 180)];
    // Drawn to the true angles. The tangent touches at A, at the top. The
    // tangent-chord angle on the left equals angle ACB (`drawn.C`), half the
    // arc AB on that side, which places B. C is half-way round the other
    // arc, or at Stretch where the angle at B (`drawn.B`, half the arc AC)
    // puts it.
    const stretch = fig.drawn?.B !== undefined;
    const [tc, tb] = stretch ? drawnTriangle([fig.drawn.C, fig.drawn.B, 180 - fig.drawn.C - fig.drawn.B], 36) : [clampAngle(fig.drawn?.C ?? 40, 34, 130)];
    const phiB = 270 - 2 * tc;
    const phiC = stretch ? 270 + 2 * tb : (270 + phiB + 360) / 2;
    const A = pt(270 + rot), B = pt(phiB + rot), C = pt(phiC + rot);
    const dirRad = (rot * Math.PI) / 180;
    const dir = [Math.cos(dirRad), Math.sin(dirRad)];
    const RR = [A[0] + L * dir[0], A[1] + L * dir[1]];
    const LR = [A[0] - L * dir[0], A[1] - L * dir[1]];
    const col = (key) => (fig.unknown === key ? color : 'var(--ink)');
    const nodes = [
      <circle key="o" cx={CX} cy={CY} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('tan', LR[0], LR[1], RR[0], RR[1], { strokeWidth: 2 }),
      figLine('ab', A[0], A[1], B[0], B[1]),
      figLine('bc', B[0], B[1], C[0], C[1]),
      figLine('ca', C[0], C[1], A[0], A[1]),
    ];
    if (fig.tangentAngle) nodes.push(...circleAngle(A, LR, B, fig.tangentAngle, 'asat', col('tangent'), 30, 0.3, [CX, CY, R]));
    if (fig.angleACB) nodes.push(...circleAngle(C, A, B, fig.angleACB, 'asac', col('ACB'), 24));
    if (fig.angleABC) nodes.push(...circleAngle(B, A, C, fig.angleABC, 'asab', col('ABC'), 24));
    if (fig.angleBAC) nodes.push(...circleAngle(A, B, C, fig.angleBAC, 'asaa', col('BAC'), 22));
    return svgWrap(nodes, 280, 280, 'asa');
  }

  if (fig.type === 'circle-chord') {
    // The perpendicular from the centre of a circle to a chord bisects it.
    //
    // Unlike every other circle figure here this one carries length labels
    // rather than angle labels, and figLabel only draws horizontal text — so
    // there is no `rotate`. The chord is always drawn horizontal and above
    // the centre, which is the same schematic fixity parallel-transversal
    // uses: the picture never varies, only the labels do. A `below` variant
    // was tried and dropped; with the chord under the centre the O letter,
    // the M letter and the distance label all land in the same strip between
    // the chord and the centre.
    const CX = 120, CY = 122, R = 92, DY = 46;
    const cy = CY - DY;
    const half = Math.sqrt(R * R - DY * DY);
    const A = [CX - half, cy], B = [CX + half, cy], M = [CX, cy], O = [CX, CY];
    const col = (k) => (k === fig.unknown ? color : 'var(--ink)');
    const nodes = [
      <circle key="o" cx={CX} cy={CY} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('ab', A[0], A[1], B[0], B[1]),
      // The perpendicular is a construction line, not an edge, so it is
      // dashed and carries a right-angle mark — the detail that says which
      // length the distance label actually measures.
      figLine('om', O[0], O[1], M[0], M[1], { strokeDasharray: '6 6', strokeWidth: 2 }),
      <circle key="ctr" cx={O[0]} cy={O[1]} r={4} fill="var(--ink)" />,
      <path key="ra" d={`M ${M[0] + 13} ${M[1]} L ${M[0] + 13} ${M[1] + 13} L ${M[0]} ${M[1] + 13}`} fill="none" stroke="var(--ink)" strokeWidth={2} />,
      // Point letters. circle-angle-centre already labels O; these questions
      // need A, B and M as well, because the working refers to AM and AB by
      // name and there is no other way to say which length is which.
      // O sits below-*right* of the centre, not below-left: the radius label
      // takes the whole below-left quadrant (see below), and at 20px a
      // '100 cm' runs straight through an O placed on that side.
      figLabel('lo', CX + 12, CY + 20, 'O', 'start'),
      figLabel('la', A[0] - 8, A[1] + 6, 'A', 'end'),
      figLabel('lb', B[0] + 8, B[1] + 6, 'B', 'start'),
      figLabel('lm', M[0] - 8, M[1] + 20, 'M', 'end'),
    ];
    // The radius is drawn to A, the side away from the right-angle mark, so
    // the mark, the M letter and the distance label each get a clear
    // quadrant. 42% along and pushed out on the normal keeps it off both the
    // M letter and the circle outline near A. The push has to clear half the
    // label's own width, not just its height: OA runs at about 30deg, so a
    // centred '100 cm' reaches 36 units sideways and dips back onto the line
    // at anything under about 24. 34 sits mid-band — the placement stays
    // clear from 24 up to 43, where the circle outline cuts in.
    if (fig.r) {
      nodes.push(figLine('oa', O[0], O[1], A[0], A[1], { strokeWidth: 2 }));
      const m = [O[0] + (A[0] - O[0]) * 0.42, O[1] + (A[1] - O[1]) * 0.42];
      const [ux, uy] = unitVec(A[1] - O[1], -(A[0] - O[0]));
      nodes.push(figLabel('lr', m[0] + ux * 34, m[1] + uy * 34 + 6, fig.r, 'middle', col('r')));
    }
    if (fig.d) nodes.push(figLabel('ld', M[0] + 10, (O[1] + M[1]) / 2 + 6, fig.d, 'start', col('d')));
    if (fig.chord) nodes.push(figLabel('lc', M[0], cy - 14, fig.chord, 'middle', col('chord')));
    return svgWrap(nodes, 240, 244, 'cch');
  }

  if (fig.type === 'circle-parallel-chords') {
    // Two parallel chords with the distance between them unknown. Sibling of
    // circle-chord rather than a flag on it, the same call isosceles-angles
    // made against isosceles-triangle: it draws two chords, two radii, two
    // right-angle marks and a gap measure, and none of that belongs behind an
    // if inside the single-chord branch.
    //
    // Two layouts, not one with nudges. When the chords straddle the centre
    // the circle has an empty cap above and below, so the chord labels sit on
    // the centre line and the gap measure goes out to the left. When both are
    // on the same side they crowd into one cap and the only clear space is
    // outside the circle, so the chord labels go out to the left instead and
    // the gap label rides the perpendicular.
    const same = fig.sameSide === true;
    const CX = same ? 178 : 134, CY = 136, R = 100;
    const y1 = CY - (same ? 76 : 58);
    const y2 = same ? CY - 30 : CY + 50;
    const halfAt = (y) => Math.sqrt(R * R - (y - CY) * (y - CY));
    const h1 = halfAt(y1), h2 = halfAt(y2);
    const col = (k) => (k === fig.unknown ? color : 'var(--ink)');
    const top = Math.min(y1, y2, CY), bot = Math.max(y1, y2, CY);
    const ra = (key, y, s) => (
      <path key={key} d={`M ${CX - 12} ${y} L ${CX - 12} ${y + 12 * s} L ${CX} ${y + 12 * s}`} fill="none" stroke="var(--ink)" strokeWidth={2} />
    );
    const GX = CX - 58;
    const nodes = [
      <circle key="o" cx={CX} cy={CY} r={R} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      figLine('c1', CX - h1, y1, CX + h1, y1),
      figLine('c2', CX - h2, y2, CX + h2, y2),
      // One perpendicular serves both chords: it is the same line, and it
      // always runs as far as the centre so "from the centre" is visible.
      figLine('perp', CX, top, CX, bot, { strokeDasharray: '6 6', strokeWidth: 2 }),
      <circle key="ctr" cx={CX} cy={CY} r={4} fill="var(--ink)" />,
      ra('ra1', y1, 1),
      ra('ra2', y2, same ? 1 : -1),
      // Both radii are drawn to the right, so O goes left of the centre —
      // except in the same-side layout, where both of them leave upward and
      // the left of the centre line is where the chord labels live instead.
      same
        ? figLabel('lo', CX + 12, CY + 20, 'O', 'start')
        : figLabel('lo', CX - 12, CY + 20, 'O', 'end'),
      figLine('r1', CX, CY, CX + h1, y1, { strokeWidth: 2 }),
      figLine('r2', CX, CY, CX + h2, y2, { strokeWidth: 2 }),
    ];
    if (!same) {
      // A measure line with end ticks, out where nothing else is drawn.
      nodes.push(
        figLine('g0', GX, y1, GX, y2, { strokeWidth: 2 }),
        figLine('g1', GX - 6, y1, GX + 6, y1, { strokeWidth: 2 }),
        figLine('g2', GX - 6, y2, GX + 6, y2, { strokeWidth: 2 }),
      );
    }
    // Both radii are drawn and both labelled with the same value. The
    // repetition is the cue that the two right-angled triangles share a
    // hypotenuse — the same argument as drawing all three edges of a cube.
    // The labels sit outside the circle on the outward continuation of each
    // radius; .fig-svg has overflow: visible, so nothing out there is clipped.
    if (fig.r) {
      [[h1, y1, 'ra'], [h2, y2, 'rb']].forEach(([hh, yy, key]) => {
        const [ux, uy] = unitVec(hh, yy - CY);
        nodes.push(figLabel(key, CX + hh + ux * 20, yy + uy * 20 + 6, fig.r, 'start', col('r')));
      });
    }
    if (same) {
      if (fig.chord1) nodes.push(figLabel('l1', CX - h1 - 12, y1 + 6, fig.chord1, 'end', col('chord1')));
      if (fig.chord2) nodes.push(figLabel('l2', CX - h2 - 12, y2 + 6, fig.chord2, 'end', col('chord2')));
      if (fig.gap) nodes.push(figLabel('lg', CX - 20, (y1 + y2) / 2 + 10, fig.gap, 'end', col('gap')));
    } else {
      if (fig.chord1) nodes.push(figLabel('l1', CX, y1 - 12, fig.chord1, 'middle', col('chord1')));
      if (fig.chord2) nodes.push(figLabel('l2', CX, y2 + 24, fig.chord2, 'middle', col('chord2')));
      if (fig.gap) nodes.push(figLabel('lg', GX - 10, (y1 + y2) / 2 + 6, fig.gap, 'end', col('gap')));
    }
    return svgWrap(nodes, same ? 354 : 310, 272, 'cpc');
  }

  if (fig.type === 'l-shape') {
    // Six sides, four labelled. The two unlabelled ones are the bottom
    // (= a + c) and the left (= b + d), and deriving them is the skill —
    // so they are deliberately left blank, never labelled.
    //
    // Drawn roughly to scale from `dims` (a, b, c, d as numbers, the
    // unknown's true value among them): each side is drawn v + 4 long, then
    // the whole shape scaled to fit. Adding the same amount to every side
    // keeps any two sides in order and any two pairs of sides too, so a
    // 16 cm side is never drawn shorter than a 7 cm one, and the bottom
    // (a + c) and the left (b + d) compare as their lengths do; it only
    // stops a short side shrinking to a sliver. Without `dims` the shape
    // keeps its old proportions.
    const dims = fig.dims ?? { a: 12, b: 7, c: 9, d: 7 };
    const f = (k) => dims[k] + 4;
    const s = Math.min(250 / (f('a') + f('c')), 165 / (f('b') + f('d')));
    const [wa, hb, wc, hd] = ['a', 'b', 'c', 'd'].map((k) => f(k) * s);
    const FS = 20;
    // KaTeX_Main's m is wider than labelWidthEm allows for a letter.
    const wOf = (t) => (t ? (labelWidthEm(String(t)) + 0.3 * (String(t).match(/m/g) ?? []).length) * FS : 0);
    const L = 20, T = 30;
    const A = [L, T], B = [L + wa, T], C = [L + wa, T + hb], D = [L + wa + wc, T + hb], E = [L + wa + wc, T + hb + hd], F = [L, T + hb + hd];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <polygon
        key="p"
        points={[A, B, C, D, E, F].map((p) => p.join(',')).join(' ')}
        fill="none"
        stroke="var(--ink)"
        strokeWidth={3}
        strokeLinejoin="round"
      />,
    ];
    // b beside the inner edge, c over the step. When the notch is short the
    // two would meet, so b rises toward the top of its edge, a line clear of
    // c (the notch is never under 47 units, so it stays beside its edge).
    const cY = C[1] - 9;
    const bY = Math.min(T + hb / 2 + 7, cY - 24);
    // Centred on the step, but never reaching back over the inner edge.
    const cX = Math.max(C[0] + wc / 2, C[0] + 6 + wOf(fig.c) / 2);
    const cRight = cX + wOf(fig.c) / 2;
    if (fig.a) nodes.push(figLabel('la', L + wa / 2, T - 9, fig.a, 'middle', col('a')));
    if (fig.b) nodes.push(figLabel('lb', C[0] + 8, bY, fig.b, 'start', col('b')));
    if (fig.c) nodes.push(figLabel('lc', cX, cY, fig.c, 'middle', col('c')));
    if (fig.d) nodes.push(figLabel('ld', E[0] + 8, D[1] + hd / 2 + 7, fig.d, 'start', col('d')));
    if (fig.given) {
      // Inside the shape: in the lower part when it is tall enough for a
      // line of text, otherwise the upper part. Never outside, where it
      // would read as the length of an unlabelled side.
      const low = hd >= 34 || hb < hd;
      nodes.push(figLabel('lg', low ? L + (wa + wc) / 2 : L + wa / 2, low ? T + hb + hd / 2 + 7 : T + hb / 2 + 7, fig.given, 'middle'));
    }
    const W = Math.max(E[0] + 8 + wOf(fig.d), cRight, B[0] + 8 + wOf(fig.b)) + 10;
    return svgWrap(nodes, Math.round(W), Math.round(T + hb + hd + 16), 'ls');
  }

  if (fig.type === 'rectangle') {
    const L = 30, R = 200, T = 25, B = 125;
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <rect key="r" x={L} y={T} width={R - L} height={B - T} fill="none" stroke="var(--ink)" strokeWidth={3} />,
      <path key="ra" d={`M ${L} ${B - 14} L ${L + 14} ${B - 14} L ${L + 14} ${B}`} fill="none" stroke="var(--ink)" strokeWidth={2} />,
    ];
    // The diagonal is drawn solid because it is a real edge of the data, not
    // a construction line — the student has to decide it is irrelevant,
    // which is the whole point of the band.
    if (fig.diagonal) {
      nodes.push(figLine('dg', L, B, R, T, { strokeWidth: 2 }));
      // Sits in the upper-left half the diagonal cuts off — the only region
      // with nothing else drawn in it — rather than on the diagonal's own
      // midpoint, which the line itself runs straight through.
      nodes.push(figLabel('dl', 85, 50, fig.diagonal, 'middle', col('diagonal')));
    }
    if (fig.l) nodes.push(figLabel('ll', (L + R) / 2, B + 24, fig.l, 'middle', col('l')));
    if (fig.w) nodes.push(figLabel('wl', R + 10, (T + B) / 2 + 5, fig.w, 'start', col('w')));
    if (fig.area) nodes.push(figLabel('ar', (L + R) / 2, (T + B) / 2 + 5, fig.area, 'middle'));
    return svgWrap(nodes, 245, 155, 'rc');
  }

  if (fig.type === 'triangle-area') {
    // Base horizontal, apex above it, perpendicular height dropped inside.
    // Deliberately not the existing 'triangle' type, which labels angles.
    const BL = [30, 145], BR = [210, 145], APEX = [95, 30];
    const FOOT = [APEX[0], BL[1]];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <polygon key="p" points={`${BL.join(',')} ${BR.join(',')} ${APEX.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      figLine('hl', APEX[0], APEX[1], FOOT[0], FOOT[1], { strokeDasharray: '6 6', strokeWidth: 2 }),
      <path key="ra" d={`M ${FOOT[0]} ${FOOT[1] - 13} L ${FOOT[0] + 13} ${FOOT[1] - 13} L ${FOOT[0] + 13} ${FOOT[1]}`} fill="none" stroke="var(--ink)" strokeWidth={2} />,
    ];
    if (fig.b) nodes.push(figLabel('bl', 120, 168, fig.b, 'middle', col('b')));
    // Lower down the dashed line than a height label "should" sit, but the
    // right edge's slope closes the gap to it fast near the apex — even a
    // short "10 cm" two rows up from here (y=95) still clips it. Down here,
    // near the base, the triangle is wide enough for the full label width.
    if (fig.h) nodes.push(figLabel('hh', FOOT[0] + 2, 127, fig.h, 'start', col('h')));
    if (fig.slant) nodes.push(figLabel('sl', 48, 82, fig.slant, 'end', col('slant')));
    // Below the base, alongside 'bl' rather than inside the triangle — 'area'
    // only appears in the Stretch band, where 'slant' is never set, so there
    // is nothing else down here for it to collide with.
    if (fig.area) nodes.push(figLabel('ar', 178, 168, fig.area, 'start'));
    return svgWrap(nodes, 240, 178, 'ta');
  }

  if (fig.type === 'parallelogram') {
    // Shifted 30 units right of where the shape would naturally sit (and the
    // viewBox widened to match) so the end-anchored slant label — which grows
    // leftward and can be a 2-digit "24 mm"-length string — has real room
    // before the slot's own clip boundary, rather than sitting right at the
    // viewBox's x=0 edge where a long label gets cut off.
    const TL = [90, 25], TR = [245, 25], BR = [205, 125], BL = [50, 125];
    const FOOT = [TL[0], BL[1]];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <polygon key="p" points={`${TL.join(',')} ${TR.join(',')} ${BR.join(',')} ${BL.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      figLine('hl', TL[0], TL[1], FOOT[0], FOOT[1], { strokeDasharray: '6 6', strokeWidth: 2 }),
      <path key="ra" d={`M ${FOOT[0]} ${FOOT[1] - 13} L ${FOOT[0] + 13} ${FOOT[1] - 13} L ${FOOT[0] + 13} ${FOOT[1]}`} fill="none" stroke="var(--ink)" strokeWidth={2} />,
    ];
    if (fig.b) nodes.push(figLabel('bl', 127, 148, fig.b, 'middle', col('b')));
    if (fig.h) nodes.push(figLabel('hh', FOOT[0] + 8, 82, fig.h, 'start', col('h')));
    if (fig.slant) nodes.push(figLabel('sl', 60, 72, fig.slant, 'end', col('slant')));
    if (fig.area) nodes.push(figLabel('ar', 170, 82, fig.area, 'middle'));
    return svgWrap(nodes, 270, 160, 'pl');
  }

  if (fig.type === 'trapezium-area') {
    // Sibling of the existing 'trapezium', which hardcodes h as the coloured
    // label and has no distractor slot. Leave that branch untouched — it is
    // still used elsewhere.
    const TL = [58, 24], TR = [148, 24], BR = [190, 124], BL = [16, 124];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <polygon key="p" points={`${TL.join(',')} ${TR.join(',')} ${BR.join(',')} ${BL.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      figLine('hl', 103, 24, 103, 124, { strokeDasharray: '6 6', strokeWidth: 2 }),
      <path key="ra" d="M103 111 L116 111 L116 124" fill="none" stroke="var(--ink)" strokeWidth={2} />,
    ];
    if (fig.a) nodes.push(figLabel('al', 103, 16, fig.a, 'middle', col('a')));
    if (fig.b) nodes.push(figLabel('bl', 103, 146, fig.b, 'middle', col('b')));
    // Right edge (TR to BR) widens going down, and starting hard against the
    // dashed line rather than 8 units clear of it buys back the room that
    // costs — at the original (111, 80) even a plain "10 cm" clipped it.
    if (fig.h) nodes.push(figLabel('hh', 110, 100, fig.h, 'start', col('h')));
    if (fig.slant) nodes.push(figLabel('sl', 196, 80, fig.slant, 'start', col('slant')));
    // 'area' only appears in the Stretch band, where 'slant' is never set —
    // reuses that same outside-the-right-edge spot rather than the shape's
    // own interior, which the left slanting edge cuts close to.
    if (fig.area) nodes.push(figLabel('ar', 196, 80, fig.area, 'start'));
    return svgWrap(nodes, 250, 158, 'tza');
  }

  if (fig.type === 'kite') {
    // Wide enough for a label in each lower quarter: at 120 wide, the
    // diagonals' labels ran over the kite's edges.
    const TOP = [100, 12], LEFT = [18, 80], RIGHT = [182, 80], BOT = [100, 178];
    const unknown = fig.unknown ?? null;
    const col = (k) => (k === unknown ? color : 'var(--ink)');
    const nodes = [
      <polygon key="p" points={`${TOP.join(',')} ${RIGHT.join(',')} ${BOT.join(',')} ${LEFT.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
      // Both diagonals are construction lines, so both are dashed.
      figLine('dh', LEFT[0], LEFT[1], RIGHT[0], RIGHT[1], { strokeDasharray: '6 6', strokeWidth: 2 }),
      figLine('dv', TOP[0], TOP[1], BOT[0], BOT[1], { strokeDasharray: '6 6', strokeWidth: 2 }),
      // One tick on each short side, two on each long side: the usual
      // convention, and what tells a kite from a rhombus at a glance.
      tickMark(TOP, LEFT, 'kl'),
      tickMark(TOP, RIGHT, 'kr'),
    ];
    // Below the horizontal diagonal, where the lower-left quarter is wide
    // enough: above it, in the narrow upper-left quarter, the label ran
    // over the kite's edge.
    if (fig.d1) nodes.push(figLabel('d1', 93, 102, fig.d1, 'end', col('d1')));
    if (fig.d2) nodes.push(figLabel('d2', 107, 114, fig.d2, 'start', col('d2')));
    if (fig.area) nodes.push(figLabel('ar', 100, 200, fig.area, 'middle'));
    return svgWrap(nodes, 200, 208, 'kt');
  }

  if (fig.type === 'parallel-transversal') {
    // Two parallel lines cut by one transversal (Haese: corresponding /
    // alternate / co-interior angles). Fixed schematic geometry, matching
    // textbook convention — the transversal's slant never reflects the
    // actual angle values, only the arc + label at each of the eight fixed
    // positions changes per question. TL/TR/BL/BR name the quadrant around
    // each of the two crossings (1 = upper crossing, 2 = lower).
    //
    // The transversal crosses at about 55°, so TL and BR are the acute
    // wedges and TR and BL the obtuse ones; the generator puts each angle
    // in a wedge of its own kind. `mirror` reflects the drawing left to
    // right. A position keeps its name and its kind, only where it is drawn
    // changes, so the generator's logic is the same either way.
    const W = 260;
    const T0 = [80, 31], T1 = [183, 179];
    const Y1 = 60, Y2 = 150;
    const atY = (y) => T0[0] + ((T1[0] - T0[0]) * (y - T0[1])) / (T1[1] - T0[1]);
    const CROSS = { 1: [atY(Y1), Y1], 2: [atY(Y2), Y2] };
    // Directions in SVG's y-down degrees: right 0, left 180, the transversal
    // down-right DOWN and up-left DOWN + 180.
    const DOWN = (Math.atan2(T1[1] - T0[1], T1[0] - T0[0]) * 180) / Math.PI;
    // [start, sweep] for each quadrant around a crossing.
    const WEDGE = {
      TL: [180, DOWN],              // left round to up-left: acute
      TR: [DOWN + 180, 180 - DOWN], // up-left round to right: obtuse
      BR: [0, DOWN],                // right round to down-right: acute
      BL: [DOWN, 180 - DOWN],       // down-right round to left: obtuse
    };
    const mx = (x) => (fig.mirror ? W - x : x);
    const mdeg = (d) => (fig.mirror ? 180 - d : d);
    const { given, unknown } = fig;
    const line = (key, x1, y1, x2, y2) => <line key={key} x1={mx(x1)} y1={y1} x2={mx(x2)} y2={y2} stroke="var(--ink)" strokeWidth={2} />;
    const chevron = (key, y) => <path key={key} d={`M${mx(40)},${y - 6} L${mx(48)},${y} L${mx(40)},${y + 6}`} fill="none" stroke="var(--ink)" strokeWidth={2} />;
    const elements = [
      line('l1', 20, Y1, 240, Y1), line('l2', 20, Y2, 240, Y2),
      chevron('t1', Y1), chevron('t2', Y2),
      line('tv', T0[0], T0[1], T1[0], T1[1]),
    ];
    const R = 20;
    const mark = (key, pos, label, col, width) => {
      const [c0, c1] = CROSS[pos[2]];
      const cx = mx(c0);
      let [start, sweep] = WEDGE[pos.slice(0, 2)];
      start = mdeg(start);
      if (fig.mirror) sweep = -sweep;
      const rad = (d) => (d * Math.PI) / 180;
      const A = [cx + R * Math.cos(rad(start)), c1 + R * Math.sin(rad(start))];
      const B = [cx + R * Math.cos(rad(start + sweep)), c1 + R * Math.sin(rad(start + sweep))];
      const text = plainAngleLabel(label);
      const [lx, ly] = fitAngleLabel(cx, c1, start, sweep, text, 20, R, 0.5, 0.8, 4);
      return [
        <path key={`${key}a`} d={`M ${A[0]} ${A[1]} A ${R} ${R} 0 0 ${sweep > 0 ? 1 : 0} ${B[0]} ${B[1]}`} fill="none" stroke={col} strokeWidth={width} />,
        figLabel(`${key}l`, lx, ly, text, 'middle', col),
      ];
    };
    if (given) elements.push(...mark('g', given.position, given.label, 'var(--ink)', 2));
    if (unknown) elements.push(...mark('u', unknown.position, unknown.label, color, 2.5));
    return svgWrap(elements, W, 210, 'pt');
  }

  if (fig.type === 'parallel-chain') {
    // Parallel lines combined with a shape, for the Stretch band of angles
    // in parallel lines: every question chains a parallel-line fact with a
    // second fact (angle sum, angles on a line, isosceles, opposite angles).
    //
    // Unlike 'parallel-transversal', each shape is drawn to its true angles:
    // `a` and `b` are the generator's angle sizes and the geometry follows
    // them, so an obtuse answer always looks obtuse. The generator keeps
    // them in a range where the shape stays legible. `labels` maps a mark
    // name to its label; a missing or empty label leaves that mark undrawn.
    // `unknown` names the mark in the slot colour. `mirror` reflects the
    // drawing left to right.
    //
    //   triangle-between  apex A on the top line, base BC on the bottom.
    //                     top = angle between the top line and AB (a),
    //                     base = angle C (b), apex = angle A.
    //   triangle-on-line  a transversal from P on the top line to Q on the
    //                     bottom; a line from R (on the bottom line) meets
    //                     it at S. line = angle at P (a), corner = angle R
    //                     (b), apex = angle S.
    //   arrowhead         a line from P (top) bends at B and meets the
    //                     bottom line at Q. top = angle at P (a), bottom =
    //                     angle at Q (b), bend = angle PBQ.
    //   iso-trapezium     ABCD, AB the bottom, DC the top, AD = BC. A-D are
    //                     the four angles; a is the base angle.
    //   parallelogram     ABCD as above; ext = the exterior angle at A on
    //                     the bottom side extended; a is angle A.
    const { variant, labels = {}, unknown } = fig;
    const rad = (d) => (d * Math.PI) / 180;
    const cot = (d) => 1 / Math.tan(rad(d));
    const a = Number(fig.a), b = Number(fig.b);
    const TOP = 40, BOT = 160, H = BOT - TOP;
    const pts = {};
    const segs = [];
    const marks = []; // [name, vertex, p1, p2]
    const chev = []; // [p, q, count]
    const ticks = []; // [p, q]
    let longLines = true;

    if (variant === 'triangle-between') {
      const A = [0, TOP], B = [-H * cot(a), BOT], C = [H * cot(b), BOT];
      Object.assign(pts, { A, B, C });
      segs.push([A, B], [A, C]);
      marks.push(['top', A, [A[0] - 60, TOP], B], ['base', C, A, B], ['apex', A, B, C]);
    } else if (variant === 'triangle-on-line') {
      const P = [0, TOP], Q = [H * cot(a), BOT];
      const w = Math.min(150, 0.8 * H * (cot(a) + cot(b)));
      const R = [Q[0] - w, BOT];
      const t = w / (Math.cos(rad(b)) + Math.sin(rad(b)) * cot(a));
      const S = [R[0] + t * Math.cos(rad(b)), BOT - t * Math.sin(rad(b))];
      const d = unitVec(Q[0] - P[0], Q[1] - P[1]);
      Object.assign(pts, { P, Q, R, S });
      segs.push([[P[0] - d[0] * 28, P[1] - d[1] * 28], [Q[0] + d[0] * 28, Q[1] + d[1] * 28]], [R, S]);
      marks.push(['line', P, [P[0] + 60, TOP], Q], ['corner', R, Q, S], ['apex', S, R, Q]);
    } else if (variant === 'arrowhead') {
      const MID = (TOP + BOT) / 2;
      const P = [0, TOP], B = [(MID - TOP) * cot(a), MID];
      const Q = [B[0] - (BOT - MID) * cot(b), BOT];
      Object.assign(pts, { P, B, Q });
      segs.push([P, B], [B, Q]);
      marks.push(['top', P, [P[0] + 60, TOP], B], ['bottom', Q, [Q[0] + 60, BOT], B], ['bend', B, P, Q]);
    } else if (variant === 'iso-trapezium' || variant === 'parallelogram') {
      longLines = false;
      const iso = variant === 'iso-trapezium';
      const L = iso ? 220 : 190;
      const A = [0, BOT], B = [L, BOT], D = [H * cot(a), TOP];
      const C = iso ? [L - H * cot(a), TOP] : [L + H * cot(a), TOP];
      Object.assign(pts, { A, B, C, D });
      segs.push([A, B], [B, C], [C, D], [D, A]);
      chev.push([A, B, 1], [D, C, 1]);
      if (iso) ticks.push([A, D], [B, C]);
      else chev.push([A, D, 2], [B, C, 2]);
      marks.push(['A', A, B, D], ['B', B, C, A], ['C', C, D, B], ['D', D, A, C]);
      if (!iso && labels.ext) {
        const E = [A[0] - 55, BOT];
        segs.push([A, E]);
        marks.push(['ext', A, E, D]);
      }
    } else {
      return null;
    }

    // Mirror, then frame everything that is drawn.
    const flip = (p) => (fig.mirror ? [-p[0], p[1]] : p);
    const F = (p) => flip(p);
    const all = [...segs.flat(), ...marks.flatMap((m) => [m[1], m[2], m[3]])].map(F);
    // Long parallel lines run well past the shape, so their arrows sit
    // clear of every corner on them.
    const RUN = longLines ? 64 : 28;
    const x0 = Math.min(...all.map((p) => p[0])) - RUN;
    const x1 = Math.max(...all.map((p) => p[0])) + RUN;
    const y0 = TOP - 26, y1 = BOT + 30;
    const elements = [];
    const seg = (key, p, q, extra) => {
      const [P1, Q1] = [F(p), F(q)];
      elements.push(<line key={key} x1={P1[0]} y1={P1[1]} x2={Q1[0]} y2={Q1[1]} stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" {...extra} />);
    };
    if (longLines) {
      // The two parallel lines run past everything on them.
      [TOP, BOT].forEach((y, i) => {
        elements.push(<line key={`pl${i}`} x1={x0} y1={y} x2={x1} y2={y} stroke="var(--ink)" strokeWidth={2.5} />);
        const cx = fig.mirror ? x1 - 26 : x0 + 26;
        const dx = fig.mirror ? -8 : 8;
        elements.push(<path key={`pc${i}`} d={`M${cx - dx / 2},${y - 6} L${cx + dx / 2},${y} L${cx - dx / 2},${y + 6}`} fill="none" stroke="var(--ink)" strokeWidth={2.5} />);
      });
    }
    segs.forEach(([p, q], i) => seg(`s${i}`, p, q));
    // Chevrons at a side's midpoint, pointing along it.
    chev.forEach(([p, q, count], i) => {
      const [P1, Q1] = [F(p), F(q)];
      const u = unitVec(Q1[0] - P1[0], Q1[1] - P1[1]);
      const n = [-u[1], u[0]];
      const m = [(P1[0] + Q1[0]) / 2, (P1[1] + Q1[1]) / 2];
      for (let k = 0; k < count; k += 1) {
        const o = (k - (count - 1) / 2) * 8;
        const tip = [m[0] + u[0] * (o + 4), m[1] + u[1] * (o + 4)];
        const back = [m[0] + u[0] * (o - 4), m[1] + u[1] * (o - 4)];
        elements.push(<path key={`c${i}-${k}`} d={`M${back[0] + n[0] * 6},${back[1] + n[1] * 6} L${tip[0]},${tip[1]} L${back[0] - n[0] * 6},${back[1] - n[1] * 6}`} fill="none" stroke="var(--ink)" strokeWidth={2.5} />);
      }
    });
    ticks.forEach(([p, q], i) => elements.push(tickMark(F(p), F(q), `pc${i}`)));
    marks.forEach(([name, v, p1, p2]) => {
      const label = labels[name];
      if (!label) return;
      const col = name === unknown ? color : 'var(--ink)';
      elements.push(...angleMarker(F(v), F(p1), F(p2), label, `m-${name}`, col, { fit: true, fontSize: 17, pad: 4 }, 18));
    });
    const w = x1 - x0, h = y1 - y0;
    return svgWrap(<g transform={`translate(${-x0} ${-y0})`}>{elements}</g>, w.toFixed(1), h.toFixed(1), 'pch');
  }

  // Bearings: points with north lines, drawn to their true directions so a
  // bearing over 180 degrees looks it. `points` maps a name to [x, y] in
  // figure units with y up (the generator's bearings, at lengths of about
  // 90-130); `north` lists the points with a north line; `segments` joins
  // points. `angles` marks angles at a point, each either
  //   { at, from, to, label }   the angle under 180 degrees between two
  //                             rays, each 'N' (the north line) or a point
  //   { at, bearing, label }    a bearing: clockwise from the north line,
  //                             reflex if it is over 180, as Haese marks one
  // `unknown: true` puts that angle in the slot colour.
  if (fig.type === 'bearings') {
    const P = Object.fromEntries(Object.entries(fig.points || {}).map(([k, [x, y]]) => [k, [x, -y]]));
    if (Object.keys(P).length < 2) return null;
    const NL_LEN = 64;
    const FS = 20;
    const tip = (k) => [P[k][0], P[k][1] - NL_LEN];
    const north = fig.north || [];
    const segs = fig.segments || [];
    const angles = fig.angles || [];
    const ray = (at, r) => (r === 'N' ? tip(at) : P[r]);
    const elements = [];
    // Every label's centre, so the frame can take them all in.
    const spots = [];
    north.forEach((k) => {
      const [x, y] = P[k];
      elements.push(<line key={`n${k}`} x1={x} y1={y} x2={x} y2={y - NL_LEN + 4} stroke="var(--ink)" strokeWidth={2.5} />);
      elements.push(arrowHead(`na${k}`, x, y - NL_LEN, 0, -1, 'var(--ink)', 12));
      elements.push(figLabel(`nl${k}`, x, y - NL_LEN - 8, 'N', 'middle', 'var(--ink)', FS - 2));
      spots.push([x, y - NL_LEN - 14]);
    });
    segs.forEach(([a, b], i) => {
      elements.push(<line key={`s${i}`} x1={P[a][0]} y1={P[a][1]} x2={P[b][0]} y2={P[b][1]} stroke="var(--ink)" strokeWidth={2.5} strokeLinecap="round" />);
    });
    // Directions in SVG degrees (0 along +x, clockwise, so north is -90).
    const dirTo = (from, to) => (Math.atan2(to[1] - from[1], to[0] - from[0]) * 180) / Math.PI;
    const wedges = {}; // point -> [[start, sweep], ...], clockwise
    angles.forEach((an, i) => {
      const col = an.unknown ? color : 'var(--ink)';
      const v = P[an.at];
      let nodes;
      if (an.bearing !== undefined) {
        nodes = pointAngleMarker(v[0], v[1], -90, -90 + an.bearing, an.bearing, an.label, `ba${i}`, col);
        (wedges[an.at] ||= []).push([-90, an.bearing]);
      } else {
        nodes = angleMarker(v, ray(an.at, an.from), ray(an.at, an.to), an.label, `ba${i}`, col, { fit: true, fontSize: FS, pad: 7 }, 26);
        const [d1, d2] = [dirTo(v, ray(an.at, an.from)), dirTo(v, ray(an.at, an.to))];
        const cw = ((d2 - d1) % 360 + 360) % 360;
        (wedges[an.at] ||= []).push(cw <= 180 ? [d1, cw] : [d2, 360 - cw]);
      }
      elements.push(...nodes);
      const lbl = nodes[nodes.length - 1];
      spots.push([Number(lbl.props.x), Number(lbl.props.y) - FS * 0.35]);
    });
    // Each point's name goes in the widest gap between the lines leaving
    // it, kept out of any angle marked there.
    const gapOf = (a, b) => { const d = Math.abs((((a - b) % 360) + 540) % 360 - 180); return d; };
    Object.entries(P).forEach(([k, [x, y]]) => {
      const rays = segs.filter((sg) => sg.includes(k)).map((sg) => dirTo([x, y], P[sg[0] === k ? sg[1] : sg[0]]));
      if (north.includes(k)) rays.push(-90);
      let best = 90, score = -Infinity;
      for (let c = 0; c < 360; c += 15) {
        let sc = rays.length ? Math.min(...rays.map((r) => gapOf(c, r))) : 180;
        (wedges[k] || []).forEach(([st, sw]) => { if ((((c - st) % 360) + 360) % 360 < sw) sc -= 200; });
        // A small pull downwards and outwards, where a name usually sits.
        sc += Math.sin((c * Math.PI) / 180) * 3;
        if (sc > score) { score = sc; best = c; }
      }
      const d = [Math.cos((best * Math.PI) / 180), Math.sin((best * Math.PI) / 180)];
      const [lx, ly] = [x + d[0] * 22, y + d[1] * 22];
      elements.push(<circle key={`p${k}`} cx={x} cy={y} r={3.5} fill="var(--ink)" />);
      elements.push(figLabel(`pl${k}`, lx, ly + FS * 0.35, k, 'middle', 'var(--ink)', FS));
      spots.push([lx, ly]);
    });
    // The frame: every point and label with room round it, then widened to
    // at least 6:5 so a line close to north-south does not make a tall,
    // narrow drawing that shrinks to fit the row. Hugged, so any text beside
    // it keeps its width.
    const xy = [...Object.values(P), ...north.map(tip), ...spots];
    const M = 26;
    let x0 = Math.min(...xy.map((p) => p[0])) - M, x1 = Math.max(...xy.map((p) => p[0])) + M;
    const y0 = Math.min(...xy.map((p) => p[1])) - M, y1 = Math.max(...xy.map((p) => p[1])) + M;
    const wide = 1.2 * (y1 - y0);
    if (x1 - x0 < wide) { const pad = (wide - (x1 - x0)) / 2; x0 -= pad; x1 += pad; }
    return svgWrap(<g transform={`translate(${-x0} ${-y0})`}>{elements}</g>, (x1 - x0).toFixed(1), (y1 - y0).toFixed(1), 'brg');
  }

  // Regular polygons round a point (polygon-interior-angles Stretch): the
  // wedges at the shared vertex, in order anticlockwise from `start`:
  //   { n }                      a regular polygon, drawn whole
  //   { n, label, partial }      polygon P: only the sides near the point
  //   { gap, label }             an angle between two polygons, marked
  // Adjacent polygons share a side; every side has the same length. Drawn
  // to the true angles, since they have to close round the point; the
  // generator passes P's true n so its corner is the right size.
  if (fig.type === 'polygons-at-point') {
    const S = 62;
    const rad = (d) => (d * Math.PI) / 180;
    const dir = (d) => [Math.cos(rad(d)), -Math.sin(rad(d))];   // y down
    const add = (p, d, len) => [p[0] + dir(d)[0] * len, p[1] + dir(d)[1] * len];
    const V = [0, 0];
    const strokes = [], dashes = [], marks = [];
    let theta = fig.start ?? 0;
    const sgn = fig.mirror ? -1 : 1;
    (fig.wedges ?? []).forEach((w, k) => {
      const alpha = w.n ? 180 - 360 / w.n : w.gap;
      if (w.n) {
        // Walk the polygon from V: heading theta, turning by the exterior
        // angle at each corner, which keeps the inside on the left.
        const ext = 360 / w.n;
        const pts = [V];
        for (let i = 0; i < w.n - 1; i += 1) pts.push(add(pts[i], theta + sgn * i * ext, S));
        if (!w.partial) {
          strokes.push({ key: `p${k}`, pts: [...pts, V], closed: true });
        } else {
          const near = [pts[pts.length - 2], pts[pts.length - 1], V, pts[1], pts[2]];
          strokes.push({ key: `p${k}`, pts: near, closed: false });
          dashes.push({ key: `d${k}a`, a: pts[2], b: add(pts[2], theta + sgn * 2 * ext, S * 0.55) });
          dashes.push({ key: `d${k}b`, a: pts[pts.length - 2], b: add(pts[pts.length - 2], theta + sgn * (w.n - 3) * ext + 180, S * 0.55) });
        }
        if (w.label) {
          const mid = theta + sgn * alpha / 2;
          marks.push({ key: `l${k}`, at: add(V, mid, S * 1.05), text: w.label, color: fig.unknown === w.label ? color : 'var(--ink)', size: 22 });
        }
      } else {
        const r = 24;
        const a = add(V, theta, r), b = add(V, theta + sgn * alpha, r);
        marks.push({ key: `g${k}`, arc: `M ${a[0]} ${a[1]} A ${r} ${r} 0 ${alpha > 180 ? 1 : 0} ${fig.mirror ? 1 : 0} ${b[0]} ${b[1]}` });
        const label = plainAngleLabel(w.label ?? '');
        marks.push({ key: `gl${k}`, at: add(V, theta + sgn * alpha / 2, r + 14 + label.length * 4.5), text: label, color: 'var(--ink)', size: 18 });
      }
      theta += sgn * alpha;
    });
    // Fit the drawing: everything drawn, plus room round each label.
    const all = [...strokes.flatMap((s) => s.pts), ...dashes.flatMap((d) => [d.a, d.b]), ...marks.filter((m) => m.at).map((m) => m.at)];
    const xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
    const M = 22;
    const [x0, y0] = [Math.min(...xs) - M, Math.min(...ys) - M];
    const W = Math.max(...xs) + M - x0, H = Math.max(...ys) + M - y0;
    const T = (p) => [p[0] - x0, p[1] - y0];
    // A large P (a 36-gon's corner is nearly straight) makes a large drawing,
    // which the box then shrinks: lines and labels grow to keep their size.
    const k = Math.max(1, Math.max(W, H) / 260);
    const nodes = [];
    strokes.forEach((s) => {
      const pts = s.pts.map(T).map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
      nodes.push(s.closed
        ? <polygon key={s.key} points={pts} fill="none" stroke="var(--ink)" strokeWidth={3 * k} strokeLinejoin="round" />
        : <polyline key={s.key} points={pts} fill="none" stroke="var(--ink)" strokeWidth={3 * k} strokeLinejoin="round" />);
    });
    dashes.forEach((d) => {
      const [a, b] = [T(d.a), T(d.b)];
      nodes.push(<line key={d.key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--ink)" strokeWidth={2.5 * k} strokeDasharray={`${5 * k},${5 * k}`} />);
    });
    marks.forEach((m) => {
      if (m.arc) nodes.push(<path key={m.key} d={m.arc} transform={`translate(${-x0} ${-y0})`} fill="none" stroke="var(--ink)" strokeWidth={2.5 * k} />);
      else { const p = T(m.at); nodes.push(figLabel(m.key, p[0], p[1] + 7 * k, m.text, 'middle', m.color, m.size * k)); }
    });
    return svgWrap(nodes, Math.round(W), Math.round(H), 'pap');
  }

  if (fig.type === 'polygon') {
    const n = fig.n, radius = 68, cx = 84, cy = 84;
    const verts = [];
    for (let i = 0; i < n; i++) {
      const t = (Math.PI * 2 * i) / n - Math.PI / 2;
      verts.push([cx + radius * Math.cos(t), cy + radius * Math.sin(t)]);
    }
    const ptsStr = verts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const elements = [
      <polygon key="p" points={ptsStr} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];
    // The arc stays inside one corner. At r = 30 a 15- or 20-gon's arc was
    // wider than a side and ran across the neighbouring corners, so it is
    // capped at 40% of the side length.
    const side = 2 * radius * Math.sin(Math.PI / n);
    const arcR = Math.min(30, 0.4 * side);
    const fitOpts = { fit: true, fontSize: 17, pad: 4 };

    if (fig.exterior) {
      // Extend the side INTO vertex 0 past vertex 0, mark the angle between
      // that extension and the side OUT of vertex 0. General vertex math,
      // not hand-tuned to one n. The arc + label reuse angleMarker (the same
      // helper the 'triangle' figure's own exterior-angle mark uses) rather
      // than hand-rolled trig — its bisector-based label placement stays
      // inside the wedge for any n, where a fixed offset from vertex 0 could
      // land outside the polygon for a sharp n=3/4 corner.
      const [x0, y0] = verts[0];
      const [xPrev, yPrev] = verts[n - 1];
      const [xNext, yNext] = verts[1];
      const dirExt = [x0 - xPrev, y0 - yPrev];
      const lenExt = Math.hypot(...dirExt);
      // Long enough that a many-sided polygon's thin exterior wedge (20° at
      // n = 18) still holds its label between the extension and the side.
      const EXT = 64;
      const ext = [x0 + (dirExt[0] / lenExt) * EXT, y0 + (dirExt[1] / lenExt) * EXT];
      elements.push(<line key="ext" x1={x0} y1={y0} x2={ext[0]} y2={ext[1]} stroke="var(--ink)" strokeWidth={2} strokeDasharray="5,5" />);
      // Outside the polygon the arc has no neighbouring corner to run into,
      // so it only has to stay shorter than the side it ends on.
      const extR = Math.min(36, 0.9 * side);
      if (fig.angleLabel) elements.push(...angleMarker([x0, y0], ext, [xNext, yNext], fig.angleLabel, 'al', color, fitOpts, extR));
      // The extension runs up past the top vertex, out of the 168-unit
      // square, where it used to cross into the instruction above: the box
      // takes in the extension and room for the label beside it.
      const xs = [...verts.map((v) => v[0]), ext[0]], ys = [...verts.map((v) => v[1]), ext[1]];
      const PAD = 26;
      const bx = Math.min(...xs) - PAD, by = Math.min(...ys) - PAD;
      const bw = Math.max(...xs) + PAD - bx, bh = Math.max(...ys) + 8 - by;
      return svgWrap(<g transform={`translate(${-bx} ${-by})`}>{elements}</g>, bw.toFixed(1), bh.toFixed(1), 'pg');
    } else {
      // Interior: same angleMarker reuse, at vertex 0 between its two real
      // neighbours — bigger (r=30) and the label always lands inside the
      // polygon by construction (true bisector), unlike the old fixed
      // corner-mark's hand-tuned offset which could spill outside for a
      // sharp n=3/4 corner.
      if (fig.angleLabel) elements.push(...angleMarker(verts[0], verts[n - 1], verts[1], fig.angleLabel, 'al', color, fitOpts, arcR));
    }

    return svgWrap(elements, 168, 168, 'pg');
  }

  if (fig.type === 'polygon-irregular') {
    // Interior-angle-sum Stretch band: all-but-one interior angle labelled
    // around an irregular n-gon. `radiusFactors` (per-vertex multipliers on
    // the regular n-gon's radius, from the generator) makes the outline
    // read as genuinely irregular rather than a regular shape carrying
    // mismatched labels — the actual drawn angles still needn't match the
    // label values exactly (schematic, like every other angle figure here).
    // `interiorValues` (the true interior angles, in degrees) draws the
    // outline to those angles (polygonFromInteriorAngles) instead of from
    // radiusFactors, so an obtuse corner looks obtuse. `exteriorLabels`
    // marks an exterior angle at each vertex that has one: the side coming
    // into the vertex is extended past it, dashed, and the angle between the
    // extension and the side going out is labelled.
    const { n, angles = [], unknownIndex, radiusFactors = [], interiorValues, exteriorLabels = [] } = fig;
    if (!Array.isArray(angles) || angles.length < 3) return null;
    const isUnknown = (i) => (Array.isArray(unknownIndex) ? unknownIndex.includes(i) : i === unknownIndex);
    // Bigger and further out than the single-label polygon types above
    // (radius 90 vs 68, angleMarker's own arc radius pulled down to 6 vs
    // the default 20): this figure labels every vertex at once, so with
    // the default radius a 3-digit label at one vertex and its neighbour's
    // routinely landed on top of each other (checked by hand — median
    // adjacent-label gap was single-digit pixels, sometimes literally
    // overlapping) on a compact hexagon/heptagon. This spacing keeps every
    // pair of labels comfortably apart even at n=7 with 3-digit angles.
    // With an exterior angle at every vertex, the extensions and their
    // labels ring the outline. A full-size outline would push the frame out
    // and the board would scale every label down to fit, so the outline
    // shrinks instead and the frame stays near its usual size.
    const extCount = exteriorLabels.filter(Boolean).length;
    const ringed = extCount > 1;
    const radius = ringed ? 72 : 90, cx = 98, cy = 98;
    // Long enough that the dashes show clearly past the arc on them.
    const EXT_LEN = ringed ? 44 : 56;
    let verts = [];
    if (Array.isArray(interiorValues) && interiorValues.length === n) {
      // Scaled so the outline spans what the radius-90 drawing does.
      const raw = polygonFromInteriorAngles(interiorValues).verts;
      const rx = raw.map((v) => v[0]), ry = raw.map((v) => v[1]);
      const span = Math.max(Math.max(...rx) - Math.min(...rx), Math.max(...ry) - Math.min(...ry)) || 1;
      const k = (2 * radius) / span;
      verts = raw.map(([x, y]) => [x * k, y * k]);
    } else {
      for (let i = 0; i < n; i++) {
        const t = (Math.PI * 2 * i) / n - Math.PI / 2;
        const rf = radiusFactors[i] ?? 1;
        verts.push([cx + radius * rf * Math.cos(t), cy + radius * rf * Math.sin(t)]);
      }
    }
    const ptsStr = verts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
    const elements = [
      <polygon key="p" points={ptsStr} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];
    verts.forEach((v, i) => {
      const label = angles[i];
      if (!label) return;
      const prev = verts[(i - 1 + n) % n];
      const next = verts[(i + 1) % n];
      // unknownIndex is either a single vertex or a list of them: a
      // quadrilateral question can have two equal unknowns, or three vertices
      // carrying the same x. Every existing caller passes a number and is
      // unaffected.
      const labelColor = isUnknown(i) ? color : 'var(--ink)';
      // An arc of radius 8 read as a small bump at an obtuse corner, not as
      // an angle; 13 is as big as neighbouring labels allow at n = 7.
      elements.push(...angleMarker(v, prev, next, label, `pi${i}`, labelColor, { fit: true, fontSize: 17 }, 13));
    });
    // The box fits the drawn outline. A fixed 200 x 200 box let a stretched
    // top vertex (radius factor up to 1.25) poke above the figure and into the
    // instruction, and left dead space wherever the outline came in short.
    // Labels sit inside the outline, so the vertices bound everything.
    // Exterior angles: drawn after the interior ones, and their extensions
    // join the framed points.
    const extEnds = [];
    verts.forEach((v, i) => {
      const label = exteriorLabels[i];
      if (!label) return;
      const prev = verts[(i - 1 + n) % n];
      const next = verts[(i + 1) % n];
      const u = unitVec(v[0] - prev[0], v[1] - prev[1]);
      const E = [v[0] + u[0] * EXT_LEN, v[1] + u[1] * EXT_LEN];
      extEnds.push(E);
      elements.push(<line key={`pe${i}`} x1={v[0]} y1={v[1]} x2={E[0]} y2={E[1]} stroke="var(--ink)" strokeWidth={2} strokeDasharray="5,5" />);
      elements.push(...angleMarker(v, E, next, label, `pe${i}`, isUnknown(i) ? color : 'var(--ink)', { fit: true, fontSize: ringed ? 19 : 17, pad: 4 }, ringed ? 22 : 14));
    });
    // Extra room above the top vertex keeps the outline clear of the
    // instruction over it; exterior labels sit outside the outline, so they
    // get a margin of their own.
    const PAD = extEnds.length ? (ringed ? 16 : 22) : 6, TOP = extEnds.length ? (ringed ? 20 : 26) : 18;
    const xs = [...verts, ...extEnds].map((v) => v[0]);
    const ys = [...verts, ...extEnds].map((v) => v[1]);
    const x0 = Math.min(...xs) - PAD, y0 = Math.min(...ys) - TOP;
    const w = Math.max(...xs) + PAD - x0, h = Math.max(...ys) + PAD - y0;
    return svgWrap(<g transform={`translate(${-x0} ${-y0})`}>{elements}</g>, w.toFixed(1), h.toFixed(1), 'pgi');
  }

  if (fig.type === 'coordinate-grid') {
    // THE ONE FIGURE IN THIS REPO DRAWN TO SCALE.
    //
    // Every other figure is schematic — CLAUDE.md 7: labels carry the truth
    // and the shape stays legible, so a 20 x 3 x 2 cuboid is drawn as a
    // readable box. That convention cannot apply here, because reading values
    // off the picture IS the question. A grid whose squares lied would make
    // "find the gradient of AB" unanswerable. Do not "fix" this to match the
    // others.
    const pts = fig.points || [];
    const seg = fig.segment || null;
    // Lines are { m, c } for y = mx + c, or { x } for a vertical line. `lines`
    // draws several (solving graphically); `line` is the one-line shorthand.
    // `curves` are { a, b, c } for y = ax^2 + bx + c, { cubic: [a, b, c, d] }
    // for y = ax^3 + bx^2 + cx + d, { exp: [k, b, c] } for y = k·b^x + c,
    // or { recip: [k, a, b] } for y = k/(x - a) + b, drawn in two branches;
    // a curve needs a `window`, since no rule here knows which part of it
    // matters. A line or curve is in the slot colour, as the subject of the
    // question; `ink: true` draws it in ink instead (the given curve, when
    // another is the subject), and `dashed: true` dashes it (an asymptote).
    // A curve's `label` is written at `labelAt` [x, y], in its own colour.
    const lines = fig.lines || (fig.line ? [fig.line] : []);
    let x0; let x1; let y0; let y1;

    if (fig.window) {
      // The generator knows what has to be on screen (two lines' crossing,
      // say) better than any rule here could; it passes [x0, x1, y0, y1].
      [x0, x1, y0, y1] = fig.window;
    } else if (pts.length || seg) {
      // Bounds from the content, padded by a square, always including the
      // origin so both axes are on screen.
      const xs = [...pts.map((p) => p.x), ...(seg ? [seg[0][0], seg[1][0]] : []), 0];
      const ys = [...pts.map((p) => p.y), ...(seg ? [seg[0][1], seg[1][1]] : []), 0];
      x0 = Math.min(...xs) - 1; x1 = Math.max(...xs) + 1;
      y0 = Math.min(...ys) - 1; y1 = Math.max(...ys) + 1;
      while (x1 - x0 < 6) { x0 -= 1; x1 += 1; }
      while (y1 - y0 < 6) { y0 -= 1; y1 += 1; }
      // Square the window up. A 6-by-12 box is a legible graph and an
      // illegible slot; the squares stay square either way, so only the
      // window changes.
      while (x1 - x0 < y1 - y0) { if ((x1 - x0) % 2) x1 += 1; else x0 -= 1; }
      while (y1 - y0 < x1 - x0) { if ((y1 - y0) % 2) y1 += 1; else y0 -= 1; }
    } else {
      // A line alone: the same square window round the origin every time, and
      // the line CLIPPED to it. The generators keep their lines near the
      // origin, because a smaller window is what makes the numbers readable
      // from the back of a room.
      x0 = -GRID_REACH; x1 = GRID_REACH; y0 = -GRID_REACH; y1 = GRID_REACH;
    }

    const cell = 26;
    // Asymmetric padding: the y numbers sit outside on the left, the x
    // numbers below, and the axis letters need room beyond the ends.
    const PL = 34; const PR = 32; const PT = 24; const PB = 30;
    const W = (x1 - x0) * cell + PL + PR;
    const H = (y1 - y0) * cell + PT + PB;
    const X = (x) => PL + (x - x0) * cell;
    const Y = (y) => PT + (y1 - y) * cell;

    const nodes = [];
    // Grid lines are var(--ink) at low opacity rather than a second colour —
    // no component may hardcode a hex (CLAUDE.md 5).
    for (let x = x0; x <= x1; x += 1) {
      nodes.push(figLine(`gx${x}`, X(x), Y(y0), X(x), Y(y1), { strokeWidth: 1, strokeOpacity: 0.16 }));
    }
    for (let y = y0; y <= y1; y += 1) {
      nodes.push(figLine(`gy${y}`, X(x0), Y(y), X(x1), Y(y), { strokeWidth: 1, strokeOpacity: 0.16 }));
    }
    // Inequality regions: `shade` tints the UNWANTED side of each line, the
    // Cambridge convention, so the region asked about is the part left clear.
    // Each is { m, c, side: 'above' | 'below' } or { x, side: 'left' |
    // 'right' }: the window clipped to that half-plane, in ink at low
    // opacity, under the lines and axes. Where two overlap the tint doubles,
    // as two pencil shadings would. `regionLabel` [x, y] writes R inside the
    // clear part.
    (fig.shade || []).forEach((sh, si) => {
      // Inside the unwanted half-plane: positive.
      const out = sh.x !== undefined
        ? ([x]) => (sh.side === 'left' ? sh.x - x : x - sh.x)
        : ([x, y]) => (sh.side === 'above' ? y - (sh.m * x + sh.c) : sh.m * x + sh.c - y);
      // One pass of Sutherland-Hodgman: the window, clipped to the half-plane.
      const box = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      const poly = [];
      box.forEach((p, i) => {
        const q = box[(i + 1) % box.length];
        const [fp, fq] = [out(p), out(q)];
        if (fp >= 0) poly.push(p);
        if ((fp >= 0) !== (fq >= 0)) {
          const t = fp / (fp - fq);
          poly.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
        }
      });
      if (poly.length >= 3) {
        nodes.push(<polygon key={`sh${si}`} points={poly.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')} fill="var(--ink)" fillOpacity={0.16} stroke="none" />);
      }
    });
    nodes.push(figLine('ax', X(x0), Y(0), X(x1), Y(0), { strokeWidth: 2.5 }));
    nodes.push(figLine('ay', X(0), Y(y0), X(0), Y(y1), { strokeWidth: 2.5 }));

    // The line or segment is the subject of the question, so it takes the
    // slot colour, like every other `unknown` in this file.
    const strokeOf = (o) => (o.ink ? 'var(--ink)' : color);
    const dashOf = (o) => (o.dashed ? { strokeDasharray: '8 6' } : {});
    lines.forEach((ln, li) => {
      if (ln.x !== undefined) {
        nodes.push(<line key={`ln${li}`} x1={X(ln.x)} y1={Y(y0)} x2={X(ln.x)} y2={Y(y1)} stroke={strokeOf(ln)} strokeWidth={3} {...dashOf(ln)} />);
        return;
      }
      const { m, c } = ln;
      const cand = [];
      const add = (x, y) => {
        if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9) cand.push([x, y]);
      };
      add(x0, m * x0 + c); add(x1, m * x1 + c);
      if (m !== 0) { add((y0 - c) / m, y0); add((y1 - c) / m, y1); }
      let best = [cand[0], cand[0]]; let far = -1;
      cand.forEach((a) => cand.forEach((b) => {
        const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (d > far) { far = d; best = [a, b]; }
      }));
      nodes.push(
        <line
          key={`ln${li}`}
          x1={X(best[0][0])}
          y1={Y(best[0][1])}
          x2={X(best[1][0])}
          y2={Y(best[1][1])}
          stroke={strokeOf(ln)}
          strokeWidth={3}
          {...dashOf(ln)}
        />
      );
    });
    // Curves, in the slot colour like a line unless `ink`. Sampled finely and
    // clipped to the window by hand: a clipPath needs a document-unique id,
    // and four boxes share a page.
    const curveFn = (cv) => {
      if (cv.cubic) { const [a, b, c, d] = cv.cubic; return (x) => ((a * x + b) * x + c) * x + d; }
      // y = k/(x - a) + b, a reciprocal graph in two branches.
      if (cv.recip) { const [k, a, b] = cv.recip; return (x) => k / (x - a) + b; }
      if (cv.exp) { const [k, b, c] = cv.exp; return (x) => k * b ** x + c; }
      return (x) => cv.a * x * x + cv.b * x + cv.c;
    };
    (fig.curves || []).forEach((cv, ci) => {
      const f = curveFn(cv);
      const inY = (y) => y >= y0 - 1e-9 && y <= y1 + 1e-9;
      const N = Math.max(80, (x1 - x0) * 24);
      const runs = [];
      let run = null;
      let prev = null;
      for (let i = 0; i <= N; i += 1) {
        const x = x0 + ((x1 - x0) * i) / N;
        // A reciprocal graph's branches are never joined across the
        // asymptote, even where both sides are on the grid.
        if (cv.recip && prev && prev[0] < cv.recip[1] && x >= cv.recip[1]) { run = null; prev = null; if (x === cv.recip[1]) continue; }
        const y = f(x);
        if (inY(y)) {
          if (!run) {
            run = [];
            // Entering the window: start on its edge, not one step inside.
            if (prev) {
              const edge = prev[1] > y1 ? y1 : y0;
              run.push([prev[0] + ((x - prev[0]) * (edge - prev[1])) / (y - prev[1]), edge]);
            }
            runs.push(run);
          }
          run.push([x, y]);
        } else if (run) {
          const [px, py] = prev;
          const edge = y > y1 ? y1 : y0;
          run.push([px + ((x - px) * (edge - py)) / (y - py), edge]);
          run = null;
        }
        prev = [x, y];
      }
      runs.forEach((r, ri) => {
        if (r.length < 2) return;
        nodes.push(
          <polyline
            key={`cv${ci}-${ri}`}
            points={r.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ')}
            fill="none"
            stroke={strokeOf(cv)}
            strokeWidth={3}
            strokeLinejoin="round"
            {...dashOf(cv)}
          />
        );
      });
      if (cv.label && cv.labelAt) {
        nodes.push(
          <g key={`cl${ci}`} stroke="var(--ground)" strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>
            {figLabel(`clt${ci}`, X(cv.labelAt[0]), Y(cv.labelAt[1]), cv.label, 'middle', strokeOf(cv), 19 * Math.max(1, Math.max(x1 - x0, y1 - y0) / 10))}
          </g>
        );
      }
    });
    if (seg) {
      nodes.push(
        <line
          key="sg"
          x1={X(seg[0][0])}
          y1={Y(seg[0][1])}
          x2={X(seg[1][0])}
          y2={Y(seg[1][1])}
          stroke={color}
          strokeWidth={3}
        />
      );
    }

    // Axis numbers every square while the grid is small, every other once it
    // is not, so they never collide at any span.
    // At the label floor (20px on screen), however big the window: a bigger
    // window draws smaller in the same box, so its numbers grow in proportion.
    // Every square while a square holds "−5" at that size with a gap, every
    // other once it does not: fewer numbers, never smaller ones.
    const zoom = Math.max(1, Math.max(x1 - x0, y1 - y0) / 10);
    const NUM = Math.max(16 * zoom, 20.1 / boxScale('coordinate-grid', W, H));
    const stepX = cell * boxScale('coordinate-grid', W, H) >= 34 ? 1 : 2;
    const stepY = stepX;
    const signedNum = (v) => String(v).replace('-', '\u2212');
    // Above the lines, with a halo in the ground colour, so a line running
    // through a number never strikes it out.
    const nums = [];
    for (let x = Math.ceil(x0 / stepX) * stepX; x <= x1; x += stepX) {
      if (x !== 0) nums.push(figLabel(`nx${x}`, X(x), Y(0) + NUM + 3, signedNum(x), 'middle', 'var(--ink)', NUM));
    }
    for (let y = Math.ceil(y0 / stepY) * stepY; y <= y1; y += stepY) {
      if (y !== 0) nums.push(figLabel(`ny${y}`, X(0) - 6, Y(y) + NUM * 0.36, signedNum(y), 'end', 'var(--ink)', NUM));
    }
    nodes.push(<g key="nums" stroke="var(--ground)" strokeWidth={4} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{nums}</g>);
    // O only where the origin is a corner of the grid. With numbers running
    // both sides of it, an O tucked under the axis reads as part of "-1".
    if (x0 === 0 || y0 === 0) {
      nodes.push(figLabel('lo', X(0) - 6, Y(0) + NUM + 3, 'O', 'end', 'var(--ink)', NUM));
    }
    nodes.push(figLabel('lx', X(x1) + 8, Y(0) + 6, 'x', 'start', 'var(--ink)', NUM * 1.1));
    nodes.push(figLabel('ly', X(0) + 8, Y(y1) - 5, 'y', 'start', 'var(--ink)', NUM * 1.1));

    const cx = pts.length ? pts.reduce((s, q) => s + q.x, 0) / pts.length : 0;
    const cy = pts.length ? pts.reduce((s, q) => s + q.y, 0) / pts.length : 0;
    pts.forEach((p, i) => {
      nodes.push(<circle key={`pt${i}`} cx={X(p.x)} cy={Y(p.y)} r={5} fill="var(--ink)" />);
      if (!p.label) return;
      // Pushed away from the middle of the plotted set, not away from the
      // origin: away from the origin puts the label of a lower-left point
      // straight onto the segment leaving it. A point on a curve can pin
      // its label's corner instead, `labelDir: [ux, uy]` (each 1 or -1),
      // since only its generator knows which way the curve leaves it.
      const ux = p.labelDir ? p.labelDir[0] : p.x === cx ? 1 : Math.sign(p.x - cx);
      const uy = p.labelDir ? p.labelDir[1] : p.y === cy ? 1 : Math.sign(p.y - cy);
      // labelDir [0, -1] or [0, 1]: centred under or over the point, as a
      // parabola's vertex is marked, clear of the curve leaving it.
      // Haloed in the ground colour, like the axis numbers, so a label may
      // cross an axis or a gridline and stay legible.
      // `small`: the size of an axis number, for a mark on a crowded graph
      // (a parabola's vertex).
      const fs = p.small ? NUM : NUM * 1.15;
      const label = ux === 0
        ? figLabel(`pl${i}`, X(p.x), uy < 0 ? Y(p.y) + 12 + fs * 0.72 : Y(p.y) - 12 - fs * 0.22, p.label, 'middle', 'var(--ink)', fs)
        : figLabel(`pl${i}`, X(p.x) + ux * 11, Y(p.y) - uy * 11 + 6, p.label, ux >= 0 ? 'start' : 'end', 'var(--ink)', fs);
      nodes.push(<g key={`plh${i}`} stroke="var(--ground)" strokeWidth={5} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{label}</g>);
    });

    if (fig.regionLabel) {
      const [rx, ry] = fig.regionLabel;
      nodes.push(figLabel('rl', X(rx), Y(ry) + 8, 'R', 'middle', 'var(--ink)', NUM * 1.5));
    }

    return svgWrap(nodes, W, H, 'cg');
  }

  // Transformations on a grid (Haese 20A-D, Rayner 11.3), drawn to scale
  // like coordinate-grid: the squares are what the student counts.
  //   shapes     [{ pts: [[x, y], ...], name?, vertex? }] the objects, in ink.
  //              `name` is written inside ('A', 'B'); `vertex` is
  //              { index, text } for a lettered corner. A shape of one
  //              point is drawn as a lettered dot alone.
  //   solution   shapes drawn only on reveal, in the slot colour
  //   mirror     a line: { x }, { y } or { m, c } (y = x is { m: 1, c: 0 });
  //              mirrorLabel its equation, drawn dashed. solutionMirror is
  //              the same, drawn only on reveal.
  //   centre     [x, y] marked with a dot; solutionCentre only on reveal
  // The window covers every shape, the solution and the centre, so nothing
  // moves when the answer is shown. An image's vertex is written A' with an
  // ASCII apostrophe: the label font has no U+2032 prime, and its apostrophe
  // is drawn as one.
  if (fig.type === 'transform-grid') {
    const all = [
      ...(fig.shapes ?? []).flatMap((s) => s.pts), ...(fig.solution ?? []).flatMap((s) => s.pts),
      ...(fig.centre ? [fig.centre] : []), ...(fig.solutionCentre ? [fig.solutionCentre] : []), [0, 0],
    ];
    let x0 = Math.min(...all.map((p) => p[0])) - 1, x1 = Math.max(...all.map((p) => p[0])) + 1;
    let y0 = Math.min(...all.map((p) => p[1])) - 1, y1 = Math.max(...all.map((p) => p[1])) + 1;
    [x0, x1, y0, y1] = [Math.floor(x0), Math.ceil(x1), Math.floor(y0), Math.ceil(y1)];
    while (x1 - x0 < 8) { x0 -= 1; if (x1 - x0 < 8) x1 += 1; }
    while (y1 - y0 < 8) { y0 -= 1; if (y1 - y0 < 8) y1 += 1; }
    // Generators keep the window to at most 14 by 10, so a cell of 30 fills
    // the box beside the question without shrinking the labels.
    const cell = Math.min(30, 480 / (x1 - x0), 300 / (y1 - y0));
    const PL = 32, PR = 34, PT = 24, PB = 30;
    const W = (x1 - x0) * cell + PL + PR, H = (y1 - y0) * cell + PT + PB;
    const X = (x) => PL + (x - x0) * cell;
    const Y = (y) => PT + (y1 - y) * cell;
    const nodes = [];
    for (let x = x0; x <= x1; x += 1) nodes.push(figLine(`gx${x}`, X(x), Y(y0), X(x), Y(y1), { strokeWidth: 1, strokeOpacity: 0.16 }));
    for (let y = y0; y <= y1; y += 1) nodes.push(figLine(`gy${y}`, X(x0), Y(y), X(x1), Y(y), { strokeWidth: 1, strokeOpacity: 0.16 }));
    if (y0 <= 0 && y1 >= 0) nodes.push(figLine('ax', X(x0), Y(0), X(x1), Y(0), { strokeWidth: 2 }));
    if (x0 <= 0 && x1 >= 0) nodes.push(figLine('ay', X(0), Y(y0), X(0), Y(y1), { strokeWidth: 2 }));
    // Axis numbers at the label floor (20px on screen), every square while a
    // square is wide enough to hold "−5" at that size with a gap, every other
    // square once it is not: fewer numbers, never smaller ones.
    const NUM = 20.1 / boxScale('transform-grid', W, H);
    const step = cell * boxScale('transform-grid', W, H) >= 34 ? 1 : 2;
    const n = (v) => String(v).replace('-', '\u2212');
    const nums = [];
    for (let x = Math.ceil(x0 / step) * step; x <= x1; x += step) if (x !== 0) nums.push(figLabel(`nx${x}`, X(x), Y(0) + NUM + 2, n(x), 'middle', 'var(--ink)', NUM));
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) if (y !== 0) nums.push(figLabel(`ny${y}`, X(0) - 5, Y(y) + NUM * 0.36, n(y), 'end', 'var(--ink)', NUM));
    // Haloed in the ground colour, so a shape over a number never strikes it out.
    nodes.push(<g key="nums" stroke="var(--ground)" strokeWidth={4} strokeLinejoin="round" style={{ paintOrder: 'stroke' }}>{nums}</g>);
    nodes.push(figLabel('lx', X(x1) + 8, Y(0) + NUM * 0.36, 'x', 'start', 'var(--ink)', NUM * 1.1));
    nodes.push(figLabel('ly', X(0) + 7, Y(y1) - 6, 'y', 'start', 'var(--ink)', NUM * 1.1));

    const lineOf = (key, ln, label, stroke) => {
      let a, b;
      if (ln.x !== undefined) { a = [ln.x, y0]; b = [ln.x, y1]; } else if (ln.y !== undefined) { a = [x0, ln.y]; b = [x1, ln.y]; } else {
        const cand = [];
        const keep = (x, y) => { if (x >= x0 - 1e-9 && x <= x1 + 1e-9 && y >= y0 - 1e-9 && y <= y1 + 1e-9) cand.push([x, y]); };
        keep(x0, ln.m * x0 + ln.c); keep(x1, ln.m * x1 + ln.c); keep((y0 - ln.c) / ln.m, y0); keep((y1 - ln.c) / ln.m, y1);
        cand.sort((p, q) => p[0] - q[0]);
        [a, b] = [cand[0], cand[cand.length - 1]];
      }
      const out = [<line key={key} x1={X(a[0])} y1={Y(a[1])} x2={X(b[0])} y2={Y(b[1])} stroke={stroke} strokeWidth={3} strokeDasharray="8,6" />];
      if (label) {
        // At the top end of the line, beside it. A diagonal's label sits a
        // little way down the line and to its right, clear of the dashes.
        const [top, low] = Y(a[1]) < Y(b[1]) ? [a, b] : [b, a];
        if (ln.m === undefined) out.push(figLabel(`${key}l`, X(top[0]) + 6, Y(top[1]) + 16, label, 'start', stroke, 17));
        else {
          const d = unitVec(X(low[0]) - X(top[0]), Y(low[1]) - Y(top[1]));
          const side = d[1] > 0 ? [d[1], -d[0]] : [-d[1], d[0]];
          const right = side[0] >= 0 ? side : [-side[0], -side[1]];
          out.push(figLabel(`${key}l`, X(top[0]) + d[0] * 30 + right[0] * 12, Y(top[1]) + d[1] * 30 + right[1] * 12 + 6, label, 'start', stroke, 17));
        }
      }
      return out;
    };
    if (fig.mirror) nodes.push(...lineOf('mir', fig.mirror, fig.mirrorLabel, 'var(--ink)'));
    if (shown && fig.solutionMirror) nodes.push(...lineOf('smir', fig.solutionMirror, fig.solutionMirrorLabel, color));

    const drawShape = (s, k, stroke, fillOpacity) => {
      // A single point is a lettered dot alone, with no outline.
      const lone = s.pts.length === 1;
      const pts = s.pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ');
      if (!lone) nodes.push(<polygon key={`sh${k}`} points={pts} fill={stroke} fillOpacity={fillOpacity} stroke={stroke} strokeWidth={3} strokeLinejoin="round" />);
      const G = [s.pts.reduce((t, p) => t + p[0], 0) / s.pts.length, s.pts.reduce((t, p) => t + p[1], 0) / s.pts.length];
      if (s.name) {
        // Inside, at the centre, when there is room; a thin shape has its
        // letter just above it instead, clear of its edges.
        const segDist = (p, q) => {
          const [dx, dy] = [q[0] - p[0], q[1] - p[1]];
          const t = Math.max(0, Math.min(1, ((G[0] - p[0]) * dx + (G[1] - p[1]) * dy) / (dx * dx + dy * dy)));
          return Math.hypot(G[0] - p[0] - t * dx, G[1] - p[1] - t * dy);
        };
        const room = Math.min(...s.pts.map((p, i) => segDist(p, s.pts[(i + 1) % s.pts.length])));
        // Beside it, on the side away from the y-axis and its numbers.
        const xs = s.pts.map((p) => p[0]), ys = s.pts.map((p) => p[1]);
        const midY = Y((Math.min(...ys) + Math.max(...ys)) / 2) + 7;
        if (room >= 0.45) nodes.push(figLabel(`sn${k}`, X(G[0]), Y(G[1]) + 7, s.name, 'middle', stroke, 20));
        else if (G[0] > 0) nodes.push(figLabel(`sn${k}`, X(Math.max(...xs)) + 8, midY, s.name, 'start', stroke, 20));
        else nodes.push(figLabel(`sn${k}`, X(Math.min(...xs)) - 8, midY, s.name, 'end', stroke, 20));
      }
      if (s.vertex) {
        const p = s.pts[s.vertex.index];
        // A lone point has no outward side: its letter goes up and right.
        const out = lone ? unitVec(1, -1) : unitVec(p[0] - G[0], -(p[1] - G[1]));
        // Pushed out from the shape, in whichever of eight directions points
        // most nearly outward without landing on an axis's numbers (below
        // the x-axis, left of the y-axis) or on the axis itself.
        const at = (d) => [X(p[0]) + d[0] * 17, Y(p[1]) + d[1] * 17];
        const clash = ([lx, ly]) => (Math.abs(ly - Y(0)) < 14 || (ly > Y(0) && ly < Y(0) + 24))
          || (Math.abs(lx - X(0)) < 14 || (lx < X(0) && lx > X(0) - 26));
        const dirs = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => [Math.cos((i * Math.PI) / 4), Math.sin((i * Math.PI) / 4)]);
        const score = (d) => d[0] * out[0] + d[1] * out[1] - (clash(at(d)) ? 2 : 0);
        const best = [out, ...dirs].reduce((a, d) => (score(d) > score(a) ? d : a));
        const [lx, ly] = at(best);
        nodes.push(<circle key={`sv${k}`} cx={X(p[0])} cy={Y(p[1])} r={4.5} fill={stroke} />);
        nodes.push(figLabel(`svl${k}`, lx, ly + 6, s.vertex.text, 'middle', stroke, 19));
      }
    };
    (fig.shapes ?? []).forEach((s, k) => drawShape(s, `o${k}`, 'var(--ink)', 0.08));
    if (shown) (fig.solution ?? []).forEach((s, k) => drawShape(s, `s${k}`, color, 0.15));
    const dot = (key, p, fill) => nodes.push(<circle key={key} cx={X(p[0])} cy={Y(p[1])} r={5.5} fill={fill} />);
    if (fig.centre) dot('cen', fig.centre, 'var(--ink)');
    if (shown && fig.solutionCentre) dot('scen', fig.solutionCentre, color);
    return svgWrap(nodes, Math.round(W), Math.round(H), 'tg');
  }

  if (fig.type === 'vector-grid') {
    // Column vectors on a squared grid, drawn to the data: each arrow runs
    // between grid points, so its x-step and y-step can be counted. No axes:
    // a vector has no position. Config:
    //   arrows    [{ from: [x, y], to: [x, y], label: 'a' }]   on the question
    //   solution  the same, drawn in the slot colour on reveal
    //   points    [{ at: [x, y], name: 'A' }]                 lettered dots
    const arrows = fig.arrows ?? [], sol = fig.solution ?? [], pts = fig.points ?? [];
    const all = [...arrows, ...sol].flatMap((v) => [v.from, v.to]).concat(pts.map((p) => p.at));
    let x0 = Math.min(...all.map((p) => p[0])) - 1, x1 = Math.max(...all.map((p) => p[0])) + 1;
    let y0 = Math.min(...all.map((p) => p[1])) - 1, y1 = Math.max(...all.map((p) => p[1])) + 1;
    // Landscape, at least 10 squares by 6, so it fills the box beside the
    // question rather than standing in a tall narrow strip.
    while (x1 - x0 < 10) { x0 -= 1; if (x1 - x0 < 10) x1 += 1; }
    while (y1 - y0 < 6) { y0 -= 1; if (y1 - y0 < 6) y1 += 1; }
    const cell = Math.min(40, 520 / (x1 - x0), 280 / (y1 - y0));
    const P = 20;
    const W = (x1 - x0) * cell + 2 * P, H = (y1 - y0) * cell + 2 * P;
    const X = (x) => P + (x - x0) * cell;
    const Y = (y) => P + (y1 - y) * cell;
    const nodes = [];
    for (let x = x0; x <= x1; x += 1) nodes.push(figLine(`gx${x}`, X(x), Y(y0), X(x), Y(y1), { strokeWidth: 1, strokeOpacity: 0.22 }));
    for (let y = y0; y <= y1; y += 1) nodes.push(figLine(`gy${y}`, X(x0), Y(y), X(x1), Y(y), { strokeWidth: 1, strokeOpacity: 0.22 }));
    const arrow = (key, v, stroke) => {
      const [ax, ay, bx, by] = [X(v.from[0]), Y(v.from[1]), X(v.to[0]), Y(v.to[1])];
      const [ux, uy] = unitVec(bx - ax, by - ay);
      const out = [
        <line key={key} x1={ax} y1={ay} x2={bx - ux * 12} y2={by - uy * 12} stroke={stroke} strokeWidth={4} />,
        arrowHead(`${key}h`, bx, by, ux, uy, stroke, 16),
      ];
      if (v.label) {
        // Beside the middle, on the side away from the grid's centre.
        const [mx, my] = [(ax + bx) / 2, (ay + by) / 2];
        let [nx, ny] = [-uy, ux];
        if (nx * (mx - W / 2) + ny * (my - H / 2) < 0) [nx, ny] = [-nx, -ny];
        out.push(vecLabel(`${key}l`, mx + nx * 20, my + ny * 20 + 9, v.label, 'middle', stroke, 28));
      }
      return out;
    };
    arrows.forEach((v, i) => nodes.push(...arrow(`va${i}`, v, 'var(--ink)')));
    if (shown) sol.forEach((v, i) => nodes.push(...arrow(`vs${i}`, v, color)));
    pts.forEach((p, i) => {
      nodes.push(<circle key={`vp${i}`} cx={X(p.at[0])} cy={Y(p.at[1])} r={4.5} fill="var(--ink)" />);
      nodes.push(figLabel(`vpl${i}`, X(p.at[0]) - 9, Y(p.at[1]) - 9, p.name, 'end', 'var(--ink)', 24));
    });
    return svgWrap(nodes, W, H, 'vg');
  }

  if (fig.type === 'vector-diagram') {
    // A shape with vectors along its sides, for writing one vector in terms
    // of others. Schematic (convention 7): each layout's geometry is fixed.
    //   layout    'triangle'      vertices [O, A, B]: O bottom left, A top,
    //                             B bottom right
    //             'parallelogram' vertices [A, B, C, D]: A bottom left, then
    //                             anticlockwise
    //   vertices  their names, in that order
    //   arrows    [{ from: 'O', to: 'A', label: 'a' }] along a side
    //   points    [{ name: 'M', on: ['A', 'B'], t: 0.5 }]  a dot t of the way
    //             from the first vertex to the second
    //   solution  [{ from: 'O', to: 'M' }] the vector asked for, dashed in
    //             the slot colour on reveal
    const LAYOUT = {
      triangle: [[40, 196], [170, 34], [320, 196]],
      parallelogram: [[40, 196], [250, 196], [330, 46], [120, 46]],
    }[fig.layout];
    if (!LAYOUT) return null;
    const at = {};
    fig.vertices.forEach((name, i) => { at[name] = LAYOUT[i]; });
    (fig.points ?? []).forEach((p) => {
      const [a, b] = p.on.map((n) => at[n]);
      at[p.name] = [a[0] + (b[0] - a[0]) * p.t, a[1] + (b[1] - a[1]) * p.t];
    });
    const G = [LAYOUT.reduce((t, q) => t + q[0], 0) / LAYOUT.length, LAYOUT.reduce((t, q) => t + q[1], 0) / LAYOUT.length];
    const W = 360, H = 232;
    const nodes = [];
    LAYOUT.forEach((q, i) => {
      const r = LAYOUT[(i + 1) % LAYOUT.length];
      nodes.push(figLine(`vd${i}`, q[0], q[1], r[0], r[1], { strokeLinecap: 'round' }));
    });
    // An arrowhead at the middle of its side, its label just outside it. A
    // point near the middle of the same side moves them along, clear of its
    // dot and its letter.
    (fig.arrows ?? []).forEach((v, i) => {
      const [a, b] = [at[v.from], at[v.to]];
      const [ux, uy] = unitVec(b[0] - a[0], b[1] - a[1]);
      let s = 0.5;
      (fig.points ?? []).forEach((p) => {
        const t = p.on[0] === v.from && p.on[1] === v.to ? p.t : p.on[0] === v.to && p.on[1] === v.from ? 1 - p.t : null;
        if (t !== null && Math.abs(t - 0.5) < 0.2) s = t >= 0.5 ? 0.25 : 0.75;
      });
      const [mx, my] = [a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s];
      nodes.push(arrowHead(`vh${i}`, mx + ux * 7, my + uy * 7, ux, uy, 'var(--ink)', 15));
      let [nx, ny] = [-uy, ux];
      if (nx * (mx - G[0]) + ny * (my - G[1]) < 0) [nx, ny] = [-nx, -ny];
      nodes.push(vecLabel(`vl${i}`, mx + nx * 22, my + ny * 22 + 9, v.label, 'middle', 'var(--ink)', 28));
    });
    if (shown) {
      (fig.solution ?? []).forEach((v, i) => {
        const [a, b] = [at[v.from], at[v.to]];
        const [ux, uy] = unitVec(b[0] - a[0], b[1] - a[1]);
        nodes.push(<line key={`vs${i}`} x1={a[0]} y1={a[1]} x2={b[0] - ux * 12} y2={b[1] - uy * 12} stroke={color} strokeWidth={3} strokeDasharray="8,6" />);
        nodes.push(arrowHead(`vsh${i}`, b[0], b[1], ux, uy, color, 14));
      });
    }
    // Vertex names outward from the centre; a point on a side gets a dot and
    // its name outward from the centre too.
    const name = (key, n, q, dot) => {
      const [ox, oy] = unitVec(q[0] - G[0], q[1] - G[1]);
      if (dot) nodes.push(<circle key={`${key}d`} cx={q[0]} cy={q[1]} r={5} fill="var(--ink)" />);
      nodes.push(figLabel(key, q[0] + ox * 22, q[1] + oy * 22 + 8, n, 'middle', 'var(--ink)', 24));
    };
    fig.vertices.forEach((n) => name(`vn${n}`, n, at[n], false));
    (fig.points ?? []).forEach((p) => name(`vp${p.name}`, p.name, at[p.name], true));
    return svgWrap(nodes, W, H, 'vd');
  }

  if (fig.type === 'branching-pattern') {
    // Each node at generation k grows `ratio` children at generation k+1
    // (Haese 26C: geometric growth shown as a tree, not literal dots, since
    // raw counts explode too fast to lay out honestly past 3 generations).
    // `counts` is the node count per row, already computed by the
    // generator; children of node i in one row sit directly under it as a
    // contiguous block (index Math.floor(i / ratio) in the row above), so
    // the drawn tree reads as one growing shape rather than loose dots.
    const { ratio, counts = [] } = fig;
    if (!Array.isArray(counts) || counts.length < 1) return null;
    const W = 260;
    const rowY = [30, 95, 160].slice(0, counts.length);
    const nodeAt = (row, i) => {
      const n = counts[row];
      return [(W / (n + 1)) * (i + 1), rowY[row]];
    };
    const lines = [];
    const dots = [];
    for (let row = 0; row < counts.length; row++) {
      for (let i = 0; i < counts[row]; i++) {
        const [x, y] = nodeAt(row, i);
        if (row > 0) {
          const [px, py] = nodeAt(row - 1, Math.floor(i / ratio));
          lines.push(<line key={`ln${row}-${i}`} x1={px} y1={py} x2={x} y2={y} stroke="var(--ink)" strokeWidth={2} />);
        }
        dots.push(<circle key={`nd${row}-${i}`} cx={x} cy={y} r={6} fill="var(--ink)" />);
      }
    }
    return svgWrap([...lines, ...dots], W, 180, 'bp');
  }

  if (fig.type === 'growing-pattern') {
    // Terms 1 to 3 of an arithmetic growing pattern (Haese 26B), side by
    // side on a common baseline, each with its term number underneath. Each
    // motif shows where the constant step comes from, so the pattern is
    // something to reason about rather than a long row to count:
    //   matchsticks  a chain of `sides`-gons sharing a side: triangles,
    //                squares, houses or hexagons. Term n uses n shapes and
    //                (sides - 1)n + 1 sticks.
    //   arms         a centre dot with `arms` arms (2: an L, 3: a T, 4: a
    //                cross) of n dots each: arms × n + 1 dots.
    //   columns      a block `rows` high and n columns wide, beside a post
    //                of `post` marks: rows × n + post. `mark` is 'dot' or
    //                'tile'.
    // Drawn to the pattern, like the data displays: every mark is counted.
    const { motif } = fig;
    const U = 19;                  // one dot pitch, or one matchstick
    const R = 5.5;                 // dot radius
    const GAP = 46;                // between terms
    const BOTTOM = 30;             // baseline to term label
    const ink = 'var(--ink)';
    // Each term drawn about its own origin (x from 0, y up from 0), returning
    // its nodes and width; the terms are then laid side by side.
    const drawTerm = (n, t) => {
      const out = [];
      const dot = (x, y, k) => out.push(<circle key={`d${t}-${k}`} cx={x} cy={-y} r={R} fill={ink} />);
      const tile = (x, y, k) => out.push(<rect key={`t${t}-${k}`} x={x - U * 0.42} y={-y - U * 0.42} width={U * 0.84} height={U * 0.84} fill={ink} />);
      const stick = (x1, y1, x2, y2, k) => out.push(<line key={`s${t}-${k}`} x1={x1} y1={-y1} x2={x2} y2={-y2} stroke={ink} strokeWidth={3.5} strokeLinecap="round" />);
      if (motif === 'matchsticks') {
        const L = U * 1.6;
        const sides = fig.sides;
        const seen = new Set();
        let k = 0;
        // A stick drawn once: a shared side between two shapes is one stick.
        const once = (x1, y1, x2, y2) => {
          const key = [[x1, y1], [x2, y2]].map((p) => p.map((v) => v.toFixed(1)).join(',')).sort().join(';');
          if (seen.has(key)) return;
          seen.add(key);
          stick(x1, y1, x2, y2, k += 1);
        };
        let w = 0;
        for (let i = 0; i < n; i++) {
          if (sides === 3) {
            // Up and down triangles in a strip, alternately.
            const x = (i * L) / 2, h = L * 0.866;
            const pts = i % 2 === 0 ? [[x, 0], [x + L, 0], [x + L / 2, h]] : [[x, h], [x + L, h], [x + L / 2, 0]];
            pts.forEach((p, a) => { const q = pts[(a + 1) % 3]; once(p[0], p[1], q[0], q[1]); });
            w = x + L;
          } else if (sides === 4) {
            const x = i * L;
            [[x, 0, x + L, 0], [x + L, 0, x + L, L], [x + L, L, x, L], [x, L, x, 0]].forEach((sg) => once(...sg));
            w = x + L;
          } else if (sides === 5) {
            // A house: walls, floor and a two-stick roof.
            const x = i * L, h = L, top = L + L * 0.6;
            [[x, 0, x + L, 0], [x + L, 0, x + L, h], [x, h, x, 0], [x, h, x + L / 2, top], [x + L / 2, top, x + L, h]].forEach((sg) => once(...sg));
            w = x + L;
          } else {
            // Hexagons point up, sharing upright sides.
            const r = L, dx = r * 0.866, x = dx + i * 2 * dx, cy = r;
            const pts = [0, 1, 2, 3, 4, 5].map((a) => [x + r * Math.cos(((90 + 60 * a) * Math.PI) / 180), cy + r * Math.sin(((90 + 60 * a) * Math.PI) / 180)]);
            pts.forEach((p, a) => { const q = pts[(a + 1) % 6]; once(p[0], p[1], q[0], q[1]); });
            w = x + dx;
          }
        }
        return { out, w };
      }
      if (motif === 'arms') {
        // Centre dot, then arms: right, up, left, down, in that order.
        const DIRS = { 2: [[1, 0], [0, 1]], 3: [[-1, 0], [1, 0], [0, 1]], 4: [[-1, 0], [1, 0], [0, 1], [0, -1]] }[fig.arms];
        const left = DIRS.some(([dx]) => dx < 0) ? n : 0;
        const down = DIRS.some(([, dy]) => dy < 0) ? n : 0;
        const cx = left * U, cy = down * U + R;
        let k = 0;
        dot(cx + R, cy, k += 1);
        DIRS.forEach(([dx, dy]) => { for (let j = 1; j <= n; j++) dot(cx + R + dx * j * U, cy + dy * j * U, k += 1); });
        const right = DIRS.some(([dx]) => dx > 0) ? n : 0;
        return { out, w: (left + right) * U + 2 * R };
      }
      // columns
      const mark = fig.mark === 'tile' ? tile : dot;
      const off = U / 2;
      let k = 0;
      for (let j = 0; j < fig.post; j++) mark(off, off + j * U, k += 1);
      const x0 = fig.post ? off + U * 1.7 : off;
      for (let c = 0; c < n; c++) for (let r = 0; r < fig.rows; r++) mark(x0 + c * U, off + r * U, k += 1);
      return { out, w: x0 + (n - 1) * U + off };
    };
    const terms = [1, 2, 3].map((n, t) => drawTerm(n, t));
    const tall = { matchsticks: fig.sides === 5 ? U * 1.6 * 1.6 : fig.sides === 6 ? U * 1.6 * 2 : fig.sides === 3 ? U * 1.6 * 0.866 : U * 1.6, arms: (fig.arms === 4 ? 6 : 3) * U + 2 * R, columns: Math.max(fig.rows ?? 0, fig.post ?? 0) * U }[motif] ?? 0;
    const TOP = 14, base = TOP + tall;
    const nodes = [];
    let x = 10;
    terms.forEach(({ out, w }, t) => {
      nodes.push(<g key={`g${t}`} transform={`translate(${x},${base})`}>{out}</g>);
      nodes.push(figLabel(`tm${t}`, x + w / 2, base + BOTTOM, `Term ${t + 1}`, 'middle', ink, 17));
      x += w + GAP;
    });
    return svgWrap(nodes, Math.round(x - GAP + 10), Math.round(base + BOTTOM + 8), 'gp');
  }

  if (fig.type === 'dot-grid-pattern') {
    // Terms 1-3 of a quadratic "continue the pattern" question (Haese 26D),
    // each one solid block of identical dots, `cols` wide and `rows` tall,
    // standing on a common baseline with its term number underneath.
    //   terms   [[cols, rows], ...]
    const { terms = [] } = fig;
    if (!terms.length) return null;
    const GAP = 17, COL = 74, BOTTOM = 25;
    const tall = Math.max(...terms.map(([, rows]) => rows));
    const base = 8 + (tall - 1) * GAP;
    const W = terms.length * COL;
    const nodes = [];
    terms.forEach(([cols, rows], t) => {
      const cx = COL * (t + 0.5);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          nodes.push(<circle key={`d${t}-${r}-${c}`} cx={cx + (c - (cols - 1) / 2) * GAP} cy={base - r * GAP} r={5.5} fill="var(--ink)" />);
        }
      }
      nodes.push(figLabel(`tm${t}`, cx, base + BOTTOM, `Term ${t + 1}`, 'middle', 'var(--ink)', 16));
    });
    return svgWrap(nodes, W, base + BOTTOM + 6, 'dg');
  }

  if (fig.type === 'table') {
    const rows = fig.rows;
    if (!Array.isArray(rows) || !rows.length) return null;
    // `solution` is optional and shaped like `rows`: a cell left '' in `rows`
    // is filled from it on reveal, in the slot colour — the magic-square
    // convention, for a table the class completes (data-types).
    const { solution } = fig;
    const filled = (r, c) => (rows[r][c] === '' && solution ? solution[r]?.[c] ?? '' : '');
    // The table standard (tableSize.js): its size comes from its grid. The
    // data columns share one width, set by their longest entry, and a column
    // of row names takes its own; rows are 42px and text 24px, drawn at
    // exactly that size on the board.
    const { widths, width: W, height: H, rowHeights } = tableLayout(fig);
    const x0 = widths.reduce((acc, w) => [...acc, acc[acc.length - 1] + w], [0]);
    const y0 = rowHeights.reduce((acc, h) => [...acc, acc[acc.length - 1] + h], [0]);
    const nodes = [];
    // The header strip takes a light wash of the slot colour — the same
    // treatment the cuboid's cross-section face gets, so the two read as the
    // same idea.
    // `both`: a two-way table or a sample-space grid, headed along the top
    // and down the side; the corner cell is part of both strips.
    if (fig.header === 'row' || fig.header === 'both') {
      nodes.push(<rect key="hb" x={0} y={0} width={W} height={rowHeights[0]} fill={color} fillOpacity={0.12} stroke="none" />);
    }
    if (fig.header === 'column' || fig.header === 'both') {
      const y = fig.header === 'both' ? rowHeights[0] : 0;
      nodes.push(<rect key="hc" x={0} y={y} width={widths[0]} height={H - y} fill={color} fillOpacity={0.12} stroke="none" />);
    }
    rows.forEach((row, r) => {
      row.forEach((cell, c) => {
        nodes.push(
          <rect key={`c${r}-${c}`} x={x0[c]} y={y0[r]} width={widths[c]} height={rowHeights[r]} fill="none" stroke="var(--ink)" strokeWidth={2} />
        );
        const fill = shown ? filled(r, c) : '';
        // One line or two (cellLines), centred in the row either way.
        const lines = cellLines(fill || cell);
        lines.forEach((line, i) => nodes.push(figLabel(
          `t${r}-${c}-${i}`, x0[c] + widths[c] / 2,
          y0[r] + rowHeights[r] / 2 + 8 + (i - (lines.length - 1) / 2) * TABLE_LINE,
          line, 'middle', fill ? color : 'var(--ink)', TABLE_TEXT,
        )));
      });
    });
    // Cells are set lighter than other labels (.fig-table): a table's digits
    // are small, and at the heavy weight 6 and 8 fill in and look alike.
    // Drawn at its own size, never scaled to a width cap; only a box too
    // small for it (a narrow screen, a revealed answer) holds it in.
    return (
      <svg
        key="tb"
        className="fig-svg fig-svg--table"
        viewBox={`-1 -1 ${W + 2} ${H + 2}`}
        preserveAspectRatio="xMinYMin meet"
        style={{ width: slotPx(W + 2), maxWidth: 'calc(100% - 2 * clamp(16px, 3cqi, 34px))', maxHeight: '100%' }}
      >
        <g className="fig-table">{nodes}</g>
      </svg>
    );
  }

  if (fig.type === 'stem-leaf') {
    // Its own branch rather than the `table` figure, which boxes every cell —
    // a boxed stem-and-leaf looks wrong to anyone who has taught one. A single
    // vertical rule, stems right-aligned against it, and leaves at a FIXED
    // pitch so the rows line up into columns. That alignment is the point of
    // the display: it is what makes the shape of the distribution visible.
    const { rows } = fig;
    if (!Array.isArray(rows) || !rows.length) return null;
    const PITCH = 17, ROW = 26, LX = 58, TOP = 46;
    const widest = Math.max(...rows.map((r) => r.leaves.length));
    const keyText = `Key: ${fig.keyStem} | ${fig.keyLeaf} means ${fig.keyStem}${fig.keyLeaf}`;
    // The key can be wider than the leaves: a tall, narrow plot has a short
    // widest row and a full-length key underneath it.
    const W = Math.max(LX + 14 + widest * PITCH + 18, LX - 36 + keyText.length * 7.6 + 10);
    const H = TOP + rows.length * ROW + 40;

    const nodes = [
      figLabel('hs', LX - 10, TOP - 14, 'Stem', 'end', 'var(--ink)', 15),
      figLabel('hl', LX + 14, TOP - 14, 'Leaf', 'start', 'var(--ink)', 15),
      figLine('rule', LX, TOP - 6, LX, TOP + rows.length * ROW - 4, { strokeWidth: 2.5 }),
      figLine('hdr', LX - 36, TOP - 8, LX + 14 + widest * PITCH, TOP - 8, { strokeWidth: 1.5 }),
    ];
    rows.forEach((r, i) => {
      const y = TOP + i * ROW + 12;
      nodes.push(figLabel(`s${i}`, LX - 10, y, String(r.stem), 'end'));
      r.leaves.forEach((v, j) => {
        nodes.push(figLabel(`l${i}-${j}`, LX + 14 + j * PITCH, y, String(v), 'start'));
      });
    });
    // The key is not decoration: without it the plot does not say what 3 | 4
    // stands for, and every question here depends on that.
    nodes.push(figLabel('key', LX - 36, H - 14, keyText, 'start', 'var(--ink)', 14));

    return svgWrap(nodes, W, H, 'sl');
  }

  // A pie chart is the third figure in this file whose geometry carries data
  // rather than labels (after `coordinate-grid` and `stem-leaf`), so §7's
  // "labels change, shapes do not" is deliberately suspended here: the whole
  // point of the question is that the sectors are in proportion. Angles are
  // whole degrees summing to 360 by construction in the generator.
  if (fig.type === 'pie-chart') {
    const sectors = fig.sectors;
    if (!Array.isArray(sectors) || !sectors.length) return null;
    const R = 84;
    const cx = 0, cy = 0;        // laid out about the origin, shifted at the end
    const OUT = R * 1.22;        // ring the category names sit on
    const IN = R * 0.66;         // ring the angle labels sit on
    const CHAR = 12;             // approximate width of one character at .fig-label size (as `table`)
    const ASCENT = 14, DESCENT = 5;
    const rad = (d) => (d * Math.PI) / 180;

    // Neighbouring sectors take different washes of the slot colour, so the
    // divisions read as divisions before anyone has read a label. The lists
    // are ordered so the first and last differ too — they are neighbours as
    // well, round the back of the circle.
    const WASH = { 1: [0.22], 2: [0.30, 0.10], 3: [0.32, 0.18, 0.08], 4: [0.32, 0.13, 0.24, 0.08] };
    const washes = WASH[sectors.length] ?? sectors.map((_s, i) => 0.32 - i * 0.06);

    // A name to the right of the circle has to run rightwards from its anchor
    // or it laps back over the chart; one at the top or bottom is centred.
    const anchorFor = (nx) => (nx > 0.25 ? 'start' : nx < -0.25 ? 'end' : 'middle');

    const nodes = [];
    // The circle's own extent, widened below by whatever the labels need. A
    // fixed viewBox would have to budget for the longest category name in the
    // file on every chart; measuring instead lets a Car/Bus/Walk chart draw
    // its circle half again as large in the same slot.
    const ext = { x0: -R - 2, x1: R + 2, y0: -R - 2, y1: R + 2 };
    const grow = (x, y, text, anchor) => {
      const w = String(text).length * CHAR;
      const left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
      ext.x0 = Math.min(ext.x0, left);
      ext.x1 = Math.max(ext.x1, left + w);
      ext.y0 = Math.min(ext.y0, y - ASCENT);
      ext.y1 = Math.max(ext.y1, y + DESCENT);
    };

    let from = -90;              // the first sector starts at 12 o'clock
    sectors.forEach((s, i) => {
      const to = from + s.angle;
      const p0 = [cx + R * Math.cos(rad(from)), cy + R * Math.sin(rad(from))];
      const p1 = [cx + R * Math.cos(rad(to)), cy + R * Math.sin(rad(to))];
      nodes.push(
        <path
          key={`sec${i}`}
          d={`M ${cx} ${cy} L ${p0[0].toFixed(2)} ${p0[1].toFixed(2)} A ${R} ${R} 0 ${s.angle > 180 ? 1 : 0} 1 ${p1[0].toFixed(2)} ${p1[1].toFixed(2)} Z`}
          fill={color}
          fillOpacity={washes[i]}
          stroke="var(--ink)"
          strokeWidth={3}
          strokeLinejoin="round"
        />
      );
      from = to;
    });

    // Angle markers at the centre, each inset from both of its radii.
    //
    // This deliberately does not reuse `pointAngleMarker`: that helper always
    // spans its wedge's full size, which is right for the ray configurations
    // it serves because those never tile a whole turn. A pie chart's sectors
    // do, so full-span arcs join up into one unbroken circle with the radii
    // crossing it, and the eye reads a hole in the middle rather than four
    // angles. The gaps are what make them read as markers.
    //
    // The inset is held near-constant in pixels rather than proportional to
    // the sector, so the gap looks the same everywhere; the cap at 0.22 of
    // the angle keeps a 45° sector — the narrowest the generator allows —
    // from shrinking to a dot.
    const MARK = 26;
    from = -90;
    sectors.forEach((s, i) => {
      const inset = Math.min(11.5, s.angle * 0.22);
      const a0 = from + inset, a1 = from + s.angle - inset;
      const A = [cx + MARK * Math.cos(rad(a0)), cy + MARK * Math.sin(rad(a0))];
      const B = [cx + MARK * Math.cos(rad(a1)), cy + MARK * Math.sin(rad(a1))];
      nodes.push(
        <path
          key={`arc${i}`}
          d={`M ${A[0].toFixed(2)} ${A[1].toFixed(2)} A ${MARK} ${MARK} 0 ${a1 - a0 > 180 ? 1 : 0} 1 ${B[0].toFixed(2)} ${B[1].toFixed(2)}`}
          fill="none"
          stroke={fig.unknown != null && s.name === fig.unknown ? color : 'var(--ink)'}
          strokeWidth={2.5}
        />
      );
      from += s.angle;
    });

    // Labels after every sector and marker, so no fill, radius or arc lands
    // on top of one.
    from = -90;
    sectors.forEach((s, i) => {
      const mid = from + s.angle / 2;
      const nx = Math.cos(rad(mid)), ny = Math.sin(rad(mid));
      const isUnknown = fig.unknown != null && s.name === fig.unknown;
      const tone = isUnknown ? color : 'var(--ink)';

      // The angle (or '?') inside the sector. The generator's 45° floor on
      // every sector is what guarantees there is room for it.
      const ix = cx + IN * nx, iy = cy + IN * ny + 6;
      nodes.push(figLabel(`pn${i}`, ix, iy, s.note, 'middle', tone));
      grow(ix, iy, s.note, 'middle');

      const anchor = anchorFor(nx);
      const lx = cx + OUT * nx + (anchor === 'start' ? 4 : anchor === 'end' ? -4 : 0);
      const ly = cy + OUT * ny + (anchor === 'middle' ? (ny < 0 ? -2 : 12) : 6);
      nodes.push(figLabel(`pl${i}`, lx, ly, s.name, anchor, tone));
      grow(lx, ly, s.name, anchor);
      from = mid + s.angle / 2;
    });

    const PAD = 6;
    const W = ext.x1 - ext.x0 + PAD * 2;
    const H = ext.y1 - ext.y0 + PAD * 2;
    return svgWrap(
      <g transform={`translate(${(PAD - ext.x0).toFixed(2)},${(PAD - ext.y0).toFixed(2)})`}>{nodes}</g>,
      W.toFixed(2), H.toFixed(2), 'pie');
  }

  // Two overlapping sets inside a universal rectangle — the layout both Haese
  // (ch 2) and Rayner (ch 12) use. The four regions carry whatever the
  // generator puts in them: counts, elements, or algebra. Geometry is fixed,
  // so this stays a schematic figure under §7; only the labels change.
  //
  // `regions` values are a string or an array of strings, one per line, and
  // every one of them is literal text — a minus sign here is U+2212, never a
  // LaTeX '-', because figure labels never reach the renderer (§6).
  if (fig.type === 'venn-two-set') {
    const R = 68, CXA = -34, CXB = 34;
    const CHAR = 9.5;
    const rect = { x0: -128, y0: -96, x1: 128, y1: 114 };

    // Region text anchors. The two lunes keep a constant ~68 wide as the
    // circles shrink together away from the axis, so a stacked label there is
    // as safe at y = ±21 as it is on the centre line; the overlap does not,
    // which is why the generator caps what goes in it.
    const AT = { aOnly: [CXA - 34, 0], both: [0, 0], bOnly: [CXB + 34, 0], outside: [80, 86] };

    const nodes = [
      <rect key="u" x={rect.x0} y={rect.y0} width={rect.x1 - rect.x0} height={rect.y1 - rect.y0}
        fill="none" stroke="var(--ink)" strokeWidth={3} />,
    ];

    // The two sets take different washes of the slot colour so the overlap
    // reads as the overlap — it comes out darker than either on its own,
    // which is the one place a pie-chart-style flat fill would mislead.
    ['a', 'b'].forEach((k, i) => {
      nodes.push(
        <circle key={`c${k}`} cx={i ? CXB : CXA} cy={0} r={R}
          fill={color} fillOpacity={0.16} stroke="var(--ink)" strokeWidth={3} />
      );
    });

    nodes.push(figLabel('ul', rect.x1 + 7, rect.y0 + 16, fig.universe ?? 'U', 'start'));
    nodes.push(figLabel('la', -76, rect.y0 + 24, fig.labels?.a ?? 'A', 'middle'));
    nodes.push(figLabel('lb', 76, rect.y0 + 24, fig.labels?.b ?? 'B', 'middle'));

    const ext = { x0: rect.x0 - 2, x1: rect.x1 + 9 + (fig.universe ?? 'U').length * CHAR, y0: rect.y0 - 2, y1: rect.y1 + 2 };
    nodes.push(...vennRegionLabels(fig, AT, color, shown, ext));

    const PAD = 6;
    const W = ext.x1 - ext.x0 + PAD * 2, H = ext.y1 - ext.y0 + PAD * 2;
    return svgWrap(
      <g transform={`translate(${(PAD - ext.x0).toFixed(2)},${(PAD - ext.y0).toFixed(2)})`}>{nodes}</g>,
      W.toFixed(2), H.toFixed(2), 'venn');
  }

  // Three sets, centres on an equilateral triangle, inside the universal
  // rectangle — Haese 2D's three-circle layout. Fixed geometry like
  // `venn-two-set`, and the same region contract, keyed by membership:
  // aOnly, bOnly, cOnly, ab, ac, bc (in exactly those two), abc, outside.
  //
  // The anchors were found by checking every line's box against the three
  // circles, 3 units clear of each stroke, at 9.5 units a character. What
  // each region holds at its anchor, which is what the generators cap to:
  //   aOnly bOnly cOnly    two lines of "10, 11"
  //   ab, abc              one line of "10, 11"
  //   ac, bc               two lines of one element each
  //   outside              three lines of "10, 11"
  if (fig.type === 'venn-three-set') {
    const R = 84;
    const CENTRE = { a: [-40, -23], b: [40, -23], c: [0, 46] };
    const CHAR = 9.5;
    const rect = { x0: -150, y0: -132, x1: 160, y1: 168 };
    const AT = {
      aOnly: [-79, -48], bOnly: [79, -48], cOnly: [0, 89],
      ab: [0, -58], ac: [-55, 27], bc: [55, 27], abc: [0, -3],
      outside: [128, 132],
    };

    const nodes = [
      <rect key="u" x={rect.x0} y={rect.y0} width={rect.x1 - rect.x0} height={rect.y1 - rect.y0}
        fill="none" stroke="var(--ink)" strokeWidth={3} />,
    ];
    Object.entries(CENTRE).forEach(([k, [cx, cy]]) => {
      nodes.push(
        <circle key={`c${k}`} cx={cx} cy={cy} r={R}
          fill={color} fillOpacity={0.16} stroke="var(--ink)" strokeWidth={3} />
      );
    });

    nodes.push(figLabel('ul', rect.x1 + 7, rect.y0 + 16, fig.universe ?? 'U', 'start'));
    nodes.push(figLabel('la', -112, -104, fig.labels?.a ?? 'A', 'middle'));
    nodes.push(figLabel('lb', 112, -104, fig.labels?.b ?? 'B', 'middle'));
    nodes.push(figLabel('lc', -76, 150, fig.labels?.c ?? 'C', 'middle'));

    const ext = { x0: rect.x0 - 2, x1: rect.x1 + 9 + (fig.universe ?? 'U').length * CHAR, y0: rect.y0 - 2, y1: rect.y1 + 2 };
    nodes.push(...vennRegionLabels(fig, AT, color, shown, ext));

    const PAD = 6;
    const W = ext.x1 - ext.x0 + PAD * 2, H = ext.y1 - ext.y0 + PAD * 2;
    return svgWrap(
      <g transform={`translate(${(PAD - ext.x0).toFixed(2)},${(PAD - ext.y0).toFixed(2)})`}>{nodes}</g>,
      W.toFixed(2), H.toFixed(2), 'venn3');
  }

  // A two-stage tree, Haese 25H-I. Schematic like every other figure: the
  // branches sit at fixed angles whatever their probabilities say.
  //
  // `outcomes` is the pair of letters every node uses, first stage and second
  // ([X, Y]). `probs` holds the six branch labels keyed by path — x, y for
  // the first stage; xx, xy, yx, yy for the second (xy = the Y branch after
  // X). A label is plain text: '4/9' is drawn as a stacked fraction, anything
  // else ('0.3') as written. `solution` has the same keys and fills a branch
  // left '' in `probs`, in the slot colour, on reveal — the magic-square
  // convention.
  //
  // Labels are set in KaTeX_Main like every figure label, so the fractions on
  // the branches match the fractions in the answer. Each label sits near the
  // far end of its branch (see below for which side).
  if (fig.type === 'tree-diagram') {
    const [X, Y] = fig.outcomes ?? ['A', 'B'];
    const probs = fig.probs ?? {};
    const sol = fig.solution ?? {};
    // Wide and short on purpose. With the answer band reserved, a big figure
    // gets about half a slot's height but 580px of width, so the tree is
    // height-bound: every vertical unit spent on spacing is taken from the
    // labels, while length along the branches is free. This puts a branch
    // label at about 20px on a 1080p board.
    //
    // Every label sits outside its own fork, so it can only belong to one
    // branch. The spacing follows from that. A stacked fraction reaches
    // 0.9 SIZE either side of its centre, which sits 1.15 SIZE off its
    // branch, T of the way along. The two forks' inner labels face each other
    // across the middle, so the nodes sit 208 apart to fit both with room
    // between; the top and bottom labels set the margins.
    const SIZE = 32, LETTER = 36;
    const ROOT = [16, 199];
    const NODE = { x: [300, 95], y: [300, 303] };
    const LEAF = { xx: [640, 63], xy: [640, 127], yx: [640, 271], yy: [640, 335] };
    const GAP = 18;      // a branch stops this short of the letter it meets
    // How far along its branch a label sits: second-stage labels near the
    // leaves, first-stage ones a little short of the node letter.
    const T = { 1: 0.72, 2: 0.85 };

    const serif = (key, x, y, text, fill) => (
      <text key={key} x={x} y={y} textAnchor="middle" className="fig-label" fill={fill}
        style={{ fontSize: SIZE }}>{text}</text>
    );

    // One probability, centred on (cx, cy).
    const label = (key, cx, cy, text, fill) => {
      const m = /^(\d+)\/(\d+)$/.exec(text);
      if (!m) return [serif(key, cx, cy + SIZE * 0.35, text, fill)];
      const w = Math.max(m[1].length, m[2].length) * SIZE * 0.5 + 8;
      return [
        serif(`${key}n`, cx, cy - SIZE * 0.2, m[1], fill),
        <line key={`${key}b`} x1={cx - w / 2} y1={cy} x2={cx + w / 2} y2={cy} stroke={fill} strokeWidth={2} />,
        serif(`${key}d`, cx, cy + SIZE * 0.9, m[2], fill),
      ];
    };

    // `below`: which side of the branch the label goes.
    const branch = (key, from, to, startGap, below) => {
      const dx = to[0] - from[0], dy = to[1] - from[1];
      const len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      const A = [from[0] + ux * startGap, from[1] + uy * startGap];
      const B = [to[0] - ux * GAP, to[1] - uy * GAP];
      // `b` for branch: `l` is taken by the leaf letters (lxx, ...).
      const nodes = [figLine(`b${key}`, A[0], A[1], B[0], B[1])];

      const given = probs[key];
      const filled = given === '' || given == null ? sol[key] : null;
      const text = given || (shown && filled) || '';
      if (text) {
        const nx = below ? -uy : uy, ny = below ? ux : -ux;
        const off = text.includes('/') ? SIZE * 1.15 : SIZE * 0.72;
        const t = T[key.length];
        const px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t;
        nodes.push(...label(`p${key}`, px + nx * off, py + ny * off, text, filled ? color : 'var(--ink)'));
      }
      return nodes;
    };

    const nodes = [
      ...branch('x', ROOT, NODE.x, 0, false),
      ...branch('y', ROOT, NODE.y, 0, true),
      ...branch('xx', NODE.x, LEAF.xx, GAP, false),
      ...branch('xy', NODE.x, LEAF.xy, GAP, true),
      ...branch('yx', NODE.y, LEAF.yx, GAP, false),
      ...branch('yy', NODE.y, LEAF.yy, GAP, true),
    ];
    const letter = (key, [x, y], text) => (
      <text key={key} x={x} y={y + LETTER * 0.34} textAnchor="middle" className="fig-label" fill="var(--ink)"
        style={{ fontSize: LETTER }}>{text}</text>
    );
    nodes.push(letter('nx', NODE.x, X), letter('ny', NODE.y, Y));
    nodes.push(letter('lxx', LEAF.xx, X), letter('lxy', LEAF.xy, Y));
    nodes.push(letter('lyx', LEAF.yx, X), letter('lyy', LEAF.yy, Y));

    // The outer fractions reach to about y = 2 and y = 396. A tall answer (a
    // stacked fraction) takes height from the row on reveal, and the tree
    // gives way like every figure (DESIGN.md, Slot anatomy).
    return svgWrap(nodes, 664, 398, 'tree');
  }

  // A scatter graph, Haese 22A-B. Drawn to the data, like `coordinate-grid`
  // and the other data displays (CLAUDE.md 7): the pattern of the points IS
  // the question, and a line of best fit is read off it.
  //
  // Unlike `coordinate-grid`, the axes do not pass through the origin. Each
  // starts at its own `min` — heights from 1.4 m, sales from £40 — as a
  // scatter graph in the textbook does.
  //
  //   xAxis, yAxis  { min, max, step, every, title }: a gridline at every
  //                 `step`, a number on every `every`-th one. Sized so the
  //                 two run to at most 12 and 8 cells.
  //   points        [{ x, y, name? }], drawn as crosses. A name is written
  //                 beside its point.
  //   line          [[x1, y1], [x2, y2]]: a line of best fit, drawn in the
  //                 slot colour and clipped to the plot.
  //   reading       { x, y, from: 'x' | 'y' }: on reveal, dashed lines from
  //                 the given axis to the line and across to the other.
  //   highlight     a point's name: on reveal its cross and name take the slot
  //                 colour (the answer to "which point does not fit?").
  //
  // Labels are horizontal, as `figLabel` draws them, so the y title sits
  // above its axis rather than running up beside it, as `bar-chart` does.
  if (fig.type === 'scatter') {
    const { xAxis: xa, yAxis: ya } = fig;
    const pts = fig.points || [];
    const FS = 17;               // tick numbers, titles and names
    const { nodes, X, Y, W, H, LEFT, TOP, PH } = gridAxes(xa, ya, FS);

    // The line of best fit, clipped to the plot box.
    if (fig.line) {
      const [[x1, y1], [x2, y2]] = fig.line;
      const m = (y2 - y1) / (x2 - x1);
      const at = (x) => y1 + m * (x - x1);
      const cand = [];
      const keep = (x, y) => {
        if (x >= xa.min - 1e-9 && x <= xa.max + 1e-9 && y >= ya.min - 1e-9 && y <= ya.max + 1e-9) cand.push([x, y]);
      };
      keep(xa.min, at(xa.min)); keep(xa.max, at(xa.max));
      if (m !== 0) { keep(x1 + (ya.min - y1) / m, ya.min); keep(x1 + (ya.max - y1) / m, ya.max); }
      cand.sort((a, b) => a[0] - b[0]);
      if (cand.length >= 2) {
        const [a, b] = [cand[0], cand[cand.length - 1]];
        nodes.push(<line key="lobf" x1={X(a[0])} y1={Y(a[1])} x2={X(b[0])} y2={Y(b[1])} stroke={color} strokeWidth={3} />);
      }
    }

    // Reading lines, on reveal: up from the x axis and across, or across
    // from the y axis and down.
    if (shown && fig.reading) {
      const { x, y } = fig.reading;
      const dash = { stroke: color, strokeWidth: 2.5, strokeDasharray: '7 5' };
      nodes.push(<line key="rv" x1={X(x)} y1={TOP + PH} x2={X(x)} y2={Y(y)} {...dash} />);
      nodes.push(<line key="rh" x1={LEFT} y1={Y(y)} x2={X(x)} y2={Y(y)} {...dash} />);
    }

    // Point names are placed one at a time, each beside its own cross on
    // whichever side (right, left, above, below) overlaps least with every
    // cross and every name already placed, and stays inside the figure.
    const R = 5.5;
    const crossBox = (p) => [X(p.x) - R - 2, Y(p.y) - R - 2, X(p.x) + R + 2, Y(p.y) + R + 2];
    const overlap = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0]))
      * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
    const taken = pts.map(crossBox);
    const NAME_CHAR = 10.2, NAME_H = 13;
    const placeName = (p) => {
      const [cx, cy] = [X(p.x), Y(p.y)];
      const w = p.name.length * NAME_CHAR;
      const sides = [
        { anchor: 'start', x: cx + 9, y: cy + 6, box: [cx + 8, cy - 7, cx + 10 + w, cy + 7] },
        { anchor: 'end', x: cx - 9, y: cy + 6, box: [cx - 10 - w, cy - 7, cx - 8, cy + 7] },
        { anchor: 'middle', x: cx, y: cy - 10, box: [cx - w / 2, cy - 10 - NAME_H, cx + w / 2, cy - 9] },
        { anchor: 'middle', x: cx, y: cy + 10 + NAME_H, box: [cx - w / 2, cy + 9, cx + w / 2, cy + 11 + NAME_H] },
      ];
      const cost = (sd) => taken.reduce((acc, b) => acc + overlap(sd.box, b), 0)
        + (sd.box[0] < LEFT + 2 || sd.box[2] > W - 2 || sd.box[1] < 2 || sd.box[3] > TOP + PH - 2 ? 1e6 : 0);
      const best = sides.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      taken.push(best.box);
      return best;
    };

    pts.forEach((p, i) => {
      const lit = shown && fig.highlight != null && p.name === fig.highlight;
      const ink = lit ? color : 'var(--ink)';
      const [cx, cy] = [X(p.x), Y(p.y)];
      nodes.push(<line key={`pa${i}`} x1={cx - R} y1={cy - R} x2={cx + R} y2={cy + R} stroke={ink} strokeWidth={lit ? 3.5 : 2.5} />);
      nodes.push(<line key={`pb${i}`} x1={cx - R} y1={cy + R} x2={cx + R} y2={cy - R} stroke={ink} strokeWidth={lit ? 3.5 : 2.5} />);
    });
    pts.forEach((p, i) => {
      if (!p.name) return;
      const lit = shown && fig.highlight != null && p.name === fig.highlight;
      const at = placeName(p);
      nodes.push(figLabel(`pn${i}`, at.x, at.y, p.name, at.anchor, lit ? color : 'var(--ink)', 16));
    });

    return svgWrap(nodes, W, H, 'scatter');
  }

  // A distance-time graph (Haese 10H), drawn to the data on the same gridded
  // axes as `scatter`: a journey is read off it, so every corner sits on a
  // gridline. `journeys`: [{ name, points: [[t, d], ...] }], each a polyline
  // in time order; with two, each carries its name at its last point.
  // `reading` ({ x, y }) draws dashed reading lines to both axes on reveal.
  if (fig.type === 'travel-graph') {
    const { xAxis: xa, yAxis: ya, journeys = [] } = fig;
    const FS = 17;
    const { nodes, X, Y, W, H, LEFT, TOP, PW, PH } = gridAxes(xa, ya, FS);
    journeys.forEach((j, k) => {
      const d = j.points.map(([t, y], i) => `${i ? 'L' : 'M'}${X(t)} ${Y(y)}`).join(' ');
      nodes.push(<path key={`j${k}`} d={d} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" strokeDasharray={k === 1 ? '9 6' : undefined} />);
      if (journeys.length > 1 && j.name) {
        // To the right of its last point if there is room, so it never sits
        // on its own line; otherwise just above that point.
        const [t, y] = j.points[j.points.length - 1];
        const room = X(t) + 10 + j.name.length * 10 < LEFT + PW;
        if (room) nodes.push(figLabel(`jn${k}`, X(t) + 9, Y(y) + 6, j.name, 'start', 'var(--ink)', FS));
        else nodes.push(figLabel(`jn${k}`, X(t), Y(y) - 9, j.name, 'end', 'var(--ink)', FS));
      }
    });
    if (shown && fig.reading) {
      const { x, y } = fig.reading;
      const dash = { stroke: color, strokeWidth: 2.5, strokeDasharray: '7 5' };
      nodes.push(<line key="rv" x1={X(x)} y1={TOP + PH} x2={X(x)} y2={Y(y)} {...dash} />);
      nodes.push(<line key="rh" x1={LEFT} y1={Y(y)} x2={X(x)} y2={Y(y)} {...dash} />);
      nodes.push(<circle key="rp" cx={X(x)} cy={Y(y)} r={5} fill={color} />);
    }
    return svgWrap(nodes, W, H, 'travel-graph');
  }

  // A box plot, drawn to the data on a gridded scale like `scatter`: a plot
  // that is read from puts every value on a gridline, so each one can be
  // read without estimating. One plot, or two sharing the scale with their names
  // to the left. `reveal` makes the whole figure the answer: nothing until
  // the answer is shown, then the plot in the slot colour. (An empty scale
  // beside the question cost a long data list its width.) `marks`
  // ({ plot, value }) are dashed reading lines from the top of a plot down
  // to the axis, drawn on reveal.
  if (fig.type === 'box-plot') {
    const { axis: xa, plots = [] } = fig;
    if (!xa || !plots.length || (fig.reveal && !shown)) return null;
    const FS = 17;
    const CHAR = 10.5;
    const PW = 330;
    const ROW = 64, BH = 38;
    const longest = Math.max(0, ...plots.map((p) => String(p.name || '').length));
    const edgeNum = fmtAxis(xa.min).length * CHAR / 2 + 6;
    const LEFT = Math.max(edgeNum, longest ? longest * CHAR + 18 : 0);
    const RIGHT = fmtAxis(xa.max).length * CHAR / 2 + 6;
    const TOP = 10;
    const AXY = TOP + plots.length * ROW + 4;
    const H = AXY + (xa.title ? 58 : 32);
    const W = LEFT + PW + RIGHT;
    const X = (v) => LEFT + ((v - xa.min) / (xa.max - xa.min)) * PW;

    const nodes = [];
    const nx = Math.round((xa.max - xa.min) / xa.step);
    for (let i = 0; i <= nx; i += 1) {
      const v = xa.min + i * xa.step;
      const major = i % (xa.every || 1) === 0;
      nodes.push(figLine(`g${i}`, X(v), TOP, X(v), AXY, { strokeWidth: 1, strokeOpacity: major ? 0.26 : 0.12 }));
      nodes.push(figLine(`t${i}`, X(v), AXY, X(v), AXY + (major ? 9 : 5), { strokeWidth: 2 }));
      if (major) nodes.push(figLabel(`n${i}`, X(v), AXY + 27, fmtAxis(v), 'middle', 'var(--ink)', FS));
    }
    nodes.push(figLine('ax', X(xa.min), AXY, X(xa.max), AXY, { strokeWidth: 2.5 }));
    if (xa.title) nodes.push(figLabel('xt', LEFT + PW / 2, AXY + 52, xa.title, 'middle', 'var(--ink)', FS));

    const cyOf = (i) => TOP + i * ROW + ROW / 2;
    const ink = fig.reveal ? color : 'var(--ink)';
    plots.forEach((p, i) => {
      const cy = cyOf(i);
      const [t, b] = [cy - BH / 2, cy + BH / 2];
      const s = { stroke: ink, strokeWidth: 3 };
      nodes.push(<line key={`wl${i}`} x1={X(p.min)} y1={cy} x2={X(p.q1)} y2={cy} {...s} />);
      nodes.push(<line key={`wr${i}`} x1={X(p.q3)} y1={cy} x2={X(p.max)} y2={cy} {...s} />);
      nodes.push(<line key={`el${i}`} x1={X(p.min)} y1={cy - BH / 4} x2={X(p.min)} y2={cy + BH / 4} {...s} />);
      nodes.push(<line key={`er${i}`} x1={X(p.max)} y1={cy - BH / 4} x2={X(p.max)} y2={cy + BH / 4} {...s} />);
      nodes.push(<rect key={`bx${i}`} x={X(p.q1)} y={t} width={X(p.q3) - X(p.q1)} height={BH} fill={color} fillOpacity={0.22} {...s} />);
      nodes.push(<line key={`md${i}`} x1={X(p.q2)} y1={t} x2={X(p.q2)} y2={b} stroke={ink} strokeWidth={4} />);
    });
    plots.forEach((p, i) => {
      if (p.name) nodes.push(figLabel(`pn${i}`, LEFT - 14, cyOf(i) + 6, String(p.name), 'end', 'var(--ink)', FS));
    });

    if (shown) {
      (fig.marks || []).forEach((m, k) => {
        const x = X(m.value);
        nodes.push(<line key={`mk${k}`} x1={x} y1={cyOf(m.plot || 0) - BH / 2 - 8} x2={x} y2={AXY} stroke={color} strokeWidth={3} strokeDasharray="7 5" />);
      });
    }

    return svgWrap(nodes, W, H, 'box-plot');
  }

  // The fourth data display: drawn to the data, like `pie-chart`. A gridline
  // at every whole unit so each bar ends exactly on one and can be read
  // without estimating; the generators keep every frequency a whole number.
  // Axis labels are every 2 units so they never crowd the scale.
  if (fig.type === 'bar-chart') {
    const bars = fig.bars;
    if (!Array.isArray(bars) || !bars.length) return null;
    const CHAR = 12;             // as `table`
    const top = Math.max(...bars.map((b) => b.value));
    const yMax = top + (top % 2 ? 1 : 2);   // even, with headroom above the tallest bar
    // Short and wide: the slot's height is the binding limit, so a tall plot
    // shrinks every label with it. The plot and its margins total about 214
    // units against the slot's ~237px, so labels draw at about 1.1x; at the
    // old 256 (a 150 plot) they drew a fifth smaller.
    const unit = Math.min(20, 120 / yMax);
    const PH = yMax * unit;
    const longest = Math.max(...bars.map((b) => String(b.name).length));
    const pitch = Math.max(62, longest * CHAR + 22);
    const BW = Math.min(pitch - 16, 44);
    const LEFT = 48, TOP = 32;
    const PW = bars.length * pitch;
    const xTitleW = String(fig.xTitle || '').length * CHAR;
    const W = Math.max(LEFT + PW + 10, LEFT + PW / 2 + xTitleW / 2 + 6);
    const H = TOP + PH + 62;
    const y = (v) => TOP + PH - v * unit;
    const lit = new Set(fig.highlight || []);

    const nodes = [];
    for (let v = 1; v <= yMax; v += 1) {
      nodes.push(
        <line key={`g${v}`} x1={LEFT} y1={y(v)} x2={LEFT + PW} y2={y(v)} stroke="var(--ink)" strokeOpacity={v % 2 ? 0.12 : 0.28} strokeWidth={1.5} />
      );
    }
    bars.forEach((b, i) => {
      const x = LEFT + i * pitch + (pitch - BW) / 2;
      nodes.push(
        <rect key={`b${i}`} x={x} y={y(b.value)} width={BW} height={b.value * unit} fill={color} fillOpacity={lit.has(b.name) ? 0.5 : 0.22} stroke="var(--ink)" strokeWidth={2.5} />
      );
      nodes.push(figLabel(`n${i}`, x + BW / 2, TOP + PH + 23, String(b.name), 'middle', lit.has(b.name) ? color : 'var(--ink)'));
    });
    for (let v = 0; v <= yMax; v += 2) {
      // 17, not the default 20: with the shorter plot, scale numbers two
      // units apart sat only 17-24 units apart and ran into one another. On
      // screen this is the size they always were; the rest of the chart grew.
      nodes.push(figLabel(`y${v}`, LEFT - 8, y(v) + 6, String(v), 'end', 'var(--ink)', 17));
    }
    nodes.push(figLine('ax', LEFT, TOP - 8, LEFT, TOP + PH));
    nodes.push(figLine('ay', LEFT, TOP + PH, LEFT + PW, TOP + PH));
    nodes.push(figLabel('yt', LEFT - 34, TOP - 14, fig.yTitle || 'Frequency', 'start', 'var(--ink)', 18));
    if (fig.xTitle) nodes.push(figLabel('xt', LEFT + PW / 2, TOP + PH + 54, fig.xTitle, 'middle', 'var(--ink)', 18));

    return svgWrap(nodes, W, H, 'bar');
  }

  if (fig.type === 'arithmagon') {
    // Circles at the corners, a box on each edge. Fixed geometry, like every
    // other figure here — only the labels change.
    const A = [110, 34], B = [36, 166], C = [184, 166];
    const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    const edges = [[A, B], [B, C], [C, A]];
    const [va, vb, vc] = fig.vertices ?? ['a', 'b', 'c'];
    const nodes = [
      <polygon key="t" points={`${A.join(',')} ${B.join(',')} ${C.join(',')}`} fill="none" stroke="var(--ink)" strokeWidth={3} strokeLinejoin="round" />,
    ];
    // Boxes over the edge midpoints, drawn after the triangle so they mask it.
    edges.forEach(([p, q], i) => {
      const [mx, my] = mid(p, q);
      nodes.push(
        <rect key={`eb${i}`} x={mx - 25} y={my - 18} width={50} height={36} rx={4} fill="var(--ground)" stroke="var(--ink)" strokeWidth={3} />
      );
      nodes.push(figLabel(`el${i}`, mx, my + 7, fig.edges[i], 'middle', 'var(--ink)', 20));
    });
    // Circles last, so they sit over both.
    [[A, va], [B, vb], [C, vc]].forEach(([p, label], i) => {
      nodes.push(<circle key={`vc${i}`} cx={p[0]} cy={p[1]} r={27} fill="var(--ground)" stroke="var(--ink)" strokeWidth={3} />);
      nodes.push(figLabel(`vl${i}`, p[0], p[1] + 7, label, 'middle', color, 20));
    });
    // The puzzle is the whole question, so it is drawn large, like a magic
    // square.
    return svgWrap(nodes, 220, 205, 'ag');
  }

  if (fig.type === 'number-wall') {
    // rows[0] is the widest, at the bottom. An empty string is a blank brick.
    const rows = fig.rows;
    if (!Array.isArray(rows) || !rows.length) return null;
    const W = 56, H = 34;
    const base = rows[0].length;
    const totalW = base * W;
    const totalH = rows.length * H;
    const unknown = fig.unknown ?? [];
    const nodes = [];
    rows.forEach((row, r) => {
      const y = totalH - (r + 1) * H;      // row 0 sits at the bottom
      const x0 = (totalW - row.length * W) / 2;
      row.forEach((cell, c) => {
        const isUnknown = unknown.some(([ur, uc]) => ur === r && uc === c);
        nodes.push(
          <rect key={`b${r}-${c}`} x={x0 + c * W} y={y} width={W} height={H} fill="none" stroke="var(--ink)" strokeWidth={2.5} />
        );
        // Sized to the brick (about 32px at 1920 × 1080), not to the floor.
        if (cell) nodes.push(figLabel(`l${r}-${c}`, x0 + c * W + W / 2, y + H / 2 + 5, cell, 'middle', isUnknown ? color : 'var(--ink)', 14));
      });
    });
    return svgWrap(nodes, totalW, totalH, 'nw');
  }

  return null;
}
