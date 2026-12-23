'use strict';
// Best-agent routing's choice, without an office: words against roles and skills.

const test = require('node:test');
const assert = require('node:assert');
const { pickAgent, isSimple } = require('../lib/crew/pick-agent.cjs');

const ag = (id, role, skills = [], model = 'strong-model') => ({ id, name: id, role, skills, model, provider: 'anthropic' });
const team = [ag('felix', 'Frontend Developer', ['css']), ag('boris', 'Backend Developer', ['api', 'sql']), ag('tess', 'QA Engineer', ['testing']), ag('paige', 'Project Manager')];

test('each kind of work goes to the agent whose role or skills fit it', () => {
  assert.equal(pickAgent('Make the header responsive on phones', team).agent.id, 'felix');
  assert.equal(pickAgent('Add an endpoint that lists users from the database', team).agent.id, 'boris');
  assert.equal(pickAgent('Why is the regression test failing?', team).agent.id, 'tess');
  assert.equal(pickAgent('Summarise the progress so far', team).agent.id, 'paige');
});

test('nothing fits: the fallback answers if it may, otherwise nobody does', () => {
  assert.equal(pickAgent('Morning all!', team), null);
  assert.equal(pickAgent('Morning all!', team, { fallback: team[3] }).agent.id, 'paige');
  assert.equal(pickAgent('Morning all!', team.slice(0, 3), { fallback: team[3] }), null, 'a fallback that is not a candidate does not answer');
  assert.equal(pickAgent('anything', []), null);
});

test('between equally suited agents, a simple question goes to the lighter model and real work to the stronger', () => {
  const pair = [ag('big', 'Frontend Developer', [], 'claude-opus-5-5'), ag('small', 'Frontend Developer', [], 'claude-haiku-5-5')];
  assert.ok(isSimple('Is the css done?'));
  assert.equal(pickAgent('Is the css done?', pair).agent.id, 'small');
  const work = `Rebuild the css layout for the dashboard:\n\n${'Every card needs a responsive grid and a new style. '.repeat(4)}`;
  assert.ok(!isSimple(work));
  assert.equal(pickAgent(work, pair).agent.id, 'big');
});
