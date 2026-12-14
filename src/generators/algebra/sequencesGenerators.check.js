// Test support only. Checks sequences-arithmetic-use-nth-term from what is
// printed: the rule (or the two given terms) is read back from the question,
// the terms are recomputed here, and the answer and every working line must
// agree. Nothing is imported from the generator.

import { compiles } from '../number/latexArithmetic.check';

const must = (cond, msg) => { if (!cond) throw new Error(msg); };
const lines = (s) => String(s ?? '').split('\n');
const signed = (c) => `${c >= 0 ? '+' : '-'} ${Math.abs(c)}`;
const rule = (d, c) => `a_n = ${d === 1 ? '' : d === -1 ? '-' : d}n${c === 0 ? '' : ` ${signed(c)}`}`;

/** a_n = dn + c, read. */
const readRule = (tex) => {
  const m = /^a_n = (-?\d*)n(?: ([+-]) (\d+))?$/.exec(tex);
  must(m, `a rule: ${tex}`);
  const d = m[1] === '' ? 1 : m[1] === '-' ? -1 : Number(m[1]);
  const c = m[2] ? Number(m[3]) * (m[2] === '-' ? -1 : 1) : 0;
  must(rule(d, c) === tex, `printed as the rule reads: ${tex}`);
  return [d, c];
};

export function checkUseNthTerm(q, band) {
  must(q.metadata?.topic === 'sequences-arithmetic-use-nth-term' && q.metadata.difficulty === band, 'metadata');
  must(q.visualization === null, 'no figure');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const [l1, l2] = lines(q.questionMath);
  const w = lines(q.workingOut);

  if (band === 'foundation') {
    must(q.instruction === 'Find the first five terms' && l2 === undefined, 'instruction');
    const [d, c] = readRule(l1);
    must(d >= 2, 'an increasing rule at Foundation');
    const five = [1, 2, 3, 4, 5].map((n) => d * n + c);
    must(q.answer === five.join(', '), `answer ${q.answer}`);
    must(w.join('|') === five.map((t, i) => `a_{${i + 1}} = ${d}(${i + 1}) ${signed(c)} = ${t}`).join('|'), 'working');
    return { kind: 'first five' };
  }
  if (band === 'core') {
    must(q.instruction === 'Find this term', 'instruction');
    const [d, c] = readRule(l1);
    const m = /^a_\{(\d+)\}$/.exec(l2 ?? '');
    must(m, `a term asked for: ${l2}`);
    const n = Number(m[1]);
    must(n > 20, 'a far term');
    const v = d * n + c;
    must(q.answer === `a_{${n}} = ${v}`, `answer ${q.answer}, expected ${v}`);
    must(w.join('|') === `a_{${n}} = ${d}(${n}) ${signed(c)} = ${v}`, 'working');
    return { kind: d < 0 ? 'decreasing' : 'increasing' };
  }
  if (q.instruction === 'Find which term has this value') {
    const [d, c] = readRule(l1);
    const m = /^a_n = (-?\d+)$/.exec(l2 ?? '');
    must(m, `a value given: ${l2}`);
    const v = Number(m[1]);
    const n = (v - c) / d;
    must(Number.isInteger(n) && n > 0, 'a term of the sequence');
    must(q.answer === `n = ${n}`, `answer ${q.answer}, expected n = ${n}`);
    must(w.join('|') === [`${d}n ${signed(c)} = ${v}`, `${d}n = ${v - c}`, `n = ${n}`].join('|'), 'working');
    return { kind: 'which term' };
  }
  must(q.instruction === 'Find a formula for the nth term' && l2 === undefined, 'instruction');
  const m = /^a_\{(\d+)\} = (-?\d+), \\; a_\{(\d+)\} = (-?\d+)$/.exec(l1);
  must(m, `two terms given: ${l1}`);
  const [p, vp, r, vr] = m.slice(1).map(Number);
  must(r - p >= 3, 'not next to each other');
  const d = (vr - vp) / (r - p);
  must(Number.isInteger(d) && d !== 0, 'a whole-number difference');
  const c = vp - d * p;
  must(q.answer === rule(d, c), `answer ${q.answer}, expected ${rule(d, c)}`);
  const br = (n) => (n < 0 ? `(${n})` : `${n}`);
  must(w.join('|') === [
    `${r - p}d = ${vr} - ${br(vp)} = ${vr - vp}`,
    `d = ${d}`,
    `c = ${vp} - ${br(d * p)} = ${c}`,
    q.answer,
  ].join('|'), 'working');
  return { kind: 'rule from two terms' };
}

/* ------------------------------------------------------------------------
 * The arithmetic nth-term and is-term skills and the four geometric skills,
 * checked the same way: the sequence is read back from what is printed (the
 * terms, or the rule), recomputed here in exact fractions, and the answer
 * and every working line must agree.
 * --------------------------------------------------------------------- */

const gcd = (a, b) => (b === 0 ? Math.abs(a) : gcd(b, a % b));
const fr = (n, d = 1) => { const g = gcd(n, d) || 1; const s = d < 0 ? -1 : 1; return [s * n / g, s * d / g]; };
const ftex = ([n, d]) => (d === 1 ? `${n}` : `${n < 0 ? '-' : ''}\\frac{${Math.abs(n)}}{${d}}`);
const br = (v) => (String(v).startsWith('-') ? `(${v})` : `${v}`);
const termsOf = (l) => {
  const m = /^(.*), \.\.\.$/.exec(l ?? '');
  must(m, `a list of terms: ${l}`);
  const t = m[1].split(', ');
  must(t.length === 4 && t.every((x) => /^-?\d+(\.\d)?$/.test(x)), `four terms: ${l}`);
  return t;
};

/** Arithmetic: find the nth term rule. */
const half = (h) => { const v = h / 2; return Number.isInteger(v) ? `${v}` : v.toFixed(1); };
export function checkArithmeticNthTerm(q, band) {
  must(q.metadata?.topic === 'sequences-arithmetic-nth-term' && q.metadata.difficulty === band, 'metadata');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const w = lines(q.workingOut);
  let d2, a2, shown; // everything in halves
  if (q.instruction === 'Find a formula for the nth term, given the first term and the common difference') {
    must(band === 'foundation', 'only Foundation states a_1 and d');
    const m = /^a_1 = (-?\d+), d = (-?\d+)$/.exec(q.questionMath);
    must(m, `a_1 and d: ${q.questionMath}`);
    [a2, d2] = [2 * Number(m[1]), 2 * Number(m[2])];
    must(w[0] === `\\text{common difference } d = ${m[2]}`, 'working line 1');
  } else {
    must(q.instruction === 'Find a formula for the nth term of the sequence', 'instruction');
    shown = termsOf(q.questionMath).map(Number);
    must(shown.every((x) => Number.isInteger(2 * x)), 'whole numbers or halves');
    const h = shown.map((x) => 2 * x);
    d2 = h[1] - h[0];
    must(h.every((x, i) => i === 0 || x - h[i - 1] === d2), 'a constant difference');
    a2 = h[0];
    must(w[0] === `\\text{common difference } d = ${half(h[1])} - ${br(half(h[0]))} = ${half(d2)}`, `working line 1: ${w[0]}`);
  }
  const c2 = a2 - d2;
  const rule = Number.isInteger(d2 / 2) && Number.isInteger(c2 / 2)
    ? `a_n = ${d2 === 2 ? '' : d2 === -2 ? '-' : d2 / 2}n${c2 === 0 ? '' : ` ${signed(c2 / 2)}`}`
    : `a_n = ${half(d2)}n${c2 === 0 ? '' : ` ${c2 > 0 ? '+' : '-'} ${half(Math.abs(c2))}`}`;
  must(q.answer === rule, `answer ${q.answer}, expected ${rule}`);
  must(w[1] === `\\text{first term } a_1 = ${half(a2)}` && w[2] === rule && w.length === 3, 'working');
  if (band === 'foundation') must(d2 > 0 && d2 % 2 === 0 && a2 > 0, 'Foundation: increasing, whole numbers');
  if (band === 'core') must(d2 < 0 && d2 % 2 === 0 && shown, 'Core: decreasing, from the terms');
  if (band === 'stretch') must(Math.abs(d2) % 2 === 1 && shown, 'Stretch: a step of a half');
  return { kind: shown ? (d2 % 2 ? 'halves' : d2 > 0 ? 'increasing terms' : 'decreasing terms') : 'a_1 and d' };
}

/** Arithmetic: is it a term? */
export function checkArithmeticIsTerm(q, band) {
  must(q.metadata?.topic === 'sequences-arithmetic-is-term' && q.metadata.difficulty === band, 'metadata');
  must(q.instruction === 'Is this a term of the sequence?' && q.visualization === null, 'instruction');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const [l1, l2] = lines(q.questionMath);
  const tm = /^\\text\{is \} \{(-?\d+)\} \\text\{ a term\?\}$/.exec(l2 ?? '');
  must(tm, `the value asked about: ${l2}`);
  const target = Number(tm[1]);
  const w = lines(q.workingOut);
  let d, c, i = 0;
  if (band === 'foundation') {
    [d, c] = readRule(l1);
    must(d > 0, 'Foundation increasing');
  } else {
    const t = termsOf(l1).map(Number);
    d = t[1] - t[0];
    must(t.every((x, k) => k === 0 || x - t[k - 1] === d), 'a constant difference');
    c = t[0] - d;
    must(band === 'core' ? d > 0 : d < 0, band === 'core' ? 'Core increasing' : 'Stretch decreasing');
    must(w[0] === `d = ${t[1]} - ${br(t[0])} = ${d}` && w[1] === rule(d, c), 'working: the rule found');
    i = 2;
  }
  const n = (target - c) / d;
  const yes = Number.isInteger(n) && n >= 1;
  must(q.answer === (yes ? `\\text{Yes} - a_{${n}} = ${target}` : '\\text{No}'), `answer ${q.answer}`);
  must(w[i] === `${target} = ${d}n ${signed(c)}`, `working: ${w[i]}`);
  must(w[i + 1] === `n = ${yes ? n : Number(n.toFixed(2))}`, `working: ${w[i + 1]}`);
  must(w[i + 2] === (yes ? '\\text{whole number, so yes}' : '\\text{not a whole number, so no}') && w.length === i + 3, 'conclusion');
  return { kind: yes ? 'yes' : 'no' };
}

/** a_n = a × r^(n-1), read: [a, [p, q]]. */
const readGeoRule = (tex) => {
  const m = /^a_n = (?:(-?\d+) \\times )?(?:(\d+)|\((-\d+)\)|\\left\((-?)\\frac\{(\d+)\}\{(\d+)\}\\right\))\^\{n-1\}$/.exec(tex ?? '');
  must(m, `a geometric rule: ${tex}`);
  const a = m[1] === undefined ? 1 : Number(m[1]);
  const r = m[2] ? [Number(m[2]), 1] : m[3] ? [Number(m[3]), 1] : [(m[4] ? -1 : 1) * Number(m[5]), Number(m[6])];
  must(gcd(r[0], r[1]) === 1 && r[1] !== 1 || r[1] === 1, 'ratio in lowest terms');
  return [a, r];
};
const geoTerm = (a, [p, qq], n) => fr(a * p ** (n - 1), qq ** (n - 1));
const geoRule = (a, [p, qq]) => {
  const base = qq === 1 ? (p < 0 ? `(${p})` : `${p}`) : `\\left(${ftex([p, qq])}\\right)`;
  return { base, tex: `a_n = ${a === 1 ? '' : `${a} \\times `}${base}^{n-1}` };
};

/** Geometric: find the nth term rule. */
export function checkGeometricNthTerm(q, band) {
  must(q.metadata?.topic === 'sequences-geometric-nth-term' && q.metadata.difficulty === band, 'metadata');
  must(q.instruction === 'Find a formula for the nth term of the sequence', 'instruction');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const t = termsOf(q.questionMath).map(Number);
  must(t.every(Number.isInteger) && t[0] !== 0, 'whole terms');
  const r = fr(t[1], t[0]);
  t.forEach((x, k) => k && must(x * r[1] === t[k - 1] * r[0], 'a common ratio'));
  const { tex } = geoRule(t[0], r);
  must(q.answer === tex, `answer ${q.answer}, expected ${tex}`);
  const w = lines(q.workingOut);
  must(w.join('|') === [`\\text{ratio } r = ${t[1]} \\div ${br(t[0])} = ${ftex(r)}`, `\\text{first term } a = ${t[0]}`, tex].join('|'), 'working');
  if (band === 'foundation') must(r[1] === 1 && r[0] >= 2 && t[0] > 0, 'Foundation: a whole ratio');
  if (band === 'core') must(r[1] > 1 && r[0] > 0, 'Core: a fractional ratio');
  if (band === 'stretch') must(r[1] === 1 && r[0] <= -2, 'Stretch: a negative ratio');
  return { kind: { foundation: 'whole ratio', core: 'fractional ratio', stretch: 'negative ratio' }[band] };
}

/** Geometric: use the nth term rule. */
export function checkGeometricUseNthTerm(q, band) {
  must(q.metadata?.topic === 'sequences-geometric-use-nth-term' && q.metadata.difficulty === band, 'metadata');
  must(q.instruction === 'Find these terms', 'instruction');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const [l1, l2] = lines(q.questionMath);
  const [a, r] = readGeoRule(l1);
  const { base, tex } = geoRule(a, r);
  must(tex === l1, 'rule printed as read');
  const m = /^a_1 \\text\{ to \} a_5 \\text\{ and \} a_\{(\d+)\}$/.exec(l2 ?? '');
  must(m, `terms asked for: ${l2}`);
  const N = Number(m[1]);
  must(N >= 6 && N <= 8, 'a further term 6 to 8');
  const five = [1, 2, 3, 4, 5].map((k) => geoTerm(a, r, k));
  must(five.every(([, dd]) => dd === 1), 'the first five are whole');
  const tN = ftex(geoTerm(a, r, N));
  must(q.answer === `${five.map(ftex).join(', ')}\na_{${N}} = ${tN}`, `answer ${q.answer}`);
  must(lines(q.workingOut).join('|') === [...five.map((x, k) => `a_{${k + 1}} = ${ftex(x)}`), `a_{${N}} = ${a} \\times ${base}^{${N - 1}} = ${tN}`].join('|'), 'working');
  if (band === 'foundation') must(r[1] === 1 && r[0] >= 2 && a > 0, 'Foundation: a whole ratio');
  if (band === 'core') must(r[1] > 1 && r[0] > 0, 'Core: a fractional ratio');
  if (band === 'stretch') must(r[1] === 1 && r[0] <= -2, 'Stretch: a negative ratio');
  return { kind: geoTerm(a, r, N)[1] === 1 ? 'whole further term' : 'fractional further term' };
}

/** Geometric: is it a term? */
export function checkGeometricIsTerm(q, band) {
  must(q.metadata?.topic === 'sequences-geometric-is-term' && q.metadata.difficulty === band, 'metadata');
  must(q.instruction === 'Is this a term of the sequence?' && q.visualization === null, 'instruction');
  [q.questionMath, q.answer, q.workingOut].forEach((s) => compiles(s));
  const [l1, l2] = lines(q.questionMath);
  const tm = /^\\text\{is \} \{(-?\d+)\} \\text\{ a term\?\}$/.exec(l2 ?? '');
  must(tm, `the value asked about: ${l2}`);
  const target = Number(tm[1]);
  const w = lines(q.workingOut);
  let a, r, i = 0;
  if (band === 'foundation') {
    [a, r] = readGeoRule(l1);
    must(geoRule(a, r).tex === l1, 'rule printed as read');
  } else {
    const t = termsOf(l1).map(Number);
    r = fr(t[1], t[0]);
    must(r[1] === 1, 'a whole ratio');
    t.forEach((x, k) => k && must(x === t[k - 1] * r[0], 'a common ratio'));
    a = t[0];
    must(w[0] === `r = ${t[1]} \\div ${br(t[0])} = ${r[0]}`, 'working: the ratio');
    i = 1;
  }
  must(r[1] === 1, 'whole ratio');
  const p = r[0];
  if (band === 'stretch') must(p < 0, 'Stretch: a negative ratio'); else must(p >= 2, 'a positive ratio');
  const seq = []; for (let k = 1; k <= 12; k += 1) seq.push(a * p ** (k - 1));
  const hit = seq.indexOf(target) + 1;
  const listed = w.slice(i, -1);
  listed.forEach((ln, k) => must(ln === `a_{${k + 1}} = ${seq[k]}`, `working term: ${ln}`));
  const last = w[w.length - 1];
  if (hit) {
    must(q.answer === `\\text{Yes} - a_{${hit}} = ${target}`, `answer ${q.answer}`);
    must(listed.length === hit && last === `\\text{keep multiplying by } ${p} \\text{ until we reach } ${target}`, 'working ends on the term');
    return { kind: 'yes' };
  }
  must(q.answer === '\\text{No}', `answer ${q.answer}, the value is not a term`);
  const bm = /^\\text\{(-?\d+) lies strictly between \} a_\{(\d+)\} \\text\{ and \} a_\{(\d+)\}(?: \\text\{, the terms of its sign either side\})? \\text\{, so it's never reached\}$/.exec(last);
  must(bm && Number(bm[1]) === target, `the reason: ${last}`);
  const [j, k] = [Number(bm[2]), Number(bm[3])];
  must(k === listed.length && k - j === (p < 0 ? 2 : 1), 'brackets it with the next term of its sign');
  const [lo, hi] = [seq[j - 1], seq[k - 1]].sort((x, y) => x - y);
  must(lo < target && target < hi, 'really between them');
  must(Math.sign(target) === Math.sign(seq[j - 1]), 'the same sign as the terms either side');
  return { kind: 'no' };
}

/** Geometric: branching pattern. */
export function checkGeometricPattern(q, band) {
  must(q.metadata?.topic === 'sequences-geometric-pattern' && q.metadata.difficulty === band, 'metadata');
  must(q.instruction === 'Study the pattern', 'instruction');
  [q.answer, q.workingOut].forEach((s) => compiles(s));
  const f = q.visualization;
  must(f?.type === 'branching-pattern' && f.counts.length === 3, 'a branching figure');
  const [a, r] = [f.counts[0], f.counts[1] / f.counts[0]];
  must(Number.isInteger(r) && r === f.ratio && f.counts[2] === f.counts[1] * r, 'the counts grow by the ratio');
  must(f.counts[2] <= 12, 'the third generation countable');
  const term = (n) => a * r ** (n - 1);
  const t = q.questionText;
  let m;
  if ((m = /^How many nodes are in generation (\d+)\?$/.exec(t))) {
    must(band === 'foundation', 'Foundation asks how many');
    must(q.answer === `${term(Number(m[1]))}`, `answer ${q.answer}`);
  } else if ((m = /^Which generation has (\d+) nodes\?$/.exec(t))) {
    must(band === 'core', 'Core asks which generation');
    let n = 1; while (term(n) < Number(m[1])) n += 1;
    must(term(n) === Number(m[1]) && n >= 4, 'a generation not drawn');
    must(q.answer === `\\text{Generation } ${n}`, `answer ${q.answer}`);
  } else if ((m = /^Write the general rule for the nth term, then find term number (\d+)$/.exec(t))) {
    must(band === 'stretch', 'Stretch asks for the rule');
    const n = Number(m[1]);
    must(q.answer === `${geoRule(a, [r, 1]).tex}\na_{${n}} = ${term(n)}`, `answer ${q.answer}`);
  } else must(false, `question: ${t}`);
  must(lines(q.workingOut).join('|') === [`\\text{generations shown: } ${f.counts.join(', ')}`, `\\text{each node branches into } ${r} \\text{ more}`].join('|'), 'working');
  return { kind: `${a} root${a > 1 ? 's' : ''}, ratio ${r}` };
}
