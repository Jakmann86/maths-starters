// Test support only. Recomputes every Metric units answer from what is
// printed: the amount and the two units in the question, the prose of a
// problem, or a shape's edge labels off its figure config. Units are read
// into one common unit per kind (the table in ratioGenerators.check.js),
// so a conversion is checked by its size, not by the factor the generator
// used. Every working line must hold in those units.

import { UNITS, lineHolds, read } from '../number/ratioGenerators.check';

const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const close = (a, b) => Number.isFinite(a) && Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b));
const lines = (s) => String(s ?? '').split('\n');
const num = (v) => String(Number(v.toFixed(6)));

// Each kind's units, smallest first: neighbours are one step apart.
const LADDERS = [['mm', 'cm', 'm', 'km'], ['g', 'kg', 'tonnes'], ['ml', 'litres']];
const steps = (a, b) => {
  const L = LADDERS.find((l) => l.includes(a) && l.includes(b));
  must(L, `units of one kind: ${a}, ${b}`);
  return Math.abs(L.indexOf(a) - L.indexOf(b));
};

function common(q, topic, band) {
  must(q.metadata?.topic === topic && q.metadata.difficulty === band, 'metadata');
  must(typeof q.workingOut === 'string' && !q.workingOut.includes('\\n'), 'real newlines');
  must(!/\d/.test(q.instruction), `no digits in the instruction: ${q.instruction}`);
  const w = lines(q.workingOut);
  w.forEach(lineHolds);
  must(w.at(-1).endsWith(`= ${q.answer}`), 'the working ends on the answer');
  return w;
}

/** "4.2\text{ km} \to \text{m}", or with \ \text{cm}^2 units: amount, from, to. */
function conversion(tex) {
  const m = /^([\d.]+)(\\ \\text\{[a-z]+\}\^[23]|\\ \\text\{litres\}|\\text\{ [a-z]+\}) \\to (\\text\{[a-z]+\}(?:\^[23])?)$/.exec(tex ?? '');
  must(m, `a conversion: ${tex}`);
  const key = (u) => u.replace(/\\ /g, '').replace(/\\text\{ ?([a-z]+)\}/, '$1');
  const from = key(m[2]), to = key(m[3]);
  must(UNITS[from] && UNITS[to] && UNITS[from][0] === UNITS[to][0] && from !== to, `two units of one kind: ${from}, ${to}`);
  const x = Number(m[1]);
  return { x, from, to, toTex: m[3], value: x * UNITS[from][1] / UNITS[to][1], given: read(`${m[1]}${m[2]}`) };
}

/* -------------------------------------------------------- convert-units */

export function checkConvertUnits(q, band) {
  const w = common(q, 'convert-units', band);
  must(!q.visualization, 'no figure');

  if (band !== 'stretch') {
    must(q.instruction === 'Convert' && !q.questionText, 'instruction');
    const c = conversion(q.questionMath);
    must(['length', 'mass', 'volume'].includes(UNITS[c.from][0]) && !c.from.includes('^'), 'length, mass or capacity');
    must(steps(c.from, c.to) === (band === 'foundation' ? 1 : 2), `${band === 'foundation' ? 'one step' : 'two steps'}: ${c.from} to ${c.to}`);
    must(q.answer === num(c.value) && q.answerUnits === c.to, `answer ${q.answer} ${q.answerUnits}, expected ${num(c.value)} ${c.to}`);
    must(w.length === 2 && w[1].startsWith(`${num(c.x)} `), 'the rule, then the calculation');
    must(c.x !== 1 && c.value !== 1, 'never one unit: it reads as a definition');
    return { kind: UNITS[c.to][1] < UNITS[c.from][1] ? 'to a smaller unit' : 'to a larger unit' };
  }

  must(q.instruction === 'Find how many' && !q.questionMath, 'a problem in words');
  const t = q.questionText;
  const PATTERNS = [
    ['length', /^An? ([\d.]+) m plank of wood is cut into (\d+) cm pieces\. How many pieces are there\?$/, 'm', 'cm', 'pieces'],
    ['capacity', /^A jug holds ([\d.]+) litres of water\. How many (\d+) ml glasses can it fill\?$/, 'litres', 'ml', 'glasses'],
    ['mass', /^An? ([\d.]+) kg sack of rice is packed into (\d+) g bags\. How many bags are there\?$/, 'kg', 'g', 'bags'],
  ];
  for (const [kind, re, big, small, things] of PATTERNS) {
    const m = re.exec(t);
    if (!m) continue;
    if (kind !== 'capacity') must(t.startsWith(/^(8|11|18)(\.|$)/.test(m[1]) ? 'An ' : 'A '), 'a or an');
    const count = Number(m[1]) * UNITS[big][1] / (Number(m[2]) * UNITS[small][1]);
    must(Number.isInteger(Math.round(count * 1e9) / 1e9) && close(count, Math.round(count)), 'a whole number of them');
    must(q.answer === String(Math.round(count)) && q.answerUnits === things, `answer ${q.answer}, expected ${count}`);
    must(w.length === 2 && w[0].startsWith(`${m[1]}\\text{ ${big}} = `), 'the conversion first');
    return { kind };
  }
  return must(false, `a problem the skill sets: ${t}`);
}

/* --------------------------------------------------------- convert-area */

// The area chain, smallest first: neighbours are one step apart.
const AREA_LADDER = ['mm^2', 'cm^2', 'm^2', 'km^2'];
const sideIn = (label, units) => {
  const m = /^([\d.]+) ([a-z]+)$/.exec(label ?? '');
  must(m && units.includes(m[2]), `a side in ${units.join(' or ')}: ${label}`);
  return { v: Number(m[1]), unit: m[2], mm: Number(m[1]) * UNITS[m[2]][1] };
};

export function checkConvertArea(q, band) {
  const w = common(q, 'convert-area', band);

  if (band !== 'stretch') {
    must(q.instruction === 'Convert' && !q.visualization && !q.questionText, 'instruction');
    const c = conversion(q.questionMath);
    must(UNITS[c.from][0] === 'area', 'area units');
    must(q.answer === num(c.value) && q.answerUnits === c.toTex, `answer ${q.answer} ${q.answerUnits}, expected ${num(c.value)} ${c.toTex}`);
    must(c.x !== 1 && c.value !== 1 && w.length === 2, 'never one unit; the rule then the calculation');
    // The calculation: the amount, times or divided by the factor between
    // the two units, and the answer.
    const ratio = UNITS[c.from][1] / UNITS[c.to][1];
    const calc = ratio > 1 ? `${num(c.x)} \\times ${num(ratio)} = ${q.answer}` : `${num(c.x)} \\div ${num(1 / ratio)} = ${q.answer}`;
    must(close(Number(q.answer), c.value) && w[1] === calc, `the calculation: ${calc}`);
    // The rule, rebuilt from the unit table: big numbers pass a relative
    // tolerance with a digit wrong, so it is compared exactly.
    const [lo, hi] = [c.from, c.to].sort((u, v) => UNITS[u][1] - UNITS[v][1]);
    const tex = (u) => `\\text{${u.replace('^2', '')}}^2`;
    const per = (u, v) => num(UNITS[v][1] / UNITS[u][1]);
    const steps2 = AREA_LADDER.slice(AREA_LADDER.indexOf(lo), AREA_LADDER.indexOf(hi) + 1);
    const rule = steps2.length === 2
      ? `1\\ ${tex(hi)} = ${per(lo, hi)}\\ ${tex(lo)}`
      : `1\\ ${tex(hi)} = ${per(steps2[1], hi)}\\ ${tex(steps2[1])} = ${per(steps2[1], hi)} \\times ${per(lo, steps2[1])} = ${per(lo, hi)}\\ ${tex(lo)}`;
    must(w[0] === rule, `the rule: ${rule}`);
    const apart = Math.abs(AREA_LADDER.indexOf(c.from) - AREA_LADDER.indexOf(c.to));
    must(apart === (band === 'foundation' ? 1 : 2), `${band === 'foundation' ? 'one step' : 'two steps'}: ${c.from} to ${c.to}`);
    return { kind: UNITS[c.to][1] < UNITS[c.from][1] ? 'to a smaller unit' : 'to a larger unit' };
  }

  const f = q.visualization;
  if (!f) {
    must(q.instruction === 'Find how many' && !q.questionMath, 'a problem in words');
    const m = /^Square tiles each have an area of (\d+) cm²\. How many tiles are needed to cover a floor of ([\d.]+) m²\?$/.exec(q.questionText ?? '');
    must(m, `the tiles problem: ${q.questionText}`);
    const count = (Number(m[2]) * UNITS['m^2'][1]) / (Number(m[1]) * UNITS['cm^2'][1]);
    must(Number.isInteger(Math.round(count * 1e9) / 1e9) && close(count, Math.round(count)), 'a whole number of tiles');
    must(q.answer === String(Math.round(count)) && q.answerUnits === 'tiles', `answer ${q.answer}, expected ${count}`);
    must(Math.sqrt(Number(m[1])) % 1 === 0, 'a square tile has a square number of cm²');
    return { kind: 'tiles' };
  }
  must(f.type === 'rectangle' && !q.questionMath && !q.questionText, 'a rectangle carries the question');
  if (q.instruction === 'Find the area of the field, in square metres') {
    const [a, b] = [sideIn(f.l, ['m', 'km']), sideIn(f.w, ['m', 'km'])];
    must(new Set([a.unit, b.unit]).size === 2, 'one side in kilometres, one in metres');
    const sqm = (a.mm * b.mm) / UNITS['m^2'][1];
    must(Number.isInteger(sqm) && q.answer === String(sqm) && q.answerUnits === '\\text{m}^2', `answer ${q.answer}, expected ${sqm} m²`);
    const inKm = [a, b].find((e) => e.unit === 'km');
    must(w[0] === `${num(inKm.v)}\\text{ km} = ${num(inKm.mm / 1000)}\\text{ m}`, 'the kilometres changed to metres first');
    return { kind: 'field' };
  }
  must(q.instruction === 'Find the area of the rectangle, in square metres', 'instruction');
  const [a, b] = [sideIn(f.l, ['cm']), sideIn(f.w, ['cm'])];
  const m2 = (a.mm * b.mm) / UNITS['m^2'][1];
  must(q.answer === num(m2) && q.answerUnits === '\\text{m}^2', `answer ${q.answer}, expected ${num(m2)} m²`);
  return { kind: 'sheet' };
}

/* -------------------------------------------------- convert-area-volume */

const lengthOf = (label) => {
  const m = /^([\d.]+) (cm|m)$/.exec(label ?? '');
  must(m, `an edge label: ${label}`);
  return { cm: Number(m[1]) * UNITS[m[2]][1] / 10, unit: m[2] };
};

export function checkConvertAreaVolume(q, band) {
  const w = common(q, 'convert-area-volume', band);

  if (band !== 'stretch') {
    must(q.instruction === 'Convert' && !q.visualization, 'instruction');
    const c = conversion(q.questionMath);
    must(UNITS[c.from][0] === 'volume', 'volume or capacity');
    must(q.answer === num(c.value) && q.answerUnits === c.toTex, `answer ${q.answer} ${q.answerUnits}, expected ${num(c.value)} ${c.toTex}`);
    must(c.x !== 1 && c.value !== 1 && w.length === 2, 'never one unit; the rule then the calculation');
    const litres = [c.from, c.to].includes('litres');
    if (band === 'foundation') {
      must(!litres && steps(c.from.replace('^3', ''), c.to.replace('^3', '')) === 1, 'Foundation: one length step, cubed');
      return { kind: UNITS[c.to][1] < UNITS[c.from][1] ? 'to a smaller unit' : 'to a larger unit' };
    }
    must(litres && ['cm^3', 'm^3'].includes(c.from === 'litres' ? c.to : c.from), 'Core: litres with cm³ or m³');
    return { kind: UNITS[c.to][1] < UNITS[c.from][1] ? 'to a smaller unit' : 'to a larger unit' };
  }

  const f = q.visualization;
  must(!q.questionMath && !q.questionText, 'the figure carries the question');
  must(f?.type === 'cuboid' && !f.unknown, 'a cuboid');
  const edges = [f.l, f.d, f.h].map(lengthOf);
  if (q.instruction === 'Find the volume of the box, in cubic metres') {
    must(edges.every((e) => e.unit === 'cm'), 'every edge in centimetres');
    const m3 = edges.reduce((v, e) => v * e.cm, 1) / 1e6;
    must(q.answer === num(m3) && q.answerUnits === '\\text{m}^3', `answer ${q.answer}, expected ${num(m3)}`);
    return { kind: 'box' };
  }
  must(q.instruction === 'Find how many litres the tank holds', 'instruction');
  must(edges.filter((e) => e.unit === 'm').length === 1, 'one edge in metres, two in centimetres');
  const litres = edges.reduce((v, e) => v * e.cm, 1) / 1000;
  must(q.answer === num(litres) && q.answerUnits === 'litres', `answer ${q.answer}, expected ${num(litres)}`);
  must(w.length === 3 && w[2].startsWith(`${num(litres * 1000)} \\div 1000`), 'cm³ to litres last');
  return { kind: 'tank' };
}
