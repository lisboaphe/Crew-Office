'use strict';
// Caveman and Ponytail, the two token-saving working rules: what each one changes.

const test = require('node:test');
const assert = require('node:assert');
const { RULES } = require('../lib/crew/policies.cjs');
const { systemPrompt } = require('../lib/crew-worker/runner.cjs');
const { compactHistory } = require('../lib/crew-worker/token-saver.cjs');

const ctx = (rules) => ({ agent: { name: 'Paige', role: 'Developer', skills: [], instructions: '' }, room: { name: 'Studio' }, rules });

test('Caveman is on by default and Ponytail is off; neither claims the host enforces it', () => {
  assert.strictEqual(RULES.caveman.default, true);
  assert.strictEqual(RULES.ponytail.default, false);
  assert.strictEqual(RULES.caveman.enforced, false);
  assert.strictEqual(RULES.ponytail.enforced, false);
});

test('the terse line follows Caveman, and a chat with no rules gets the default', () => {
  assert.match(systemPrompt(ctx(undefined)), /caveman-style/);
  assert.match(systemPrompt(ctx({ caveman: true, lines: [] })), /caveman-style/);
  assert.doesNotMatch(systemPrompt(ctx({ caveman: false, lines: [] })), /caveman-style/);
});

test('Caveman trims older tool results harder, and never touches the saved transcript', () => {
  const transcript = [{ role: 'user', text: 'go' }];
  for (let i = 0; i < 8; i++) transcript.push({ role: 'assistant', text: '', toolCalls: [] }, { role: 'tool', results: [{ id: `c${i}`, name: 'read_file', content: 'x'.repeat(1000) }] });
  const before = JSON.stringify(transcript);
  const whole = (h) => h.transcript.filter((e) => e.role === 'tool').filter((e) => e.results[0].content.length === 1000).length;
  const normal = compactHistory(transcript);
  const strict = compactHistory(transcript, { strict: true });
  assert.strictEqual(JSON.stringify(transcript), before);
  assert.strictEqual(whole(normal), 8, 'a 1000-character result is under the normal limit');
  assert.strictEqual(whole(strict), 3, 'Caveman keeps only the three newest whole');
  assert.ok(strict.saved > normal.saved);
});
