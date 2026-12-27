// The mascot's colour: automatic (its AI's, or one made for an AI the page does not know) until the
// owner picks one in the agent editor, and back to automatic when they press Automatic.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { makeCrew, room, agent } = require('./lib/crew-unit.cjs');

test('an agent starts with an automatic mascot, keeps a picked colour, and can go back', (t) => {
  const { crew, close } = makeCrew();
  t.after(close);
  const { alice, room: r } = room(crew);
  const a = agent(crew, r.id, alice.id, 'Orbit', 'Dev');
  assert.equal(a.mascotColor, null, 'a new agent is automatic');
  assert.equal(crew.agents.update(a.id, alice.id, { mascotColor: '#FF0088' }).mascotColor, '#ff0088');
  assert.equal(crew.agents.update(a.id, alice.id, { name: 'Orbit Two' }).mascotColor, '#ff0088', 'other edits keep the colour');
  assert.equal(crew.agents.update(a.id, alice.id, { mascotColor: 'red; x' }).mascotColor, null, 'anything but a colour is automatic');
  assert.equal(crew.agents.update(a.id, alice.id, { mascotColor: '#123456' }).mascotColor, '#123456');
  assert.equal(crew.agents.update(a.id, alice.id, { mascotColor: null }).mascotColor, null, 'Automatic clears it');
});

test('an AI the page has no colour for still gets one of its own, the same every time', async () => {
  const { autoColor } = await import('../crew/common.js');
  const c = autoColor('deepseek');
  assert.match(c, /^#[0-9a-f]{6}$/);
  assert.equal(autoColor('deepseek'), c);
  assert.notEqual(autoColor('groq'), c);
});
