import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  CHROME_LEVELS,
  applyKnobs,
  isHostMessage,
  knobsFromMessage,
  knobsFromSearch,
  startHostApi,
} from '../src/host.js';

test('reads the knobs it knows out of a query string, and only those', () => {
  // `frame`, `zoom` and the look knobs belonged to the 3D office and went with it.
  const knobs = knobsFromSearch('?chrome=minimal&frame=fill&zoom=1.8&season=winter');
  assert.deepEqual(knobs, { chrome: 'minimal' });
});

test('leaves the office alone rather than defaulting a typo', () => {
  // The failure this guards against is a host restyling the office because it
  // misspelled a value. Absent is not the same as wrong, and both mean "do
  // nothing" here.
  assert.deepEqual(knobsFromSearch('?chrome=minimalish'), {});
  assert.deepEqual(knobsFromSearch('?edit=1&keycard=TEST-0000'), {});
  assert.deepEqual(knobsFromSearch(''), {});
});

test('the URL and a message reach the same knobs', () => {
  // The two paths must not diverge: a host that sets one and then sends the
  // other should not get two different offices.
  assert.deepEqual(
    knobsFromMessage({ chrome: 'none', zoom: 1.8 }),
    knobsFromSearch('?chrome=none&zoom=1.8'),
  );
});

test('a message from anywhere but our embedder is ignored', () => {
  const view = { parent: { name: 'embedder' } };
  const good = { source: view.parent, data: { type: 'office:set', chrome: 'none' } };

  assert.equal(isHostMessage(good, view), true);

  // Some other window that happens to know the keycard.
  assert.equal(
    isHostMessage({ source: { name: 'stranger' }, data: good.data }, view),
    false,
  );
  // Our embedder, but not addressed to us.
  assert.equal(
    isHostMessage({ source: view.parent, data: { type: 'something-else' } }, view),
    false,
  );
  assert.equal(isHostMessage({ source: view.parent, data: null }, view), false);
});

test('a standalone office takes no orders at all', () => {
  // `parent === self` means nobody framed this page. Accepting commands here
  // would let any opener drive an office it merely found.
  const view = {};
  view.parent = view;
  assert.equal(
    isHostMessage({ source: view, data: { type: 'office:set', chrome: 'none' } }, view),
    false,
  );
});

test('touches only what was asked for', () => {
  const calls = [];
  applyKnobs(
    { chrome: 'minimal' },
    {
      chrome: (v) => calls.push(['chrome', v]),
    },
  );
  assert.deepEqual(calls, [['chrome', 'minimal']]);
});

test('applies the URL before anything is sent, and announces itself', () => {
  const listeners = [];
  const posted = [];
  const parent = { postMessage: (msg, origin) => posted.push([msg, origin]) };
  const view = {
    parent,
    location: { search: '?chrome=none' },
    addEventListener: (type, fn) => listeners.push([type, fn]),
    removeEventListener: (type, fn) => {
      const i = listeners.findIndex(([t, f]) => t === type && f === fn);
      if (i >= 0) listeners.splice(i, 1);
    },
  };

  const applied = [];
  const stop = startHostApi({
    apply: { chrome: (v) => applied.push(v) },
    view,
  });

  assert.deepEqual(applied, ['none'], 'the URL lands before the first frame');
  assert.equal(posted.length, 1);
  assert.equal(posted[0][0].type, 'office:ready');
  assert.deepEqual(posted[0][0].chrome, CHROME_LEVELS);

  // And a later message is honoured.
  const [, onMessage] = listeners[0];
  onMessage({ source: parent, data: { type: 'office:set', chrome: 'full' } });
  assert.deepEqual(applied, ['none', 'full']);

  stop();
  assert.equal(listeners.length, 0, 'stops listening so a torn-down office leaks nothing');
});

test('a standalone office announces nothing', () => {
  const view = { location: { search: '' }, addEventListener() {}, removeEventListener() {} };
  view.parent = view;
  // No parent to postMessage to; the guard is that this does not throw.
  assert.doesNotThrow(() =>
    startHostApi({ apply: { chrome() {} }, view }),
  );
});
