import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lapRows } from '../src/core/lapTable.js';

// Built from local time, so the expected text does not depend on the time zone.
const recordedAt = new Date(2026, 0, 2, 3, 4, 5).getTime() / 1000;
const trace = (number, time, sectors = [1, 1, 1, time - 3]) => ({ number, time, sectors, recordedAt });

test('a row holds number, time, gap, sectors and local date', () => {
  const fastest = trace(7, 3.5);
  assert.deepEqual(lapRows([trace(12, 3.625, [0.9, 0.8, 1, 0.925])], fastest), [{
    number: '12',
    time: '3.625 s',
    gap: '+0.125',
    sectors: ['0.900', '0.800', '1.000', '0.925'],
    date: '2026-01-02 03:04:05',
  }]);
});

test('the rows keep the order of the list and the fastest has no gap', () => {
  const fastest = trace(2, 4);
  const rows = lapRows([trace(3, 4.5), fastest], fastest);
  assert.deepEqual(rows.map((row) => [row.number, row.gap]), [['3', '+0.500'], ['2', '+0.000']]);
});

test('from one minute on, durations are written with minutes', () => {
  const [row] = lapRows([trace(2, 125, [61, 2, 1, 61])], trace(1, 60));
  assert.equal(row.time, '2:05.000');
  assert.equal(row.gap, '+1:05.000');
  assert.deepEqual(row.sectors, ['1:01.000', '2.000', '1.000', '1:01.000']);
});

test('an empty list has no rows, even without a fastest lap', () => {
  assert.deepEqual(lapRows([], undefined), []);
});
