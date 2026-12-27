// The office's own dice: the choices nobody needs to be able to reproduce —
// which drink an agent fetches, how long a pause runs, what the test data says
// next. Nobody will ever ask for that moment back, so these draws come straight
// off the global `Math.random`.
//
// Stating them once is mostly about reading: `chance(P_BREAK)` says what the
// number is for, where `Math.random() < P_BREAK` says how it is computed.
//
// `Math.random` is read at call time, never captured, so a test that replaces
// it with a seeded stream after this module is imported still gets its way.

/** One of these, evenly. `undefined` from an empty list, as the index says. */
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

/** True with probability `p`. */
export const chance = (p) => Math.random() < p;

/**
 * A whole number in [lo, hi], both ends included. An inverted range is a bug in
 * the caller and reads like one: `whole(3, 1)` is 3 or 2.
 */
export const whole = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));

/** `base`, plus up to `span` more: a jitter on top of a floor. */
export const spread = (base, span) => base + Math.random() * span;

/** Somewhere in [lo, hi). */
export const between = (lo, hi) => lo + Math.random() * (hi - lo);
