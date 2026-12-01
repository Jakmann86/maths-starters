import { useEffect, useState } from 'react';
import { topicGroups, skillsInTopic, getSkill } from '../curriculum/skills.js';
import { panelLayout, packStrands } from '../curriculum/topicPool.js';
import './TopicPanel.css';

// The pool picker (SPEC.md §2.3, §7.2). A full-screen sheet with every topic
// on it at once. On a board each strand is a column of six to eight tiles
// and the tiles stretch so every column ends on the same line; Problem
// solving is a strip under the grid. Below board width the strands are
// packed into fewer columns that scroll.
//
// Tapping a tile adds its topic to the pool or takes it out, and the sheet
// stays open. A strand's heading chooses or clears the whole strand. The +
// on a tile opens a card listing the topic's skills, in the order ↻ cycles
// through them; it does not change the selection.

const STRIP = 'Problem solving';

function Tile({ topic, selected, open, up, onToggle, onOpen }) {
  const ids = skillsInTopic(topic);
  return (
    <div className={`topic-item${selected ? ' is-selected' : ''}`}>
      <button type="button" className="topic-toggle" aria-pressed={selected} onClick={() => onToggle(topic)}>
        <span className="topic-name">{topic}</span>
        <span className="topic-foot">
          <span className="topic-tick">{selected ? '✓' : ''}</span>
          <span className="topic-count">{ids.length} skills</span>
        </span>
      </button>
      <button
        type="button"
        className="topic-expand-btn"
        onClick={(e) => { e.stopPropagation(); onOpen(open ? null : topic); }}
        aria-expanded={open}
        aria-label={`${open ? 'Hide' : 'Show'} ${topic} skills`}
      >
        {open ? '−' : '+'}
      </button>
      {open && (
        // A card over the tiles below (or above, for the bottom half of a
        // column), so opening it never reflows the grid.
        <ol className={`topic-skill-card${up ? ' is-up' : ''}`} onClick={(e) => e.stopPropagation()}>
          {ids.map((id) => <li key={id}>{getSkill(id)?.label ?? id}</li>)}
        </ol>
      )}
    </div>
  );
}

function Strand({ group, selected, openTopic, onToggle, onSetMany, onOpen }) {
  const allOn = group.topics.every((t) => selected.includes(t));
  return (
    <section className="topic-strand">
      <div className="topic-strand-head">
        <span className="topic-strand-label">{group.name}</span>
        <button type="button" className="topic-strand-all" onClick={() => onSetMany(group.topics, !allOn)}>
          {allOn ? 'none' : 'all'}
        </button>
      </div>
      <div className="topic-strand-tiles">
        {group.topics.map((topic, i) => (
          <Tile
            key={topic}
            topic={topic}
            selected={selected.includes(topic)}
            open={openTopic === topic}
            up={i >= group.topics.length / 2}
            onToggle={onToggle}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
}

export default function TopicPanel({ open, selected, onToggle, onSetMany, onSelectAll, onSelectNone, onClose }) {
  const [openTopic, setOpenTopic] = useState(null);
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1920 : window.innerWidth));

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!open) return null;

  const groups = topicGroups();
  const grid = groups.filter((g) => g.name !== STRIP);
  const strip = groups.find((g) => g.name === STRIP);
  const layout = panelLayout(width);
  const columns = layout.even ? grid.map((g) => [g]) : packStrands(groups, layout.columns);
  const count = selected.length;
  const strandProps = { selected, openTopic, onToggle, onSetMany, onOpen: setOpenTopic };

  return (
    <div className="topic-panel-overlay">
      {/* A tap anywhere off a skill card closes it. */}
      <div className="topic-panel-sheet" onClick={() => setOpenTopic(null)}>
        <div className="topic-panel-header">
          <div>
            <div className="topic-panel-eyebrow">Choose the pool</div>
            <div className="topic-panel-title">
              Topics <span className="topic-panel-count">{count ? `${count} chosen` : 'none chosen'}</span>
            </div>
          </div>
          <span className="topic-panel-spacer" />
          <button type="button" className="topic-panel-btn" onClick={onSelectAll}>All</button>
          <button type="button" className="topic-panel-btn" onClick={onSelectNone}>Clear</button>
          <button type="button" className="topic-panel-btn topic-panel-btn--primary" onClick={onClose}>Done</button>
        </div>

        {count === 0 && (
          // An empty pool draws from every topic (topicPool.js). Saying so
          // here, rather than ticking every box, keeps the first tap meaning
          // "this one".
          <div className="topic-panel-note">
            Nothing chosen, so the board draws from every topic. Tap the topics you want.
          </div>
        )}

        <div className={`topic-panel-body${layout.even ? ' is-even' : ''}`} style={{ '--cols': columns.length }}>
          <div className="topic-columns">
            {columns.map((col, ci) => (
              <div key={ci} className="topic-column">
                {col.map((g) => <Strand key={g.name} group={g} {...strandProps} />)}
              </div>
            ))}
          </div>
          {layout.even && strip && (
            <div className="topic-strip">
              <span className="topic-strand-label">{strip.name}</span>
              {strip.topics.map((topic) => (
                <Tile
                  key={topic}
                  topic={topic}
                  selected={selected.includes(topic)}
                  open={openTopic === topic}
                  up
                  onToggle={onToggle}
                  onOpen={setOpenTopic}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
