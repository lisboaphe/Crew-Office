// Everybody in the office and what they are doing, worked out from feed events.
//
// Events arrive from one or more feeds (src/data/feeds.js). `handleEvent` takes the
// SourceDef each came in on as well as the event, because an office can be filled by
// several sources at once and which harness an agent belongs to is a fact about them.
//
// Nothing here draws anything or knows where anybody stands. The 2D office reads each
// agent's `status` and `job` and decides the picture; the panels read `roster()` and
// the mailbox log. What this module owns is the order things happen in: a status
// that a person would take a moment over (binning failed work, posting finished work,
// a look-up, a coffee) is held for a short beat on the office's own clock, so the
// panels and the picture see it before the next status replaces it.
//
// Event shape (identical for every source):
//   { type:'spawn',    id, name, actor?, color?, colorLabel?, avatar?, variant? }
//   { type:'rename',   id, name }
//   { type:'recolor',  id, color, colorLabel? }
//   { type:'avatar',   id, avatar }
//   { type:'status',   id, status:'working'|'waiting'|'delivering'|'error'|'idle' }
//   { type:'job',      id, job }
//   { type:'retitle',  id, job, from? }
//   { type:'step',     id, step:{ id, title, index, of }|null, plan? }
//   { type:'research', id, topic?, scope:'graph'|'web' }
//   { type:'activity', id, activity:'drink'|'couch'|'dance' }
//   { type:'mail',     job, forId?, arrival?:'letter'|'package', plan? }
//     A request. It lands in the mailbox at once, and its title is read onto the
//     agent's job when they next set to work (see `_collect`).
//   { type:'dispatch', id, summary? }   the job is finished and closes as done
//   { type:'exit',     id }              one session ended; the last one sends them home
//   { type:'despawn',  id }              immediate removal

import { AgentState } from './agent-state.js';
import { SHIRT_PALETTE } from './colour.js';
import { pick } from '../dice.js';
import { Post, arrivalFor } from './post.js';
import { PILOT_HOLD, PILOT_PART, pilotAction, pilotPlan } from './pilot.js';

/**
 * How long each status that stands for something being done is held, in seconds.
 * Long enough to be read on the roster and seen in the picture.
 */
export const BEATS = {
  error: 1.6,      // the moment it goes wrong, before the job closes as an error
  dispatch: 1.6,   // posting finished work, before the job closes as done
  postRun: 1.6,    // a push or a commit mid-job, before going back to work
  research: 4,     // reading or searching, before going back to work
  drink: 8,
  couch: 20,
  dance: 3.4,
};

/**
 * The events a hand on a pilot button outranks: the feed's opinion of what an agent is
 * doing. Who they are (a rename, a colour, a face) still lands, and so does going home.
 */
const HAND_HELD = new Set(['status', 'job', 'step', 'research', 'activity', 'dispatch']);

const wallClock = () => globalThis.performance?.now?.() ?? Date.now();

// The steps of a timeline. A step is a status to take, a pause, or something to do.
const status = (s) => ({ status: s });
const hold = (seconds) => ({ hold: seconds });
const act = (fn) => ({ act: fn });

export class OfficeState {
  constructor({ now = wallClock } = {}) {
    this.agents = new Map();     // character id -> { agent, jobs, steps, pilot, ... }
    // Which character a session's events belong to: session id -> character id. One
    // person can run several sessions at once, and they are one colleague with two jobs.
    this.jobOwner = new Map();
    // `<source id>|<actor>` -> character id, so the second session of an actor already in
    // the room finds them. Keyed on the source too: two harnesses may each have an agent
    // of the same name, and they are not the same person.
    this.byActor = new Map();
    this.listeners = new Set();
    this.feedListeners = new Set();
    // What is in the mailbox and whose it is, oldest first.
    this.post = new Post();
    this.now = now;
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  _emitChange() { const r = this.roster(); for (const fn of this.listeners) fn(r); }

  /**
   * Subscribe to mailbox traffic. Entries are
   *   { kind: 'delivery'|'collected'|'removal', job, at, by?, for?, forColor?, arrival?, pending }
   * Names rather than ids, because an entry is a record of a moment and should still
   * read right after the agent has gone home.
   */
  onFeed(fn) { this.feedListeners.add(fn); return () => this.feedListeners.delete(fn); }
  _emitFeed(entry) {
    const full = { ...entry, at: entry.at ?? Date.now(), pending: this.post.size };
    for (const fn of this.feedListeners) fn(full);
  }

  roster() {
    return [...this.agents.values()].map(({ agent, pilot, jobs }) => ({
      id: agent.id, name: agent.name, status: agent.status,
      // Every job this person has open, oldest first. Usually one, and then the panels
      // read `job` and `status` above.
      jobs: [...jobs.values()].map((j) => ({ id: j.id, title: j.title, status: j.status })),
      // Which pilot button is driving this agent, if one is.
      piloted: pilot?.key ?? null,
      color: agent.color, job: agent.job, drink: agent.drink,
      colorLabel: agent.colorLabel ?? null,
      avatar: agent.avatar ?? null,
      variant: agent.variant,
      step: agent.step,
      plan: agent.plan,
      source: agent.source,
      recent: agent.recentJobs(),
    }));
  }

  getAgent(id) { return this.agents.get(id)?.agent ?? null; }

  /**
   * Send everybody who came from these sources home: the office's sources changed and
   * these are no longer wanted. Matched on the agent's own source rather than an id
   * prefix, because the question is about the source.
   *
   * @param {Array<string|{id: string}>} sources  source ids, or the defs themselves
   * @returns {number} how many were sent home
   */
  showOut(sources) {
    const ids = new Set();
    for (const s of sources ?? []) {
      const id = typeof s === 'string' ? s : s?.id;
      if (id) ids.add(id);
    }
    if (ids.size === 0) return 0;
    let sent = 0;
    for (const rec of [...this.agents.values()]) {
      if (!ids.has(rec.agent.source?.id)) continue;
      this._remove(rec);
      sent += 1;
    }
    return sent;
  }

  /**
   * Kept for the interval in src/main.js. Departures are immediate here, so there is
   * never anybody overdue to clear.
   */
  tidy() { return 0; }

  // -------------------------------------------------------------------------
  /**
   * @param {object} ev
   * @param {?object} [source] the SourceDef this event arrived on. Only a spawn uses it.
   */
  handleEvent(ev, source = null) {
    if (ev.type === 'spawn') return this._spawn(ev, source);
    if (ev.type === 'mail') return this._mail(ev);
    // Through the session-to-person map first, because an event names the session it
    // happened in and a session is not always a person of its own.
    const rec = this.agents.get(this.jobOwner.get(ev.id) ?? ev.id);
    if (!rec) return undefined;
    // Being driven by hand: dropped rather than queued, so a burst of buffered history
    // does not all land at once the moment the hold ends.
    if (rec.pilot && HAND_HELD.has(ev.type)) return undefined;
    return this._apply(rec, ev);
  }

  _apply(rec, ev) {
    const { agent } = rec;
    switch (ev.type) {
      case 'status':
        this._noteJob(rec, ev.id, { status: ev.status });
        return this._status(rec, ev.status);
      case 'rename':
        agent.setName(ev.name);
        return this._emitChange();
      case 'recolor':
        agent.setColor(ev.color, ev.colorLabel ?? null);
        return this._emitChange();
      case 'avatar':
        agent.setAvatar(ev.avatar ?? null);
        return this._emitChange();
      case 'job': {
        // A title already corrected by what came out of the mailbox wins over the
        // feed announcing the original again.
        const label = rec.jobAlias?.from === ev.job ? rec.jobAlias.to : ev.job;
        agent.job = label;
        agent.beginJob(label);
        this._noteJob(rec, ev.id, { title: label, status: 'working' });
        return this._emitChange();
      }
      // A harness may learn its concise title after work has begun. Change the job
      // already in the log rather than opening a second one for the same round.
      case 'retitle': {
        const from = ev.from ?? agent.job;
        if (from && from !== ev.job) rec.jobAlias = { from, to: ev.job };
        const mailChanged = this.post.retitleFor(agent.id, from, ev.job);
        const jobChanged = agent.retitleLatestJob(ev.job, from);
        this._noteJob(rec, ev.id, { title: ev.job });
        if (mailChanged || jobChanged) return this._emitChange();
        return undefined;
      }
      case 'step':
        agent.setStep(ev.step ?? null, ev.plan);
        return this._emitChange();
      case 'research': return this._research(rec, ev.topic, ev.scope);
      case 'activity': return this._activity(rec, ev.activity);
      case 'dispatch': return this._dispatch(rec);
      // One session ended. That is the end of a job, and only the end of the person
      // when it was their last. No `ev.id` means the pilot's "Go home", which is the person.
      case 'exit':
        if (ev.id && rec.jobs.size > 1 && rec.jobs.has(ev.id)) {
          rec.jobs.delete(ev.id);
          this.jobOwner.delete(ev.id);
          return this._emitChange();
        }
        return this._remove(rec);
      case 'despawn': return this._remove(rec);
      default:
        console.warn('Unknown agent event', ev);
        return undefined;
    }
  }

  /** Record what one of a person's jobs is doing, if it is a session we track. */
  _noteJob(rec, sessionId, patch) {
    const job = sessionId ? rec.jobs.get(sessionId) : null;
    if (job) Object.assign(job, patch);
  }

  /**
   * Somebody new, or somebody already here starting a second job: an actor already in
   * the room is the same person, so their new session becomes another job of theirs.
   */
  _spawn({ id, name, actor = null, color, colorLabel = null, variant = null, avatar = null }, source = null) {
    if (this.agents.has(id) || this.jobOwner.has(id)) return undefined;

    const actorKey = actor && source?.id ? `${source.id}|${actor}` : null;
    const held = actorKey ? this.agents.get(this.byActor.get(actorKey)) : null;
    if (held) {
      held.jobs.set(id, { id, title: null, status: held.agent.status });
      this.jobOwner.set(id, held.agent.id);
      return this._emitChange();
    }

    const agent = new AgentState({
      id, name: name || id, color: color ?? pick(SHIRT_PALETTE), colorLabel, avatar, source, variant,
    });
    const rec = {
      agent,
      jobs: new Map([[id, { id, title: null, status: 'idle' }]]),
      actorKey,
      steps: [],          // what is still to happen, in order (see `_begin`)
      holdLeft: 0,        // seconds left on the pause at the front of `steps`
      jobAlias: null,     // { from, to }: a title corrected after the feed first named it
      hasMaterial: false, // whether they have work in hand to do at the desk
      arrivedBy: null,    // 'letter' | 'package': how the work in hand came in
      pilot: null,
    };
    this.agents.set(id, rec);
    this.jobOwner.set(id, id);
    if (actorKey) this.byActor.set(actorKey, id);
    return this._emitChange();
  }

  _remove(rec) {
    if (!this.agents.has(rec.agent.id)) return undefined;
    // Their post goes with them: an envelope only they could open would sit there forever.
    this.post.dropFor(rec.agent.id);
    this.agents.delete(rec.agent.id);
    for (const session of rec.jobs.keys()) this.jobOwner.delete(session);
    if (rec.actorKey && this.byActor.get(rec.actorKey) === rec.agent.id) this.byActor.delete(rec.actorKey);
    return this._emitChange();
  }

  // --- The mailbox -----------------------------------------------------------

  /** A request arrives. It is in the box at once; nobody has to wait for it to fly in. */
  _mail(ev) {
    // `forId` off the wire names a session, which may be a second job of somebody
    // already here, so it is resolved to the person through `jobOwner`.
    const jobId = ev.forId ?? null;
    const forId = jobId ? (this.jobOwner.get(jobId) ?? jobId) : null;
    // Addressed to someone who is not in the room: there is nobody to open it.
    if (forId && !this.agents.has(forId)) return undefined;
    const rec = forId ? this.agents.get(forId) : null;
    const job = rec?.jobAlias?.from === ev.job ? rec.jobAlias.to : (ev.job ?? 'New job');
    const arrival = ev.arrival ?? arrivalFor();
    this.post.land({ job, forId, jobId, arrival, plan: ev.plan ?? null });
    this._emitFeed({
      kind: 'delivery', job, arrival, for: rec?.agent.name ?? null, forColor: rec?.agent.color ?? null,
    });
    return undefined;
  }

  /**
   * Take what is in the box for them: the request inside is what the work turns out to
   * be. Post addressed to them comes first, then anything open to anyone.
   */
  _collect(rec) {
    const { agent } = rec;
    const item = this.post.take(agent.id);
    if (!item) return false;
    // Retitle rather than begin where possible: they were already logged as starting
    // work, and this is what the work turned out to be.
    const original = agent.currentJobLabel();
    if (agent.renameOpenJob(item.job)) {
      rec.jobAlias = { from: original, to: item.job };
    } else {
      agent.job = item.job;
      agent.beginJob(item.job);
      rec.jobAlias = null;
    }
    // And the job row this envelope belonged to, for somebody holding several sessions.
    if (item.jobId) this._noteJob(rec, item.jobId, { title: item.job, status: 'working' });
    // The checklist that came with the request starts here, unticked.
    if (item.plan) agent.setStep(null, item.plan);
    rec.hasMaterial = true;
    rec.arrivedBy = item.arrival ?? 'letter';
    this._emitFeed({ kind: 'collected', job: item.job, arrival: rec.arrivedBy, by: agent.name });
    return true;
  }

  // --- Statuses ----------------------------------------------------------------

  _status(rec, next) {
    switch (next) {
      case 'working': return this._work(rec);
      case 'waiting': return this._begin(rec, [status('waiting')]);
      case 'error': return this._discard(rec);
      // A push or a commit: something sent out mid-turn, which is not the end of the job.
      case 'delivering': return this._begin(rec, [status('delivering'), hold(BEATS.postRun), status('working')]);
      case 'idle': return this._begin(rec, [status('idle')]);
      default:
        console.warn('Unknown agent status', next);
        return this._begin(rec, [status('idle')]);
    }
  }

  /** Get the work, from the mailbox if there is any for them, and set to it. */
  _work(rec) {
    if (this.post.hasOwn(rec.agent.id) || !rec.hasMaterial) {
      // Nothing in the box for them is not a reason to stop: there is always work to
      // be getting on with, which in the 3D office was the inbox stack.
      if (!this._collect(rec)) {
        rec.hasMaterial = true;
        rec.arrivedBy ??= 'package';
      }
    }
    return this._begin(rec, [status('working')]);
  }

  _discard(rec) {
    const { agent } = rec;
    return this._begin(rec, [
      status('error'),
      hold(BEATS.error),
      act(() => {
        const label = agent.currentJobLabel();
        agent.finishJob('error');
        this._putDown(rec);
        this._emitFeed({ kind: 'removal', job: label ?? agent.job, by: agent.name });
      }),
      status('idle'),
    ]);
  }

  _dispatch(rec) {
    return this._begin(rec, [
      status('delivering'),
      hold(BEATS.dispatch),
      act(() => {
        rec.agent.finishJob('done');
        this._putDown(rec);
      }),
      status('idle'),
    ]);
  }

  _putDown(rec) {
    rec.hasMaterial = false;
    rec.jobAlias = null;
    rec.arrivedBy = null;
  }

  _research(rec, topic, scope = 'graph') {
    if (topic) rec.agent.job = scope === 'web' ? `Searching the web: ${topic}` : `Looking up: ${topic}`;
    return this._begin(rec, [status('researching'), hold(BEATS.research), status('working')]);
  }

  _activity(rec, activity) {
    if (activity === 'couch') return this._begin(rec, [status('resting'), hold(BEATS.couch), status('idle')]);
    if (activity === 'dance') return this._begin(rec, [status('dancing'), hold(BEATS.dance), status('idle')]);
    return this._begin(rec, [status('drinking'), hold(BEATS.drink), status('idle')]);
  }

  // --- The clock -----------------------------------------------------------------

  /** Replace whatever they were in the middle of with these steps, and start them. */
  _begin(rec, steps) {
    rec.steps = [...steps];
    rec.holdLeft = 0;
    this._advance(rec, 0);
    this._emitChange();
  }

  /** Run steps until one asks for a pause that has not yet passed. */
  _advance(rec, dt) {
    let left = dt;
    let changed = false;
    while (rec.steps.length) {
      const step = rec.steps[0];
      if (step.hold !== undefined) {
        if (rec.holdLeft === 0) rec.holdLeft = step.hold;
        if (left < rec.holdLeft) {
          rec.holdLeft -= left;
          return changed;
        }
        left -= rec.holdLeft;
        rec.holdLeft = 0;
      } else if (step.status) {
        changed = rec.agent.setStatus(step.status) || changed;
      } else if (step.act) {
        step.act();
        changed = true;
      }
      rec.steps.shift();
    }
    return changed;
  }

  update(dt) {
    for (const rec of [...this.agents.values()]) {
      let changed = this._advance(rec, dt);
      changed = this._pilotTick(rec, dt) || changed;
      if (changed) this._emitChange();
      this._checkPost(rec);
    }
  }

  /**
   * Post for somebody who is settled (idle, or working with nothing else in hand) is
   * fetched straight away, so a request is never left in the box while they sit there.
   */
  _checkPost(rec) {
    if (rec.pilot || rec.steps.length) return;
    const settled = rec.agent.status === 'idle' || rec.agent.status === 'working';
    if (settled && this.post.hasOwn(rec.agent.id)) this._work(rec);
  }

  // --- Driving one agent by hand ---------------------------------------------------
  //
  // The buttons in the agent detail panel, for a Test Data office (agents/pilot.js).
  // The press runs as a feed event, and the agent is then held for PILOT_HOLD seconds
  // once the errand has come to rest, before the feed has them back.

  /**
   * @param {string} id   the agent to drive
   * @param {string} key  a key from PILOT_ACTIONS
   * @returns {boolean} whether there was anybody of that id, and a button of that name
   */
  pilot(id, key) {
    const rec = this.agents.get(id);
    const action = pilotAction(key);
    if (!rec || !action) return false;
    const { agent } = rec;

    // Whatever was in hand is over, quietly: a button is neither a delivery nor an error.
    agent.finishJob('done');
    agent.setStep(null, null);
    rec.jobAlias = null;

    if (action.beam) {
      this._remove(rec);
      return true;
    }

    const plan = pilotPlan(action);
    rec.pilot = { key, hold: 0, parts: plan ? [...plan.items] : null, partIn: PILOT_PART };
    if (action.job) {
      agent.job = action.job;
      agent.beginJob(action.job);
    }
    if (plan) agent.setStep(null, plan);
    if (action.mail) this._mail({ type: 'mail', ...action.mail, forId: id });

    this._apply(rec, { ...action.event, id });
    if (this.agents.has(id)) this._emitChange();
    return true;
  }

  /** Keep a checklist ticking while piloted, and let go once the hold is over. */
  _pilotTick(rec, dt) {
    const p = rec.pilot;
    if (!p) return false;
    let changed = false;

    const partsLeft = p.parts && (p.parts.length > 0 || rec.agent.step !== null);
    if (partsLeft && rec.agent.status === 'working' && !rec.steps.length) {
      p.partIn -= dt;
      if (p.partIn <= 0) {
        p.partIn = PILOT_PART;
        this._nextPart(rec, p);
        p.hold = 0;
        changed = true;
      }
    }

    if (rec.steps.length || partsLeft) {
      p.hold = 0;
      return changed;
    }
    p.hold += dt;
    if (p.hold >= PILOT_HOLD) {
      rec.pilot = null;
      rec.agent.setStep(null, null);
      rec.agent.setStatus('idle');
      return true;
    }
    return changed;
  }

  /** Tick the part in hand off the checklist and open the next one. */
  _nextPart(rec, p) {
    const { agent } = rec;
    const { plan } = agent;
    if (!plan) {
      p.parts.length = 0;
      agent.setStep(null);
      return;
    }
    if (agent.step) {
      const done = plan.items.find((e) => e.id === agent.step.id);
      if (done) done.status = 'completed';
    }
    const next = p.parts.shift() ?? null;
    if (next) next.status = 'active';
    const of = plan.items.length + plan.more;
    agent.setStep(next ? { id: next.id, title: next.title, index: of - p.parts.length, of } : null);
  }
}
