// src/generators/geometry/angleFactsGenerators.js
//
// Haese 4A — angle facts at a point: angles on a line (sum 180), angles at a
// point (sum 360), and vertically opposite angles from two crossing lines.
// All three share Figure.jsx's 'angle-rays' type — rays fanning out from one
// shared point, with an optional arc + label on each gap between adjacent
// rays.
//
// Stretch bands are always built forward from a chosen x, then the
// expressions' coefficients/constants are derived backward to fit exactly —
// never a hardcoded bank of algebra combos to _.sample from (that's the
// anti-pattern being deliberately avoided from the old app's
// angleFactsGenerator.js).
//
// Haese states a reason alongside every line of working in this chapter
// (e.g. "angles on a line"), so workingOut carries that through here too.
//
// A number ladder at Foundation, on purpose. In triangle-angle-sum,
// angles-problem-solving and parallel-line-angles, Foundation and Core ask
// the same question: Foundation's angles are multiples of 5, so the
// subtraction is mental, and Core's are any angles. That is an allowed
// number-type ladder (CLAUDE.md convention 4), confirmed by the difficulty
// band audit of December 2026: these are KS3 skills where easier arithmetic
// is the whole point of Foundation. The structural step is at Stretch,
// where the angles become expressions in x or two facts are chained.

import _ from 'lodash';
import { evenEnough } from '../../lib/polygonFromAngles.js';

const NL = '\n';

const formatLinear = (m, c) => {
  const coeff = m === 1 ? 'x' : `${m}x`;
  if (c === 0) return coeff;
  return c > 0 ? `${coeff} + ${c}` : `${coeff} - ${Math.abs(c)}`;
};

// Picks n coefficients and constants for expressions that sum to `total`,
// working backward from randomly chosen actual angle values so every call
// produces a different equation rather than a hardcoded combo — shared by
// every Stretch band below (angles on a line, at a point, triangle sum).
function algebraSummingTo(n, total, x, partMin, partMax) {
  const ms = Array.from({ length: n }, () => _.random(1, 4));
  let vs;
  do {
    const given = Array.from({ length: n - 1 }, () => _.random(partMin, partMax));
    const last = total - given.reduce((s, v) => s + v, 0);
    vs = [...given, last];
  } while (vs[n - 1] < partMin || vs[n - 1] > partMax);
  const cs = vs.map((v, i) => v - ms[i] * x);
  const exprs = vs.map((v, i) => formatLinear(ms[i], cs[i]));
  return { ms, vs, cs, exprs };
}

// generateAnglesOnALine -------------------------------------------------
//   Foundation  one angle given, a multiple of 5 in 20-160     find the other by subtraction
//   Core        one angle given, any integer 1-179             find the other by subtraction
//   Stretch     two expressions in x summing to 180             solve for x
export const generateAnglesOnALine = (options = {}) => {
  const { difficulty = 'core' } = options;
  let a1, a2, labels, unknownIndex, answer, steps;
  // Tilt of the line, up to 40° either way, plus a half turn half the time
  // (which puts the arm on the other side of the line).
  const turn = _.random(-40, 40) + _.sample([0, 180]);

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);
    const { ms, vs, cs, exprs } = algebraSummingTo(2, 180, x, 30, 150);
    a2 = vs[1];
    labels = exprs;
    unknownIndex = undefined;
    answer = `x = ${x}`;
    const totalM = ms[0] + ms[1];
    const totalC = cs[0] + cs[1];
    steps = [
      `${exprs[0]} + ${exprs[1]} = 180 \\text{ (angles on a line)}`,
      `${totalM}x ${totalC >= 0 ? '+' : '-'} ${Math.abs(totalC)} = 180`,
      `x = ${x}`,
    ];
  } else {
    a1 = difficulty === 'foundation' ? _.random(4, 32) * 5 : _.random(1, 179);
    a2 = 180 - a1;
    unknownIndex = _.sample([0, 1]);
    const values = [a1, a2];
    labels = values.map((v, i) => (i === unknownIndex ? 'x' : `${v}^\\circ`));
    const given = values[1 - unknownIndex];
    const found = values[unknownIndex];
    answer = `x = ${found}^\\circ`;
    steps = [`x + ${given}^\\circ = 180^\\circ \\text{ (angles on a line)}`, `x = 180^\\circ - ${given}^\\circ`, `x = ${found}^\\circ`];
  }

  return {
    instruction: difficulty === 'stretch' ? 'Find the value of x' : 'Find the size of angle x',
    answer,
    workingOut: steps.join(NL),
    visualization: {
      type: 'angle-rays',
      // The straight line is turned to a random tilt, with the arm above or
      // below it, so the class doesn't only ever see one horizontal line.
      rays: [180 + turn, a2 + turn, turn],
      gapDegrees: [180 - a2, a2],
      wrap: false,
      labels,
      unknownIndex,
    },
    metadata: { topic: 'angles-on-a-line', difficulty },
  };
};

// generateAnglesAtAPoint --------------------------------------------------
//   Foundation  3 or 4 angles, given ones are multiples of 5     find the missing one
//   Core        3 or 4 angles, given ones any integer            find the missing one
//   Stretch     3 or 4 expressions in x summing to 360           solve for x
export const generateAnglesAtAPoint = (options = {}) => {
  const { difficulty = 'core' } = options;
  const n = _.sample([3, 4]);

  if (difficulty === 'stretch') {
    const x = _.random(4, 15);
    const { ms, vs, cs, exprs } = algebraSummingTo(n, 360, x, 20, 130);
    const totalM = ms.reduce((s, m) => s + m, 0);
    const totalC = cs.reduce((s, c) => s + c, 0);

    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `${exprs.join(' + ')} = 360 \\text{ (angles at a point)}`,
        `${totalM}x ${totalC >= 0 ? '+' : '-'} ${Math.abs(totalC)} = 360`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'angle-rays', rays: rayAngles(vs), gapDegrees: vs, wrap: true, labels: exprs },
      metadata: { topic: 'angles-at-a-point', difficulty },
    };
  }

  let raw;
  do {
    const genOne = () => (difficulty === 'foundation' ? _.random(2, 20) * 5 : _.random(5, 170));
    const given = Array.from({ length: n - 1 }, genOne);
    const last = 360 - given.reduce((s, v) => s + v, 0);
    raw = [...given, last];
  } while (raw[n - 1] < 10 || raw[n - 1] > 300);
  const vs = _.shuffle(raw);
  const unknownIndex = _.random(0, n - 1);
  const labels = vs.map((v, i) => (i === unknownIndex ? 'x' : `${v}^\\circ`));
  const others = vs.filter((_v, i) => i !== unknownIndex);
  const sumOthers = others.reduce((s, v) => s + v, 0);
  const found = vs[unknownIndex];

  return {
    instruction: 'Find the size of angle x',
    answer: `x = ${found}^\\circ`,
    workingOut: [
      `x + ${others.map((v) => `${v}^\\circ`).join(' + ')} = 360^\\circ \\text{ (angles at a point)}`,
      `x = 360^\\circ - ${sumOthers}^\\circ`,
      `x = ${found}^\\circ`,
    ].join(NL),
    visualization: { type: 'angle-rays', rays: rayAngles(vs), gapDegrees: vs, wrap: true, labels, unknownIndex },
    metadata: { topic: 'angles-at-a-point', difficulty },
  };
};

// Lays n gap sizes (summing to 360) out as n ray directions (degrees),
// starting straight up, so the drawn wedges are proportional to the data.
function rayAngles(gapSizes) {
  let cum = -90;
  const rays = [cum];
  for (let i = 0; i < gapSizes.length - 1; i++) {
    cum += gapSizes[i];
    rays.push(cum);
  }
  return rays;
}

// generateVerticallyOpposite ----------------------------------------------
//   Foundation  one angle given, find the (equal) vertically opposite one
//   Core        as Foundation, but the asked-for angle may instead be one
//               of the two supplementary (adjacent) angles, 180 - given
//   Stretch     the given and its vertically-opposite partner are both
//               expressions in x, set equal, solve for x
export const generateVerticallyOpposite = (options = {}) => {
  const { difficulty = 'core' } = options;
  // Kept away from the extremes (theta and its supplement 180-theta both
  // stay >= 30) — near 0 or 180 the two crossing lines sit almost on top
  // of each other and the "X" reads as two overlapping lines rather than
  // two clear pairs of vertically opposite angles.
  const theta = _.random(30, 150);
  const rays = [0, theta, 180, 180 + theta];
  const gapDegrees = [theta, 180 - theta, theta, 180 - theta];

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);
    const v = _.random(20, 160);
    const m1 = _.random(1, 4);
    const m2 = _.sample([1, 2, 3, 4].filter((m) => m !== m1));
    const c1 = v - m1 * x;
    const c2 = v - m2 * x;
    const expr1 = formatLinear(m1, c1);
    const expr2 = formatLinear(m2, c2);
    const labels = [expr1, '', expr2, ''];
    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `${expr1} = ${expr2} \\text{ (vertically opposite angles are equal)}`,
        `${m1 - m2}x = ${c2 - c1}`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'angle-rays', rays, gapDegrees, wrap: true, labels },
      metadata: { topic: 'vertically-opposite', difficulty },
    };
  }

  const targetIndex = difficulty === 'foundation' ? 2 : _.sample([1, 2, 3]);
  const isOpposite = targetIndex === 2;
  const found = isOpposite ? theta : 180 - theta;
  const labels = ['', '', '', ''];
  labels[0] = `${theta}^\\circ`;
  labels[targetIndex] = 'x';
  const steps = isOpposite
    ? [`x = ${theta}^\\circ \\text{ (vertically opposite angles are equal)}`]
    : [`x + ${theta}^\\circ = 180^\\circ \\text{ (angles on a line)}`, `x = ${found}^\\circ`];

  return {
    instruction: 'Find the size of angle x',
    answer: `x = ${found}^\\circ`,
    workingOut: steps.join(NL),
    visualization: { type: 'angle-rays', rays, gapDegrees, wrap: true, labels, unknownIndex: targetIndex },
    metadata: { topic: 'vertically-opposite', difficulty },
  };
};

// generateTriangleAngleSum -------------------------------------------------
// Haese 4B. Shares Figure.jsx's 'triangle' type (a plain scalene outline,
// distinct from right-triangle/isosceles-triangle) with generateTriangleExteriorAngle below.
//   Foundation  two nice angles given (multiples of 5)     find the third
//   Core        any valid pair                              find the third
//   Stretch     three expressions in x summing to 180       solve for x
export const generateTriangleAngleSum = (options = {}) => {
  const { difficulty = 'core' } = options;
  const unknownIndex = _.random(0, 2);

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);
    const { ms, cs, exprs } = algebraSummingTo(3, 180, x, 20, 120);
    const totalM = ms.reduce((s, m) => s + m, 0);
    const totalC = cs.reduce((s, c) => s + c, 0);
    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `${exprs.join(' + ')} = 180 \\text{ (angle sum of a triangle)}`,
        `${totalM}x ${totalC >= 0 ? '+' : '-'} ${Math.abs(totalC)} = 180`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'triangle', labels: exprs },
      metadata: { topic: 'triangle-angle-sum', difficulty },
    };
  }

  let raw;
  do {
    const genOne = () => (difficulty === 'foundation' ? _.random(4, 28) * 5 : _.random(5, 170));
    const given = [genOne(), genOne()];
    const last = 180 - given[0] - given[1];
    raw = [...given, last];
  } while (raw[2] < 5 || raw[2] > 170);
  const vs = _.shuffle(raw);
  const others = vs.filter((_v, i) => i !== unknownIndex);
  const found = vs[unknownIndex];
  const labels = vs.map((v, i) => (i === unknownIndex ? 'x' : `${v}^\\circ`));
  // Numeric bands know the real angle sizes, so the drawn triangle can
  // actually have an obtuse corner when one of vs genuinely is obtuse,
  // rather than always looking like the same acute/isosceles-ish shape.
  const obtuseIdx = vs.findIndex((v) => v > 90);

  return {
    instruction: 'Find the size of angle x',
    answer: `x = ${found}^\\circ`,
    workingOut: [
      `x + ${others[0]}^\\circ + ${others[1]}^\\circ = 180^\\circ \\text{ (angle sum of a triangle)}`,
      `x = 180^\\circ - ${others[0]}^\\circ - ${others[1]}^\\circ`,
      `x = ${found}^\\circ`,
    ].join(NL),
    visualization: { type: 'triangle', labels, unknownIndex, obtuseIndex: obtuseIdx >= 0 ? obtuseIdx : undefined },
    metadata: { topic: 'triangle-angle-sum', difficulty },
  };
};

// generateTriangleExteriorAngle --------------------------------------------
//   Foundation  both interior-opposite angles given     find the exterior angle
//   Core        exterior + one interior given            find the other interior
//   Stretch     algebraic: exterior expr = sum of two interior-opposite exprs, solve for x
export const generateTriangleExteriorAngle = (options = {}) => {
  const { difficulty = 'core' } = options;

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);
    const m1 = _.random(1, 4);
    const m2 = _.random(1, 4);
    const v1 = _.random(20, 100);
    const v2 = _.random(20, 100);
    const c1 = v1 - m1 * x;
    const c2 = v2 - m2 * x;
    const expr1 = formatLinear(m1, c1);
    const expr2 = formatLinear(m2, c2);
    const m3 = _.random(1, 4);
    const c3 = v1 + v2 - m3 * x;
    const expr3 = formatLinear(m3, c3);
    const cSum = c1 + c2;
    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `${expr3} = ${expr1} + ${expr2} \\text{ (exterior angle = sum of interior opposite angles)}`,
        `${m3}x ${c3 >= 0 ? '+' : '-'} ${Math.abs(c3)} = ${m1 + m2}x ${cSum >= 0 ? '+' : '-'} ${Math.abs(cSum)}`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'triangle', labels: [expr1, '', expr2], exteriorLabel: expr3 },
      metadata: { topic: 'triangle-exterior-angle', difficulty },
    };
  }

  let a, c;
  do {
    a = difficulty === 'foundation' ? _.random(4, 16) * 5 : _.random(10, 90);
    c = difficulty === 'foundation' ? _.random(4, 16) * 5 : _.random(10, 90);
  } while (a + c >= 175 || a + c <= 10);
  const ext = a + c;

  if (difficulty === 'foundation') {
    return {
      instruction: 'Find the exterior angle x',
      answer: `x = ${ext}^\\circ`,
      workingOut: [
        `x = ${a}^\\circ + ${c}^\\circ \\text{ (exterior angle = sum of interior opposite angles)}`,
        `x = ${ext}^\\circ`,
      ].join(NL),
      visualization: { type: 'triangle', labels: [`${a}^\\circ`, '', `${c}^\\circ`], exteriorLabel: 'x', exteriorUnknown: true },
      metadata: { topic: 'triangle-exterior-angle', difficulty },
    };
  }

  const hideA = _.sample([true, false]);
  const given = hideA ? c : a;
  const found = hideA ? a : c;
  const labels = hideA ? ['x', '', `${c}^\\circ`] : [`${a}^\\circ`, '', 'x'];
  return {
    instruction: 'Find the size of angle x',
    answer: `x = ${found}^\\circ`,
    workingOut: [
      `${ext}^\\circ = x + ${given}^\\circ \\text{ (exterior angle = sum of interior opposite angles)}`,
      `x = ${ext}^\\circ - ${given}^\\circ`,
      `x = ${found}^\\circ`,
    ].join(NL),
    visualization: { type: 'triangle', labels, exteriorLabel: `${ext}^\\circ`, unknownIndex: hideA ? 0 : 2 },
    metadata: { topic: 'triangle-exterior-angle', difficulty },
  };
};

// generateIsoscelesBaseAngles -----------------------------------------------
// Haese 4C. A DIFFERENT skill from pythagoras-isosceles (which finds a side
// length via Pythagoras) — this one uses the isosceles triangle theorem
// (base angles equal) to find an angle, and shares Figure.jsx's sibling
// 'isosceles-angles' type rather than pythagoras-isosceles's hidden-height
// figure.
//   Foundation  apex given (chosen to divide evenly)     find each base angle: (180 - apex) / 2
//   Core        one base angle given                     find the apex: 180 - 2*base
//   Stretch     base angle given as an expression in x    solve for x
export const generateIsoscelesBaseAngles = (options = {}) => {
  const { difficulty = 'core' } = options;

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);
    const apex = _.random(5, 80) * 2; // even, so (180 - apex) / 2 is a clean integer
    const base = (180 - apex) / 2;
    const m = _.random(1, 4);
    const c = base - m * x;
    const baseExpr = formatLinear(m, c);
    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `${baseExpr} = \\frac{180 - ${apex}}{2} \\text{ (base angles of an isosceles triangle are equal)}`,
        `${baseExpr} = ${base}`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'isosceles-angles', apexLabel: `${apex}^\\circ`, baseLabel: baseExpr },
      metadata: { topic: 'isosceles-base-angles', difficulty },
    };
  }

  if (difficulty === 'core') {
    const base = _.random(10, 80);
    const apex = 180 - 2 * base;
    return {
      instruction: 'Find the apex angle x',
      answer: `x = ${apex}^\\circ`,
      workingOut: [
        `x = 180^\\circ - 2 \\times ${base}^\\circ \\text{ (base angles of an isosceles triangle are equal)}`,
        `x = ${apex}^\\circ`,
      ].join(NL),
      visualization: { type: 'isosceles-angles', apexLabel: 'x', baseLabel: `${base}^\\circ`, unknownIsApex: true },
      metadata: { topic: 'isosceles-base-angles', difficulty },
    };
  }

  const apex = _.random(5, 80) * 2; // even, so this divides evenly
  const base = (180 - apex) / 2;
  return {
    instruction: 'Find each base angle x',
    answer: `x = ${base}^\\circ`,
    workingOut: [
      `x = \\frac{180^\\circ - ${apex}^\\circ}{2} \\text{ (base angles of an isosceles triangle are equal)}`,
      `x = ${base}^\\circ`,
    ].join(NL),
    visualization: { type: 'isosceles-angles', apexLabel: `${apex}^\\circ`, baseLabel: 'x', unknownIsApex: false },
    metadata: { topic: 'isosceles-base-angles', difficulty },
  };
};

// generateAnglesProblemSolving ----------------------------------------------
// Haese's "give a reason for each step" habit, extended to a genuine
// two-theorem chain rather than one fact. Each call randomly picks one of
// two chain structures and generates fresh random values for it — never a
// fixed bank of pre-written scenarios. Both reuse the 'triangle' figure
// from generateTriangleExteriorAngle above, so no new figure work is needed.
//   isosceles-exterior  apex given -> base angles equal (180-apex)/2 ->
//                       exterior angle = apex + that base angle
//                       (mirrors Haese's own Example 4b: exterior = 2 x base angle)
//   line-triangle-sum   an angle on a line adjacent to the triangle gives
//                       one interior angle by subtraction -> triangle angle
//                       sum (with a second given interior) finds the third
//
//   Foundation/Core  as above, with nice (Foundation) or arbitrary (Core)
//                    numeric angles throughout — find the final angle by
//                    subtraction, same as this file's other Core bands.
//   Stretch          the first theorem's numeric fact stays as given (that
//                    single clean fact is what starts the chain), but the
//                    second theorem's equation is algebraic — one expression
//                    in x (isosceles-exterior) or two expressions in x
//                    (line-triangle-sum, via the shared algebraSummingTo
//                    helper) — so Stretch genuinely differs from Core rather
//                    than reusing its logic under a different label.
export const generateAnglesProblemSolving = (options = {}) => {
  const { difficulty = 'core' } = options;
  const nice = difficulty === 'foundation';
  const chain = _.sample(['isosceles-exterior', 'line-triangle-sum']);

  if (difficulty === 'stretch') {
    const x = _.random(4, 20);

    if (chain === 'isosceles-exterior') {
      const apex = _.random(5, 80) * 2; // even, so (180 - apex) / 2 is a clean integer
      const base = (180 - apex) / 2;
      const total = apex + base;
      const m = _.random(1, 4);
      const c = total - m * x;
      const expr = formatLinear(m, c);
      return {
        instruction: 'Find the value of x',
        answer: `x = ${x}`,
        workingOut: [
          `y = \\frac{180^\\circ - ${apex}^\\circ}{2} \\text{ (base angles of an isosceles triangle are equal)}`,
          `y = ${base}^\\circ`,
          `${expr} = ${apex}^\\circ + ${base}^\\circ \\text{ (exterior angle = sum of interior opposite angles)}`,
          `${expr} = ${total}^\\circ`,
          `x = ${x}`,
        ].join(NL),
        visualization: { type: 'triangle', labels: ['', '', `${apex}^\\circ`], exteriorLabel: expr, exteriorUnknown: true, isosceles: true },
        metadata: { topic: 'angles-problem-solving', difficulty },
      };
    }

    const p = _.random(30, 150);
    const y = 180 - p;
    const { ms, cs, exprs } = algebraSummingTo(2, p, x, 10, p - 10);
    const totalM = ms[0] + ms[1];
    const totalC = cs[0] + cs[1];
    return {
      instruction: 'Find the value of x',
      answer: `x = ${x}`,
      workingOut: [
        `y = 180^\\circ - ${p}^\\circ \\text{ (angles on a line)}`,
        `y = ${y}^\\circ`,
        `${exprs[0]} + ${exprs[1]} = 180^\\circ - ${y}^\\circ \\text{ (angle sum of a triangle)}`,
        `${totalM}x ${totalC >= 0 ? '+' : '-'} ${Math.abs(totalC)} = ${p}`,
        `x = ${x}`,
      ].join(NL),
      visualization: { type: 'triangle', labels: [exprs[0], '', exprs[1]], exteriorLabel: `${p}^\\circ` },
      metadata: { topic: 'angles-problem-solving', difficulty },
    };
  }

  if (chain === 'isosceles-exterior') {
    const apex = nice ? _.random(1, 17) * 10 : _.random(5, 80) * 2; // always even, so (180 - apex) / 2 is a clean integer
    const base = (180 - apex) / 2;
    const exterior = apex + base;
    return {
      instruction: 'Find the exterior angle x',
      answer: `x = ${exterior}^\\circ`,
      workingOut: [
        `y = \\frac{180^\\circ - ${apex}^\\circ}{2} \\text{ (base angles of an isosceles triangle are equal)}`,
        `y = ${base}^\\circ`,
        `x = ${apex}^\\circ + ${base}^\\circ \\text{ (exterior angle = sum of interior opposite angles)}`,
        `x = ${exterior}^\\circ`,
      ].join(NL),
      visualization: { type: 'triangle', labels: ['', '', `${apex}^\\circ`], exteriorLabel: 'x', exteriorUnknown: true, isosceles: true },
      metadata: { topic: 'angles-problem-solving', difficulty },
    };
  }

  const ib = nice ? _.random(2, 16) * 5 : _.random(10, 80);
  const p = 180 - ib;
  let q, thirdInterior;
  do {
    q = nice ? _.random(2, 20) * 5 : _.random(10, 100);
    thirdInterior = 180 - ib - q;
  } while (thirdInterior < 5 || thirdInterior > 170);

  return {
    instruction: 'Find the size of angle x',
    answer: `x = ${thirdInterior}^\\circ`,
    workingOut: [
      `y = 180^\\circ - ${p}^\\circ \\text{ (angles on a line)}`,
      `y = ${ib}^\\circ`,
      `x = 180^\\circ - ${ib}^\\circ - ${q}^\\circ \\text{ (angle sum of a triangle)}`,
      `x = ${thirdInterior}^\\circ`,
    ].join(NL),
    visualization: { type: 'triangle', labels: [`${q}^\\circ`, '', 'x'], unknownIndex: 2, exteriorLabel: `${p}^\\circ` },
    metadata: { topic: 'angles-problem-solving', difficulty },
  };
};

// generateParallelLineAngles ------------------------------------------------
// Haese 4A: angle facts from two parallel lines cut by a transversal. One
// skill, with the relationship drawn at random per question — corresponding,
// alternate or co-interior — so the class has to recognise which applies
// rather than being told by the skill name. Figure.jsx's
// 'parallel-transversal' type has fixed geometry and eight labelled
// positions (POSITION_PAIRS). The transversal crosses at about 55°, so TL
// and BR at each crossing are drawn acute and TR and BL obtuse: a given
// angle always goes in a wedge of its own kind, so 145° is never written in
// an acute corner. `mirror` flips the drawing left to right (acute and
// obtuse positions keep their names), so the slant isn't always the same.
//   Foundation  one angle given, a multiple of 5     find the other by the relationship
//   Core        one angle given, any integer          find the other by the relationship
//   Stretch     half: the given is numeric, the unknown an expression in x, solve for x;
//               half: a parallel-line fact chained with a shape (generateParallelChain)
const RELATIONSHIP_INFO = {
  corresponding: { label: 'corresponding angles', equal: true },
  alternate: { label: 'alternate angles', equal: true },
  coInterior: { label: 'co-interior angles', equal: false },
};
const POSITION_PAIRS = {
  corresponding: [['TL1', 'TL2'], ['TR1', 'TR2'], ['BL1', 'BL2'], ['BR1', 'BR2']],
  alternate: [['BR1', 'TL2'], ['BL1', 'TR2']],
  coInterior: [['BR1', 'TR2'], ['BL1', 'TL2']],
};
// Drawn acute in the fixed geometry (see Figure.jsx).
export const ACUTE_POSITIONS = ['TL1', 'BR1', 'TL2', 'BR2'];
const isAcutePos = (pos) => ACUTE_POSITIONS.includes(pos);

// Stretch: parallel lines combined with a shape (Figure.jsx's
// 'parallel-chain'). Each chains a parallel-line fact with one more fact and
// stays numeric, per the user's rule for theorem topics: two facts, no
// algebra on the figure. `a` and `b` are the true angle sizes the figure is
// drawn from; every label is one of them or follows from them.
//   triangle-between  alternate angles, then the angle sum of a triangle
//   triangle-on-line  alternate angles, then the angle sum of a triangle
//   arrowhead         a third parallel through the bend, alternate angles twice
//   iso-trapezium     isosceles base angles, then co-interior angles
//   parallelogram     angles on a line, then opposite angles
export const PARALLEL_CHAINS = ['triangle-between', 'triangle-on-line', 'arrowhead', 'iso-trapezium', 'parallelogram'];
const dg = (v) => `${v}^\\circ`;

export const generateParallelChain = (variant = _.sample(PARALLEL_CHAINS)) => {
  let a, b = null, labels, unknown, x, steps;
  const flip = _.sample([true, false]);

  if (variant === 'triangle-between' || variant === 'triangle-on-line') {
    a = _.random(40, 70);
    b = _.random(40, 70);
    const apex = 180 - a - b;
    const [g1, g2] = variant === 'triangle-between' ? ['top', 'base'] : ['line', 'corner'];
    const viaAlt = variant === 'triangle-between'
      ? `\\text{the base angle below it} = ${dg(a)} \\text{ (alternate angles)}`
      : `\\text{the triangle's angle on the transversal} = ${dg(a)} \\text{ (alternate angles)}`;
    if (flip) {
      labels = { [g1]: dg(a), [g2]: dg(b), apex: 'x' };
      unknown = 'apex';
      x = apex;
      steps = [viaAlt, `x = 180^\\circ - ${dg(a)} - ${dg(b)} \\text{ (angle sum of a triangle)}`, `x = ${dg(apex)}`];
    } else {
      labels = { [g1]: dg(a), apex: dg(apex), [g2]: 'x' };
      unknown = g2;
      x = b;
      steps = [viaAlt, `x = 180^\\circ - ${dg(a)} - ${dg(apex)} \\text{ (angle sum of a triangle)}`, `x = ${dg(b)}`];
    }
  } else if (variant === 'arrowhead') {
    a = _.random(30, 65);
    b = _.random(30, 65);
    const bend = a + b;
    const construct = '\\text{draw a third parallel line through the bend}';
    if (flip) {
      labels = { top: dg(a), bottom: dg(b), bend: 'x' };
      unknown = 'bend';
      x = bend;
      steps = [construct, `x = ${dg(a)} + ${dg(b)} \\text{ (alternate angles)}`, `x = ${dg(bend)}`];
    } else {
      labels = { top: dg(a), bend: dg(bend), bottom: 'x' };
      unknown = 'bottom';
      x = b;
      steps = [construct, `${dg(bend)} = ${dg(a)} + x \\text{ (alternate angles)}`, `x = ${dg(b)}`];
    }
  } else if (variant === 'iso-trapezium') {
    a = _.random(55, 80);
    const value = { A: a, B: a, C: 180 - a, D: 180 - a };
    const OPP = { A: 'C', C: 'A', B: 'D', D: 'B' };
    // The partner on the same parallel side, which the isosceles fact gives.
    const PARTNER = { A: 'B', B: 'A', C: 'D', D: 'C' };
    const given = _.sample(['A', 'B', 'C', 'D']);
    unknown = OPP[given];
    labels = { [given]: dg(value[given]), [unknown]: 'x' };
    x = value[unknown];
    steps = [
      `\\text{the other angle on that parallel side} = ${dg(value[PARTNER[given]])} \\text{ (isosceles trapezium)}`,
      `x = 180^\\circ - ${dg(value[given])} \\text{ (co-interior angles)}`,
      `x = ${dg(x)}`,
    ];
  } else {
    a = _.random(50, 80);
    const ext = 180 - a;
    labels = { ext: dg(ext), C: 'x' };
    unknown = 'C';
    x = a;
    steps = [
      `\\text{angle } A = 180^\\circ - ${dg(ext)} = ${dg(a)} \\text{ (angles on a line)}`,
      `x = ${dg(a)} \\text{ (opposite angles of a parallelogram)}`,
    ];
  }

  return {
    instruction: 'Find the size of angle x — arrows mark parallel lines',
    questionMath: null,
    answer: `x = ${dg(x)}`,
    workingOut: steps.join(NL),
    visualization: { type: 'parallel-chain', variant, a, b, labels, unknown, mirror: _.sample([true, false]) },
    metadata: { topic: 'parallel-line-angles', difficulty: 'stretch', tags: ['angles', 'parallel', variant] },
  };
};

export const generateParallelLineAngles = (options = {}) => {
  const { difficulty = 'core', relationship = _.sample(Object.keys(RELATIONSHIP_INFO)) } = options;
  const { label: factLabel, equal } = RELATIONSHIP_INFO[relationship];
  // Half of Stretch is a parallel-line fact chained with a shape; the other
  // half solves for x on a plain transversal.
  if (difficulty === 'stretch' && !options.relationship && _.sample([true, false])) return generateParallelChain();

  // 90 is neither acute nor obtuse, and the drawing has no right angle.
  let givenValue;
  do {
    givenValue = difficulty === 'foundation' ? _.random(6, 30) * 5 : _.random(10, 170);
  } while (givenValue === 90);
  const trueUnknownValue = equal ? givenValue : 180 - givenValue;

  // Every position pair, either way round, whose given end matches the given
  // angle's kind. The unknown end then matches too: equal pairs share a kind
  // and co-interior pairs are one of each.
  const candidates = POSITION_PAIRS[relationship]
    .flatMap(([a, b]) => [[a, b], [b, a]])
    .filter(([g]) => isAcutePos(g) === givenValue < 90);
  const [givenPos, unknownPos] = _.sample(candidates);

  let unknownLabel, answer, workingOut;
  if (difficulty === 'stretch') {
    const x = _.random(4, 15);
    const coeff = _.random(2, 6);
    const constant = trueUnknownValue - coeff * x;
    unknownLabel = `${coeff}x${constant >= 0 ? ` + ${constant}` : ` - ${Math.abs(constant)}`}`;
    answer = `x = ${x}`;
    workingOut =
      `\\text{${factLabel} are ${equal ? 'equal' : 'supplementary'}, so:}` + NL +
      `${coeff}x ${constant >= 0 ? '+' : '-'} ${Math.abs(constant)} = ${trueUnknownValue}` + NL +
      `x = ${x}`;
  } else {
    unknownLabel = 'x';
    answer = `x = ${trueUnknownValue}^\\circ`;
    workingOut = equal
      ? `\\text{${factLabel} are equal}` + NL + `x = ${trueUnknownValue}^\\circ`
      : `\\text{${factLabel} are supplementary}` + NL + `x = 180 - ${givenValue} = ${trueUnknownValue}^\\circ`;
  }

  return {
    instruction: `Find ${difficulty === 'stretch' ? 'x' : 'the marked angle'} — the lines are parallel`,
    // No separate questionMath line — the given angle is already labelled
    // directly on the diagram, restating it in text above the figure too
    // is redundant.
    questionMath: null,
    answer,
    workingOut,
    visualization: {
      type: 'parallel-transversal',
      given: { position: givenPos, label: `${givenValue}^\\circ` },
      unknown: { position: unknownPos, label: unknownLabel },
      mirror: _.sample([true, false]),
    },
    metadata: { topic: 'parallel-line-angles', difficulty, tags: ['angles', relationship] },
  };
};

// generatePolygonInteriorAngles / generatePolygonExteriorAngles ----------------------------------
// Haese: polygon angle facts. Both share Figure.jsx's 'polygon' type
// (n-sided outline, either an interior corner mark or an exterior
// extension + arc depending on `exterior`) and 'polygon-irregular'.
//   Foundation  a regular polygon, n given: find the angle
//   Core        a regular polygon, the angle given: find n. There is no
//               figure, since a regular n-gon drawn would let the class
//               count the sides.
//   Stretch     interior: an irregular polygon, find the missing angle, or
//               (half the time) regular polygons meeting at a point, find
//               P's n. exterior: an irregular polygon, find the missing
//               exterior angle from the exterior or the interior angles
const NICE_POLYGON_N = [4, 5, 6, 8, 9, 10, 12, 15, 18, 20];
const interiorAngleOf = (n) => (180 * (n - 2)) / n;

// Regular polygons that meet at a point (Stretch). Polygon P's interior
// angle is what is left of 360 degrees, then its exterior angle, then n:
// interior and exterior angles used together. Two layouts:
//   at a point      two known polygons and P fill the angle round the vertex
//   sharing a side  a known polygon and P share a side, and the angle left
//                   between them is marked on the figure
//   point and gap   two known polygons, a marked gap and P
// "At a point" has only seven sets that close with a whole n; the gap
// versions are what give the variety.
const KNOWN_POLYGONS = {
  3: 'equilateral triangle', 4: 'square', 5: 'regular pentagon', 6: 'regular hexagon',
  8: 'regular octagon', 9: 'regular nonagon', 10: 'regular decagon', 12: 'regular dodecagon',
};
const P_SIDES = [5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 30, 36];
const article = (name) => (/^[aeiou]/.test(name) ? `an ${name}` : `a ${name}`);
const capFirst = (t) => t[0].toUpperCase() + t.slice(1);
const pluralName = (name) => `${name}s`;

const AT_A_POINT = (() => {
  const out = [];
  const known = Object.keys(KNOWN_POLYGONS).map(Number);
  known.forEach((a, i) => known.slice(i).forEach((b) => {
    const p = 360 - interiorAngleOf(a) - interiorAngleOf(b);
    const n = P_SIDES.find((m) => interiorAngleOf(m) === p);
    if (n && n !== a && n !== b) out.push([a, b, n]);
  }));
  return out;
})();

function polygonsAtPoint(difficulty) {
  const layout = _.sample(['point', 'side', 'side', 'point and gap']);
  const KN = Object.keys(KNOWN_POLYGONS).map(Number);
  const named = (a, b) => (a === b ? `Two ${pluralName(KNOWN_POLYGONS[a])}` : `${capFirst(article(KNOWN_POLYGONS[a]))}, ${article(KNOWN_POLYGONS[b])}`);
  let wedges, instruction, n, steps;
  if (layout === 'point') {
    const [a, b, pn] = _.sample(AT_A_POINT);
    n = pn;
    instruction = `${named(a, b)} and a regular polygon P meet at a point. How many sides does P have?`;
    wedges = _.shuffle([{ n: a }, { n: b }, { n, label: 'P', partial: true }]);
    steps = [`360^\\circ - ${interiorAngleOf(a)}^\\circ - ${interiorAngleOf(b)}^\\circ = ${interiorAngleOf(n)}^\\circ`];
  } else if (layout === 'side') {
    let a, g;
    do {
      a = _.sample(KN);
      n = _.sample(P_SIDES);
      g = 360 - interiorAngleOf(a) - interiorAngleOf(n);
    } while (n === a || g < 30 || g > 150 || g === 90);
    instruction = `${capFirst(article(KNOWN_POLYGONS[a]))} and part of a regular polygon P share a side. How many sides does P have?`;
    wedges = _.shuffle([{ n: a }, { gap: g, label: `${g}^\\circ` }, { n, label: 'P', partial: true }]);
    steps = [`360^\\circ - ${interiorAngleOf(a)}^\\circ - ${g}^\\circ = ${interiorAngleOf(n)}^\\circ`];
  } else {
    // Two polygons side by side, then a gap, then P: four wedges.
    let a, b, g;
    do {
      [a, b] = [_.sample(KN.filter((k) => k <= 6)), _.sample(KN.filter((k) => k <= 6))];
      n = _.sample(P_SIDES);
      g = 360 - interiorAngleOf(a) - interiorAngleOf(b) - interiorAngleOf(n);
    } while (n === a || n === b || g < 25 || g > 120 || g === 90 || g === 60);
    instruction = `${named(a, b)} and part of a regular polygon P meet at a point. How many sides does P have?`;
    const pair = _.shuffle([{ n: a }, { n: b }]);
    wedges = _.sample([true, false]) ? [...pair, { gap: g, label: `${g}^\\circ` }, { n, label: 'P', partial: true }]
      : [...pair, { n, label: 'P', partial: true }, { gap: g, label: `${g}^\\circ` }];
    steps = [`360^\\circ - ${interiorAngleOf(a)}^\\circ - ${interiorAngleOf(b)}^\\circ - ${g}^\\circ = ${interiorAngleOf(n)}^\\circ`];
  }
  const ext = 360 / n;
  return {
    instruction,
    questionMath: null,
    answer: `n = ${n}`,
    workingOut: [
      ...steps,
      `180^\\circ - ${interiorAngleOf(n)}^\\circ = ${ext}^\\circ`,
      `n = \\frac{360}{${ext}} = ${n}`,
    ].join(NL),
    visualization: { type: 'polygons-at-point', wedges, start: _.random(0, 359), mirror: _.sample([true, false]), unknown: 'P' },
    metadata: { topic: 'polygon-interior-angles', difficulty, tags: ['angles', 'polygon', 'interior', 'joined'] },
  };
}

export const POLYGONS_AT_A_POINT = AT_A_POINT;

// Irregular angle sets, drawn to their true angles: n - 1 interior angles
// from 95 to 160 and a missing one from 60 to 155, redrawn until the outline
// closes with no sliver of a side (evenEnough).
function irregularInterior(n, unknownIndex) {
  for (;;) {
    const known = Array.from({ length: n - 1 }, () => _.random(95, 160));
    const missing = 180 * (n - 2) - known.reduce((a, b) => a + b, 0);
    if (missing < 60 || missing > 155) continue;
    known.splice(unknownIndex, 0, missing);
    if (evenEnough(known)) return known;
  }
}

// A regular polygon given its angle: no figure, the angle in the question.
function sidesFromAngle(topic, difficulty, exterior) {
  const n = _.sample(NICE_EXTERIOR_N);
  const angle = exterior ? exteriorAngleOf(n) : interiorAngleOf(n);
  return {
    instruction: `Each ${exterior ? 'exterior' : 'interior'} angle of a regular polygon is given. How many sides does it have?`,
    questionMath: `\\text{${exterior ? 'exterior' : 'interior'} angle} = ${angle}^\\circ`,
    answer: `n = ${n}`,
    workingOut: exterior
      ? `n = \\frac{360}{${angle}} = ${n}`
      : [`\\text{exterior angle} = 180^\\circ - ${angle}^\\circ = ${360 / n}^\\circ`, `n = \\frac{360}{${360 / n}} = ${n}`].join(NL),
    visualization: null,
    metadata: { topic, difficulty, tags: ['angles', 'polygon', exterior ? 'exterior' : 'interior', 'sides'] },
  };
}

export const generatePolygonInteriorAngles = (options = {}) => {
  const { difficulty = 'core' } = options;
  const topic = 'polygon-interior-angles';

  if (difficulty === 'stretch') {
    // Half the time: regular polygons meeting at a point (polygonsAtPoint).
    // Otherwise an irregular polygon with all but one interior angle given,
    // the missing one by 180(n - 2): the general angle sum, not the
    // regular-polygon formula.
    if (Math.random() < 0.5) return polygonsAtPoint(difficulty);
    const n = _.random(5, 7);
    const unknownIndex = _.random(0, n - 1);
    const interior = irregularInterior(n, unknownIndex);
    const missing = interior[unknownIndex];
    const knownAngles = interior.filter((_v, i) => i !== unknownIndex);
    return {
      instruction: `This is an irregular ${n}-sided polygon. Find the missing angle x.`,
      // Every angle is labelled on the figure, so no list beside it.
      questionMath: null,
      answer: `x = ${missing}^\\circ`,
      workingOut:
        `\\text{sum of interior angles} = 180(${n} - 2) = ${180 * (n - 2)}^\\circ` + NL +
        `x = ${180 * (n - 2)} - (${knownAngles.join(' + ')}) = ${missing}^\\circ`,
      visualization: {
        type: 'polygon-irregular', n, interiorValues: interior, unknownIndex,
        angles: interior.map((v, i) => (i === unknownIndex ? 'x' : `${v}^\\circ`)),
      },
      metadata: { topic, difficulty, tags: ['angles', 'polygon', 'interior', 'irregular'] },
    };
  }

  if (difficulty === 'core') return sidesFromAngle(topic, difficulty, false);

  const n = _.sample(NICE_POLYGON_N);
  const angle = interiorAngleOf(n);
  return {
    instruction: 'Find the interior angle of this regular polygon',
    questionText: `${n} sides`,
    answer: `${angle}^\\circ`,
    workingOut: `\\frac{180(${n}-2)}{${n}} = \\frac{${180 * (n - 2)}}{${n}} = ${angle}^\\circ`,
    visualization: { type: 'polygon', n, angleLabel: 'x' },
    metadata: { topic, difficulty, tags: ['angles', 'polygon', 'interior'] },
  };
};

const NICE_EXTERIOR_N = [4, 5, 6, 8, 9, 10, 12, 15, 18, 20, 24, 36];
const exteriorAngleOf = (n) => 360 / n;

export const generatePolygonExteriorAngles = (options = {}) => {
  const { difficulty = 'core' } = options;

  if (difficulty === 'stretch') {
    // An irregular polygon drawn to its true angles, and every angle the
    // question uses is on the figure. Half the time each:
    //   exterior  every exterior angle is marked, x among them: they sum to 360
    //   interior  the interior angles are marked at every vertex but one, and x
    //             is the exterior angle there: 180(n - 2) gives the missing
    //             interior angle, then x = 180 - it
    // Angle sets whose closing side lengths come out uneven (a sliver of a
    // side, see evenEnough) are drawn again.
    const n = _.random(5, 7);
    const unknownIndex = _.random(0, n - 1);
    const fromExterior = _.sample([true, false]);
    // Draw angle sets until one closes into an even enough outline.
    const draw = () => {
      if (fromExterior) {
        // Given angles from 35: a narrower wedge pushes its fitted label a
        // long way out from the vertex, toward the next one.
        const known = Array.from({ length: n - 1 }, () => _.random(35, 75));
        const missing = 360 - known.reduce((a, b) => a + b, 0);
        if (missing < 30 || missing > 120) return null;
        known.splice(unknownIndex, 0, missing);
        return known.map((e) => 180 - e);
      }
      const known = Array.from({ length: n - 1 }, () => _.random(95, 160));
      const missing = 180 * (n - 2) - known.reduce((a, b) => a + b, 0);
      if (missing < 60 || missing > 155) return null;
      known.splice(unknownIndex, 0, missing);
      return known;
    };
    let interior = draw();
    while (!interior || !evenEnough(interior)) interior = draw();
    const exterior = interior.map((v) => 180 - v);
    const x = exterior[unknownIndex];

    if (fromExterior) {
      const others = exterior.filter((_v, i) => i !== unknownIndex);
      return {
        instruction: `Find the exterior angle x of this ${n}-sided polygon`,
        questionMath: null,
        answer: `x = ${x}^\\circ`,
        workingOut:
          `\\text{exterior angles of any polygon sum to } 360^\\circ` + NL +
          `x = 360 - (${others.join(' + ')}) = ${x}^\\circ`,
        visualization: {
          type: 'polygon-irregular', n, angles: Array(n).fill(''), interiorValues: interior,
          exteriorLabels: exterior.map((e, i) => (i === unknownIndex ? 'x' : `${e}^\\circ`)), unknownIndex,
        },
        metadata: { topic: 'polygon-exterior-angles', difficulty, tags: ['angles', 'polygon', 'exterior', 'irregular'] },
      };
    }

    const others = interior.filter((_v, i) => i !== unknownIndex);
    const sum = 180 * (n - 2);
    const inner = interior[unknownIndex];
    return {
      instruction: `Find the exterior angle x of this ${n}-sided polygon`,
      questionMath: null,
      answer: `x = ${x}^\\circ`,
      workingOut:
        `\\text{sum of interior angles} = 180(${n} - 2) = ${sum}^\\circ` + NL +
        `\\text{missing interior angle} = ${sum} - (${others.join(' + ')}) = ${inner}^\\circ` + NL +
        `x = 180 - ${inner} = ${x}^\\circ \\text{ (angles on a line)}`,
      visualization: {
        type: 'polygon-irregular', n, interiorValues: interior, unknownIndex,
        angles: interior.map((v, i) => (i === unknownIndex ? '' : `${v}^\\circ`)),
        exteriorLabels: interior.map((_v, i) => (i === unknownIndex ? 'x' : '')),
      },
      metadata: { topic: 'polygon-exterior-angles', difficulty, tags: ['angles', 'polygon', 'exterior', 'interior'] },
    };
  }

  if (difficulty === 'core') return sidesFromAngle('polygon-exterior-angles', difficulty, true);

  const n = _.sample(NICE_EXTERIOR_N);
  const angle = exteriorAngleOf(n);
  return {
    instruction: 'Find the exterior angle of this regular polygon',
    questionText: `${n} sides`,
    answer: `${angle}^\\circ`,
    workingOut: `360 \\div ${n} = ${angle}^\\circ`,
    visualization: { type: 'polygon', n, exterior: true, angleLabel: 'x' },
    metadata: { topic: 'polygon-exterior-angles', difficulty, tags: ['angles', 'polygon', 'exterior'] },
  };
};

/* ------------------------------------------------ angle sum of a quadrilateral */

const deg = (n) => `${n}^\\circ`;

// Four vertex radii for the irregular polygon figure, so it reads as a
// genuine quadrilateral rather than a square carrying mismatched labels.
// Kept between 0.75 and 1.25 so it stays convex — every angle a quadrilateral
// question of this kind produces is under 180, and a concave outline would
// contradict that.
const radiusFactors = () => [0, 1, 2, 3].map(() => _.round(_.random(0.75, 1.25, true), 2));

const shuffleWithUnknown = (labels, unknownAt) => {
  const idx = _.shuffle([0, 1, 2, 3]);
  const out = [];
  const mark = [];
  idx.forEach((from, to) => {
    out[to] = labels[from];
    if (unknownAt.includes(from)) mark.push(to);
  });
  return [out, mark];
};

export const generateQuadrilateralAngleSum = (options = {}) => {
  const { difficulty = 'core' } = options;

  if (difficulty === 'foundation') {
    // Three angles given, find the fourth.
    let a, b, c, d;
    do {
      a = _.random(30, 150);
      b = _.random(30, 150);
      c = _.random(30, 150);
      d = 360 - a - b - c;
    } while (d < 25 || d > 170);
    const [labels, mark] = shuffleWithUnknown([deg(a), deg(b), deg(c), 'x'], [3]);
    return {
      instruction: 'Find the size of angle x',
      answer: `x = ${d}^\\circ`,
      workingOut: `\\text{angles in a quadrilateral add to } 360^\\circ${NL}${a} + ${b} + ${c} = ${a + b + c}${NL}x = 360 - ${a + b + c} = ${d}`,
      visualization: { type: 'polygon-irregular', n: 4, angles: labels, unknownIndex: mark, radiusFactors: radiusFactors() },
      metadata: { topic: 'quadrilateral-angle-sum', difficulty },
    };
  }

  if (difficulty === 'core') {
    // Two angles given and the remaining two are equal, so the last step is a
    // division rather than a subtraction.
    let a, b, x;
    do {
      a = _.random(30, 150);
      b = _.random(30, 150);
      x = (360 - a - b) / 2;
    } while (!Number.isInteger(x) || x < 25 || x > 170);
    const [labels, mark] = shuffleWithUnknown([deg(a), deg(b), 'x', 'x'], [2, 3]);
    return {
      instruction: 'The two unmarked angles are equal. Find x',
      answer: `x = ${x}^\\circ`,
      workingOut: `\\text{angles in a quadrilateral add to } 360^\\circ${NL}2x = 360 - ${a} - ${b} = ${360 - a - b}${NL}x = ${x}`,
      visualization: { type: 'polygon-irregular', n: 4, angles: labels, unknownIndex: mark, radiusFactors: radiusFactors() },
      metadata: { topic: 'quadrilateral-angle-sum', difficulty },
    };
  }

  // Algebraic: three angles carry x, the fourth is numeric. Constructed from a
  // whole-number x so the equation always solves cleanly.
  let x, terms, numeric;
  do {
    x = _.random(15, 60);
    terms = [0, 1, 2].map(() => ({ c: _.random(1, 3), d: _.random(-30, 40) }));
    numeric = 360 - terms.reduce((s, t) => s + t.c * x + t.d, 0);
  } while (
    numeric < 25 || numeric > 170
    || terms.some((t) => t.c * x + t.d < 20 || t.c * x + t.d > 170)
  );
  const show = ({ c, d }) => {
    const head = c === 1 ? 'x' : `${c}x`;
    if (d === 0) return head;
    return `${head} ${d < 0 ? '-' : '+'} ${Math.abs(d)}`;
  };
  const sumC = terms.reduce((s, t) => s + t.c, 0);
  const sumD = terms.reduce((s, t) => s + t.d, 0) + numeric;
  const [labels, mark] = shuffleWithUnknown([...terms.map(show), deg(numeric)], [0, 1, 2]);
  return {
    instruction: 'Form an equation and solve it to find x',
    answer: `x = ${x}`,
    workingOut: `\\text{angles in a quadrilateral add to } 360^\\circ${NL}${sumC}x + ${sumD} = 360${NL}${sumC}x = ${360 - sumD}${NL}x = ${x}`,
    visualization: { type: 'polygon-irregular', n: 4, angles: labels, unknownIndex: mark, radiusFactors: radiusFactors() },
    metadata: { topic: 'quadrilateral-angle-sum', difficulty },
  };
};
