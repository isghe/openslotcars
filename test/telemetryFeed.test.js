import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTelemetryFeed } from '../src/ui/telemetryFeed.js';

function listener() {
  const seen = [];
  const listen = (state) => seen.push(state);
  return { seen, listen };
}

test('a window gets the current laps and then every change', () => {
  const feed = createTelemetryFeed();
  const early = listener();
  feed.subscribe(early.listen);
  assert.deepEqual(early.seen, []);
  const first = { circuitName: 'Oval' };
  const second = { circuitName: 'Chicane' };
  feed.publish(first);
  const late = listener();
  feed.subscribe(late.listen);
  feed.publish(second);
  assert.deepEqual(early.seen, [first, second]);
  assert.deepEqual(late.seen, [first, second]);
  // The same object, so that the chosen lap can be recognized.
  assert.equal(late.seen[1], second);
});

test('a window that ends its subscription gets nothing more', () => {
  const feed = createTelemetryFeed();
  const { seen, listen } = listener();
  feed.subscribe(listen)();
  feed.publish({});
  assert.deepEqual(seen, []);
});

test('a failing window is dropped and does not stop the others', () => {
  const feed = createTelemetryFeed();
  let calls = 0;
  feed.subscribe(() => {
    calls += 1;
    throw new Error('closed');
  });
  const other = listener();
  feed.subscribe(other.listen);
  feed.publish({});
  feed.publish({});
  assert.equal(calls, 1);
  assert.equal(other.seen.length, 2);
});

test('closing tells the windows once and drops them', () => {
  const feed = createTelemetryFeed();
  const { seen, listen } = listener();
  feed.publish({});
  feed.subscribe(listen);
  feed.close();
  feed.publish({});
  assert.equal(seen.length, 2);
  assert.equal(seen[1], null);
});
