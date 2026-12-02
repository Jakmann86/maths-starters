// src/generators/geometry/metricUnitsGenerators.js
//
// Metric units — Haese 9A (length), 9C (area units), 11B (volume units),
// 11C (capacity) and 11D (mass), and syllabus E6.1:
//
//   convert-units        length, mass and capacity: one step, then two
//                        steps, then a problem needing a conversion first
//   convert-area         area units: one step, two steps, then a field,
//                        a sheet or a floor of tiles
//   convert-area-volume  volume units, then volume and capacity, then a
//                        tank's capacity or a box's volume from edges in
//                        other units
//
// Every amount is made as a whole number of the smallest unit in play and
// divided down, so no conversion is a floating-point accident.

import _ from 'lodash';

const NL = '\n';
const num = (v) => String(Number(v.toFixed(6)));
// v has at most dp decimal places.
const places = (v, dp) => Math.abs(v * 10 ** dp - Math.round(v * 10 ** dp)) < 1e-9;
const u = (unit) => `\\text{ ${unit}}`;
const amount = (v, unit) => `${num(v)}${u(unit)}`;
// "An 8 kg sack", "An 11.5 m plank": said eight, eleven, eighteen.
const an = (v) => (/^(8|11|18)(\.|$)/.test(num(v)) ? 'An' : 'A');

/* -------------------------------------------------------- convert-units */
//
//   foundation  one step: × or ÷ by 10, 100 or 1000
//   core        two steps, through the unit between: m to mm, km to cm,
//               tonnes to g
//   stretch     how many pieces, glasses or bags: convert, then divide

// [small, large, small units in one large]
const ONE_STEP = [
  ['mm', 'cm', 10], ['cm', 'm', 100], ['m', 'km', 1000],
  ['g', 'kg', 1000], ['kg', 'tonnes', 1000], ['ml', 'litres', 1000],
];
// [small, middle, large, small in one middle, middle in one large]
const TWO_STEP = [
  ['mm', 'cm', 'm', 10, 100],
  ['cm', 'm', 'km', 100, 1000],
  ['g', 'kg', 'tonnes', 1000, 1000],
];
const one = (unit) => ({ litres: 'litre', tonnes: 'tonne' }[unit] ?? unit);
const rule = (large, per, small) => `1${u(one(large))} = ${per}${u(small)}`;

export const generateConvertUnits = (options = {}) => {
  const { difficulty = 'core' } = options;
  const metadata = { topic: 'convert-units', difficulty };
  const instruction = 'Convert';
  const down = _.random(0, 1) === 1; // to the smaller unit

  for (;;) {
    if (difficulty === 'foundation') {
      const [small, large, per] = _.sample(ONE_STEP);
      const S = _.random(2, 999) * _.sample([1, 10, 10, 100]);
      const L = S / per;
      if (!places(L, 2) || L < 0.1 || L === 1 || S > 20000) continue;
      const [from, fu, to, tu] = down ? [L, large, S, small] : [S, small, L, large];
      return {
        instruction,
        questionMath: `${amount(from, fu)} \\to \\text{${tu}}`,
        answer: num(to), answerUnits: tu,
        workingOut: [rule(large, per, small), `${num(from)} ${down ? '\\times' : '\\div'} ${per} = ${num(to)}`].join(NL),
        metadata,
      };
    }

    if (difficulty === 'core') {
      const [small, mid, large, p1, p2] = _.sample(TWO_STEP);
      const S = _.random(2, 999) * 10 ** _.random(0, 3);
      const L = S / (p1 * p2);
      if (!places(L, 3) || L < 0.01 || L === 1 || S > 999999) continue;
      const rules = `${rule(large, p2, mid)}, \\ ${rule(mid, p1, small)}`;
      const calc = down
        ? `${num(L)} \\times ${p2} \\times ${p1} = ${num(S)}`
        : `${num(S)} \\div ${p1} \\div ${p2} = ${num(L)}`;
      return {
        instruction,
        questionMath: down ? `${amount(L, large)} \\to \\text{${small}}` : `${amount(S, small)} \\to \\text{${large}}`,
        answer: num(down ? S : L), answerUnits: down ? small : large,
        workingOut: [rules, calc].join(NL),
        metadata,
      };
    }

    // stretch: a whole number of pieces from a total in the larger unit.
    const kind = _.sample(['length', 'capacity', 'mass']);
    if (kind === 'length') {
      const piece = _.random(1, 20) * 5; // cm
      const count = _.random(4, 40);
      const cm = piece * count;
      const m = cm / 100;
      if (!places(m, 1) || m > 15) continue;
      return {
        instruction: 'Find how many',
        questionText: `${an(m)} ${num(m)} m plank of wood is cut into ${piece} cm pieces. How many pieces are there?`,
        answer: String(count), answerUnits: 'pieces',
        workingOut: [`${amount(m, 'm')} = ${amount(cm, 'cm')}`, `${cm} \\div ${piece} = ${count}`].join(NL),
        metadata,
      };
    }
    if (kind === 'capacity') {
      const glass = _.sample([100, 125, 150, 200, 250, 300, 330, 400, 500]); // ml
      const count = _.random(4, 40);
      const ml = glass * count;
      const l = ml / 1000;
      if (!places(l, 2) || l > 10 || l === 1) continue;
      return {
        instruction: 'Find how many',
        questionText: `A jug holds ${num(l)} litres of water. How many ${glass} ml glasses can it fill?`,
        answer: String(count), answerUnits: 'glasses',
        workingOut: [`${amount(l, 'litres')} = ${amount(ml, 'ml')}`, `${ml} \\div ${glass} = ${count}`].join(NL),
        metadata,
      };
    }
    const bag = _.random(2, 10) * 50; // g
    const count = _.random(4, 40);
    const g = bag * count;
    const kg = g / 1000;
    if (!places(kg, 1) || kg > 20 || kg === 1) continue;
    return {
      instruction: 'Find how many',
      questionText: `${an(kg)} ${num(kg)} kg sack of rice is packed into ${bag} g bags. How many bags are there?`,
      answer: String(count), answerUnits: 'bags',
      workingOut: [`${amount(kg, 'kg')} = ${amount(g, 'g')}`, `${g} \\div ${bag} = ${count}`].join(NL),
      metadata,
    };
  }
};

/* --------------------------------------------------------- convert-area */
//
// Area units, Haese 9C and syllabus E6.1 ("between different units of
// area, e.g. cm² ↔ m²"): the chain km², m², cm², mm², each step a length
// step squared. Hectares are left out, as the syllabus leaves them out.
//
//   foundation  one step along the chain, either way
//   core        two steps, through the unit between: mm² and m², cm² and
//               km²
//   stretch     a problem: a rectangle's area in a unit its sides are not
//               in (a field in m² with one side in km, a sheet in m² from
//               centimetres), or how many tiles of so many cm² cover so
//               many m²

// The chain, largest first, and how many of the next unit make one.
const AREA_CHAIN = [['km', 1000000], ['m', 10000], ['cm', 100], ['mm', null]];
const areaTex = (unit) => `\\text{${unit}}^2`;
const areaAmt = (v, unit) => `${num(v)}\\ ${areaTex(unit)}`;

export const generateConvertArea = (options = {}) => {
  const { difficulty = 'core' } = options;
  const metadata = { topic: 'convert-area', difficulty };
  const down = _.random(0, 1) === 1;

  for (;;) {
    if (difficulty !== 'stretch') {
      const span = difficulty === 'foundation' ? 1 : 2;
      const i = _.random(0, AREA_CHAIN.length - 1 - span);
      const large = AREA_CHAIN[i][0], small = AREA_CHAIN[i + span][0];
      const steps = AREA_CHAIN.slice(i, i + span).map((c) => c[1]);
      const per = steps.reduce((a, b) => a * b, 1);
      // Made as a whole number of the small unit, then divided down.
      const S = _.random(2, 999) * 10 ** _.random(0, 7);
      const L = S / per;
      if (!places(L, 4) || L < 0.0001 || L === 1 || S > 99000000 || L > 9999) continue;
      const rule = span === 1
        ? `1\\ ${areaTex(large)} = ${per}\\ ${areaTex(small)}`
        : `1\\ ${areaTex(large)} = ${steps[0]}\\ ${areaTex(AREA_CHAIN[i + 1][0])} = ${steps.join(' \\times ')} = ${per}\\ ${areaTex(small)}`;
      return {
        instruction: 'Convert',
        questionMath: down ? `${areaAmt(L, large)} \\to ${areaTex(small)}` : `${areaAmt(S, small)} \\to ${areaTex(large)}`,
        answer: num(down ? S : L), answerUnits: areaTex(down ? small : large),
        workingOut: [rule, down ? `${num(L)} \\times ${per} = ${num(S)}` : `${num(S)} \\div ${per} = ${num(L)}`].join(NL),
        metadata,
      };
    }

    const kind = _.random(0, 2);
    if (kind === 0) {
      // A field: one side in kilometres, one in metres; its area in m².
      const a = _.random(2, 30) * 100, b = _.random(3, 90) * 10; // m
      const km = a / 1000;
      if (!places(km, 2)) continue;
      const [l, w] = _.shuffle([`${num(km)} km`, `${b} m`]);
      return {
        instruction: 'Find the area of the field, in square metres',
        answer: String(a * b), answerUnits: areaTex('m'),
        workingOut: [`${amount(km, 'km')} = ${amount(a, 'm')}`, `A = ${a} \\times ${b} = ${a * b}`].join(NL),
        visualization: { type: 'rectangle', l, w },
        metadata,
      };
    }
    if (kind === 1) {
      // A sheet measured in centimetres; its area in square metres.
      const a = _.random(4, 40) * 10, b = _.random(4, 40) * 10; // cm
      const m2 = (a * b) / 10000;
      if (a === b || !places(m2, 3)) continue;
      return {
        instruction: 'Find the area of the rectangle, in square metres',
        answer: num(m2), answerUnits: areaTex('m'),
        workingOut: [
          `${amount(a, 'cm')} = ${amount(a / 100, 'm')}, \\ ${amount(b, 'cm')} = ${amount(b / 100, 'm')}`,
          `A = ${num(a / 100)} \\times ${num(b / 100)} = ${num(m2)}`,
        ].join(NL),
        visualization: { type: 'rectangle', l: `${a} cm`, w: `${b} cm` },
        metadata,
      };
    }
    // How many square tiles of so many cm² cover a floor of so many m².
    const side = _.sample([10, 20, 25, 40, 50]); // cm
    const tile = side * side;
    const floor = _.random(4, 60) / 2; // m², whole or a half
    const count = (floor * 10000) / tile;
    if (!Number.isInteger(count) || count > 2000) continue;
    return {
      instruction: 'Find how many',
      questionText: `Square tiles each have an area of ${tile} cm². How many tiles are needed to cover a floor of ${num(floor)} m²?`,
      answer: String(count), answerUnits: 'tiles',
      workingOut: [`${areaAmt(floor, 'm')} = ${num(floor)} \\times 10000 = ${areaAmt(floor * 10000, 'cm')}`, `${num(floor * 10000)} \\div ${tile} = ${count}`].join(NL),
      metadata,
    };
  }
};

/* -------------------------------------------------- convert-area-volume */
//
// Volume and capacity units, Haese 11B-11C (the skill id is older than the
// split: area units are convert-area now).
//
//   foundation  volume units: the length factor, cubed
//   core        volume and capacity: 1 litre = 1000 cm³, 1 m³ = 1000 litres
//   stretch     a tank's capacity in litres from edges in different units,
//               or a box's volume in m³ from edges in centimetres

const VOLUME = [['mm', 'cm', 10], ['cm', 'm', 100]];
const cu = (unit) => `\\text{${unit}}^3`;

export const generateConvertAreaVolume = (options = {}) => {
  const { difficulty = 'core' } = options;
  const metadata = { topic: 'convert-area-volume', difficulty };
  const down = _.random(0, 1) === 1;
  const pick = _.random(0, 1);

  for (;;) {
    if (difficulty === 'foundation') {
      const [small, large, f] = _.sample(VOLUME);
      const per = f ** 3;
      const S = _.random(2, 999) * 10 ** _.random(0, 5);
      const L = S / per;
      if (!places(L, 3) || L < 0.01 || L === 1 || S > 5000000) continue;
      return {
        instruction: 'Convert',
        questionMath: down ? `${num(L)}\\ ${cu(large)} \\to ${cu(small)}` : `${num(S)}\\ ${cu(small)} \\to ${cu(large)}`,
        answer: num(down ? S : L), answerUnits: cu(down ? small : large),
        workingOut: [
          `1\\ ${cu(large)} = ${f} \\times ${f} \\times ${f} = ${per}\\ ${cu(small)}`,
          down ? `${num(L)} \\times ${per} = ${num(S)}` : `${num(S)} \\div ${per} = ${num(L)}`,
        ].join(NL),
        metadata,
      };
    }

    if (difficulty === 'core') {
      // Volume and capacity: cm³ and litres, or m³ and litres.
      const metres = _.random(0, 1) === 1;
      const S = _.random(2, 999) * 10 ** _.random(0, 3); // cm³, or litres
      const L = S / 1000; // litres, or m³
      if (!places(L, 3) || L < 0.01 || L === 1 || S > 999999) continue;
      const [small, large] = metres ? ['\\text{litres}', cu('m')] : [cu('cm'), '\\text{litres}'];
      const ruleLine = metres ? `1\\ ${cu('m')} = 1000\\text{ litres}` : `1\\text{ litre} = 1000\\ ${cu('cm')}`;
      return {
        instruction: 'Convert',
        questionMath: down ? `${num(L)}\\ ${large} \\to ${small}` : `${num(S)}\\ ${small} \\to ${large}`,
        answer: num(down ? S : L), answerUnits: down ? small : large,
        workingOut: [ruleLine, down ? `${num(L)} \\times 1000 = ${num(S)}` : `${num(S)} \\div 1000 = ${num(L)}`].join(NL),
        metadata,
      };
    }

    // stretch
    if (pick === 0) {
      // A box measured in centimetres; its volume in cubic metres.
      const [a, b, c] = [_.random(3, 30) * 10, _.random(3, 30) * 10, _.random(3, 30) * 10];
      const m3 = (a * b * c) / 1e6;
      if (!places(m3, 3) || new Set([a, b, c]).size < 3) continue;
      const [ma, mb, mc] = [a, b, c].map((v) => v / 100);
      return {
        instruction: 'Find the volume of the box, in cubic metres',
        answer: num(m3), answerUnits: cu('m'),
        workingOut: [
          [a, b, c].map((v) => `${amount(v, 'cm')} = ${amount(v / 100, 'm')}`).join(', \\ '),
          `V = ${num(ma)} \\times ${num(mb)} \\times ${num(mc)} = ${num(m3)}`,
        ].join(NL),
        visualization: { type: 'cuboid', l: `${a} cm`, d: `${b} cm`, h: `${c} cm` },
        metadata,
      };
    }
    // A tank: two edges in centimetres, one in metres; its capacity in
    // litres.
    const inM = _.random(2, 30) * 10; // cm, given in metres
    const [p, q] = [_.random(2, 18) * 5, _.random(2, 18) * 5];
    const cm3 = inM * p * q;
    const litres = cm3 / 1000;
    if (!places(litres, 1)) continue;
    const m = inM / 100;
    const edges = _.shuffle([`${num(m)} m`, `${p} cm`, `${q} cm`]);
    return {
      instruction: 'Find how many litres the tank holds',
      answer: num(litres), answerUnits: 'litres',
      workingOut: [
        `${amount(m, 'm')} = ${amount(inM, 'cm')}`,
        `V = ${inM} \\times ${p} \\times ${q} = ${cm3}\\ ${cu('cm')}`,
        `${cm3} \\div 1000 = ${num(litres)}`,
      ].join(NL),
      visualization: { type: 'cuboid', l: edges[0], d: edges[1], h: edges[2] },
      metadata,
    };
  }
};
