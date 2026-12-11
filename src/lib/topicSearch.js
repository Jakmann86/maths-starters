// Search in the topic panel (SPEC.md §7.2, DESIGN.md sizing standard rule
// 9). A teacher thinks "we did cones this week", and Cones lives inside
// Volume and Surface area, so a search reads the skill names as well as the
// topic names. Pure: the panel passes in what it shows.

// Lower case, accents dropped, anything that is not a letter or a digit a
// space: "Pythagoras'" finds "Pythagoras", "nth term" finds "nth-term".
export const fold = (s) => String(s)
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

// Every word of the query starts a word of one name. Words, not the phrase,
// so "area circle" finds "Area of a circle"; the start of a word, so "cone"
// finds "Cones" but not "economy", and "pyth" is enough for Pythagoras.
const has = (text, words) => {
  const t = ` ${fold(text)}`;
  return words.every((w) => t.includes(` ${w}`));
};

// For each topic: null when the query is empty (nothing dims), otherwise
// { hit, skills }. `hit` says the tile stays lit; `skills` lists the labels
// of the skills that matched when the topic's own name did not, so the tile
// can say which skill it was.
export function searchTopics(query, topics, skillLabels) {
  const words = fold(query).split(' ').filter(Boolean);
  if (!words.length) return null;
  const out = {};
  topics.forEach((topic) => {
    if (has(topic, words)) { out[topic] = { hit: true, skills: [] }; return; }
    const skills = skillLabels(topic).filter((label) => has(label, words));
    out[topic] = { hit: skills.length > 0, skills };
  });
  return out;
}
