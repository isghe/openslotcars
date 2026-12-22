import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCircuitDefinition } from '../src/core/circuits.js';
import { createContext, createWorld } from '../src/core/simulation.js';
import { createRenderer } from '../src/ui/render.js';
import { CIRCUITS, buildCircuit, circuitById } from './helpers/circuits.js';

const SLOT_COLOR = '#9aa3ad';

/** A stand-in drawing surface that records the color of every stroke. */
function recorder() {
  const strokes = [];
  const state = {};
  return new Proxy({ strokes }, {
    get: (target, key) => (key === 'stroke' ? () => strokes.push(state.strokeStyle)
      : key in target ? target[key] : key in state ? state[key] : () => {}),
    set: (target, key, value) => { state[key] = value; return true; },
  });
}

function slotsDrawn(definition) {
  const circuit = buildCircuit(definition);
  const context = createContext({ lane: circuit.lanes.inner });
  const fixed = recorder();
  const canvas = {
    clientWidth: 1000, clientHeight: 700,
    getContext: () => recorder(),
    ownerDocument: { createElement: () => ({ getContext: () => fixed }) },
  };
  createRenderer(canvas, circuit, context).resize();
  return fixed.strokes.filter(color => color === SLOT_COLOR).length;
}

test('a single-lane circuit draws only the slot the car runs in, the others draw both', () => {
  assert.equal(slotsDrawn(circuitById('interlagos-circuit')), 1);
  for (const definition of CIRCUITS.filter(circuit => !circuit.singleLane)) {
    assert.equal(slotsDrawn(definition), 2, definition.id);
  }
});

test('only the Interlagos Circuit is a single-lane circuit, and the built circuit says so', () => {
  assert.deepEqual(CIRCUITS.filter(circuit => circuit.singleLane).map(circuit => circuit.id), ['interlagos-circuit']);
  assert.equal(buildCircuit(circuitById('interlagos-circuit')).singleLane, true);
  assert.equal(Object.hasOwn(buildCircuit(circuitById('oval')), 'singleLane'), false);
});

test('singleLane must be exactly true, and the lanes are still both required', () => {
  for (const bad of [false, 1, 'true', null]) {
    const raw = structuredClone(circuitById('interlagos-circuit'));
    raw.singleLane = bad;
    assert.throws(() => parseCircuitDefinition(raw), /singleLane/, String(bad));
  }
  const withoutOuter = structuredClone(circuitById('interlagos-circuit'));
  delete withoutOuter.lanes.outer;
  assert.throws(() => parseCircuitDefinition(withoutOuter), /lanes/);
});

/** Paths of the strokes drawn in each color, as lists of canvas points. */
function pathsByColor(definition) {
  const circuit = buildCircuit(definition);
  const context = createContext({ lane: circuit.lanes.inner });
  const paths = new Map();
  let current = [];
  const state = {};
  const fixed = new Proxy({}, {
    get: (target, key) => {
      if (key === 'beginPath') return () => { current = []; };
      if (key === 'moveTo' || key === 'lineTo') return (x, y) => current.push([x, y]);
      if (key === 'stroke') return () => paths.set(state.strokeStyle, [...(paths.get(state.strokeStyle) ?? []), current]);
      return key in state ? state[key] : () => {};
    },
    set: (target, key, value) => { state[key] = value; return true; },
  });
  const canvas = {
    clientWidth: 1000, clientHeight: 700,
    getContext: () => recorder(),
    ownerDocument: { createElement: () => ({ getContext: () => fixed }) },
  };
  createRenderer(canvas, circuit, context).resize();
  return paths;
}

test('a single-lane circuit has its slot in the middle of the track, the others keep the axis', () => {
  const single = pathsByColor(circuitById('interlagos-circuit'));
  const [slot] = single.get(SLOT_COLOR);
  assert.deepEqual(single.get('#3a3f47')[0], slot);
  assert.deepEqual(single.get('#d9dde3')[0], slot);
  const double = pathsByColor(circuitById('oval'));
  assert.notDeepEqual(double.get('#3a3f47')[0], double.get(SLOT_COLOR)[0]);
});

/** A stand-in drawing surface that follows the transformations and records what is drawn, in device pixels. */
function tracker() {
  let matrix = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let path = [];
  const log = { strokes: [], fills: [], rectangles: [] };
  const apply = (x, y) => [matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]];
  const state = {
    log,
    save() { stack.push(matrix); },
    restore() { matrix = stack.pop(); },
    setTransform(...next) { matrix = next; },
    translate(x, y) { matrix = [...matrix.slice(0, 4), matrix[0] * x + matrix[2] * y + matrix[4], matrix[1] * x + matrix[3] * y + matrix[5]]; },
    rotate(angle) {
      const [a, b, c, d, e, f] = matrix;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      matrix = [a * cos + c * sin, b * cos + d * sin, -a * sin + c * cos, -b * sin + d * cos, e, f];
    },
    beginPath() { path = []; },
    moveTo(x, y) { path.push(apply(x, y)); },
    lineTo(x, y) { path.push(apply(x, y)); },
    stroke() { log.strokes.push({ color: this.strokeStyle, points: path.slice() }); },
    fill() { log.fills.push({ color: this.fillStyle, points: path.slice() }); },
    fillRect(x, y, width, height) { log.rectangles.push({ color: this.fillStyle, center: apply(x + width / 2, y + height / 2) }); },
  };
  return new Proxy(state, { get: (target, key) => (key in target ? target[key] : () => {}) });
}

/** Draws a circuit with every mark and returns what was recorded, with a map from meters to device pixels. */
function drawing(definition) {
  const circuit = buildCircuit(definition);
  const context = createContext({ lane: circuit.lanes.inner });
  const fixed = tracker();
  const live = tracker();
  const canvas = {
    clientWidth: 1000, clientHeight: 700,
    getContext: () => live,
    ownerDocument: { createElement: () => ({ getContext: () => fixed }) },
  };
  const renderer = createRenderer(canvas, circuit, context, { curbs: true, curveMarkers: true });
  renderer.draw(createWorld(context), { steps: [] });
  // The slot is drawn from `lane.sample(0.02)`: two of its points give the scale and the origin.
  const slot = fixed.log.strokes.find(stroke => stroke.color === SLOT_COLOR).points;
  const world = context.lane.sample(0.02);
  const middle = Math.floor(world.length / 2);
  const scale = Math.hypot(slot[middle][0] - slot[0][0], slot[middle][1] - slot[0][1])
    / Math.hypot(world[middle].x - world[0].x, world[middle].y - world[0].y);
  const toMeters = ([x, y]) => ({ x: world[0].x + (x - slot[0][0]) / scale, y: world[0].y - (y - slot[0][1]) / scale });
  for (const [index, point] of world.entries()) {
    const found = toMeters(slot[index]);
    assert.ok(Math.hypot(found.x - point.x, found.y - point.y) < 1e-6, `the map from pixels to meters, point ${index}`);
  }
  return { circuit, context, fixed: fixed.log, live: live.log, toMeters };
}

const distanceTo = (points, point) => Math.min(...points.map(other => Math.hypot(other.x - point.x, other.y - point.y)));
const average = points => ({
  x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
  y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
});

test('on a single-lane circuit the curbs, the curve markers, the finish line and the sector marks are around the slot', () => {
  const { circuit, context, fixed, live, toMeters } = drawing(circuitById('interlagos-circuit'));
  const lane = context.lane;
  const lanePoints = lane.sample(0.004);
  const tolerance = 0.003;
  const near = (point, expected, message) => assert.ok(
    Math.hypot(point.x - expected.x, point.y - expected.y) < 1e-6, `${message}: ${JSON.stringify(point)} against ${JSON.stringify(expected)}`);

  // Curbs: every corner is 0.112 to 0.127 m (half the track, the edge and the curb) from the slot.
  const curbs = fixed.fills.filter(fill => fill.color === '#770000' || fill.color === '#e8e5df');
  assert.ok(curbs.length > 100, `curb blocks ${curbs.length}`);
  const half = circuit.trackWidth / 2;
  for (const block of curbs) {
    for (const corner of block.points) {
      const distance = distanceTo(lanePoints, toMeters(corner));
      assert.ok(distance > half + 0.012 - tolerance && distance < half + 0.012 + 0.015 + tolerance, `curb corner at ${distance} m`);
    }
  }

  // Curve markers: the middle of each reference line is on the slot.
  const markers = fixed.strokes.filter(stroke => stroke.color === '#65cfff' || stroke.color === '#d6a2ff');
  assert.ok(markers.length > 40, `markers ${markers.length}`);
  for (const { points } of markers) {
    const middle = toMeters([(points[0][0] + points[1][0]) / 2, (points[0][1] + points[1][1]) / 2]);
    assert.ok(distanceTo(lanePoints, middle) < tolerance, `a marker is ${distanceTo(lanePoints, middle)} m from the slot`);
  }

  // Finish line: the 16 cells are centered on the start of the slot.
  const checkers = live.rectangles.slice(16, 32);
  assert.deepEqual([...new Set(checkers.map(cell => cell.color))].sort(), ['#000000', '#ffffff']);
  near(average(checkers.map(cell => toMeters(cell.center))), lane.poseAt(0), 'finish line');

  // Sector marks: the line through the two rows of squares of each end passes through the slot at that end.
  const squares = live.rectangles.slice(0, 16).map(square => toMeters(square.center));
  for (let index = 0; index < 4; index += 1) {
    const [firstMiddle, secondMiddle] = [[0, 1], [2, 3]].map(([a, b]) => average([squares[index * 4 + a], squares[index * 4 + b]]));
    const along = { x: secondMiddle.x - firstMiddle.x, y: secondMiddle.y - firstMiddle.y };
    const target = lane.poseAt(context.laneLength * (index + 1) / 4);
    const length = Math.hypot(along.x, along.y);
    const off = Math.abs((target.x - firstMiddle.x) * along.y - (target.y - firstMiddle.y) * along.x) / length;
    assert.ok(off < 1e-6, `sector end ${index + 1} is ${off} m off the slot`);
  }
});
