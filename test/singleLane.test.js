import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseCircuitDefinition } from '../src/core/circuits.js';
import { createContext } from '../src/core/simulation.js';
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
