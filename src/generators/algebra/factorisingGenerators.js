// src/generators/algebra/factorisingGenerators.js
//
// Factorising family — Haese IGCSE Chapter 1.
//
// Pure generators: each takes an options object and returns the question
// shape from SPEC §3. No React, no JSX, no state, no curated answer lists —
// every question is built by choosing the factors and expanding, so it is
// correct by construction and each difficulty band genuinely varies its
// output (CLAUDE.md, old-app known defect 5).
//
// Skills exported here:
//   generateFactoriseCommonFactor     Haese 1G   take out the HCF
//   generateFactoriseMonic            Haese 1K   x^2 + bx + c
//   generateFactoriseSplittingMiddle  Haese 1L   ax^2 + bx + c, a != 1
//   generateDifferenceOfTwoSquares    Haese 1H   a^2 x^2 - b^2  (factorising)
//   generateFactoriseGrouping         Haese 1J   four terms, group in pairs

import _ from 'lodash';
import { gcd } from '../shared';

// ---------------------------------------------------------------------------
// formatting helpers
// ---------------------------------------------------------------------------

// The leading term of an expression, e.g. "x^2", "2x^2", "-x^2".
const leadTerm = (coeff, suffix = '') => {
  if (coeff === 0) return '';
  const mag = Math.abs(coeff);
  const shown = suffix && mag === 1 ? '' : `${mag}`;
  return `${coeff < 0 ? '-' : ''}${shown}${suffix}`;
};

// A signed term for any position after the first, e.g. "+ 3x", "- x", "+ 12".
const laterTerm = (coeff, suffix = '') => {
  if (coeff === 0) return '';
  const sign = coeff > 0 ? '+' : '-';
  const mag = Math.abs(coeff);
  const shown = suffix && mag === 1 ? '' : `${mag}`;
  return `${sign} ${shown}${suffix}`;
};

// Join a leading term with any number of later terms, dropping empties.
const joinTerms = (lead, ...rest) =>
  [lead, ...rest.filter(Boolean)].join(' ').trim();

// A single factor bracket, e.g. "(x + 3)", "(2x - 1)".
const bracket = (coeff, constant) => {
  const lead = coeff === 1 ? 'x' : coeff === -1 ? '-x' : `${coeff}x`;
  return `(${joinTerms(lead, laterTerm(constant))})`;
};

const randNonZero = (min, max) => {
  let n = 0;
  while (n === 0) n = _.random(min, max);
  return n;
};

const NL = '\n';

// The letters of a monomial in alphabetical order: { a: 2, b: 1 } -> "a^2b".
const letters = (powers) =>
  Object.keys(powers)
    .sort()
    .filter((v) => powers[v] > 0)
    .map((v) => (powers[v] === 1 ? v : `${v}^${powers[v]}`))
    .join('');

// ---------------------------------------------------------------------------
// 1G  —  taking out the highest common factor   (Y9 Unit 2 do-nows)
//   foundation  a number only                    6a + 15       -> 3(2a + 5)
//   core        a number and a power of x        3x^2 - 9x     -> 3x(x - 3)
//   stretch     two letters, or three terms      12a^2b - 8ab^2 -> 4ab(3a - 2b)
//                                                6x^3 + 9x^2 - 3x -> 3x(2x^2 + 3x - 1)
// Built from the HCF and a bracket whose terms share nothing, so the answer
// is fully factorised by construction.
// ---------------------------------------------------------------------------

const cfFoundation = () => {
  const u = _.sample(['a', 'm', 'n', 'p', 'x', 'y']);
  let k, p, q;
  do {
    k = _.random(2, 9);
    p = _.random(1, 6);
    q = randNonZero(-9, 9);
  } while (gcd(p, q) !== 1);
  return {
    questionMath: joinTerms(leadTerm(k * p, u), laterTerm(k * q)),
    hcf: String(k),
    inner: joinTerms(leadTerm(p, u), laterTerm(q)),
  };
};

const cfCore = () => {
  const n = _.sample([1, 1, 2]);
  let k, p, q;
  do {
    k = _.random(1, 6);
    p = _.random(1, 5);
    q = randNonZero(-9, 9);
  } while (gcd(p, q) !== 1);
  const hcf = `${k === 1 ? '' : k}${letters({ x: n })}`;
  return {
    questionMath: joinTerms(leadTerm(k * p, letters({ x: n + 1 })), laterTerm(k * q, letters({ x: n }))),
    hcf,
    inner: joinTerms(leadTerm(p, 'x'), laterTerm(q)),
  };
};

const cfStretch = () => {
  if (_.random(0, 1)) {
    // Two letters: k u^i v (p u + q v)
    const [u, v] = _.sample([['a', 'b'], ['x', 'y'], ['m', 'n'], ['p', 'q']]);
    const i = _.sample([1, 1, 2]);
    let k, p, q;
    do {
      k = _.random(2, 6);
      p = _.random(1, 5);
      q = randNonZero(-5, 5);
    } while (gcd(p, q) !== 1);
    return {
      questionMath: joinTerms(
        leadTerm(k * p, letters({ [u]: i + 1, [v]: 1 })),
        laterTerm(k * q, letters({ [u]: i, [v]: 2 })),
      ),
      hcf: `${k}${letters({ [u]: i, [v]: 1 })}`,
      inner: joinTerms(leadTerm(p, u), laterTerm(q, v)),
    };
  }
  // Three terms: k x (p x^2 + q x + r)
  let k, p, q, r;
  do {
    k = _.random(2, 5);
    p = _.random(1, 4);
    q = randNonZero(-6, 6);
    r = randNonZero(-6, 6);
  } while (gcd(gcd(p, q), r) !== 1);
  return {
    questionMath: joinTerms(leadTerm(k * p, 'x^3'), laterTerm(k * q, 'x^2'), laterTerm(k * r, 'x')),
    hcf: `${k}x`,
    inner: joinTerms(leadTerm(p, 'x^2'), laterTerm(q, 'x'), laterTerm(r)),
  };
};

export const generateFactoriseCommonFactor = (options = {}) => {
  const { difficulty = 'core' } = options;
  const build = difficulty === 'foundation' ? cfFoundation : difficulty === 'stretch' ? cfStretch : cfCore;
  const { questionMath, hcf, inner } = build();
  const answer = `${hcf}(${inner})`;
  return {
    instruction: 'Factorise fully',
    questionMath,
    answer,
    workingOut: `\\text{HCF} = ${hcf}${NL}${answer}`,
    metadata: { topic: 'factorise-common-factor', difficulty },
  };
};

// ---------------------------------------------------------------------------
// 1K  —  x^2 + bx + c        (x + p)(x + q) = x^2 + (p+q)x + pq
//   foundation  every term positive
//   core        a negative term: a factor pair of opposite signs, or both
//               negative; never a Foundation question
//   stretch     a common number factor first, now and then negative
// The difficulty band audit (December 2026) read Core as Foundation's shape
// because its measure merges + and -; the signs are the Core step here, and
// the two bands share no question.
// ---------------------------------------------------------------------------

const pickMonicRoots = (difficulty) => {
  if (difficulty === 'foundation') {
    // both positive, up to 9 — mental factorisation (Haese 1K Q1–3); about
    // 45 questions, every unordered pair
    return { p: _.random(1, 9), q: _.random(1, 9) };
  }
  // core and stretch: modest magnitude, at least one negative (Haese 1K
  // Q4–5). Stretch puts a common number factor in front (below).
  return { p: randNonZero(-9, 9), q: randNonZero(-9, 9) };
};

export const generateFactoriseMonic = (options = {}) => {
  const { difficulty = 'core' } = options;

  let p, q;
  do {
    ({ p, q } = pickMonicRoots(difficulty));
  } while (
    p + q === 0 || // avoid a vanishing middle term (that is difference of squares)
    (difficulty !== 'foundation' && p > 0 && q > 0) // keep core/stretch off the foundation case
  );

  const b = p + q;
  const c = p * q;
  // Stretch (skill-ladder review): a common number factor comes out first,
  // leaving the monic quadratic, Haese 1M's first move. Now and then the
  // factor is negative.
  const k = difficulty === 'stretch' ? _.sample([2, 2, 3, 3, 4, 5, -1, -2]) : 1;

  const monic = joinTerms(leadTerm(1, 'x^2'), laterTerm(b, 'x'), laterTerm(c));
  const questionMath = joinTerms(leadTerm(k, 'x^2'), laterTerm(k * b, 'x'), laterTerm(k * c));
  const front = k === 1 ? '' : k === -1 ? '-' : `${k}`;
  const answer = `${front}${bracket(1, p)}${bracket(1, q)}`;
  const pairs = `\\text{two numbers with sum } ${b} \\text{ and product } ${c}`;

  return {
    instruction: 'Factorise',
    questionMath,
    answer,
    workingOut: k === 1 ? pairs : [`${front}(${monic})`, pairs, answer].join(NL),
    metadata: { topic: 'factorise-monic', difficulty },
  };
};

// ---------------------------------------------------------------------------
// 1L  —  ax^2 + bx + c, a != 1
//        (mx + n)(rx + s) = mr x^2 + (ms + rn) x + ns
// ---------------------------------------------------------------------------

// The leading coefficient decides how many factor pairs there are to try.
//   foundation  a prime (2, 3, 5 or 7), every term positive        (one pair)
//   core        a prime, a negative term                            (one pair)
//   stretch     a composite, both brackets with x-coefficient > 1   (several)
// Foundation was a = 2 only, eight questions (the difficulty band audit,
// December 2026); a prime leading coefficient keeps one pair to try and
// gives it about 110 (Core about 320, Stretch about 230).
const PRIMES = [2, 3, 5, 7];
const pickSplittingFactors = (difficulty) => {
  if (difficulty === 'stretch') {
    const [m, r] = _.sample([[2, 2], [2, 3], [3, 2], [3, 3], [2, 5], [5, 2], [3, 4], [4, 3], [2, 4], [4, 2]]);
    return { m, r, n: randNonZero(-5, 5), s: randNonZero(-5, 5) };
  }
  const [m, r] = _.shuffle([_.sample(PRIMES), 1]);
  if (difficulty === 'foundation') return { m, r, n: _.random(1, 6), s: _.random(1, 6) };
  return { m, r, n: randNonZero(-6, 6), s: randNonZero(-6, 6) };
};

export const generateFactoriseSplittingMiddle = (options = {}) => {
  const { difficulty = 'core' } = options;

  let m, r, n, s;
  do {
    ({ m, r, n, s } = pickSplittingFactors(difficulty));
  } while (
    gcd(m, n) !== 1 || // no common factor lurking inside a bracket
    gcd(r, s) !== 1 ||
    m * s + r * n === 0 || // avoid a vanishing middle term
    (difficulty === 'core' && n > 0 && s > 0) // Core keeps off Foundation's all-positive case
  );

  const a = m * r;
  const b = m * s + r * n;
  const c = n * s;

  const questionMath = joinTerms(leadTerm(a, 'x^2'), laterTerm(b, 'x'), laterTerm(c));
  const answer = `${bracket(m, n)}${bracket(r, s)}`;

  return {
    instruction: 'Factorise',
    questionMath,
    answer,
    workingOut: `\\text{split the middle term: } ac = ${a * c}`,
    metadata: { topic: 'factorise-splitting-middle', difficulty },
  };
};

// ---------------------------------------------------------------------------
// 1H  —  a^2 x^2 - b^2 = (ax + b)(ax - b)   (optionally k times, common factor)
// ---------------------------------------------------------------------------

const pickDotsFactors = (difficulty) => {
  if (difficulty === 'foundation') {
    return { k: 1, a: 1, b: _.random(2, 9) }; // x^2 - b^2
  }
  if (difficulty === 'stretch') {
    return { k: _.sample([2, 3, 5]), a: _.sample([1, 2, 3]), b: _.random(2, 6) }; // remove a common factor first
  }
  return { k: 1, a: _.sample([2, 3, 4]), b: _.random(2, 6) }; // a^2 x^2 - b^2
};

export const generateDifferenceOfTwoSquares = (options = {}) => {
  const { difficulty = 'core' } = options;

  let k, a, b;
  do {
    ({ k, a, b } = pickDotsFactors(difficulty));
  } while (gcd(a, b) !== 1); // otherwise each bracket hides a further common factor

  const leadCoeff = k * a * a;
  const constCoeff = -k * b * b;

  const questionMath = joinTerms(leadTerm(leadCoeff, 'x^2'), laterTerm(constCoeff));
  const factored = `${bracket(a, b)}${bracket(a, -b)}`;
  const answer = k === 1 ? factored : `${k}${factored}`;
  const workingOut = k === 1
    ? 'a^2 - b^2 = (a + b)(a - b)'
    : `\\text{take out } ${k}\\text{, then } a^2 - b^2 = (a + b)(a - b)`;

  return {
    instruction: 'Factorise',
    questionMath,
    answer,
    workingOut,
    metadata: { topic: 'factorise-difference-of-two-squares', difficulty },
  };
};

// ---------------------------------------------------------------------------
// 1J  —  four terms, group in pairs
//        present the pre-split form of (mx + n)(rx + s):
//        mr x^2 + (ms) x + (rn) x + ns   (middle deliberately left uncombined)
// ---------------------------------------------------------------------------

// Each band a shape the band below never shows (the difficulty band audit,
// December 2026, option G):
//   foundation  monic, all positive (Haese 1J Q1)          x^2 + 3x + 2x + 6
//   core        x^2 with a coefficient, a negative term     2x^2 - 6x + x - 3
//   stretch     the two-letter and four-letter forms only (below)
const pickGroupingFactors = (difficulty) => {
  if (difficulty === 'foundation') return { m: 1, r: 1, n: _.random(2, 8), s: _.random(2, 8) };
  const [m, r] = _.sample([[2, 1], [1, 2], [3, 1], [1, 3], [2, 3], [3, 2]]);
  return { m, r, n: randNonZero(-5, 5), s: randNonZero(-5, 5) };
};

// The Y9 do-nows group two different letters as often as a split quadratic:
// ax + 2a + 3x + 6 = a(x + 2) + 3(x + 2). Same move, same bands, so it is a
// second form of this skill rather than a skill of its own, drawn half the
// time in every band.
//   foundation  (u + n)(v + s), all positive              ax + 2a + 3x + 6
//   core        (mu + n)(v + s), m 2 or 3, a negative     3xy + 6x - 2y - 4
//   stretch     (mu + n)(rv + s), both coefficients > 1   4ab - 6a + 10b - 15
const LETTER_PAIRS = [['a', 'x'], ['x', 'y'], ['a', 'b'], ['m', 'x'], ['p', 'q'], ['m', 'n']];

const pickTwoLetterFactors = (difficulty) => {
  if (difficulty === 'foundation') {
    return { m: 1, r: 1, n: _.random(2, 8), s: _.random(2, 8) };
  }
  if (difficulty === 'stretch') {
    const [m, r] = _.sample([[2, 2], [2, 3], [3, 2], [3, 4], [4, 3], [2, 5], [5, 2]]);
    return { m, r, n: randNonZero(-7, 7), s: randNonZero(-7, 7) };
  }
  return { m: _.sample([2, 3]), r: 1, n: randNonZero(-6, 6), s: randNonZero(-6, 6) };
};

const twoLetterGrouping = (difficulty) => {
  const [u, v] = _.sample(LETTER_PAIRS);
  let m, r, n, s;
  do {
    ({ m, r, n, s } = pickTwoLetterFactors(difficulty));
  } while (
    gcd(m, n) !== 1 ||
    gcd(r, s) !== 1 ||
    (difficulty !== 'foundation' && n > 0 && s > 0) // keep core/stretch off the all-positive case
  );

  const first = `(${joinTerms(leadTerm(m, u), laterTerm(n))})`;
  const second = `(${joinTerms(leadTerm(r, v), laterTerm(s))})`;
  const questionMath = joinTerms(
    leadTerm(m * r, `${u}${v}`),
    laterTerm(m * s, u),
    laterTerm(n * r, v),
    laterTerm(n * s),
  );
  const pulled = `${leadTerm(m, u)}${second} ${n < 0 ? '-' : '+'} ${Math.abs(n) === 1 ? '' : Math.abs(n)}${second}`;

  return {
    instruction: 'Factorise',
    questionMath,
    answer: `${first}${second}`,
    workingOut: `${pulled}${NL}${first}${second}`,
    metadata: { topic: 'factorise-grouping', difficulty },
  };
};

// Stretch only: four letters and no numbers at all (skill-ladder review),
// (u ± v)(w ± z) expanded and shuffled, so half the time the printed pairs
// share nothing and the terms must be regrouped first: ax + bn + an + bx.
const FOUR_LETTERS = [['a', 'b', 'x', 'y'], ['a', 'b', 'm', 'n'], ['p', 'q', 'x', 'y'], ['a', 'b', 'c', 'd'], ['h', 'k', 'x', 'y'], ['m', 'n', 'p', 'q']];

const term = (sign, a, b) => ({ sign, text: [a, b].sort().join('') });

const fourLetterGrouping = (difficulty) => {
  const [u, v, w, z] = _.sample(FOUR_LETTERS);
  const s1 = _.sample([1, -1]);
  const s2 = _.sample([1, -1]);
  const terms = [term(1, u, w), term(s2, u, z), term(s1, v, w), term(s1 * s2, v, z)];
  // Grouped in print order (pairs 0-1 and 2-3 share u and v), or shuffled
  // so that the first pair shares nothing.
  const regroup = Math.random() < 0.5;
  let order = [0, 1, 2, 3];
  // Every order whose first pair shares no letter, led by a positive term.
  if (regroup) {
    order = _.sample([[0, 3, 1, 2], [0, 3, 2, 1], [1, 2, 0, 3], [1, 2, 3, 0], [3, 0, 2, 1], [3, 0, 1, 2], [2, 1, 3, 0], [2, 1, 0, 3]]
      .filter((o) => terms[o[0]].sign > 0));
  }
  const show = (t, first) => (first ? `${t.sign < 0 ? '-' : ''}${t.text}` : `${t.sign < 0 ? '-' : '+'} ${t.text}`);
  const line = (ts) => ts.map((t, i) => show(t, i === 0)).join(' ');
  const br = (a, sign, b) => `(${a} ${sign < 0 ? '-' : '+'} ${b})`;
  const first = br(u, s1, v);
  const second = br(w, s2, z);
  const answer = [first, second].sort().join('');
  return {
    instruction: 'Factorise',
    questionMath: line(order.map((i) => terms[i])),
    answer,
    workingOut: [
      ...(regroup ? [line(terms)] : []),
      `${u}${second} ${s1 < 0 ? '-' : '+'} ${v}${second}`,
      answer,
    ].join(NL),
    metadata: { topic: 'factorise-grouping', difficulty },
  };
};

export const generateFactoriseGrouping = (options = {}) => {
  const { difficulty = 'core' } = options;

  if (difficulty === 'stretch') {
    return _.random(0, 1) ? twoLetterGrouping(difficulty) : fourLetterGrouping(difficulty);
  }
  if (_.random(0, 1)) return twoLetterGrouping(difficulty);

  let m, r, n, s;
  do {
    ({ m, r, n, s } = pickGroupingFactors(difficulty));
  } while (
    gcd(m, n) !== 1 ||
    gcd(r, s) !== 1 ||
    m * s === r * n || // keep the two middle terms distinct so grouping is non-trivial
    (difficulty === 'core' && n > 0 && s > 0) // Core has a negative term
  );

  const questionMath = joinTerms(
    leadTerm(m * r, 'x^2'),
    laterTerm(m * s, 'x'),
    laterTerm(r * n, 'x'),
    laterTerm(n * s),
  );
  const answer = `${bracket(m, n)}${bracket(r, s)}`;

  return {
    instruction: 'Factorise',
    questionMath,
    answer,
    workingOut: '\\text{group in pairs, then take out the common bracket}',
    metadata: { topic: 'factorise-grouping', difficulty },
  };
};