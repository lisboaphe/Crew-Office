// Best-agent routing: a message that names nobody goes to the agent best suited to it, as if
// the player had typed it into that agent's own chat. Only the sender's own agents are
// candidates, because an answer runs on its owner's plan.
//
// The match is deliberately plain: the message's words against each agent's role and skills,
// plus a few families of words that mean the same kind of work ("css" is front-end work even
// for an agent whose role says "UI developer"). No model is asked to choose, since asking one
// would spend tokens on every message to save tokens on some.
//
// A short, plain question does not need the strongest model, so among equally suited agents a
// simple message goes to the lighter one and a substantial one to the stronger one.

'use strict';

/** Families of words that mean the same kind of work. A message and an agent match on a family. */
const FAMILIES = {
  frontend: ['frontend', 'front-end', 'ui', 'ux', 'css', 'html', 'layout', 'button', 'page', 'react', 'vue', 'svelte', 'component', 'style', 'styling', 'responsive', 'design', 'designer', 'visual'],
  backend: ['backend', 'back-end', 'api', 'server', 'endpoint', 'database', 'sql', 'schema', 'route', 'node', 'auth', 'rest', 'graphql'],
  testing: ['test', 'tests', 'testing', 'qa', 'bug', 'bugs', 'failing', 'regression', 'coverage', 'integration', 'e2e'],
  security: ['security', 'secure', 'vulnerability', 'vulnerabilities', 'xss', 'injection', 'audit', 'secret', 'secrets', 'permission', 'permissions'],
  docs: ['docs', 'documentation', 'readme', 'document', 'guide', 'tutorial', 'changelog', 'write-up', 'writer', 'copy'],
  devops: ['deploy', 'deployment', 'docker', 'ci', 'pipeline', 'infra', 'infrastructure', 'kubernetes', 'devops', 'release', 'hosting'],
  data: ['data', 'analytics', 'analysis', 'chart', 'metrics', 'csv', 'statistics', 'ml', 'model', 'dataset'],
  planning: ['plan', 'planning', 'roadmap', 'priorities', 'prioritise', 'prioritize', 'estimate', 'manager', 'coordinate', 'assign', 'progress', 'status', 'summary', 'summarise', 'summarize'],
};

/** Models that are the lighter choice of their family. Anything else counts as strong. */
const LIGHT = /haiku|mini|nano|flash|lite|small|8b|7b|3b|llama3\.1|scripted/i;

const words = (text) => String(text ?? '').toLowerCase().match(/[a-z0-9][a-z0-9+#.-]*/g)?.map((w) => w.replace(/[.-]+$/, '')) ?? [];

/** A message is simple when it is short and carries no code. */
function isSimple(text) {
  const t = String(text ?? '');
  return t.length < 160 && !/```|\n\s*\n|[{};]\s*$/m.test(t);
}

function familiesOf(list) {
  const set = new Set(list);
  return new Set(Object.entries(FAMILIES).filter(([, ws]) => ws.some((w) => set.has(w))).map(([f]) => f));
}

/**
 * How well one agent suits a message, and why. Words shared with the role or skills count one
 * each (a long word also matches by its first five letters, so "testing" meets "tests"); a shared
 * family counts two.
 */
function score(message, agent) {
  const said = words(message).filter((w) => w.length > 2);
  const skills = Array.isArray(agent.skills) ? agent.skills : [];
  const own = words(`${agent.role ?? ''} ${skills.join(' ')}`).filter((w) => w.length > 1);
  const stem = (w) => (w.length > 5 ? w.slice(0, 5) : w);
  const ownStems = new Set(own.map(stem));
  const hits = [...new Set(said.filter((w) => ownStems.has(stem(w))))];
  const shared = [...familiesOf(said)].filter((f) => familiesOf(own).has(f));
  return { points: hits.length + 2 * shared.length, why: shared[0] ?? hits[0] ?? null };
}

/**
 * The agent to answer, or null when none fits. `candidates` are agent rows (role, skills as an
 * array, model), already filtered to those allowed to answer. With no fit at all, `fallback`
 * answers if it is a candidate, and otherwise nobody does: a message about nothing in
 * particular is people talking, and starts no run.
 */
function pickAgent(message, candidates, { fallback = null, fallbackWhy = 'project lead' } = {}) {
  if (!candidates.length) return null;
  const simple = isSimple(message);
  const light = (a) => LIGHT.test(String(a.model ?? '')) || /scripted|local/.test(String(a.provider ?? ''));
  const ranked = candidates.map((a) => ({ a, ...score(message, a) }))
    .sort((x, y) => (y.points - x.points) || ((simple ? light(y.a) - light(x.a) : light(x.a) - light(y.a))));
  const best = ranked[0];
  if (best.points > 0) return { agent: best.a, reason: best.why, simple };
  const lead = fallback && candidates.find((a) => a.id === fallback.id);
  return lead ? { agent: lead, reason: fallbackWhy, simple } : null;
}

module.exports = { pickAgent, score, isSimple, FAMILIES };
