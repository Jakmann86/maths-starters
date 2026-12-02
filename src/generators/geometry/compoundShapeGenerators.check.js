// The checker for perimeter-compound and area-compound, the L-shaped
// hexagon (`l-shape`), shared by the harness (compoundShapeGenerators.test.js)
// and its mutation test. Test support only; nothing is imported from the
// generator.
//
// The answer is recomputed from the figure's four labels and, at Core, the
// given perimeter or area. The figure is drawn from `dims`, so every
// labelled side's dims must say what its label says, and the unknown's dims
// must be the answer: otherwise the drawing and the question disagree about
// which side is which. The drawing contract: lengths within four times each
// other, and the shape no taller than it is wide (a + c >= b + d).

import { compiles } from '../number/latexArithmetic.check';

const NL = '\n';
const fail = (msg, q) => { throw new Error(`${msg}\n${JSON.stringify(q)}`); };
const must = (cond, msg, q) => { if (!cond) fail(msg, q); };
const KEYS = ['a', 'b', 'c', 'd'];

/**
 * Every line of the working holds: each chain a = b = c evaluates to one
 * value, with a, b, c, d, x, A and P put in at their true values. Text is a
 * break between chains, as is a comma.
 */
function workingHolds(w, vals, q) {
  w.forEach((line, i) => {
    line.replace(/\\text\{[^}]*\}/g, '|').split(/[|,]/).forEach((seg) => {
      const parts = seg.split('=').map((p) => p.trim()).filter(Boolean);
      if (parts.length < 2) return;
      const nums = parts.map((p) => {
        let e = p.replace(/\\times/g, '*').replace(/\\div/g, '/').replace(/[abcdxAP]/g, (ch) => `(${vals[ch]})`);
        e = e.replace(/\)\s*\(/g, ')*(').replace(/(\d)\s*\(/g, '$1*(').replace(/\)\s*(\d)/g, ')*$1');
        must(/^[\d\s+\-*/().]+$/.test(e), `working line ${i + 1} reads as arithmetic: ${p}`, q);
        return Function(`return (${e});`)();
      });
      must(nums.every((n) => Math.abs(n - nums[0]) < 1e-9), `working line ${i + 1} holds: ${seg.trim()}`, q);
    });
  });
}

export function checkCompoundShape(q, band, skill) {
  const isArea = skill === 'area-compound';
  must(q.metadata?.topic === skill && q.metadata.difficulty === band, 'metadata', q);
  must(!q.questionMath && !q.questionText, 'everything is on the figure', q);
  must(!/\d/.test(q.instruction), 'no digits in the instruction', q);
  must(typeof q.workingOut === 'string' && !q.workingOut.includes('\\n'), 'real newlines', q);
  compiles(q.answer); compiles(q.workingOut); compiles(q.answerUnits);
  const f = q.visualization;
  must(f?.type === 'l-shape', 'an l-shape', q);

  // One unit throughout.
  const unit = /^\\text\{(cm|m|mm)\}(\^2)?$/.exec(q.answerUnits ?? '');
  must(unit, 'answer units', q);
  const u = unit[1];
  const lens = {};
  KEYS.forEach((k) => {
    if (f[k] === 'x') { lens[k] = 'x'; return; }
    const m = /^(\d+) (cm|m|mm)$/.exec(f[k] ?? '');
    must(m && m[2] === u, `side ${k} a whole length in ${u}`, q);
    lens[k] = Number(m[1]);
  });
  const xs = KEYS.filter((k) => lens[k] === 'x');

  // The drawing agrees with the labels, and keeps its proportions readable.
  must(f.dims && KEYS.every((k) => Number.isInteger(f.dims[k]) && f.dims[k] >= 2 && f.dims[k] <= 18), 'dims, whole lengths 2 to 18', q);
  KEYS.forEach((k) => { if (lens[k] !== 'x') must(f.dims[k] === lens[k], `side ${k} drawn as labelled`, q); });
  const v = KEYS.map((k) => f.dims[k]);
  must(Math.max(...v) <= 4 * Math.min(...v), 'sides within four times each other', q);
  must(f.dims.a + f.dims.c >= f.dims.b + f.dims.d, 'no taller than wide', q);

  const w = q.workingOut.split(NL);
  const dm = f.dims;
  const truth = { ...dm, A: dm.a * dm.b + (dm.a + dm.c) * dm.d, P: 2 * (dm.a + dm.c) + 2 * (dm.b + dm.d) };
  if (band === 'foundation') {
    must(xs.length === 0 && !f.given && !f.unknown, 'four lengths given, nothing unknown', q);
    must(q.instruction === `Find the ${isArea ? 'area' : 'perimeter'} of the shape`, 'instruction', q);
    must(q.answerUnits === (isArea ? `\\text{${u}}^2` : `\\text{${u}}`), 'units', q);
    const { a, b, c, d } = lens;
    const want = isArea ? a * b + (a + c) * d : 2 * (a + c) + 2 * (b + d);
    must(q.answer === String(want), `answer ${want}`, q);
    must(new RegExp(`= ${want}$`).test(w.at(-1)), 'the working ends on the answer', q);
    workingHolds(w, truth, q);
    return { kind: isArea ? 'area' : 'perimeter' };
  }

  // Core: one side unknown, from the given perimeter or area.
  must(xs.length === 1 && f.unknown === xs[0], 'one side x, coloured', q);
  must(q.instruction === 'Find the missing length', 'instruction', q);
  must(q.answerUnits === `\\text{${u}}`, 'units', q);
  const g = (isArea ? new RegExp(`^A = (\\d+) ${u}²$`) : new RegExp(`^P = (\\d+) ${u}$`)).exec(f.given ?? '');
  must(g, `the given ${isArea ? 'area' : 'perimeter'}`, q);
  const total = Number(g[1]);
  // Solve for x by trying every whole length: exactly one must fit.
  const fits = [];
  for (let x = 1; x <= 200; x += 1) {
    const { a, b, c, d } = Object.fromEntries(KEYS.map((k) => [k, lens[k] === 'x' ? x : lens[k]]));
    const val = isArea ? a * b + (a + c) * d : 2 * (a + c) + 2 * (b + d);
    if (val === total) fits.push(x);
  }
  must(fits.length === 1, 'exactly one whole length fits', q);
  must(q.answer === `x = ${fits[0]}`, `answer x = ${fits[0]}`, q);
  must(f.dims[xs[0]] === fits[0], 'x drawn at its true length', q);
  must(new RegExp(`= ${fits[0]}$`).test(w.at(-1)), 'the working ends on the answer', q);
  workingHolds(w, { ...truth, x: fits[0] }, q);
  return { kind: `${isArea ? 'area' : 'perimeter'}, ${xs[0]} unknown` };
}
