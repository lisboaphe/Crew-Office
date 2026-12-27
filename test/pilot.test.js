// The buttons in the agent detail panel, which drive one Test Data agent by hand.
//
// What a press does to the agent is pinned in office-state.test.js; this is the catalogue.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PILOT_ACTIONS, canPilot } from '../src/agents/pilot.js';
import { SOURCES } from '../src/data/sources.js';

// --- the catalogue ----------------------------------------------------------

test('every button says what it is, and no two are the same', () => {
  // The panel draws this list without checking it, and a button with no label is a
  // blank lozenge somebody has to press to find out about.
  const keys = new Set();
  for (const action of PILOT_ACTIONS) {
    assert.ok(action.key, 'a key');
    assert.ok(action.label, `${action.key} has a label`);
    assert.ok(action.title, `${action.key} has a tooltip`);
    // Every button stands in for the event a feed would have sent, which is the whole
    // idea of the file — with one exception, and it has to stay one. Nothing a harness
    // can send asks to be beamed up: the cone of light is the room giving up on a
    // departure, so that press goes to the backstop and not through the event gate.
    if (action.beam) assert.equal(action.event, undefined, 'beam stands in for no event');
    else assert.ok(action.event?.type, `${action.key} fires an event`);
    assert.ok(!keys.has(action.key), `${action.key} appears once`);
    keys.add(action.key);
  }
  assert.ok(keys.size >= 10, 'a button per behaviour the office has');
});

test('the buttons are drawn for the test suite and for nobody else', () => {
  // The row used to appear under every agent, live sessions included, where a press
  // put a movement on screen that the session had never reported.
  const piloted = SOURCES.filter((def) => canPilot(def)).map((def) => def.id);
  assert.deepEqual(piloted, ['test-data'],
    'every real harness is left alone, and a new one is left alone by default');
  // An agent the office is drawing before it knows where they came from is not a
  // test agent either.
  assert.equal(canPilot(null), false);
  assert.equal(canPilot(undefined), false);
});
