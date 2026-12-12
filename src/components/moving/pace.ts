// The pace of everything the scripts time (ARCHITECTURE.md §13.6). The
// stylesheet's durations are the tokens in `app/globals.css`; the few numbers
// here that must agree with them are checked against it by a test
// (tests/site/pace.test.ts), so the two cannot drift apart. Everything starts
// at once, and a script waits only for what it has to.

/** A block moves out of or into a pile (`--t-move`), so words wait this long for it. */
export const MOVE = 480;

/** Resting the pointer on a block this long reads its version in the page. */
export const PEEK_AFTER = 120;
/** Resting on the newest block this long opens the pile by time. */
export const REST = 2000;
/** The pointer must move this far (px) after a press before it is read as reaching. */
export const MOVED = 30;
/** Leafing with the wheel: the distance (px) that makes a step, and the pause after one. */
export const WHEEL_TRAVEL = 50;
export const WHEEL_PAUSE = 220;

/**
 * The flight of a version's new words: they set off one after another over
 * `FLIGHT`, each pixel waits up to `SPREAD`, then crosses in `JOURNEY`, so the
 * last word is home `FLIGHT + SPREAD + JOURNEY` after it set off.
 */
export const EACH = 45;
export const FLIGHT = 750;
export const SPREAD = 260;
export const JOURNEY = 900;
/** A word that has arrived is shown over this long (ms). */
export const SHOW = 400;
export const FLIGHT_END = FLIGHT + SPREAD + JOURNEY;

/** After a version is chosen, its cut words close up once the flight is home. */
export const SETTLE = MOVE + FLIGHT_END + 300;
/** The struck words take about this long to close up (`--t-move` and its delay). */
export const CLOSE = 800;
/** Playing the history through: the next version begins once the last has closed up. */
export const PLAY_STEP = SETTLE + CLOSE;
