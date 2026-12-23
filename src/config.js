// Shared status and job palettes for Crew Office: what an agent is doing, and what
// became of a piece of work, as colours and labels the panels and the 2D view agree on.

/**
 * What an agent is doing, in four families.
 *
 * A status answers two questions at once — "is this one busy?" and "busy doing
 * what?" — and the palette now says so: one hue per family, and shades of it for
 * the members. Idle is grey whatever kind of idle it is, work is green whether
 * it is typing, reading or blocked, and moving is blue for both walks and dances.
 * You can read the office at a glance from the colours without knowing a label.
 *
 * Delivering is the exception, deliberately: success is the family's violet, but
 * a binned job keeps the red that every screen in the world uses for a bad end.
 * The grouping in the legend carries the kinship there, rather than the hue.
 *
 * This is the single source of truth — STATUS_COLORS and STATUS_LIST below are
 * derived from it, so a new status is added in exactly one place.
 */
export const STATUS_GROUPS = [
  {
    key: 'idle', label: 'Idle', color: 0x9aa1a9,
    statuses: [
      // `bare` marks a family's plain case: the one its heading already names, so
      // it is counted under "Idle" and given no row of its own. A row reading
      // "idle · nothing on" was the label saying the same thing twice.
      { key: 'idle', label: 'nothing on', color: 0x9aa1a9, bare: true },
      { key: 'resting', label: 'resting', color: 0x78848f },
      // `alone` is the word for a panel that shows the status by itself, where the
      // family heading is not there to lean on: a legend row under "Idle" reads
      // "drink" perfectly well, and a roster row reading "Drink" does not. Only
      // this one needs it — everywhere else the legend's word capitalises into a
      // sentence about a person unchanged, which is what keeps the two panels
      // saying the same word for the same dot.
      { key: 'drinking', label: 'drink', color: 0xc2c9cf, alone: 'Getting a drink' },
    ],
  },
  {
    key: 'working', label: 'Working', color: 0x59b36f,
    statuses: [
      { key: 'working', label: 'writing', color: 0x59b36f },
      { key: 'researching', label: 'researching', color: 0x3f9f8e },
      { key: 'waiting', label: 'waiting', color: 0x9fbf5e },
    ],
  },
  {
    key: 'delivering', label: 'Delivering', color: 0xb489e0,
    statuses: [
      { key: 'delivering', label: 'success', color: 0xb489e0 },
      { key: 'error', label: 'error', color: 0xe06767 },
    ],
  },
  {
    key: 'moving', label: 'Moving', color: 0x6fb1e0,
    statuses: [
      { key: 'walking', label: 'walking', color: 0x6fb1e0 },
      { key: 'dancing', label: 'dancing', color: 0x4688ec },
    ],
  },
];

/** Every status, flattened, in legend order. */
export const STATUS_LIST = STATUS_GROUPS.flatMap((g) => g.statuses.map((s) => s.key));

/** Status -> color. Derived from STATUS_GROUPS; do not edit by hand. */
export const STATUS_COLORS = Object.fromEntries(
  STATUS_GROUPS.flatMap((g) => g.statuses.map((s) => [s.key, s.color]))
);

const STATUS_INDEX = new Map(
  STATUS_GROUPS.flatMap((g) => g.statuses.map((s) => [s.key, { group: g, status: s }]))
);

/**
 * A status in one word: "Writing", "Researching", "Delivered".
 *
 * One word, because the family is already on the row in colour — the lozenge
 * beside the name is the green of Working — and the specific word implies it
 * anyway. This used to name the family first and shade it second, which wrote
 * the state twice ("Working · writing") and pushed the job title that follows
 * it onto a second line for nothing.
 *
 * A lone member speaks for its whole family, as does a family's plain
 * case ("Idle"), and an unknown status is passed through rather than swallowed —
 * a harness inventing a word should show up as that word, not as a blank.
 *
 * The legend keeps the short lowercase labels: its rows sit indented under the
 * family heading, which is the one place the family word is not a repetition.
 */
export function statusLabel(key) {
  const found = STATUS_INDEX.get(key);
  if (!found) return key ?? '';
  const { group, status } = found;
  if (group.statuses.length === 1 || status.bare) return group.label;
  return status.alone ?? status.label[0].toUpperCase() + status.label.slice(1);
}

/**
 * Job-log outcomes: a warm ramp, and warm on purpose.
 *
 * These describe a piece of work, not a person, and the two vocabularies used to
 * be told apart only by a comment — the log's three colours were literally the
 * status palette's walking blue, working green and error red, so a green dot
 * meant "this agent is typing" in one panel and "this job is finished" in the
 * one below it. Paper is warm here and people are cool, and nothing in the
 * status palette is amber, tan or rust.
 */
export const JOB_COLORS = {
  active: '#e8ab52',    // open, still warm
  done: '#ab7f57',      // settled
  error: '#a85a33',     // binned
};
