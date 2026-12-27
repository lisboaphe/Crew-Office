// The hosted office is a chat app (crew/app.html) with two themes. A colour set in one theme and
// forgotten in the other gives dark text on a dark panel, which nothing else would notice.

'use strict';

const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const css = fs.readFileSync(path.join(root, 'crew', 'crew.css'), 'utf8');

const names = (block) => new Set([...block.matchAll(/(--cr-[a-z0-9-]+):/g)].map((m) => m[1]));

test('the light theme sets every colour the dark one does', () => {
  const dark = /:root \{([^}]*)\}/.exec(css)?.[1] ?? '';
  const light = /:root\[data-theme="light"\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
  const sameInBoth = new Set(['--cr-radius', '--cr-radius-inner', '--cr-glass', '--cr-ease', '--cr-fast', '--cr-med', '--cr-edge', '--cr-glow', '--cr-sheen', '--cr-active', '--cr-font']);
  const missing = [...names(dark)].filter((n) => !sameInBoth.has(n) && !names(light).has(n));
  assert.deepStrictEqual(missing, [], 'colours the light theme leaves dark');
});

test('a hosted office loads the chat app, and no scene', () => {
  const page = fs.readFileSync(path.join(root, 'crew', 'app.html'), 'utf8');
  assert.match(page, /src="\/crew\/overlay\.js"/);
  assert.match(page, /href="\/crew\/crew\.css"/);
  assert.doesNotMatch(page, /three|src\/main\.js|importmap/);
  const server = fs.readFileSync(path.join(root, 'server.cjs'), 'utf8');
  assert.match(server, /crew\?\.rooms\.byCode\(at\.keycard\) \? 'crew\/app\.html'/, 'the server sends a crew room the app');
});

test('the pixel-art styling is gone from the office’s own panels', () => {
  assert.doesNotMatch(css, /pixel-frame|image-rendering: pixelated|cr-pixel/);
});
