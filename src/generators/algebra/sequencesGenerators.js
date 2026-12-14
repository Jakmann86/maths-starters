// src/generators/algebra/sequencesGenerators.js
// Geometric sequences — Haese Ch26C convention: a_n = a × r^(n-1)
//
// Bands after the difficulty band audit (December 2026):
//   find the nth term   F whole ratio 2 to 5     C a fractional ratio      S a negative ratio
//   use the nth term    F whole ratio 2 to 5     C a fractional ratio      S a negative ratio
//   is it a term?       F the rule given         C the terms given         S terms, negative ratio
//   branching pattern   F how many in gen N      C which gen has N         S the rule, then a term
// Every "is it a term?" band asks Yes and No equally, so the band never
// gives the answer away.

import _ from 'lodash';
import { gcd } from '../shared';

const NL = '\n';

// A ratio is held as p/q in lowest terms, q > 0; values are kept exact.
const ratio = (p, q = 1) => ({ p, q });
const ratioTex = ({ p, q }) => (q === 1 ? `${p}` : `${p < 0 ? '-' : ''}\\frac{${Math.abs(p)}}{${q}}`);
const baseTex = (r) => (r.q === 1 ? (r.p < 0 ? `(${r.p})` : `${r.p}`) : `\\left(${ratioTex(r)}\\right)`);
const fracTex = (n, d) => {
  const g = gcd(Math.abs(n), d) || 1;
  const [a, b] = [n / g, d / g];
  return b === 1 ? `${a}` : `${a < 0 ? '-' : ''}\\frac{${Math.abs(a)}}{${b}}`;
};
const bracket = (v) => (String(v).startsWith('-') ? `(${v})` : `${v}`);
// The value asked about sits after words, where a bare minus would be set as
// a binary one ("is − 12"); braces keep it a sign.

const formatRuleLatex = (a, r) => {
  // a === 1 reads oddly as "1 × 2^(n-1)", so it prints as a_n = 2^{n-1}.
  const coeff = a === 1 ? '' : `${a} \\times `;
  return `a_n = ${coeff}${baseTex(r)}^{n-1}`;
};

// The nth term as an exact fraction [numerator, denominator].
const termFrac = (a, r, n) => [a * r.p ** (n - 1), r.q ** (n - 1)];
const termTex = (a, r, n) => fracTex(...termFrac(a, r, n));
const nthTerm = (a, r, n) => { const [x, y] = termFrac(a, r, n); return x / y; };

// Fractional ratios for Core. The first term is a multiple of q^(k-1), so
// the first k terms are whole, and every term stays within 500 so the list
// is legible.
const FRACTION_RATIOS = [[1, 2], [1, 3], [1, 4], [3, 2], [2, 3]];
const fractionalStarts = (k) => {
  const pairs = [];
  FRACTION_RATIOS.forEach(([p, q]) => {
    const r = ratio(p, q);
    for (let m = 1; ; m += 1) {
      const a = m * q ** (k - 1);
      if (_.range(1, k + 1).some((n) => Math.abs(nthTerm(a, r, n)) > 500)) break;
      pairs.push([a, r], [-a, r]);
    }
  });
  return pairs;
};
const FRACTIONAL = { 4: fractionalStarts(4), 5: fractionalStarts(5) };

// The first term and ratio for a band of the two rule skills.
const ruleFor = (difficulty, wholeTerms) => {
  if (difficulty === 'foundation') return [_.random(1, wholeTerms === 4 ? 12 : 9), ratio(_.random(2, wholeTerms === 4 ? 5 : 4))];
  if (difficulty === 'stretch') return [_.sample([-1, 1]) * _.random(2, 9), ratio(-_.random(2, wholeTerms === 4 ? 5 : 4))];
  return _.sample(FRACTIONAL[wholeTerms]);
};

// generateSequenceFindNthTermGeometric --------------------------------------
// Given the first 4 terms, find a and r, state a_n = a × r^(n-1).
// Foundation a whole ratio 2 to 5 and a first term 1 to 12 (48 questions);
// Core a fractional ratio, so the terms shrink or grow by halves, thirds and
// quarters; Stretch a negative ratio, so the signs alternate (64).
export const generateSequenceFindNthTermGeometric = (options = {}) => {
  const { difficulty = 'core' } = options;
  const [a, r] = ruleFor(difficulty, 4);
  const terms = [1, 2, 3, 4].map((k) => nthTerm(a, r, k));

  return {
    instruction: 'Find a formula for the nth term of the sequence',
    questionMath: `${terms.join(', ')}, ...`,
    answer: formatRuleLatex(a, r),
    workingOut:
      `\\text{ratio } r = ${terms[1]} \\div ${bracket(terms[0])} = ${ratioTex(r)}` + NL +
      `\\text{first term } a = ${a}` + NL +
      formatRuleLatex(a, r),
    metadata: { topic: 'sequences-geometric-nth-term', difficulty },
  };
};

// generateSequenceUseNthTermGeometric ----------------------------------------
// Given a_n = a × r^(n-1), find the first 5 terms and one further term.
// Values grow fast, that's the point, but a wall of digits stops being
// legible on a board, so the further term stays at 6 to 8 and within
// 50,000. At Core the first five terms are whole and the further term may
// be a fraction.
export const generateSequenceUseNthTermGeometric = (options = {}) => {
  const { difficulty = 'core' } = options;
  let a, r, targetN;
  do {
    [a, r] = ruleFor(difficulty, 5);
    targetN = { foundation: _.random(6, 7), core: _.random(6, 7), stretch: _.random(6, 8) }[difficulty] ?? 6;
  } while (Math.abs(nthTerm(a, r, targetN)) > 50000);

  const firstFive = [1, 2, 3, 4, 5].map((k) => nthTerm(a, r, k));
  const targetValue = termTex(a, r, targetN);

  return {
    instruction: 'Find these terms',
    questionMath: `${formatRuleLatex(a, r)}${NL}a_1 \\text{ to } a_5 \\text{ and } a_{${targetN}}`,
    answer: `${firstFive.join(', ')}` + NL + `a_{${targetN}} = ${targetValue}`,
    workingOut:
      firstFive.map((t, i) => `a_{${i + 1}} = ${t}`).join(NL) + NL +
      `a_{${targetN}} = ${a} \\times ${baseTex(r)}^{${targetN - 1}} = ${targetValue}`,
    metadata: { topic: 'sequences-geometric-use-nth-term', difficulty },
  };
};

// generateSequenceIsInSequenceGeometric --------------------------------------
// Is a target value a term? Checked by repeated multiplication (matches how
// you teach it), not logs. "Yes" and "no" are both constructed, half each in
// every band: "yes" plants the target as a real term; "no" places it
// strictly between two consecutive terms, retried until it matches none of
// the terms being checked (with a negative ratio the gap straddles zero and
// can be wide enough to hold an earlier term).
//   Foundation  the rule given, ratio 2 or 3
//   Core        the first four terms given, ratio 2 to 4: find r first
//   Stretch     the first four terms given, ratio -2 or -3
// Where the terms are given, the target lies beyond them, so it is never
// settled just by looking at the list.
const MAX_CHECK_TERMS = 8;

export const generateSequenceIsInSequenceGeometric = (options = {}) => {
  const { difficulty = 'core' } = options;
  const r = ratio({ foundation: _.sample([2, 3]), core: _.random(2, 4), stretch: _.sample([-2, -3]) }[difficulty] ?? 2);
  const a = _.random(2, 9);
  const fromTerms = difficulty !== 'foundation';

  const terms = [];
  for (let k = 1; k <= MAX_CHECK_TERMS; k++) terms.push(nthTerm(a, r, k));

  let target, matchedN, stopAt, between;
  if (Math.random() < 0.5) {
    matchedN = fromTerms ? _.random(5, 7) : _.random(3, 6);
    target = terms[matchedN - 1];
    stopAt = matchedN;
  } else {
    // Between two terms of the same sign: the next term, or with a negative
    // ratio the one after, since the terms in between change sign.
    const step = r.p < 0 ? 2 : 1;
    let n;
    do {
      n = fromTerms ? _.random(4, 6) : _.random(2, 5);
      const [lower, upper] = [terms[n - 1], terms[n - 1 + step]];
      const gap = Math.abs(upper - lower);
      const offset = Math.max(1, Math.round(gap * (0.2 + Math.random() * 0.4)));
      target = lower + (upper > lower ? offset : -offset);
    } while (terms.includes(target));
    matchedN = null;
    stopAt = n + step; // just enough to bracket it
    between = [n, stopAt];
  }

  const shown = terms.slice(0, 4);
  const workingLines = fromTerms ? [`r = ${shown[1]} \\div ${bracket(shown[0])} = ${r.p}`] : [];
  for (let k = 1; k <= stopAt; k++) workingLines.push(`a_{${k}} = ${terms[k - 1]}`);

  return {
    instruction: 'Is this a term of the sequence?',
    questionMath: `${fromTerms ? `${shown.join(', ')}, ...` : formatRuleLatex(a, r)}${NL}\\text{is } {${target}} \\text{ a term?}`,
    answer: matchedN ? `\\text{Yes} - a_{${matchedN}} = ${target}` : `\\text{No}`,
    workingOut: workingLines.join(NL) + NL +
      (matchedN
        ? `\\text{keep multiplying by } ${r.p} \\text{ until we reach } ${target}`
        : `\\text{${target} lies strictly between } a_{${between[0]}} \\text{ and } a_{${between[1]}}${r.p < 0 ? ' \\text{, the terms of its sign either side}' : ''} \\text{, so it's never reached}`),
    visualization: null,
    metadata: { topic: 'sequences-geometric-is-term', difficulty },
  };
};

// generateSequencePatternGeometric -------------------------------------------
// "Continue the pattern" for geometric growth — shown as branching, not
// dots. Literal counts explode too fast to draw honestly, so each node at
// generation k grows r children at generation k+1, and only 3 generations
// are shown. Four trees keep the third generation countable (at most 12
// nodes): one root doubling or tripling, two or three roots doubling.
// Figure.jsx's 'branching-pattern' case lays the tree out from the counts.
//
// A real ceiling (convention 8): four trees, and the generation asked runs
// 4 to 6 at Foundation, 4 to 7 at Core and 6 to 9 at Stretch, so 12, 16 and
// 16 questions. Generations past those stop being numbers a class can find
// by doubling in their heads.
const BRANCH_TREES = [[1, 2], [1, 3], [2, 2], [3, 2]];
const ASK_GENERATION = { foundation: [4, 6], core: [4, 7], stretch: [6, 9] };

export const generateSequencePatternGeometric = (options = {}) => {
  const { difficulty = 'core' } = options;
  const [a, rr] = _.sample(BRANCH_TREES);
  const r = ratio(rr);
  const generationCounts = [1, 2, 3].map((k) => nthTerm(a, r, k));
  const askN = _.random(...(ASK_GENERATION[difficulty] ?? ASK_GENERATION.core));

  let instruction, answer;
  if (difficulty === 'foundation') {
    instruction = `How many nodes are in generation ${askN}?`;
    answer = `${nthTerm(a, r, askN)}`;
  } else if (difficulty === 'core') {
    instruction = `Which generation has ${nthTerm(a, r, askN)} nodes?`;
    answer = `\\text{Generation } ${askN}`;
  } else {
    instruction = `Write the general rule for the nth term, then find term number ${askN}`;
    answer = `${formatRuleLatex(a, r)}` + NL + `a_{${askN}} = ${nthTerm(a, r, askN)}`;
  }

  return {
    instruction: 'Study the pattern',
    questionText: instruction,
    answer,
    workingOut: `\\text{generations shown: } ${generationCounts.join(', ')}` + NL +
      `\\text{each node branches into } ${rr} \\text{ more}`,
    visualization: { type: 'branching-pattern', ratio: rr, generations: 3, counts: generationCounts },
    metadata: { topic: 'sequences-geometric-pattern', difficulty },
  };
};

// ===========================================================================
// Arithmetic sequences — Haese Ch26B convention: a_n = dn + c
// ===========================================================================

const formatArithmeticRule = (d, c) => {
  const dPart = d === 1 ? 'n' : d === -1 ? '-n' : `${d}n`;
  if (c === 0) return `a_n = ${dPart}`;
  const cPart = c > 0 ? `+ ${c}` : `- ${Math.abs(c)}`;
  return `a_n = ${dPart} ${cPart}`;
};

const randomFirstTerm = (allowNegative) => {
  const v = allowNegative ? _.random(-12, 12) : _.random(1, 12);
  return v === 0 ? 1 : v; // 0 is a valid term but reads like a mistake on a board
};

// generateSequenceFindNthTermArithmetic --------------------------------------
// Sequence -> a_n = dn + c. Each band is a shape the band below never shows
// (the difficulty band audit, December 2026, option G):
//   Foundation  increasing, whole numbers: the first four terms, or a_1 and
//               d stated directly (the slides' Type 1 vs Type 4)
//   Core        decreasing: the first four terms with d from -2 to -9, so
//               the rule reads "-3n + 20" and the terms may cross zero
//   Stretch     a step of a half: d is ±0.5 to ±4.5 and the terms go up or
//               down in halves, so the rule has a decimal coefficient
const decimal = (halves) => {
  const v = halves / 2;
  return Number.isInteger(v) ? `${v}` : v.toFixed(1);
};
const formatHalfRule = (dh, ch) => {
  const dPart = `${decimal(dh)}n`;
  if (ch === 0) return `a_n = ${dPart}`;
  return `a_n = ${dPart} ${ch > 0 ? '+' : '-'} ${decimal(Math.abs(ch))}`;
};

export const generateSequenceFindNthTermArithmetic = (options = {}) => {
  const { difficulty = 'core' } = options;
  const meta = { topic: 'sequences-arithmetic-nth-term', difficulty };

  if (difficulty === 'stretch') {
    // Everything in halves: d = dh/2 with dh odd, a_1 a whole or a half.
    let dh, firstH;
    do {
      dh = _.sample([-9, -7, -5, -3, -1, 1, 3, 5, 7, 9]);
      firstH = _.random(-12, 24);
    } while (firstH - dh === 0);
    const ch = firstH - dh;
    const terms = [1, 2, 3, 4].map((n) => decimal(dh * n + ch));
    const rule = formatHalfRule(dh, ch);
    return {
      instruction: 'Find a formula for the nth term of the sequence',
      questionMath: `${terms.join(', ')}, ...`,
      answer: rule,
      workingOut:
        `\\text{common difference } d = ${terms[1]} - ${bracket(terms[0])} = ${decimal(dh)}` + NL +
        `\\text{first term } a_1 = ${terms[0]}` + NL +
        rule,
      metadata: meta,
    };
  }

  const d = difficulty === 'core' ? -_.random(2, 9) : _.random(2, 9);
  const firstTerm = difficulty === 'core' ? _.random(4, 30) : _.random(1, 12);
  const c = firstTerm - d; // a_1 = d(1) + c  =>  c = a_1 - d
  const terms = [1, 2, 3, 4].map((n) => d * n + c);
  const givenAsTerms = difficulty === 'core' || Math.random() < 0.5;

  return {
    instruction: givenAsTerms
      ? 'Find a formula for the nth term of the sequence'
      : 'Find a formula for the nth term, given the first term and the common difference',
    questionMath: givenAsTerms
      ? `${terms.join(', ')}, ...`
      : `a_1 = ${firstTerm}, d = ${d}`,
    answer: formatArithmeticRule(d, c),
    workingOut:
      (givenAsTerms
        ? `\\text{common difference } d = ${terms[1]} - ${bracket(terms[0])} = ${d}`
        : `\\text{common difference } d = ${d}`) + NL +
      `\\text{first term } a_1 = ${firstTerm}` + NL +
      formatArithmeticRule(d, c),
    metadata: meta,
  };
};

// generateSequenceUseNthTermArithmetic ----------------------------------------
// Using a_n = dn + c (skill-ladder review): Foundation lists the first five
// terms; Core finds one far term, d sometimes negative; Stretch works
// backwards, either the n of a given value or the rule from two terms that
// are not next to each other.
const signed = (c) => `${c >= 0 ? '+' : '-'} ${Math.abs(c)}`;

export const generateSequenceUseNthTermArithmetic = (options = {}) => {
  const { difficulty = 'core' } = options;
  const meta = { topic: 'sequences-arithmetic-use-nth-term', difficulty };

  if (difficulty === 'foundation') {
    const d = _.random(2, 9);
    const c = _.random(-6, 10);
    const five = [1, 2, 3, 4, 5].map((n) => d * n + c);
    return {
      instruction: 'Find the first five terms',
      questionMath: formatArithmeticRule(d, c),
      answer: five.join(', '),
      workingOut: five.map((t, i) => `a_{${i + 1}} = ${d}(${i + 1}) ${signed(c)} = ${t}`).join(NL),
      visualization: null,
      metadata: meta,
    };
  }

  const d = _.sample([-9, -7, -5, -4, -3, -2, 2, 3, 4, 5, 6, 7, 8, 9]);
  const c = _.random(-15, 15);

  if (difficulty === 'core') {
    const n = _.random(21, 100);
    const v = d * n + c;
    return {
      instruction: 'Find this term',
      questionMath: `${formatArithmeticRule(d, c)}${NL}a_{${n}}`,
      answer: `a_{${n}} = ${v}`,
      workingOut: `a_{${n}} = ${d}(${n}) ${signed(c)} = ${v}`,
      visualization: null,
      metadata: meta,
    };
  }

  if (Math.random() < 0.5) {
    // Which term has this value?
    const n = _.random(12, 60);
    const v = d * n + c;
    return {
      instruction: 'Find which term has this value',
      questionMath: `${formatArithmeticRule(d, c)}${NL}a_n = ${v}`,
      answer: `n = ${n}`,
      workingOut: [`${d}n ${signed(c)} = ${v}`, `${d}n = ${v - c}`, `n = ${n}`].join(NL),
      visualization: null,
      metadata: meta,
    };
  }
  // The rule from two terms some way apart: their gap is a multiple of d.
  const p = _.random(2, 6);
  const q = p + _.random(3, 8);
  const [vp, vq] = [d * p + c, d * q + c];
  if (c === 0) return generateSequenceUseNthTermArithmetic(options);
  return {
    instruction: 'Find a formula for the nth term',
    questionMath: `a_{${p}} = ${vp}, \\; a_{${q}} = ${vq}`,
    answer: formatArithmeticRule(d, c),
    workingOut: [
      `${q - p}d = ${vq} - ${vp < 0 ? `(${vp})` : vp} = ${vq - vp}`,
      `d = ${d}`,
      `c = ${vp} - ${d < 0 ? `(${d * p})` : d * p} = ${c}`,
      formatArithmeticRule(d, c),
    ].join(NL),
    visualization: null,
    metadata: meta,
  };
};

// Is a target value a term of a_n = dn + c? "Yes" and "no" are both
// constructed, half each in every band, so the band never gives the answer
// away: "yes" plants the target as a real term; "no" offsets from a real
// term by less than |d|, so n is not a whole number. The step is constant,
// so an offset strictly inside (0, |d|) rules out every term, not just the
// two neighbours. The offset avoids the exact half where it can, so n is
// not always a tidy ".5" (when |d| = 2, 1 is the only offset there is).
//   Foundation  the rule given, increasing
//   Core        the first four terms given, increasing: find the rule first
//   Stretch     the first four terms given, decreasing
export const generateSequenceIsInSequenceArithmetic = (options = {}) => {
  const { difficulty = 'core' } = options;
  const fromTerms = difficulty !== 'foundation';

  let d, c;
  do {
    d = difficulty === 'stretch' ? -_.random(2, 9) : _.random(2, 9);
    c = difficulty === 'stretch' ? _.random(10, 40) : _.random(-10, 10);
  } while (d + c === 0); // a first term of 0 reads like a mistake on a board

  let target, matchedN;
  const n = _.random(8, 20);
  if (Math.random() < 0.5) {
    matchedN = n;
    target = d * n + c;
  } else {
    let offset = _.random(1, Math.abs(d) - 1);
    if (Math.abs(d) > 2 && 2 * offset === Math.abs(d)) offset += _.sample([-1, 1]);
    target = d * n + c + (d > 0 ? offset : -offset);
    matchedN = null;
  }
  const nValue = (target - c) / d;
  const nText = Number.isInteger(nValue) ? `${nValue}` : `${Number(nValue.toFixed(2))}`;
  const terms = [1, 2, 3, 4].map((k) => d * k + c);
  const rule = formatArithmeticRule(d, c);

  return {
    instruction: 'Is this a term of the sequence?',
    questionMath: `${fromTerms ? `${terms.join(', ')}, ...` : rule}${NL}\\text{is } {${target}} \\text{ a term?}`,
    answer: matchedN ? `\\text{Yes} - a_{${matchedN}} = ${target}` : '\\text{No}',
    workingOut: [
      ...(fromTerms ? [`d = ${terms[1]} - ${bracket(terms[0])} = ${d}`, rule] : []),
      `${target} = ${d}n ${c >= 0 ? '+' : '-'} ${Math.abs(c)}`,
      `n = ${nText}`,
      matchedN ? '\\text{whole number, so yes}' : '\\text{not a whole number, so no}',
    ].join(NL),
    visualization: null,
    metadata: { topic: 'sequences-arithmetic-is-term', difficulty },
  };
};

// generateSequencePatternArithmetic -------------------------------------------
// "Continue the pattern" for arithmetic growth (Haese 26B). Figure.jsx's
// 'growing-pattern' draws terms 1 to 3 side by side, as a pattern whose
// structure shows the step rather than a long row to count:
//
//   matchsticks  a chain of shapes sharing a side: triangles (step 2),
//                squares (3), houses (4) or hexagons (5), one stick to start
//   arms         a centre dot with two, three or four arms that each grow by
//                one: an L, a T or a cross (step 2, 3 or 4), one dot to start
//   columns      a block that grows by one column of `rows` marks, beside a
//                post of 0 to 5 that does not change (any step, 2 to 9)
//
// Foundation steps run 2 to 5, Core and Stretch 4 to 9, so the bigger steps
// are all columns. Each band asks something different of the same picture.
// Foundation is a whole pool of about 165 questions (a step of 2 to 5, three
// motifs, terms 4 to 6); Core sees about 600 and Stretch about 825.
const motifFor = (step) => _.sample([
  ...(step <= 5 ? ['matchsticks'] : []),
  ...(step <= 4 ? ['arms'] : []),
  'columns', 'columns',
]);

export const generateSequencePatternArithmetic = (options = {}) => {
  const { difficulty = 'core' } = options;

  const step = difficulty === 'foundation' ? _.random(2, 5) : _.random(4, 9);
  const motif = motifFor(step);
  let fig, c, unit;
  if (motif === 'matchsticks') {
    fig = { motif, sides: step + 1 };
    c = 1;
    unit = 'matchsticks';
  } else if (motif === 'arms') {
    fig = { motif, arms: step };
    c = 1;
    unit = 'dots';
  } else {
    const mark = _.sample(['dot', 'tile']);
    c = _.random(0, 5);
    fig = { motif, rows: step, post: c, mark };
    unit = mark === 'tile' ? 'tiles' : 'dots';
  }
  const countAt = (n) => step * n + c;
  const shownCounts = [1, 2, 3].map(countAt);

  let instruction, answer;
  if (difficulty === 'foundation') {
    const askN = _.random(4, 6);
    instruction = `How many ${unit} are in term ${askN}?`;
    answer = `${countAt(askN)}`;
  } else if (difficulty === 'core') {
    const askN = _.random(8, 15);
    instruction = `Which term number uses ${countAt(askN)} ${unit}?`;
    answer = `\\text{Term } ${askN}`;
  } else {
    const askN = _.random(15, 25);
    instruction = `Write a rule for the nth term, then find term number ${askN}`;
    answer = `${formatArithmeticRule(step, c)}` + NL + `a_{${askN}} = ${countAt(askN)}`;
  }

  return {
    instruction: 'Study the pattern',
    questionText: instruction,
    answer,
    workingOut: `\\text{terms shown: } ${shownCounts.join(', ')}` + NL + `\\text{each term adds } ${step}`,
    visualization: { type: 'growing-pattern', ...fig },
    metadata: { topic: 'sequences-arithmetic-pattern', difficulty },
  };
};

// ===========================================================================
// Quadratic sequences — Haese Ch26D convention: a_n = a·n² + c (no linear
// term — the "compare to n²" method, not the full difference method)
// ===========================================================================

const formatQuadraticRule = (a, b, c) => {
  const aPart = a === 1 ? 'n^2' : `${a}n^2`;
  const bPart = b === 0 ? '' : b === 1 ? ' + n' : b === -1 ? ' - n'
    : b > 0 ? ` + ${b}n` : ` - ${Math.abs(b)}n`;
  const cPart = c === 0 ? '' : c > 0 ? ` + ${c}` : ` - ${Math.abs(c)}`;
  return `a_n = ${aPart}${bPart}${cPart}`;
};

const nthTermQuadratic = (a, b, c, n) => a * n * n + b * n + c;

const randomLinearCoeff = () => _.sample([-3, -2, -1, 1, 2, 3]); // stretch only, never 0

// generateSequenceFindNthTermQuadratic ----------------------------------------
// Foundation fixes a = 1 and shows the n² reference row so it's a direct
// comparison; Core drops the scaffold and varies a; Stretch adds a genuine
// bn term on top, found by subtracting an² from each term to leave an
// arithmetic sequence (their existing skill), rather than the full
// difference method.
export const generateSequenceFindNthTermQuadratic = (options = {}) => {
  const { difficulty = 'core' } = options;

  const a = difficulty === 'foundation' ? 1 : difficulty === 'core' ? _.sample([1, 2, 3]) : _.sample([2, 3, 4, 5]);
  const b = difficulty === 'stretch' ? randomLinearCoeff() : 0;
  const c = difficulty === 'foundation' ? _.random(1, 10) : difficulty === 'core' ? _.random(-10, 10) : _.random(-20, 20);
  const terms = [1, 2, 3, 4, 5].map((n) => nthTermQuadratic(a, b, c, n));
  const showReference = difficulty === 'foundation';

  const workingOut = b === 0
    ? (showReference
        ? `\\text{each term is } ${a === 1 ? '' : `${a} \\times `}n^2 ${c >= 0 ? '+' : '-'} ${Math.abs(c)}`
        : `\\text{2nd difference} = ${2 * a}, \\text{ so } a = ${a}`) + NL +
      `\\text{check } n=1: ${a}(1) ${c >= 0 ? '+' : '-'} ${Math.abs(c)} = ${terms[0]}` + NL +
      formatQuadraticRule(a, b, c)
    : (() => {
        const residuals = [1, 2, 3, 4, 5].map((n) => terms[n - 1] - a * n * n);
        return `\\text{2nd difference} = ${2 * a}, \\text{ so } a = ${a}` + NL +
          `\\text{subtract } ${a}n^2 \\text{ from each term: } ${residuals.join(',\\ ')}` + NL +
          `\\text{that's arithmetic: } b = ${residuals[1]} - ${residuals[0]} = ${b}, \\quad c = ${residuals[0]} - ${b} = ${c}` + NL +
          formatQuadraticRule(a, b, c);
      })();

  return {
    instruction: showReference
      ? 'Compare to the square numbers, then find a formula for the nth term'
      : 'Find a formula for the nth term of the sequence',
    questionMath: `${terms.join(',\\ ')},\\ \\ldots`
      + (showReference ? `${NL}n^2\\!: 1,\\ 4,\\ 9,\\ 16,\\ 25,\\ \\ldots` : ''),
    answer: formatQuadraticRule(a, b, c),
    workingOut,
    visualization: null,
    metadata: { topic: 'sequences-quadratic-nth-term', difficulty },
  };
};

// generateSequenceUseNthTermQuadratic ------------------------------------------
// Given a_n = a·n² + c, find the first 5 terms and one further term.
// Target ranges step cleanly across bands - 6-9 / 10-15 / 16-20.
export const generateSequenceUseNthTermQuadratic = (options = {}) => {
  const { difficulty = 'core' } = options;

  const a = difficulty === 'foundation' ? 1
    : difficulty === 'core' ? _.sample([1, 2, 3])
    : _.sample([2, 3, 4, 5]);
  const b = difficulty === 'stretch' ? randomLinearCoeff() : 0;
  const c = difficulty === 'foundation' ? _.random(1, 10)
    : difficulty === 'core' ? _.random(-10, 10)
    : _.random(-20, 20);
  const targetN = { foundation: _.random(6, 9), core: _.random(10, 15), stretch: _.random(16, 20) }[difficulty] || _.random(10, 15);

  const firstFive = [1, 2, 3, 4, 5].map((n) => nthTermQuadratic(a, b, c, n));
  const targetValue = nthTermQuadratic(a, b, c, targetN);

  return {
    instruction: 'Find these terms',
    questionMath: `${formatQuadraticRule(a, b, c)}${NL}a_1 \\text{ to } a_5 \\text{ and } a_{${targetN}}`,
    answer: `${firstFive.join(', ')}` + NL + `a_{${targetN}} = ${targetValue}`,
    workingOut:
      firstFive.map((t, i) => `a_{${i + 1}} = ${t}`).join(NL) + NL +
      `a_{${targetN}} = ${a}(${targetN})^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}(${targetN}) ${c >= 0 ? '+' : '-'} ${Math.abs(c)} = ${targetValue}`,
    metadata: { topic: 'sequences-quadratic-use-nth-term', difficulty },
  };
};

// generateSequenceIsInSequenceQuadratic -----------------------------------------
// Is a target value a term of a_n = a·n² + c? Same deliberate yes/no
// construction as the arithmetic version, and the same reasoning for why
// "no" only needs to dodge its two immediate neighbours: a·n² + c (a > 0)
// is strictly increasing in n, so unlike the geometric version's
// sign-alternating sequence, no other term can ever fall inside the gap
// between two consecutive ones. The gap between quadratic terms also grows
// with n, so a proportional offset (25-65% of the gap) comfortably avoids
// landing on either neighbour by accident.
export const generateSequenceIsInSequenceQuadratic = (options = {}) => {
  const { difficulty = 'core' } = options;

  const a = difficulty === 'foundation' ? 1
    : difficulty === 'core' ? _.sample([1, 2, 3])
    : _.sample([2, 3, 4, 5]);
  // wantYes is always false at stretch (below), so a nonzero b — stretch
  // only — never reaches the "yes" branch's b=0-only algebra.
  const b = difficulty === 'stretch' ? randomLinearCoeff() : 0;
  const c = _.random(-10, 10);

  const wantYes = difficulty === 'foundation' ? true
    : difficulty === 'stretch' ? false
    : Math.random() < 0.5;

  let target, isIn, matchedN, workingLines;

  if (wantYes) {
    matchedN = _.random(4, 10);
    target = nthTermQuadratic(a, b, c, matchedN);
    isIn = true;
    workingLines = [
      `n^2 = (${target} ${c >= 0 ? '-' : '+'} ${Math.abs(c)}) \\div ${a} = ${matchedN * matchedN}`,
      `n = \\sqrt{${matchedN * matchedN}} = ${matchedN}`,
      '\\text{whole number, so yes}',
    ];
  } else {
    const n = _.random(4, 9);
    const lower = nthTermQuadratic(a, b, c, n);
    const upper = nthTermQuadratic(a, b, c, n + 1);
    const gap = upper - lower;
    const offset = Math.max(1, Math.round(gap * (0.25 + Math.random() * 0.4)));
    target = lower + offset;
    isIn = false;

    if (b === 0) {
      const nSquared = (target - c) / a;
      workingLines = [
        `n^2 = (${target} ${c >= 0 ? '-' : '+'} ${Math.abs(c)}) \\div ${a} = ${nSquared.toFixed(2)}`,
        `n = \\sqrt{${nSquared.toFixed(2)}} ≈ ${Math.sqrt(nSquared).toFixed(2)}`,
        '\\text{not a whole number, so no}',
      ];
    } else {
      // b ≠ 0 only happens here (Stretch, "no" only) — the compare-to-n²
      // shortcut above needs b = 0, so this case solves via the quadratic
      // formula instead.
      const D = b * b - 4 * a * (c - target);
      const nValue = (-b + Math.sqrt(D)) / (2 * a);
      workingLines = [
        `${a}n^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}n ${c >= 0 ? '+' : '-'} ${Math.abs(c)} = ${target}`,
        `n ≈ ${nValue.toFixed(2)} \\text{ using the quadratic formula}`,
        '\\text{not a whole number, so no}',
      ];
    }
  }

  return {
    instruction: 'Is this a term of the sequence?',
    questionMath: `${formatQuadraticRule(a, b, c)},\\quad \\text{is } ${target} \\text{ a term?}`,
    answer: isIn ? `\\text{Yes} - a_{${matchedN}} = ${target}` : '\\text{No}',
    workingOut: workingLines.join(NL),
    visualization: null,
    metadata: { topic: 'sequences-quadratic-is-term', difficulty },
  };
};

// generateSequencePatternQuadratic -----------------------------------------------
// "Continue the pattern" for quadratic growth: term n is one solid block of
// dots, n wide and n + k tall, so a_n = n^2 + kn (k = 0 is the square numbers).
// a is 1 and c is 0 for the figure specifically, even though they vary in the
// three skills above: anything else needs dots set apart from the block, which
// read as a second pattern rather than part of this one.
//
// A real ceiling: k is small so the blocks stay countable from the back of the
// room, which gives 12 distinct questions at Foundation, 16 at Core and 18 at
// Stretch.
export const generateSequencePatternQuadratic = (options = {}) => {
  const { difficulty = 'core' } = options;

  const k = difficulty === 'foundation' ? _.random(0, 3) : difficulty === 'core' ? _.random(0, 3) : _.random(1, 3);
  const countAt = (n) => nthTermQuadratic(1, k, 0, n);
  const shownCounts = [1, 2, 3].map(countAt);

  let instruction, answer;
  if (difficulty === 'foundation') {
    const askN = _.random(4, 6);
    instruction = `How many dots are in term ${askN}?`;
    answer = `${countAt(askN)}`;
  } else if (difficulty === 'core') {
    const askN = _.random(6, 9);
    instruction = `Which term number has ${countAt(askN)} dots?`;
    answer = `\\text{Term } ${askN}`;
  } else {
    const askN = _.random(10, 15);
    instruction = `Write a rule for the nth term, then find term number ${askN}`;
    answer = `${formatQuadraticRule(1, k, 0)}` + NL + `a_{${askN}} = ${countAt(askN)}`;
  }

  return {
    instruction: 'Study the pattern',
    questionText: instruction,
    answer,
    workingOut: `\\text{terms shown: } ${shownCounts.join(', ')}`,
    visualization: { type: 'dot-grid-pattern', terms: [1, 2, 3].map((n) => [n, n + k]) },
    metadata: { topic: 'sequences-quadratic-pattern', difficulty },
  };
};
