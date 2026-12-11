// The table standard (DESIGN.md "Sizing standard", rules 3 and 4). A table's
// size comes from its grid, never from a width cap: text 24px, rows 42px,
// and every column the width its longest entry needs: 56px for 2 characters
// or fewer, 100px for 3 to 5, 160px for 6 to 10. A cell of words over 10
// characters goes on two lines (cellLines), and its row is 70px. All in px at 1920 × 1080,
// drawn in cqh of the slot so they scale with the screen. Shared by
// Figure.jsx, which draws the table, and Slot.jsx, which places it: a table
// up to 580px wide sits beside the question; a wider one takes the full
// width of the box, with the question under it.

import { SLOT_HEIGHT } from './typeSizing.js';

export const TABLE_TEXT = 24;
export const TABLE_ROW = 42;
// A row holding a two-line cell: two lines of 24px text, 28px apart.
export const TABLE_ROW_2 = 70;
export const TABLE_LINE = 28;
export const TABLE_BESIDE = 580;

// A cell of words longer than 10 characters ("Cumulative frequency",
// "Number of people at the station") is set on two lines, broken at the
// space nearest its middle, so it does not set the width of every column.
// Only words: a cell with a digit in it ("20 ≤ t < 30", "5 km") stays whole.
export function cellLines(text) {
  const t = String(text ?? '');
  if (t.length <= 10 || /\d/.test(t) || !t.includes(' ')) return [t];
  const mid = t.length / 2;
  let at = -1;
  for (let i = 0; i < t.length; i += 1) if (t[i] === ' ' && (at < 0 || Math.abs(i - mid) < Math.abs(at - mid))) at = i;
  return [t.slice(0, at), t.slice(at + 1)];
}

// Past 10 characters the rule gives no width: such a column grows by the
// width of a character at 24px, so its entry still fits.
const columnWidth = (chars) => (chars <= 2 ? 56 : chars <= 5 ? 100 : chars <= 10 ? 160 : 160 + (chars - 10) * 13);

// A table headed down its side ('column' or 'both') keeps that column of
// names apart: "Temperature (°C)" beside six two-digit readings would
// otherwise set every column 238px wide and the table at 1,666px. The names
// take the width their longest needs; the data columns share one width,
// set by their longest entry.
export function tableLayout(fig) {
  const rows = fig?.rows ?? [];
  const sol = fig?.solution ?? [];
  const side = fig?.header === 'column' || fig?.header === 'both';
  // A cell's width is set by its longer line.
  const len = (c) => Math.max(...cellLines(c).map((l) => l.length));
  // Sized to the solution as well, so a table does not widen on reveal.
  const column = (j) => [...rows.map((r) => r[j]), ...sol.map((r) => r?.[j])];
  const n = rows[0]?.length ?? 0;
  const dataCells = (side ? [...Array(Math.max(n - 1, 0)).keys()].map((j) => j + 1) : [...Array(n).keys()]).flatMap(column);
  const col = columnWidth(Math.max(1, ...dataCells.map(len)));
  const first = side ? columnWidth(Math.max(1, ...column(0).map(len))) : col;
  const widths = [...Array(n).keys()].map((j) => (j === 0 ? first : col));
  const width = widths.reduce((a, b) => a + b, 0);
  // A row is two lines tall if any cell in it is, counting the solution, so
  // the table does not grow on reveal.
  const rowHeights = rows.map((r, i) => ([...r, ...(sol[i] ?? [])].some((c) => cellLines(c).length > 1) ? TABLE_ROW_2 : TABLE_ROW));
  const height = rowHeights.reduce((a, b) => a + b, 0);
  return { widths, width, height, rowHeights, band: width > TABLE_BESIDE };
}

/** A length in px at 1920 × 1080, as cqh of the slot. */
export const slotPx = (v) => `${+((100 * v) / SLOT_HEIGHT).toFixed(3)}cqh`;
