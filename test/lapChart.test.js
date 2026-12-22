import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HEIGHT, WIDTH, lapChart, lapGap, lapValues } from '../src/core/lapChart.js';
import { createLapChart } from '../src/ui/lapChart.js';

// A lap of 4 m driven at constant speed, sampled every second.
const steady = (number, speed) => {
  const time = 4 / speed;
  const distance = [];
  for (let t = 0.5; t < time; t += 1) distance.push(Math.round(speed * t * 1000));
  return {
    number,
    time,
    recordedAt: number,
    dt: 1,
    offset: 0.5,
    distance,
    speed: distance.map(() => speed * 1000),
    throttle: distance.map(() => 50),
    sectors: [1, 1, 1, 1].map(() => time / 4),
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

test('each sector is purple for the record, green if faster than the other line, else yellow', () => {
  const chosen = { ...steady(2, 1), sectors: [0.9, 1.1, 1, 0.8] };
  const reference = { ...steady(1, 1), sectors: [1, 1, 1, 1.2] };
  const records = [0.7, 1, 1, 0.8].map((time) => ({ time }));
  assert.deepEqual(lapChart(chosen, reference, 4, records).colors, {
    chosen: ['green', 'yellow', 'yellow', 'purple'],
    reference: ['yellow', 'purple', 'purple', 'yellow'],
  });
  // Alone, a line has nothing to be faster than, and there is no second line.
  assert.deepEqual(lapChart(chosen, chosen, 4, records).colors, {
    chosen: ['yellow', 'yellow', 'purple', 'purple'],
    reference: [],
  });
});

test('on equal sectors the lap driven first wins', () => {
  const first = steady(1, 1);
  const second = steady(2, 1);
  const green = Array(4).fill('green');
  const yellow = Array(4).fill('yellow');
  // Not records: whichever line is the chosen one.
  const none = Array(4).fill({ time: 0.5 });
  assert.deepEqual(lapChart(second, first, 4, none).colors, { chosen: yellow, reference: green });
  assert.deepEqual(lapChart(first, second, 4, none).colors, { chosen: green, reference: yellow });
  // On the same second, the lower lap number is the earlier lap.
  assert.deepEqual(lapChart({ ...second, recordedAt: 1 }, first, 4, none).colors.reference, green);
  // A record with no lap number goes to the earlier line only.
  const unknown = Array(4).fill({ time: 1 });
  assert.deepEqual(lapChart(second, first, 4, unknown).colors,
    { chosen: yellow, reference: Array(4).fill('purple') });
});

test('a record is purple only for the lap that set it', () => {
  const records = Array(4).fill({ time: 1, lapNumber: 2 });
  const { colors } = lapChart(steady(2, 1), steady(1, 1), 4, records);
  assert.deepEqual(colors.chosen, Array(4).fill('purple'));
  assert.deepEqual(colors.reference, Array(4).fill('green'));
  // A third lap holds it: neither line is purple.
  const third = Array(4).fill({ time: 1, lapNumber: 3 });
  assert.ok(!Object.values(lapChart(steady(2, 1), steady(1, 1), 4, third).colors).flat().includes('purple'));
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

test('the values at a distance are those of the drawn lines', () => {
  const chosen = { ...steady(2, 0.8), speed: [800, 1000, 600, 800, 800], throttle: [0, 100, 50, 50, 50] };
  const values = lapValues(chosen, steady(1, 1), 4, 0.8);
  // Half way between the samples at 0.4 m and 1.2 m.
  near(values.chosen.speed, 0.9);
  near(values.chosen.throttle, 50);
  near(values.reference.speed, 1);
  near(values.gap, 0.2);
  // Before the first sample and after the last one the value is theirs.
  near(lapValues(chosen, undefined, 4, 0).chosen.speed, 0.8);
  near(lapValues(chosen, undefined, 4, 4).chosen.speed, 0.8);
});

test('a lap drawn alone has no other values and no gap', () => {
  const fastest = steady(1, 1);
  const values = lapValues(fastest, fastest, 4, 2);
  assert.deepEqual([values.reference, values.gap], [null, null]);
});

function elements() {
  const node = () => ({
    hidden: false,
    textContent: '',
    attributes: {},
    listeners: {},
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, listener) { this.listeners[type] = listener; },
    getBoundingClientRect: () => ({ left: 100, width: 200 }),
  });
  const box = () => ({ box: node(), cursor: node(), readout: node() });
  const quantity = (reference = true) => ({
    top: node(), middle: node(), bottom: node(), chosen: node(), reference: reference ? node() : null,
  });
  return {
    figure: node(), hint: node(), title: node(), referenceTitle: node(), referenceKey: node(),
    length: node(),
    boxes: { speed: box(), throttle: box(), gap: box() },
    stops: { chosen: Array.from({ length: 8 }, node), reference: Array.from({ length: 8 }, node) },
    speed: quantity(), throttle: quantity(), gap: quantity(false), gapSpeed: quantity(),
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
  // The box of the gap has the two speeds too, with their scale.
  for (const line of ['chosen', 'reference']) {
    assert.equal(page.gapSpeed[line].attributes.points, page.speed[line].attributes.points);
  }
  assert.deepEqual([page.gapSpeed.top.textContent, page.gapSpeed.bottom.textContent], ['1', '0']);
  assert.notEqual(page.gap.chosen.attributes.points, page.gapSpeed.chosen.attributes.points);
  chart.show({ chosen: steady(2, 0.8), reference: fastest, laneLength: 4, records: [{ time: 1 }] });
  assert.deepEqual(page.stops.chosen.map((stop) => stop.attributes['data-color']),
    ['yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow', 'yellow']);
  // Two stops for each sector: only the first sector of the reference is a record.
  assert.deepEqual(page.stops.reference.map((stop) => stop.attributes['data-color']),
    ['purple', 'purple', 'green', 'green', 'green', 'green', 'green', 'green']);
  // Choosing the fastest lap must remove the lines of the one before.
  chart.show({ chosen: fastest, reference: fastest, laneLength: 4 });
  assert.equal(page.referenceKey.hidden, true);
  assert.equal(page.speed.reference.attributes.points, '');
  assert.equal(page.gapSpeed.reference.attributes.points, '');
  assert.equal(page.gap.chosen.attributes.points, '');
});

test('a pointer on one box marks the same distance in all of them', () => {
  const page = elements();
  const chart = createLapChart(page);
  const fastest = steady(1, 1);
  const chosen = steady(2, 0.8);
  chart.show({ chosen, reference: fastest, laneLength: 4 });
  const { speed, throttle, gap } = page.boxes;
  // Three quarters along the box.
  throttle.box.listeners.pointermove({ clientX: 250, pointerType: 'mouse' });
  assert.equal(speed.readout.textContent, '3.00 m: chosen 0.80, fastest 1.00 m/s');
  assert.equal(throttle.readout.textContent, '3.00 m: chosen 50, fastest 50%');
  assert.equal(gap.readout.textContent, '3.00 m: gap +0.750 s, chosen 0.80, fastest 1.00 m/s');
  for (const { cursor } of Object.values(page.boxes)) {
    assert.deepEqual([cursor.attributes.visibility, cursor.attributes.x1], ['visible', '750.0']);
  }
  // Another lap under the same pointer; the fastest one has nothing to compare.
  chart.show({ chosen: fastest, reference: fastest, laneLength: 4 });
  assert.equal(speed.readout.textContent, '3.00 m: chosen 1.00 m/s');
  assert.equal(gap.readout.textContent, '3.00 m: chosen 1.00 m/s');
  // A lifted finger leaves the values, a mouse that goes away removes them.
  speed.box.listeners.pointerleave({ pointerType: 'touch' });
  assert.notEqual(speed.readout.textContent, '');
  speed.box.listeners.pointerleave({ pointerType: 'mouse' });
  assert.equal(speed.readout.textContent, '');
  assert.equal(gap.cursor.attributes.visibility, 'hidden');
});
