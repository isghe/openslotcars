import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createTraceStorage } from '../src/data/traceStorage.js';
import { createTimingStorage } from '../src/data/timingStorage.js';
import { createLapTimer } from '../src/core/lapTimer.js';

function memory() {
  const data = new Map();
  return {
    data, writes: 0,
    getItem(key) { return data.get(key) ?? null; },
    setItem(key, value) { data.set(key, value); this.writes += 1; },
    removeItem(key) { data.delete(key); },
  };
}

function store(storage, circuitId = 'oval', signature = 'geometry-and-rules') {
  return createTraceStorage({ getStorage: () => storage, circuitId, signature });
}

const trace = (number, time) => ({
  number, time, sectors: [time / 4, time / 4, time / 4, time / 4], recordedAt: 1_795_000_000,
  dt: 0.5, offset: 0.25, distance: [500, 1500], speed: [2000, 2100], throttle: [45, 100],
});

const BEST = [trace(3, 2), trace(1, 3), trace(2, 3)];

test('the best traces survive a new store, under a key of their own', () => {
  const storage = memory();
  store(storage, 'oval', 'a b').save(BEST);
  assert.deepEqual([...storage.data.keys()], ['openslotcars:telemetry:v1:oval:a%20b']);
  assert.deepEqual(store(storage, 'oval', 'a b').load(), BEST);
});

test('a store with nothing saved, or without storage, loads an empty list', () => {
  assert.deepEqual(store(memory()).load(), []);
  const denied = createTraceStorage({
    getStorage() { throw new Error('SecurityError'); }, circuitId: 'oval', signature: 'rules',
  });
  assert.deepEqual(denied.load(), []);
  denied.save(BEST);
  assert.equal(denied.load(), BEST);
  assert.equal(denied.clear(), false);
  assert.equal(denied.load(), BEST);
});

test('a full storage keeps the traces in memory and is not retried at every frame', () => {
  let attempts = 0;
  const full = store({
    getItem: () => null,
    setItem() { attempts += 1; throw new Error('QuotaExceededError'); },
    removeItem() {},
  });
  full.save(BEST);
  full.save(BEST);
  assert.equal(attempts, 1);
  assert.equal(full.load(), BEST);
});

test('storage is written only when the list changes', () => {
  const storage = memory();
  const first = store(storage);
  first.save(first.load());
  assert.equal(storage.writes, 0, 'an empty list just loaded must not be written');
  for (let i = 0; i < 100; i += 1) first.save(BEST);
  assert.equal(storage.writes, 1);

  const second = store(storage);
  const loaded = second.load();
  second.save(loaded);
  assert.equal(storage.writes, 1, 'a list just loaded must not be written back');
  second.save([...loaded, trace(4, 5)]);
  assert.equal(storage.writes, 2);
});

test('damaged archives load as an empty list', () => {
  const storage = memory();
  store(storage).save(BEST);
  const [[key, raw]] = storage.data;
  const withTrace = (change) => (data) => ({ ...data, best: [{ ...data.best[0], ...change }] });
  for (const corrupt of [
    () => '{',
    () => 'null',
    (data) => ({ ...data, version: 2 }),
    (data) => ({ ...data, signature: 'other' }),
    (data) => ({ ...data, best: {} }),
    (data) => ({ ...data, best: Array(11).fill(data.best[0]) }),
    (data) => ({ ...data, best: [data.best[1], data.best[0]] }),
    (data) => ({ ...data, best: [null] }),
    withTrace({ number: 0 }),
    withTrace({ number: 1.5 }),
    withTrace({ time: 0 }),
    withTrace({ time: '2' }),
    withTrace({ sectors: null }),
    withTrace({ sectors: [1, -1, 1, 1] }),
    withTrace({ sectors: [1, 1, 1] }),
    withTrace({ recordedAt: -1 }),
    withTrace({ dt: 0, offset: 0 }),
    withTrace({ offset: -0.1 }),
    withTrace({ offset: 0.6 }),
    withTrace({ distance: [], speed: [], throttle: [] }),
    withTrace({ distance: [1] }),
    withTrace({ speed: [1, 2.5] }),
    withTrace({ throttle: [0, 101] }),
    withTrace({ distance: [-1, 2] }),
  ]) {
    const value = corrupt(JSON.parse(raw));
    storage.data.set(key, typeof value === 'string' ? value : JSON.stringify(value));
    assert.deepEqual(store(storage).load(), [], String(corrupt));
  }
});

test('circuits and configurations keep separate traces, and clearing removes only one', () => {
  const storage = memory();
  store(storage).save(BEST);
  store(storage, 'club').save([trace(1, 4)]);
  const changed = store(storage, 'oval', 'changed-rules');
  assert.deepEqual(changed.load(), []);
  changed.save([trace(1, 6)]);
  assert.equal(store(storage).load().length, 3);

  assert.equal(changed.clear(), true);
  assert.deepEqual(changed.load(), []);
  assert.deepEqual(store(storage, 'oval', 'changed-rules').load(), []);
  assert.equal(store(storage).load().length, 3);
  assert.equal(store(storage, 'club').load().length, 1);
});

test('the traces and the timing archive of one configuration do not touch each other', () => {
  const storage = memory();
  const options = { getStorage: () => storage, circuitId: 'oval', signature: 'rules' };
  const timing = createTimingStorage(options);
  const traces = createTraceStorage(options);
  timing.save(createLapTimer());
  const [[timingKey, timingRaw]] = storage.data;

  traces.save(BEST);
  assert.equal(storage.data.size, 2);
  assert.equal(traces.clear(), true);
  assert.deepEqual([...storage.data], [[timingKey, timingRaw]]);
});

test('after clearing, the empty lists of a new start are not written', () => {
  const storage = memory();
  const traces = store(storage);
  traces.save(BEST);
  assert.equal(traces.clear(), true);
  traces.save([]);
  assert.equal(storage.data.size, 0);
  traces.save(BEST);
  assert.equal(storage.data.size, 1);
});
