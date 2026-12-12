import { useCallback, useEffect, useRef, useState } from 'react';
import Header from './Header.jsx';
import Slot from './Slot.jsx';
import ErrorBoundary from './ErrorBoundary.jsx';
import TopicPanel from './TopicPanel.jsx';
import PrintSheet from '../print/PrintSheet.jsx';
import { skillsInTopic, nextSkillInTopic, prevSkillInTopic, everydayTopics } from '../curriculum/skills.js';
import { loadPool, savePool, togglePool, setPoolTopics, drawBoxTopics, pickSwapTopic } from '../curriculum/topicPool.js';
import { preloadKatex } from '../lib/katexLoader.js';
import { boxView } from '../lib/safeGenerate.js';
import './Board.css';

const SLOT_COLORS = ['var(--slot-1)', 'var(--slot-2)', 'var(--slot-3)', 'var(--slot-4)'];
const DIFF = ['Foundation', 'Core', 'Stretch', 'Mixed'];
const BANDS = ['foundation', 'core', 'stretch'];
// In Mixed the four boxes ramp in reading order, so the last box is always the
// hard one. Fixed rather than random: a teacher should be able to say "box 4
// is the stretch" and be right every time.
const MIXED = ['foundation', 'core', 'core', 'stretch'];
// The board opens on Core (an index into DIFF).
const INITIAL_DIFF = 1;
const bandFor = (diff, i) => (diff === 3 ? MIXED[i] : BANDS[diff]);

// A generator that throws on every try leaves its box empty with a note
// (Slot.jsx), not the board blank: the teacher presses # for another.
const slotData = (skillId, band) => boxView(skillId, band);

// A fresh draw: 4 topics at random from the pool (SPEC.md §1, §5), each starting at its topic's first skill.
// Used on mount and by "New questions" — every draw is independent, no memory of
// the previous one.
function drawBoxes(pool, diff) {
  return drawBoxTopics(pool, everydayTopics()).map((topic, i) => {
    const skillId = skillsInTopic(topic)[0];
    return { topic, skillId, data: slotData(skillId, bandFor(diff, i)) };
  });
}

// Re-rolls every box's question at the given difficulty without touching
// topic or skill selection — used by the difficulty stepper (fresh numbers
// at the new band, same skills).
/** A box's skill's place in its topic, for the eyebrow's "n of N". */
function placeInTopic(box) {
  if (!box) return null;
  const ids = skillsInTopic(box.topic);
  const n = ids.indexOf(box.skillId) + 1;
  return n ? { n, of: ids.length } : null;
}

function refreshBoxes(boxes, diff) {
  return boxes.map((b, i) => ({ ...b, data: slotData(b.skillId, bandFor(diff, i)) }));
}

function PrintFailed({ onClose }) {
  return (
    <div className="print-failed" role="alert">
      <span>The print sheet didn’t load.</span>
      <button type="button" onClick={onClose}>Back to the board</button>
    </div>
  );
}

export default function Board() {
  const [state, setState] = useState({
    boxes: [],
    pool: [],
    revealed: false,
    diff: INITIAL_DIFF,
    seconds: 300,
    running: false,
  });
  const [panelOpen, setPanelOpen] = useState(false);
  const [printOpen, setPrintOpen] = useState(false);
  const closePrint = useCallback(() => setPrintOpen(false), []);

  const { boxes, revealed, diff, seconds, running, pool } = state;

  // Questions are generated here in the handlers, from the current state,
  // never inside a setState updater: React runs updaters twice in development
  // (StrictMode), which generated every question twice. An updater only
  // merges in what the handler has already built.
  const setBox = (i, box) => setState((s) => {
    const next = s.boxes.slice();
    next[i] = box;
    return { ...s, boxes: next };
  });

  const regenAll = useCallback(() => {
    const fresh = drawBoxes(pool, diff);
    setState((s) => ({ ...s, revealed: false, boxes: fresh }));
  }, [pool, diff]);

  // › and ‹: the next or previous skill in the box's topic, in catalogue
  // order, wrapping at either end.
  const stepSkill = (i, step) => {
    const { topic, skillId: current } = boxes[i];
    const skillId = (step > 0 ? nextSkillInTopic : prevSkillInTopic)(topic, current);
    setBox(i, { topic, skillId, data: slotData(skillId, bandFor(diff, i)) });
  };

  const regenSame = (i) => {
    const { topic, skillId } = boxes[i];
    setBox(i, { topic, skillId, data: slotData(skillId, bandFor(diff, i)) });
  };

  const swapOne = (i) => {
    const otherTopics = boxes.filter((_b, idx) => idx !== i).map((b) => b.topic);
    const topic = pickSwapTopic(pool, everydayTopics(), boxes[i].topic, otherTopics);
    const skillId = skillsInTopic(topic)[0];
    setBox(i, { topic, skillId, data: slotData(skillId, bandFor(diff, i)) });
  };

  const setDiff = (delta) => {
    const next = Math.min(DIFF.length - 1, Math.max(0, diff + delta));
    const fresh = refreshBoxes(boxes, next);
    setState((s) => ({ ...s, diff: next, revealed: false, boxes: fresh }));
  };

  // Toggling only changes the pool; the board is redrawn when the panel
  // closes (closePool), not on every tap while the teacher is still adjusting
  // the set. The panel stays open on tap so multiple topics can be toggled in
  // one visit.
  const changePool = (next) => {
    savePool(next);
    setState((s) => ({ ...s, pool: next }));
  };
  const toggleTopic = (topicName) => changePool(togglePool(pool, topicName));
  const setTopics = (names, on) => changePool(setPoolTopics(pool, names, on));
  const selectAllTopics = () => changePool(everydayTopics());
  const selectNoneTopics = () => changePool([]);

  // Done draws a fresh four if the selection changed. Leaving the old boxes up
  // until "New questions" showed topics the teacher had just unticked, which read
  // as the panel not taking.
  const poolAtOpen = useRef(pool);
  const openPool = () => {
    poolAtOpen.current = pool;
    setPanelOpen(true);
  };
  const closePool = () => {
    setPanelOpen(false);
    const was = poolAtOpen.current;
    if (was.length !== pool.length || !pool.every((t) => was.includes(t))) regenAll();
  };

  // Fetch KaTeX up front rather than on the first surd — most boards hit it.
  useEffect(() => { preloadKatex(); }, []);

  // StrictMode also mounts effects twice in development. The ref keeps the
  // first board from being thrown away and drawn again.
  const drawn = useRef(false);
  useEffect(() => {
    if (drawn.current) return;
    drawn.current = true;
    const saved = loadPool();
    const first = drawBoxes(saved, INITIAL_DIFF);
    setState((s) => ({ ...s, pool: saved, boxes: first }));
  }, []);

  useEffect(() => {
    const id = setInterval(() => {
      setState((s) => (s.running && s.seconds > 0 ? { ...s, seconds: s.seconds - 1 } : s));
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const handler = (e) => {
      if (panelOpen || printOpen) return;
      if (e.target && e.target.tagName === 'INPUT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setState((s) => ({ ...s, revealed: !s.revealed }));
      }
      if (e.key === 'r') regenAll();
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [panelOpen, printOpen, regenAll]);

  const total = everydayTopics().length;
  const poolSummary = (pool.length === 0 || pool.length === total)
    ? 'All topics'
    : `${pool.length} topic${pool.length === 1 ? '' : 's'}`;
  const mm = String(Math.floor(seconds / 60)).padStart(2, '0');
  const ss = String(seconds % 60).padStart(2, '0');

  const handleClockChange = (e) => {
    const raw = String(e.target.value).replace(/[^0-9:]/g, '');
    const parts = raw.split(':');
    const secs = parts.length > 1
      ? parseInt(parts[0] || '0', 10) * 60 + parseInt(parts[1] || '0', 10)
      : parseInt(parts[0] || '0', 10) * 60;
    setState((s) => ({ ...s, seconds: Math.max(0, Math.min(5999, Number.isNaN(secs) ? 0 : secs)), running: false }));
  };

  const handleClockFocus = (e) => {
    setState((s) => ({ ...s, running: false }));
    e.target.select();
  };

  const handleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  };

  return (
    <div className="board">
      <Header
        poolSummary={poolSummary}
        onOpenPool={openPool}
        diffLabel={DIFF[diff]}
        onDiffUp={() => setDiff(1)}
        onDiffDown={() => setDiff(-1)}
        clock={`${mm}:${ss}`}
        clockExpired={seconds === 0}
        onClockChange={handleClockChange}
        onClockFocus={handleClockFocus}
        onAddMinute={() => setState((s) => ({ ...s, seconds: Math.min(5999, s.seconds + 60) }))}
        onSubMinute={() => setState((s) => ({ ...s, seconds: Math.max(0, s.seconds - 60) }))}
        timerRunning={running}
        onToggleTimer={() => setState((s) => ({ ...s, running: !s.running }))}
        onRegenAll={regenAll}
        revealed={revealed}
        onToggleReveal={() => setState((s) => ({ ...s, revealed: !s.revealed }))}
        onFullscreen={handleFullscreen}
        onPrint={() => setPrintOpen(true)}
      />

      <main className="board-main">
        {SLOT_COLORS.map((colorVar, i) => (
          <Slot
            key={i}
            label={boxes[i]?.topic ?? '—'}
            colorVar={colorVar}
            data={boxes[i]?.data || { topic: '—', instr: '', q: '', a: '' }}
            revealed={revealed}
            place={placeInTopic(boxes[i])}
            onRegenSame={() => regenSame(i)}
            onPrev={() => stepSkill(i, -1)}
            onNext={() => stepSkill(i, 1)}
            onSwap={() => swapOne(i)}
          />
        ))}
      </main>

      <TopicPanel
        open={panelOpen}
        selected={pool}
        onToggle={toggleTopic}
        onSetMany={setTopics}
        onSelectAll={selectAllTopics}
        onSelectNone={selectNoneTopics}
        onClose={closePool}
      />

      {/* What is printed is what is on the board: each box's skill at that
          box's band, opening with the board's own four questions. */}
      {/* A print screen that fails to draw closes back to the board. */}
      <ErrorBoundary name="print" resetKey={printOpen} fallback={<PrintFailed onClose={closePrint} />}>
        <PrintSheet
          open={printOpen}
          boxes={boxes.map((b, i) => ({ skillId: b.skillId, band: bandFor(diff, i), view: b.data }))}
          onClose={closePrint}
        />
      </ErrorBoundary>
    </div>
  );
}
