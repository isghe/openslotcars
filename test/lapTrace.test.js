import { test } from 'node:test';
import assert from 'node:assert/strict';
import { OVAL, buildCircuit } from './helpers/circuits.js';
import { createContext, createWorld, stepWorld } from '../src/core/simulation.js';
import { createLapTimer, advanceTimer, markExit } from '../src/core/lapTimer.js';
import { TRACE_LIMIT, addTrace, createLapRecorder, createTraceLists } from '../src/core/lapTrace.js';

const L = 4;
const DT = 0.5;

/** Worlds of a car that is at `distances[i]` at the end of step `i + 1`. */
function drive(distances, { exitAtStep = null, stopAtStep = null, speed = 2 } = {}) {
  let timer = createLapTimer();
  let previousDistance = -0.5;
  return distances.map((distance, i) => {
    const stepIndex = i + 1;
    ({ timer } = advanceTimer(timer, {
      previousTime: i * DT, dt: DT, previousDistance, distance, laneLength: L,
    }));
    if (stepIndex === exitAtStep) {
      timer = markExit(timer, { time: stepIndex * DT, distance, laneLength: L });
    }
    previousDistance = distance;
    const car = { status: 'onTrack', distance, speed: stepIndex === stopAtStep ? 0 : speed };
    return { stepIndex, time: stepIndex * DT, car, timer };
  });
}

const frameOf = (steps, extra = {}) => ({
  steps, throttles: steps.map((w) => w.stepIndex / 100), restarted: false, recordedAt: 1000, ...extra,
});

// The line is crossed halfway through step 1 (0.25 s) and again at a quarter
// of step 5 (2.125 s).
const ONE_LAP = [0.5, 1.5, 2.5, 3.5, 5.5];

test('a closed lap yields a trace with one sample per step and the interpolated start', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const steps = drive(ONE_LAP);
  const closed = recorder.record(frameOf(steps, { recordedAt: 1_234_567 }));
  assert.equal(closed.length, 1);
  const [trace] = closed;
  const lap = steps.at(-1).timer.laps[0];
  assert.equal(trace.number, 1);
  assert.equal(trace.time, lap.time);
  assert.deepEqual(trace.sectors, lap.sectors.map((sector) => sector.time));
  assert.equal(trace.recordedAt, 1234);
  assert.equal(trace.dt, DT);
  // Step 1 ends 0.25 s after the crossing; step 5 belongs to the next lap.
  assert.equal(trace.offset, 0.25);
  assert.deepEqual(trace.distance, [500, 1500, 2500, 3500]);
  assert.deepEqual(trace.speed, [2000, 2000, 2000, 2000]);
  assert.deepEqual(trace.throttle, [1, 2, 3, 4]);
  assert.deepEqual(recorder.lists.recent, [trace]);
  assert.deepEqual(recorder.lists.best, [trace]);
});

test('the next lap starts with the step that closed the previous one', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const closed = recorder.record(frameOf(drive([...ONE_LAP, 6.5, 7.5, 9])));
  assert.equal(closed.length, 2);
  assert.equal(closed[1].number, 2);
  assert.deepEqual(closed[1].distance, [1500, 2500, 3500]);
  assert.equal(closed[1].offset, 5 * DT - closed[0].time - 0.25);
});

test('the way the steps are split into frames does not change the trace', () => {
  const steps = drive(ONE_LAP);
  const whole = createLapRecorder({ laneLength: L, dt: DT });
  const split = createLapRecorder({ laneLength: L, dt: DT });
  const expected = whole.record(frameOf(steps));
  const got = steps.flatMap((world) => split.record(frameOf([world])));
  assert.deepStrictEqual(got, expected);
});

test('a lap with an exit has no trace, and the next lap has one', () => {
  for (const exitAtStep of [1, 3]) {
    const recorder = createLapRecorder({ laneLength: L, dt: DT });
    const closed = recorder.record(frameOf(drive([...ONE_LAP, 6.5, 7.5, 9], { exitAtStep })));
    assert.deepEqual(closed.map((trace) => trace.number), [2], `exit at step ${exitAtStep}`);
    assert.deepEqual(recorder.lists.recent, closed);
    assert.deepEqual(recorder.lists.best, closed);
  }
});

test('an exit on the first step of a lap that starts on a step boundary drops that lap', () => {
  // The line is crossed exactly at the end of step 1, so the offset is zero.
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const closed = recorder.record(frameOf(drive([0, 1.5, 2.5, 3.5, 5.5], { exitAtStep: 1 })));
  assert.deepEqual(closed, []);
});

test('a lap in which the car stops has no trace, even if it drives on', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const closed = recorder.record(frameOf(drive([...ONE_LAP, 6.5, 7.5, 9], { stopAtStep: 3 })));
  assert.deepEqual(closed.map((trace) => trace.number), [2]);
});

test('a restart or a discard drops the running lap and keeps the lists', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  recorder.record(frameOf(drive(ONE_LAP)));
  const lists = recorder.lists;
  const steps = drive(ONE_LAP);

  // A new race whose clock happens to start at the same instant.
  recorder.record(frameOf(steps.slice(0, 2)));
  assert.deepEqual(recorder.record(frameOf([], { restarted: true })), []);
  const after = recorder.record(frameOf(steps.slice(2)));
  assert.deepEqual(after, [], 'a lap seen only in part must not be recorded');
  assert.equal(recorder.lists, lists);

  const discarded = createLapRecorder({ laneLength: L, dt: DT });
  discarded.record(frameOf(steps.slice(0, 2)));
  discarded.discard();
  assert.deepEqual(discarded.record(frameOf(steps.slice(2))), []);
});

test('the steps of a restart frame belong to the new race', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const [trace] = recorder.record(frameOf(drive(ONE_LAP), { restarted: true }));
  assert.equal(trace.distance.length, 4);
});

test('a line crossing a rounding error short of the line does not give a full lap distance', () => {
  const recorder = createLapRecorder({ laneLength: L, dt: DT });
  const steps = drive(ONE_LAP);
  steps[0] = { ...steps[0], car: { ...steps[0].car, distance: -1e-12 } };
  const [trace] = recorder.record(frameOf(steps));
  assert.equal(trace.distance[0], 0);
});

const traceOf = (number, time) => ({ number, time });

test('the recent list keeps the last ten laps, newest first', () => {
  let lists = createTraceLists();
  for (let n = 1; n <= TRACE_LIMIT + 3; n += 1) lists = addTrace(lists, traceOf(n, n));
  assert.equal(TRACE_LIMIT, 10);
  assert.deepEqual(lists.recent.map((t) => t.number), [13, 12, 11, 10, 9, 8, 7, 6, 5, 4]);
});

test('the best list keeps the ten fastest laps, the older first on a tie', () => {
  let lists = createTraceLists();
  const times = [5, 3, 4, 3, 9, 8, 7, 6, 2, 10, 11, 1];
  times.forEach((time, i) => { lists = addTrace(lists, traceOf(i + 1, time)); });
  assert.deepEqual(lists.best.map((t) => t.time), [1, 2, 3, 3, 4, 5, 6, 7, 8, 9]);
  assert.deepEqual(lists.best.slice(2, 4).map((t) => t.number), [2, 4]);

  // A slower lap does not change the best list.
  assert.equal(addTrace(lists, traceOf(13, 20)).best, lists.best);
});

test('adding a trace leaves the previous lists untouched', () => {
  const empty = createTraceLists();
  addTrace(empty, traceOf(1, 1));
  assert.deepEqual(empty, { best: [], recent: [] });
});

test('a recorder starts from the best traces given, and clear empties both lists', () => {
  const saved = [traceOf(9, 0.5)];
  const recorder = createLapRecorder({ laneLength: L, dt: DT, best: saved });
  assert.equal(recorder.lists.best, saved);
  assert.deepEqual(recorder.lists.recent, []);
  const steps = drive(ONE_LAP);
  recorder.record(frameOf(steps));
  assert.deepEqual(recorder.lists.best.map((trace) => trace.number), [9, 1]);

  recorder.record(frameOf(steps.slice(0, 2), { restarted: true }));
  recorder.clear();
  assert.deepEqual(recorder.lists, createTraceLists());
  assert.deepEqual(recorder.record(frameOf(steps.slice(2))), [], 'clear also drops the running lap');
});

test('laps of the simulation are recorded with samples that span them', () => {
  const context = createContext({ lane: buildCircuit(OVAL).lanes.inner });
  const recorder = createLapRecorder({ laneLength: context.laneLength, dt: context.dt });
  let world = createWorld(context);
  const closed = [];
  for (let i = 0; i < 1200; i += 1) {
    world = stepWorld(world, { throttle: 0.45 }, context);
    closed.push(...recorder.record({
      steps: [world], throttles: [0.45], restarted: false, recordedAt: 0,
    }));
  }
  assert.ok(closed.length >= 2, `${closed.length} laps`);
  assert.equal(closed.length, world.timer.laps.length);
  const lapMm = Math.round(context.laneLength * 1000);
  for (const trace of closed) {
    assert.ok(trace.offset >= 0 && trace.offset < context.dt);
    const last = trace.offset + (trace.distance.length - 1) * context.dt;
    assert.ok(last <= trace.time && trace.time - last <= context.dt + 1e-9);
    assert.ok(trace.distance.every((d, i) => Number.isInteger(d) && d >= 0 && d <= lapMm
      && (i === 0 || d >= trace.distance[i - 1])));
    assert.ok(trace.speed.every(Number.isInteger));
    assert.ok(trace.throttle.every((t) => t === 45));
  }
});
