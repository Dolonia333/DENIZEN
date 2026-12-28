'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { FACES, markup } = require('../src/buzz-signal-eyes.js');

const root = path.resolve(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');

test('Signal Eyes use three rounded bars per eye in the reference geometry', () => {
  for (const [name, face] of Object.entries(FACES)) {
    assert.equal(face.bars.length, 6, name);
    assert.ok(face.bars.every((b) => b.w === 4), name);
    assert.equal((markup(name).match(/class="bse-bar"/g) || []).length, 6, name);
  }
  assert.deepEqual(FACES.idle.bars.map((b) => b.x), [32, 38, 44, 80, 86, 92]);
  assert.deepEqual(FACES.idle.bars.map((b) => b.h), [16, 24, 16, 16, 24, 16]);
  assert.deepEqual(FACES.happy.bars.slice(0, 3).map((b) => [b.y, b.h]), [[22, 8], [18, 8], [22, 8]]);
  assert.equal(FACES.idle.color, '#2E6BF0');
});

test('every Buzz mascot and page uses the shared Signal Eyes', () => {
  const shared = read('src/buzz-signal-eyes.js');
  const landing = read('landing.html');
  const index = read('index.html');
  const desktop = read('desktop/buzz-overlay.html');
  assert.equal(landing.split(markup('idle')).length - 1, 3);
  assert.ok(landing.includes('./src/buzz-signal-eyes.js?v='));
  const loader = index.indexOf('./src/buzz-signal-eyes.js?v=');
  assert.ok(loader >= 0);
  for (const f of ['visitor-session', 'visitor-onboarding', 'denizen-phone-ui']) {
    assert.ok(loader < index.indexOf('./src/' + f + '.js?v='), f);
    assert.ok(read('src/' + f + '.js').includes('DenizenBuzzSignalEyes.markup'), f);
  }
  assert.ok(desktop.includes(shared), 'desktop overlay must embed the current shared component');
  for (const f of ['landing.html', 'src/visitor-session.js', 'src/visitor-onboarding.js', 'src/denizen-phone-ui.js', 'desktop/buzz-overlay.html']) {
    assert.doesNotMatch(read(f), /class="(?:landing-buzz-eye|vis-lobby-eye|onb-buzz-eye|dzp-fab-buzz-eye)"/, f);
  }
  assert.match(shared, /prefers-reduced-motion: reduce/);
});

test('landing and office pages link to the hosting provider', () => {
  for (const f of ['landing.html', 'index.html']) {
    assert.match(read(f), /<a[^>]*href="https:\/\/dolonia\.cloud" target="_blank" rel="noopener noreferrer">Hosted by Dolonia Data Tech<\/a>/, f);
  }
});
