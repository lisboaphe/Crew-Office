// The office's state model (src/agents/office-state.js), event by event.
//
// Every status a feed can cause has to appear on the roster, in the order the 3D office
// used to show it, and a job has to open and close where it did. Walks are gone, so what
// used to wait on a walk now waits on a beat of the office's own clock: `update(dt)`.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OfficeState, BEATS } from '../src/agents/office-state.js';
import { PILOT_HOLD, PILOT_PART } from '../src/agents/pilot.js';

const MOCK = { id: 'mock', kind: 'mock' };

/** An office with Ada in it, and every status she takes recorded in order. */
function withAda() {
  const office = new OfficeState();
  office.handleEvent({ type: 'spawn', id: 'ada', name: 'Ada' }, MOCK);
  const seen = [];
  office.onChange((roster) => {
    const s = roster.find((r) => r.id === 'ada')?.status;
    // Starting idle is not a change worth recording.
    if (s && s !== (seen[seen.length - 1] ?? 'idle')) seen.push(s);
  });
  const ada = () => office.roster().find((r) => r.id === 'ada');
  return { office, seen, ada };
}

/** Run the clock in small steps, as the frame loop does. */
function play(office, seconds, step = 0.1) {
  for (let t = 0; t < seconds; t += step) office.update(step);
}

test('a spawn puts somebody on the roster, idle', () => {
  const { ada } = withAda();
  assert.equal(ada().name, 'Ada');
  assert.equal(ada().status, 'idle');
  assert.equal(ada().source.id, 'mock');
});

test('working and waiting take effect at once', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'status', id: 'ada', status: 'working' });
  assert.equal(ada().status, 'working');
  office.handleEvent({ type: 'status', id: 'ada', status: 'waiting' });
  assert.equal(ada().status, 'waiting');
  office.handleEvent({ type: 'status', id: 'ada', status: 'idle' });
  assert.equal(ada().status, 'idle');
});

test('delivering mid-job is held for a beat, then back to work', () => {
  const { office, seen, ada } = withAda();
  office.handleEvent({ type: 'job', id: 'ada', job: 'Fix the build' });
  office.handleEvent({ type: 'status', id: 'ada', status: 'delivering' });
  assert.equal(ada().status, 'delivering');
  play(office, BEATS.postRun / 2);
  assert.equal(ada().status, 'delivering');
  play(office, BEATS.postRun);
  assert.equal(ada().status, 'working');
  assert.deepEqual(seen, ['delivering', 'working']);
  assert.equal(ada().recent[0].outcome, 'active', 'a push is not the end of the job');
});

test('an error shows, then the job closes as an error and they go idle', () => {
  const { office, seen, ada } = withAda();
  const feed = [];
  office.onFeed((e) => feed.push(e));
  office.handleEvent({ type: 'job', id: 'ada', job: 'Migrate the db' });
  office.handleEvent({ type: 'status', id: 'ada', status: 'error' });
  assert.equal(ada().status, 'error');
  assert.equal(ada().recent[0].outcome, 'active', 'not closed before the beat');
  play(office, BEATS.error + 0.2);
  assert.equal(ada().status, 'idle');
  assert.equal(ada().recent[0].outcome, 'error');
  assert.deepEqual(seen, ['error', 'idle']);
  assert.equal(feed.at(-1).kind, 'removal');
  assert.equal(feed.at(-1).job, 'Migrate the db');
});

test('a dispatch delivers for a beat, then the job closes as done', () => {
  const { office, seen, ada } = withAda();
  office.handleEvent({ type: 'job', id: 'ada', job: 'Write the report' });
  office.handleEvent({ type: 'dispatch', id: 'ada', summary: 'Sent' });
  assert.equal(ada().status, 'delivering');
  play(office, BEATS.dispatch + 0.2);
  assert.equal(ada().status, 'idle');
  assert.equal(ada().recent[0].outcome, 'done');
  assert.deepEqual(seen, ['delivering', 'idle']);
});

test('research retitles the headline, then goes back to work', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'research', id: 'ada', topic: 'auth', scope: 'graph' });
  assert.equal(ada().status, 'researching');
  assert.equal(ada().job, 'Looking up: auth');
  play(office, BEATS.research + 0.2);
  assert.equal(ada().status, 'working');
  office.handleEvent({ type: 'research', id: 'ada', topic: 'oauth', scope: 'web' });
  assert.equal(ada().job, 'Searching the web: oauth');
});

for (const [activity, status, beat] of [['drink', 'drinking', BEATS.drink], ['couch', 'resting', BEATS.couch], ['dance', 'dancing', BEATS.dance]]) {
  test(`activity ${activity} is ${status} for a beat, then idle`, () => {
    const { office, ada } = withAda();
    office.handleEvent({ type: 'activity', id: 'ada', activity });
    assert.equal(ada().status, status);
    play(office, beat + 0.2);
    assert.equal(ada().status, 'idle');
  });
}

test('a later status replaces a beat still running', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'activity', id: 'ada', activity: 'couch' });
  office.handleEvent({ type: 'status', id: 'ada', status: 'working' });
  assert.equal(ada().status, 'working');
  play(office, BEATS.couch + 1);
  assert.equal(ada().status, 'working', 'the couch beat did not come back to send her idle');
});

test('mail lands at once, and its title is read when they next work', () => {
  const { office, ada } = withAda();
  const feed = [];
  office.onFeed((e) => feed.push(e));
  office.handleEvent({ type: 'mail', job: 'Review PR 12', forId: 'ada', arrival: 'letter' });
  assert.equal(feed[0].kind, 'delivery');
  assert.equal(feed[0].for, 'Ada');
  assert.equal(feed[0].pending, 1);
  office.handleEvent({ type: 'status', id: 'ada', status: 'working' });
  assert.equal(ada().job, 'Review PR 12');
  assert.equal(feed[1].kind, 'collected');
  assert.equal(feed[1].by, 'Ada');
  assert.equal(office.post.size, 0);
});

test('mail for somebody settled is fetched on the next tick', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'mail', job: 'Answer the email', forId: 'ada' });
  office.update(0.1);
  assert.equal(ada().job, 'Answer the email');
  assert.equal(ada().status, 'working');
});

test('mail for somebody not in the room is not delivered', () => {
  const { office } = withAda();
  office.handleEvent({ type: 'mail', job: 'Lost', forId: 'nobody' });
  assert.equal(office.post.size, 0);
});

test('a retitle changes the job in the log rather than opening a second', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'job', id: 'ada', job: 'fix it' });
  office.handleEvent({ type: 'retitle', id: 'ada', job: 'Fix the flaky login test', from: 'fix it' });
  assert.equal(ada().job, 'Fix the flaky login test');
  assert.equal(ada().recent.length, 1);
  assert.equal(ada().recent[0].label, 'Fix the flaky login test');
  // The feed announcing the original again keeps the corrected title.
  office.handleEvent({ type: 'job', id: 'ada', job: 'fix it' });
  assert.equal(ada().recent.length, 1);
});

test('a new job closes the one it displaced, and the log keeps both', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'job', id: 'ada', job: 'One' });
  office.handleEvent({ type: 'job', id: 'ada', job: 'Two' });
  assert.deepEqual(ada().recent.map((j) => [j.label, j.outcome]), [['Two', 'active'], ['One', 'done']]);
});

test('a step and its plan are carried onto the roster and the open job', () => {
  const { office, ada } = withAda();
  const plan = { items: [{ id: 'a', title: 'Build', status: 'active' }, { id: 'b', title: 'Test', status: 'pending' }], more: 0 };
  office.handleEvent({ type: 'job', id: 'ada', job: 'Release' });
  office.handleEvent({ type: 'step', id: 'ada', step: { id: 'a', title: 'Build', index: 1, of: 2 }, plan });
  assert.equal(ada().step.title, 'Build');
  assert.equal(ada().plan.items.length, 2);
  assert.ok(ada().recent[0].plan, 'the open job keeps a copy of the checklist');
});

test('rename, recolor and avatar land on the roster', () => {
  const { office, ada } = withAda();
  office.handleEvent({ type: 'rename', id: 'ada', name: 'Ada L.' });
  office.handleEvent({ type: 'recolor', id: 'ada', color: 0x112233, colorLabel: 'navy' });
  office.handleEvent({ type: 'avatar', id: 'ada', avatar: '/a.png' });
  assert.equal(ada().name, 'Ada L.');
  assert.equal(ada().color, 0x112233);
  assert.equal(ada().colorLabel, 'navy');
  assert.equal(ada().avatar, '/a.png');
});

test('exit and despawn remove them at once, and their post with them', () => {
  const { office } = withAda();
  office.handleEvent({ type: 'mail', job: 'Theirs', forId: 'ada' });
  office.handleEvent({ type: 'exit', id: 'ada' });
  assert.equal(office.roster().length, 0);
  assert.equal(office.post.size, 0);
  office.handleEvent({ type: 'spawn', id: 'bo', name: 'Bo' });
  office.handleEvent({ type: 'despawn', id: 'bo' });
  assert.equal(office.roster().length, 0);
});

test('showOut sends home everybody from the named sources', () => {
  const office = new OfficeState();
  office.handleEvent({ type: 'spawn', id: 'a', name: 'A' }, { id: 'mock' });
  office.handleEvent({ type: 'spawn', id: 'b', name: 'B' }, { id: 'claude-code' });
  assert.equal(office.showOut(['mock']), 1);
  assert.deepEqual(office.roster().map((r) => r.id), ['b']);
});

// --- One person, several jobs (an actor's sessions) -----------------------------------

const OPENCLAW = { id: 'openclaw' };
const tick = (office, session, source = OPENCLAW) => office.handleEvent({ type: 'spawn', id: session, name: 'Sideline', actor: 'Sideline' }, source);

test('two sessions of one actor are one colleague with two jobs', () => {
  const office = new OfficeState();
  tick(office, 's1');
  tick(office, 's2');
  office.handleEvent({ type: 'job', id: 's1', job: 'Watch one' });
  office.handleEvent({ type: 'job', id: 's2', job: 'Watch two' });
  const [row] = office.roster();
  assert.equal(office.roster().length, 1);
  assert.deepEqual(row.jobs.map((j) => j.title), ['Watch one', 'Watch two']);
});

test('an event for the second session reaches its job, and only that job', () => {
  const office = new OfficeState();
  tick(office, 's1');
  tick(office, 's2');
  office.handleEvent({ type: 'status', id: 's2', status: 'error' });
  const [row] = office.roster();
  assert.equal(row.jobs.find((j) => j.id === 's2').status, 'error');
  assert.equal(row.jobs.find((j) => j.id === 's1').status, 'idle');
});

test('one job ending is not the person going home; the last one is', () => {
  const office = new OfficeState();
  tick(office, 's1');
  tick(office, 's2');
  office.handleEvent({ type: 'exit', id: 's1' });
  assert.deepEqual(office.roster()[0].jobs.map((j) => j.id), ['s2']);
  office.handleEvent({ type: 'exit', id: 's2' });
  assert.equal(office.roster().length, 0);
});

test('the same actor on two harnesses is two people; no actor is one per session', () => {
  const office = new OfficeState();
  tick(office, 'a', OPENCLAW);
  tick(office, 'b', { id: 'claude-code' });
  office.handleEvent({ type: 'spawn', id: 'c', name: 'C' }, { id: 'claude-code' });
  office.handleEvent({ type: 'spawn', id: 'd', name: 'D' }, { id: 'claude-code' });
  assert.equal(office.roster().length, 4);
});

// --- The pilot buttons ------------------------------------------------------------------

test('a pilot button drives them, holds off the feed, then lets go', () => {
  const { office, ada } = withAda();
  assert.equal(office.pilot('ada', 'drink'), true);
  assert.equal(ada().piloted, 'drink');
  assert.equal(ada().status, 'drinking');
  office.handleEvent({ type: 'status', id: 'ada', status: 'working' });
  assert.equal(ada().status, 'drinking', 'the feed is held off while piloted');
  play(office, BEATS.drink + PILOT_HOLD + 0.5);
  assert.equal(ada().piloted, null);
  office.handleEvent({ type: 'status', id: 'ada', status: 'working' });
  assert.equal(ada().status, 'working');
});

test('the letter button posts mail and they collect it', () => {
  const { office, ada } = withAda();
  office.pilot('ada', 'letter');
  assert.equal(ada().job, 'A request that came by air');
  assert.equal(ada().status, 'working');
});

test('the checklist button ticks its parts off one by one', () => {
  const { office, ada } = withAda();
  office.pilot('ada', 'checklist');
  const total = ada().plan.items.length;
  play(office, PILOT_PART * (total + 1) + 0.5);
  assert.ok(ada().plan.items.every((i) => i.status === 'completed'));
});

test('beam removes them; unknown agents and buttons are refused', () => {
  const { office } = withAda();
  assert.equal(office.pilot('nobody', 'drink'), false);
  assert.equal(office.pilot('ada', 'no-such-button'), false);
  assert.equal(office.pilot('ada', 'beam'), true);
  assert.equal(office.roster().length, 0);
});
