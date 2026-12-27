// One agent as the office knows them: who they are, what they are doing, and the
// log of the work they have done. No picture of them lives here. The 2D office
// (src/office2d/view.js) and the panels (src/ui/overlay.js) read these fields and
// draw them however they like.

import { randomDrink } from './drinks.js';
import { planTally } from './steps.js';

const HISTORY_CAP = 40;
export const HISTORY_SHOWN = 10;

export class AgentState {
  constructor({
    id, name, color = 0x6fb1e0, colorLabel = null, avatar = null, drink = randomDrink(),
    source = null, variant = null,
  }) {
    this.id = id;
    this.name = name;
    this.color = color;
    // What the colour was called where it came from (`teal`, `#c1440e`) when it was
    // somebody's choice rather than the palette's. Null for everybody else.
    this.colorLabel = colorLabel;
    // A URL to a picture of this agent, when their harness sent one up.
    this.avatar = avatar;
    this.drink = drink;
    this.source = source;
    this.variant = variant;
    this.status = 'idle';
    // The running headline: what the panels and the desk say they are on. It is
    // retitled as they go ("Looking up: …"), which is why the log below keeps the
    // piece of work under a label of its own.
    this.job = null;
    // Which part of the round is in hand, and the checklist it came from. Both are
    // null for nearly everybody.
    this.step = null;
    this.plan = null;
    // Every job in order, oldest first. The newest may still be open.
    this.history = [];
  }

  setName(name) { if (name) this.name = name; }

  setColor(color, label = null) {
    if (color == null) return;
    this.color = color;
    this.colorLabel = label;
  }

  setAvatar(avatar) { this.avatar = avatar ?? null; }

  setStatus(status) {
    if (this.status === status) return false;
    this.status = status;
    return true;
  }

  // --- Work log ------------------------------------------------------------

  /** The job currently in flight, if any. */
  openJob() {
    const last = this.history[this.history.length - 1];
    return last && last.outcome === 'active' ? last : null;
  }

  /** Label of the job in flight, which is what gets reported when it is binned. */
  currentJobLabel() { return this.openJob()?.label ?? null; }

  /**
   * Start logging a job. Announcing the job already in flight again (which a feed
   * does after a look-up) is a no-op, so one job never shows up as two entries.
   */
  beginJob(label) {
    if (!label) return;
    const open = this.openJob();
    if (open) {
      if (open.label === label) return;
      // A new job displaced one that never reported an outcome.
      open.outcome = 'done';
      open.endedAt = Date.now();
    }
    this.history.push({ label, outcome: 'active', startedAt: Date.now(), endedAt: null });
    if (this.history.length > HISTORY_CAP) this.history.shift();
  }

  /**
   * Retitle the job in flight without opening a new entry: they were already logged
   * as starting work, and this is what the work turned out to be.
   */
  renameOpenJob(label) {
    const open = this.openJob();
    if (!open || !label) return false;
    open.label = label;
    this.job = label;
    return true;
  }

  /** Retitle the most recent job, but never an unrelated older entry. */
  retitleLatestJob(label, expected = null) {
    const latest = this.history[this.history.length - 1];
    if (!latest || !label || (expected && latest.label !== expected)) return false;
    latest.label = label;
    this.job = label;
    return true;
  }

  /** Close out the job in flight. `outcome` is 'done' or 'error'. */
  finishJob(outcome = 'done') {
    const open = this.openJob();
    if (!open) return null;
    open.outcome = outcome;
    open.endedAt = Date.now();
    return open;
  }

  /** Most recent entries, newest first. */
  recentJobs(limit = HISTORY_SHOWN) {
    return this.history.slice(-limit).reverse();
  }

  /**
   * Which part of the round is in hand, and the checklist behind it.
   *
   * Touches neither the job log nor the status: a step is a label. The one thing it
   * writes is the tally and a copy of the checklist onto the open log entry, because
   * the live plan is cleared when the turn ends and "Recent jobs" still has to show
   * which parts passed.
   *
   * @param {?object} step  the open step, or null for none
   * @param {?object} [plan]  the checklist; omit to leave the current one alone
   */
  setStep(step, plan) {
    this.step = step ?? null;
    if (plan !== undefined) this.plan = plan ?? null;
    if (!this.plan) return;
    const open = this.openJob();
    if (!open) return;
    open.steps = planTally(this.plan);
    open.plan = {
      items: this.plan.items.map((entry) => ({ ...entry })),
      more: this.plan.more ?? 0,
    };
  }
}
