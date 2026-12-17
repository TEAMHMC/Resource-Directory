// Run with: npm run test:linkify
import assert from 'node:assert/strict';
import { linkify } from '../services/linkify.ts';

const links = (s) => linkify(s).filter((p) => p.href).map((p) => [p.text, p.href]);
const text = (s) => linkify(s).map((p) => p.text).join('');

// The reported failure: a bare address with no path.
assert.deepEqual(links('Check eventfinder.healthmatters.clinic for events.'), [['eventfinder.healthmatters.clinic', 'https://eventfinder.healthmatters.clinic']]);
assert.deepEqual(links('Try volunteer.healthmatters.clinic.'), [['volunteer.healthmatters.clinic', 'https://volunteer.healthmatters.clinic']]);
assert.deepEqual(links('See healthmatters.clinic/donate, then share.'), [['healthmatters.clinic/donate', 'https://healthmatters.clinic/donate']]);
assert.deepEqual(links('Go to www.healthmatters.clinic'), [['www.healthmatters.clinic', 'https://www.healthmatters.clinic']]);
assert.deepEqual(links('Try the Event Finder (eventfinder.healthmatters.clinic).'), [['eventfinder.healthmatters.clinic', 'https://eventfinder.healthmatters.clinic']]);
assert.deepEqual(links('Visit https://eventfinder.healthmatters.clinic/?q=yoga&x=1!'), [['https://eventfinder.healthmatters.clinic/?q=yoga&x=1', 'https://eventfinder.healthmatters.clinic/?q=yoga&x=1']]);

// Markdown style links show the label.
assert.deepEqual(links('Open [Event Finder](https://eventfinder.healthmatters.clinic) today'), [['Event Finder', 'https://eventfinder.healthmatters.clinic']]);

// Email becomes mailto and is not also read as a bare address.
assert.deepEqual(links('Write to tech@healthmatters.clinic.'), [['tech@healthmatters.clinic', 'mailto:tech@healthmatters.clinic']]);

// Things that must stay plain text.
assert.deepEqual(links('Health Matters Clinic is in Los Angeles.'), []);
assert.deepEqual(links('Call 988 or (323) 990-4325.'), []);
assert.deepEqual(links('notmyhealthmatters.clinic is not ours'), []);
assert.deepEqual(links('javascript:alert(1) and [x](javascript:alert(1))'), []);
assert.deepEqual(links('example.com is not ours'), []);

// Nothing is lost or reordered.
for (const s of ['Check eventfinder.healthmatters.clinic for events.', 'a (https://x.org/a_(b)) c', 'plain', '', 'Open [Event Finder](https://eventfinder.healthmatters.clinic) today']) {
  if (!s.includes('[')) assert.equal(text(s), s);
}
assert.deepEqual(links('a (https://x.org/a_(b)) c'), [['https://x.org/a_(b)', 'https://x.org/a_(b)']]);
console.log('linkify: all checks passed');
