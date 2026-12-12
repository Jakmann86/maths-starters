import { useEffect, useRef, useState } from 'react';
import { topicGroups, skillsInTopic, getSkill, OPT_IN, STRANDS } from '../curriculum/skills.js';
import { panelLayout, packStrands } from '../curriculum/topicPool.js';
import { searchTopics } from '../lib/topicSearch.js';
import './TopicPanel.css';

// The pool picker (SPEC.md §2.3, §7.2). A full-screen sheet with every topic
// on it at once. On a board each strand is a column of six to eight tiles
// and the tiles stretch so every column ends on the same line; Problem
// solving is a strip under the grid. Below board width the strands are
// packed into fewer columns that scroll.
//
// Tapping a tile adds its topic to the pool or takes it out, and the sheet
// stays open. A strand's heading chooses or clears the whole strand. The +
// on a tile opens a card listing the topic's skills, in the order › steps through
// through them; it does not change the selection.
//
// The search box dims every tile that does not match, in place, so nothing
// moves (DESIGN.md, sizing standard, rule 9). It reads skill names too: a
// tile lit by one of its skills names that skill where its count was.

const STRIP = 'Problem solving';

// A strand's colour, by its place in STRANDS (--strand-1 to --strand-8 in
// index.css), so it follows the strand wherever the panel packs it. A topic
// in "Other" has none and keeps the ink rule.
const strandColour = (name) => {
  const i = STRANDS.findIndex((s) => s.name === name);
  return i < 0 ? undefined : { '--s': `var(--strand-${i + 1})` };
};

// Break points for a topic name too long for a compact tile's line. The
// browser will not hyphenate a capitalised word on its own.
const SOFT = { Transformations: 'Trans\u00ADfor\u00ADma\u00ADtions' };

const skillLabels = (topic) => skillsInTopic(topic).map((id) => getSkill(id)?.label ?? id);

function Tile({ topic, selected, open, up, match, onToggle, onOpen }) {
  const ids = skillsInTopic(topic);
  const dim = match && !match.hit;
  const named = match?.skills ?? [];
  return (
    <div className={`topic-item${selected ? ' is-selected' : ''}${dim ? ' is-dim' : ''}${match?.hit ? ' is-lit' : ''}`}>
      <button type="button" className="topic-toggle" aria-pressed={selected} onClick={() => onToggle(topic)}>
        <span className="topic-name">{SOFT[topic] ?? topic}</span>
        <span className="topic-foot">
          <span className="topic-tick">{selected ? '✓' : ''}</span>
          {named.length
            ? <span className="topic-hit">{named[0]}{named.length > 1 ? ` +${named.length - 1}` : ''}</span>
            : <span className="topic-count">{ids.length} skills</span>}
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
          {ids.map((id) => {
            const label = getSkill(id)?.label ?? id;
            return <li key={id} className={named.includes(label) ? 'is-hit' : undefined}>{label}</li>;
          })}
        </ol>
      )}
    </div>
  );
}

function Strand({ group, selected, openTopic, matches, onToggle, onSetMany, onOpen }) {
  // A strand's all / none leaves an opt-in topic (Beyond IGCSE) alone: it is
  // only ever chosen by its own tile.
  const many = group.topics.filter((t) => !OPT_IN.includes(t));
  const allOn = many.every((t) => selected.includes(t));
  return (
    <section className="topic-strand" style={strandColour(group.name)}>
      <div className="topic-strand-head">
        <span className="topic-strand-label">{group.name}</span>
        <button type="button" className="topic-strand-all" onClick={() => onSetMany(many, !allOn)}>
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
            match={matches?.[topic]}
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
  const [query, setQuery] = useState('');
  const bodyRef = useRef(null);
  const [width, setWidth] = useState(() => (typeof window === 'undefined' ? 1920 : window.innerWidth));

  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Below board width the sheet may scroll, so the first lit tile is brought
  // into view. On a board everything is already on screen.
  useEffect(() => {
    const { even, compact } = panelLayout(width);
    if (!query.trim() || (even && !compact)) return;
    bodyRef.current?.querySelector('.topic-item.is-lit')?.scrollIntoView({ block: 'nearest' });
  }, [query, width]);

  if (!open) return null;

  const groups = topicGroups();
  const grid = groups.filter((g) => g.name !== STRIP);
  const strip = groups.find((g) => g.name === STRIP);
  const layout = panelLayout(width);
  const columns = layout.even ? grid.map((g) => [g]) : packStrands(groups, layout.columns);
  const count = selected.length;
  const matches = searchTopics(query, groups.flatMap((g) => g.topics), skillLabels);
  const found = matches ? Object.values(matches).filter((m) => m.hit).length : 0;
  const strandProps = { selected, openTopic, matches, onToggle, onSetMany, onOpen: setOpenTopic };
  // The search is for this visit: Done clears it, so the sheet opens whole.
  const close = () => { setQuery(''); setOpenTopic(null); onClose(); };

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
          <div className="topic-search">
            <input
              type="search"
              className="topic-search-input"
              placeholder="Find a topic or skill"
              aria-label="Find a topic or skill"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Escape') setQuery(''); }}
              onClick={(e) => e.stopPropagation()}
            />
            {matches && (
              <span className="topic-search-count" aria-live="polite">
                {found ? `${found} ${found === 1 ? 'topic' : 'topics'}` : 'No match'}
              </span>
            )}
          </div>
          <span className="topic-panel-spacer" />
          <button type="button" className="topic-panel-btn" onClick={onSelectAll}>All</button>
          <button type="button" className="topic-panel-btn" onClick={onSelectNone}>Clear</button>
          <button type="button" className="topic-panel-btn topic-panel-btn--primary" onClick={close}>Done</button>
        </div>

        {count === 0 && (
          // An empty pool draws from every topic (topicPool.js). Saying so
          // here, rather than ticking every box, keeps the first tap meaning
          // "this one".
          <div className="topic-panel-note">
            Nothing chosen, so the board draws from every topic. Tap the topics you want.
          </div>
        )}

        <div ref={bodyRef} className={`topic-panel-body${layout.even ? ' is-even' : ''}${layout.compact ? ' is-compact' : ''}`} style={{ '--cols': columns.length }}>
          <div className="topic-columns">
            {columns.map((col, ci) => (
              <div key={ci} className="topic-column">
                {col.map((g) => <Strand key={g.name} group={g} {...strandProps} />)}
              </div>
            ))}
          </div>
          {layout.even && strip && (
            <div className="topic-strip" style={strandColour(strip.name)}>
              <span className="topic-strand-label">{strip.name}</span>
              {strip.topics.map((topic) => (
                <Tile
                  key={topic}
                  topic={topic}
                  selected={selected.includes(topic)}
                  open={openTopic === topic}
                  up
                  match={matches?.[topic]}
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
