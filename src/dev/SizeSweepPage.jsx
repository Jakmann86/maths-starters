// The sizing sweep (DESIGN.md "Sizing standard", rule 10). Dev only.
//
// Renders every skill and band pair in a real board, four boxes at a time,
// in whatever window it is opened in (1920 × 1080 and 1366 × 768 are the
// two that matter), and measures what lands on screen: each question's size
// and step, the smallest text inside each figure and table, how much of the
// box the instruction, figure and question take, and anything that spills.
// The report is shown on the page and left on window.__sweep for a script.
//
// size-sweep.html?reps=3            every pair, three times (the default)
//               &skills=a,b         only these skills
//               &revealed=1         with answers shown
//               &seed=7             a different random draw of boards

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import _ from 'lodash';
import Header from '../components/Header.jsx';
import Slot from '../components/Slot.jsx';
import { boxView } from '../lib/safeGenerate.js';
import { getSkill, skills } from '../curriculum/skills.js';
import { loadKatex } from '../lib/katexLoader.js';

const p = new URLSearchParams(location.search);
const REPS = Number(p.get('reps') ?? 3);
const REVEALED = p.get('revealed') === '1';
const ONLY = (p.get('skills') ?? '').split(',').filter(Boolean);
const COLORS = ['var(--slot-1)', 'var(--slot-2)', 'var(--slot-3)', 'var(--slot-4)'];
const noop = () => {};

// Floors and limits the standard sets, in px at the window's size.
const INSTR_FLOOR = 18;
const LABEL_FLOOR = 22; // figure labels (DESIGN.md rule 6)
const TABLE_FLOOR = 20; // table text keeps the 20px floor
const BOX_LIMIT = 0.85;

const pairs = () => (ONLY.length ? ONLY : Object.keys(skills)).flatMap((id) => getSkill(id).difficulties.map((band) => [id, band]));

// The size text inside an SVG lands at on screen: its font size in user
// units, times the drawing's scale.
const svgTextPx = (el) => {
  const m = el.getScreenCTM();
  const fs = parseFloat(getComputedStyle(el).fontSize);
  return m ? fs * Math.hypot(m.a, m.b) : fs;
};

function measure(slot, job, data) {
  const r = slot.getBoundingClientRect();
  const body = slot.querySelector('.slot-body');
  const b = body?.getBoundingClientRect();
  const instr = slot.querySelector('.slot-instr');
  const q = slot.querySelector('.slot-question > div');
  const svg = slot.querySelector('.slot-figure-wrap svg');
  const texts = svg ? [...svg.querySelectorAll('text')].filter((t) => t.textContent.trim()) : [];
  const labelPx = texts.length ? Math.min(...texts.map(svgTextPx)) : null;
  // The smallest label itself, so a figure under the floor can be redrawn
  // where it fails: its text, its size in the drawing, and the scale.
  const least = texts.length ? texts.reduce((a, t) => (svgTextPx(t) < svgTextPx(a) ? t : a)) : null;
  const leastM = least?.getScreenCTM();
  // The drawing, not the svg element: a figure held to its height sits in a
  // wider box, letterboxed. Its viewBox mapped to the screen is what shows.
  const drawnBottom = (el) => {
    const vb = el.viewBox?.baseVal;
    const m = el.getScreenCTM();
    if (!vb || !vb.height || !m) return el.getBoundingClientRect().bottom;
    return m.f + m.d * (vb.y + vb.height);
  };
  const bottoms = [instr && instr.getBoundingClientRect().bottom, svg && drawnBottom(svg), q && q.getBoundingClientRect().bottom]
    .filter((v) => v != null);
  const qBox = q?.parentElement;
  const spills = Boolean(q && (q.scrollWidth > qBox.clientWidth + 1 || q.getBoundingClientRect().bottom > b.bottom + 1))
    || Boolean(svg && svg.getBoundingClientRect().right > r.right + 1);
  return {
    skill: job[0],
    band: job[1],
    fig: data.fig?.type ?? null,
    kind: data.parts ? 'parts' : data.qProse ? 'prose' : data.qWorded ? 'worded' : 'math',
    qPx: q && !data.parts ? parseFloat(getComputedStyle(q).fontSize) : null,
    step: q?.dataset.step ?? null,
    held: q ? q.dataset.held !== 'false' : true,
    defect: q?.dataset.defect === 'true',
    instrPx: instr ? parseFloat(getComputedStyle(instr).fontSize) : null,
    labelPx,
    least: least ? { text: least.textContent.trim(), fs: parseFloat(getComputedStyle(least).fontSize), scale: leastM ? Math.hypot(leastM.a, leastM.b) : 1 } : null,
    use: b && bottoms.length ? (Math.max(...bottoms) - b.top) / b.height : null,
    spills,
    text: data.q ?? '',
  };
}

const quantile = (xs, f) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.min(s.length - 1, Math.floor(f * s.length))] : null;
};

function summarise(rows) {
  const qs = rows.filter((x) => x.qPx);
  const labels = rows.filter((x) => x.labelPx);
  const tables = labels.filter((x) => x.fig === 'table');
  const shapes = labels.filter((x) => x.fig !== 'table');
  // Random four-box boards drawn from the renders: biggest question over
  // smallest.
  const ratios = _.times(5000, () => {
    const four = _.sampleSize(qs, 4).map((x) => x.qPx);
    return Math.max(...four) / Math.min(...four);
  });
  const byStep = _.countBy(qs, (x) => x.step ?? 'none');
  const r1 = (v) => (v == null ? null : Math.round(v * 10) / 10);
  return {
    window: `${innerWidth} × ${innerHeight}`,
    renders: rows.length,
    question: { min: r1(_.min(qs.map((x) => x.qPx))), median: r1(quantile(qs.map((x) => x.qPx), 0.5)), max: r1(_.max(qs.map((x) => x.qPx))), byStep },
    notHeld: rows.filter((x) => !x.held).length,
    defects: rows.filter((x) => x.defect).length,
    instrUnderFloor: rows.filter((x) => x.instrPx && x.instrPx < INSTR_FLOOR - 0.01).length,
    labelsUnderFloor: shapes.filter((x) => x.labelPx < LABEL_FLOOR - 0.01).length,
    labelsTotal: shapes.length,
    tablesUnderFloor: tables.filter((x) => x.labelPx < TABLE_FLOOR - 0.01).length,
    tablesTotal: tables.length,
    boxUse: { median: r1(100 * quantile(rows.map((x) => x.use ?? 0), 0.5)), over65: rows.filter((x) => x.use > 0.65).length, over85: rows.filter((x) => x.use > BOX_LIMIT).length },
    spills: rows.filter((x) => x.spills).length,
    boards: {
      medianRatio: r1(quantile(ratios, 0.5)),
      within125: r1((100 * ratios.filter((x) => x <= 1.25).length) / ratios.length),
      within150: r1((100 * ratios.filter((x) => x <= 1.5).length) / ratios.length),
      over2: r1((100 * ratios.filter((x) => x > 2).length) / ratios.length),
    },
  };
}

export default function SizeSweepPage() {
  const [jobs] = useState(() => _.shuffle(_.flatten(_.times(REPS, pairs))));
  const [at, setAt] = useState(0);
  const [ready, setReady] = useState(false);
  const rows = useRef([]);
  const [report, setReport] = useState(null);
  const main = useRef(null);
  const batch = jobs.slice(at, at + 4);
  const [views] = useState(() => new Map());
  const view = (i) => {
    const k = at + i;
    if (!views.has(k)) views.set(k, boxView(...jobs[k]));
    return views.get(k);
  };

  useEffect(() => { loadKatex().then(() => setReady(true)); }, []);

  useLayoutEffect(() => {
    if (!ready || report) return undefined;
    if (at >= jobs.length) {
      const s = summarise(rows.current);
      window.__sweep = { summary: s, rows: rows.current };
      setReport(s);
      return undefined;
    }
    let cancelled = false;
    // Two frames, so KaTeX output and the fit have both settled.
    requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(() => {
      if (cancelled) return;
      [...main.current.querySelectorAll('.slot')].forEach((slot, i) => {
        if (batch[i]) rows.current.push(measure(slot, batch[i], view(i)));
      });
      views.clear();
      setAt((n) => n + 4);
    }, 30)));
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- one batch per step of `at`
  }, [at, ready, report]);

  if (report) {
    return (
      <div style={{ padding: 24, fontFamily: 'Archivo, sans-serif', fontSize: 16 }}>
        <h1 style={{ fontSize: 24 }}>Sizing sweep · {report.window}</h1>
        <pre id="sweep-report">{JSON.stringify(report, null, 2)}</pre>
      </div>
    );
  }

  return (
    <div className="board">
      {/* The real header, so each box is the size it is on a board. */}
      <Header poolSummary={`Sizing sweep: ${Math.min(at, jobs.length)} of ${jobs.length}`} onOpenPool={noop} diffLabel="Core"
        onDiffUp={noop} onDiffDown={noop} clock="05:00" clockExpired={false} onClockChange={noop} onClockFocus={noop}
        onAddMinute={noop} onSubMinute={noop} timerRunning={false} onToggleTimer={noop} onRegenAll={noop}
        revealed={REVEALED} onToggleReveal={noop} onFullscreen={noop} onPrint={noop} />
      <main className="board-main" ref={main}>
        {COLORS.map((c, i) => {
          const job = batch[i];
          const data = job && ready ? view(i) : { topic: '—', instr: '', q: '', a: '' };
          return (
            <Slot key={`${at}-${i}`} label={job ? getSkill(job[0]).topic : '—'} colorVar={c} data={data} revealed={REVEALED}
              onRegenSame={noop} onRegen={noop} onSwap={noop} />
          );
        })}
      </main>
    </div>
  );
}
