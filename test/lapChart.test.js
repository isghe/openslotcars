import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEIGHT, WIDTH, lapChart, lapGap } from '../src/core/lapChart.js';
import { createLapChart } from '../src/ui/lapChart.js';

// A lap of 4 m driven at constant speed, sampled every second.
const steady = (number, speed) => {
  const time = 4 / speed;
  const distance = [];
  for (let t = 0.5; t < time; t += 1) distance.push(Math.round(speed * t * 1000));
  return {
    number,
    time,
    dt: 1,
    offset: 0.5,
    distance,
    speed: distance.map(() => speed * 1000),
    throttle: distance.map(() => 50),
  };
};

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);

test('the gap grows along the lane and ends at the difference of the lap times', () => {
  const gap = lapGap(steady(2, 0.8), steady(1, 1), 4);
  assert.deepEqual(gap[0], [0, 0]);
  assert.equal(gap.at(-1)[0], 4);
  near(gap.at(-1)[1], 1);
  // At constant speeds the gap is proportional to the distance.
  for (const [distance, value] of gap) near(value, distance / 4);
});

test('a faster lap has a negative gap', () => {
  const gap = lapGap(steady(1, 1), steady(2, 0.8), 4);
  near(gap.at(-1)[1], -1);
  assert.ok(gap.slice(1).every(([, value]) => value < 0));
});

test('samples rounded onto the line do not change the gap at the ends', () => {
  // A sample at 0 m and one at 4 m, both away from the instants of the line.
  const rounded = { number: 2, time: 5, dt: 1, offset: 0.5, distance: [0, 4000], speed: [1, 1], throttle: [0, 0] };
  const gap = lapGap(rounded, steady(1, 1), 4);
  assert.deepEqual(gap[0], [0, 0]);
  assert.deepEqual(gap.at(-1), [4, 1]);
});

test('two samples at the same distance do not break the gap', () => {
  const slow = { number: 1, time: 3, dt: 1, offset: 0.5, distance: [0, 2000, 2000], speed: [0, 1, 1], throttle: [0, 0, 0] };
  assert.ok(lapGap(slow, steady(2, 1), 4).every(([, value]) => Number.isFinite(value)));
});

test('the chart draws both laps in the same box', () => {
  const data = lapChart(steady(2, 0.8), steady(1, 2), 4);
  assert.equal(data.title, 'Chosen: lap 2, 5.000 s');
  assert.equal(data.referenceTitle, 'Fastest: lap 1, 2.000 s');
  assert.equal(data.length, '4.00 m');
  // The scale of the speed is the whole number above the faster of the two.
  assert.deepEqual([data.speed.top, data.speed.middle, data.speed.bottom], ['2', '1', '0']);
  assert.equal(data.speed.reference.split(' ')[0], `${(WIDTH / 4).toFixed(1)},${(0).toFixed(2)}`);
  assert.equal(data.speed.chosen.split(' ')[0], `100.0,${(HEIGHT * 0.6).toFixed(2)}`);
  assert.equal(data.throttle.chosen.split(' ')[0], '100.0,50.00');
  assert.deepEqual([data.gap.top, data.gap.middle, data.gap.bottom], ['+3.00', '0', '-3.00']);
  // Zero is in the middle, and behind is above it.
  assert.equal(data.gap.chosen.split(' ')[0], '0.0,50.00');
  assert.equal(data.gap.chosen.split(' ').at(-1), '1000.0,0.00');
});

test('the fastest lap itself is drawn alone', () => {
  const fastest = steady(1, 1);
  const data = lapChart(fastest, fastest, 4);
  assert.equal(data.referenceTitle, 'This is the fastest lap listed.');
  assert.notEqual(data.speed.chosen, '');
  assert.equal(data.speed.reference, '');
  assert.equal(data.throttle.reference, '');
  assert.equal(data.gap.chosen, '');
  assert.deepEqual([data.gap.top, data.gap.bottom], ['+0.05', '-0.05']);
});

test('without a reference there is no second line and no title for it', () => {
  const data = lapChart(steady(1, 1), undefined, 4);
  assert.equal(data.referenceTitle, '');
  assert.equal(data.speed.reference, '');
});

function elements() {
  const node = () => ({
    hidden: false,
    textContent: '',
    attributes: {},
    setAttribute(name, value) { this.attributes[name] = value; },
  });
  const quantity = (reference = true) => ({
    top: node(), middle: node(), bottom: node(), chosen: node(), reference: reference ? node() : null,
  });
  return {
    figure: node(), hint: node(), title: node(), referenceTitle: node(), referenceKey: node(),
    length: node(), speed: quantity(), throttle: quantity(), gap: quantity(false),
  };
}

test('the page shows the chart, or the hint, or neither', () => {
  const page = elements();
  const chart = createLapChart(page);
  const fastest = steady(1, 1);
  chart.show({ chosen: null, reference: undefined, laneLength: 4 });
  assert.deepEqual([page.figure.hidden, page.hint.hidden], [true, true]);
  chart.show({ chosen: null, reference: fastest, laneLength: 4 });
  assert.deepEqual([page.figure.hidden, page.hint.hidden], [true, false]);
  chart.show({ chosen: steady(2, 0.8), reference: fastest, laneLength: 4 });
  assert.deepEqual([page.figure.hidden, page.hint.hidden, page.referenceKey.hidden], [false, true, false]);
  assert.notEqual(page.speed.reference.attributes.points, '');
  assert.notEqual(page.gap.chosen.attributes.points, '');
  // Choosing the fastest lap must remove the lines of the one before.
  chart.show({ chosen: fastest, reference: fastest, laneLength: 4 });
  assert.equal(page.referenceKey.hidden, true);
  assert.equal(page.speed.reference.attributes.points, '');
  assert.equal(page.gap.chosen.attributes.points, '');
});
