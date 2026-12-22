import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLane } from '../src/core/geometry.js';
import {
  CHICANE,
  CLUB,
  INFINITE_LOOP,
  CIRCUITS,
  OVAL,
  TEARDROP,
  buildCircuit,
  circuitById,
} from './helpers/circuits.js';

const EPSILON = 1e-9;

function near(actual, expected, tolerance = EPSILON, message = '') {
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${message} expected ${expected}, got ${actual}`,
  );
}

test('the oval has an inner and an outer lane with the expected lengths', () => {
  const oval = buildCircuit(OVAL);
  assert.equal(oval.id, 'oval');
  assert.deepEqual(Object.keys(oval.lanes), ['inner', 'outer']);
  near(oval.lanes.inner.length, 4 + 0.7 * Math.PI);
  near(oval.lanes.outer.length, 4 + 0.9 * Math.PI);
  near(oval.track.centerLength, 4 + 0.8 * Math.PI);
});

test('the inner lane is shorter than the outer lane', () => {
  const oval = buildCircuit(OVAL);
  assert.ok(oval.lanes.inner.length < oval.lanes.outer.length);
});

test('the finish line lies in the middle of the main straight', () => {
  const oval = buildCircuit(OVAL);
  for (const lane of Object.values(oval.lanes)) {
    // One meter of straight before and after the line on each lane.
    for (const s of [-1, -0.5, 0, 0.5, 1 - 1e-6]) {
      assert.equal(lane.curvatureAt(s), 0, `s = ${s}`);
    }
    assert.notEqual(lane.curvatureAt(1 + 1e-6), 0);
    assert.notEqual(lane.curvatureAt(-1 - 1e-6), 0);
    near(lane.poseAt(0).heading, 0);
  }
});

test('the lanes fit inside the track width', () => {
  const oval = buildCircuit(OVAL);
  const offsets = Object.values(OVAL.lanes);
  const spacing = Math.max(...offsets) - Math.min(...offsets);
  near(spacing, 0.1);
  for (const offset of offsets) {
    assert.ok(Math.abs(offset) < OVAL.trackWidth / 2);
  }
  assert.equal(oval.trackWidth, 0.2);
});

test('the definition cannot be modified by accident, at any level', () => {
  assert.ok(Object.isFrozen(OVAL));
  assert.ok(Object.isFrozen(OVAL.pieces));
  assert.ok(Object.isFrozen(OVAL.lanes));
  assert.ok(Object.isFrozen(OVAL.start));
  for (const piece of OVAL.pieces) assert.ok(Object.isFrozen(piece));

  // Assignments fail loudly (modules run in strict mode) and change nothing.
  const before = OVAL.pieces[0].length;
  assert.throws(() => { OVAL.pieces[0].length = before + 0.1; }, TypeError);
  assert.throws(() => { OVAL.pieces[1].radius = 1; }, TypeError);
  assert.throws(() => { OVAL.pieces.push({}); }, TypeError);
  assert.throws(() => { OVAL.lanes.inner = 0; }, TypeError);
  assert.equal(OVAL.pieces[0].length, before);
  assert.doesNotThrow(() => buildCircuit(OVAL));
});

// Sideways shift of the S-bend of the chicane: two curves of 135 degrees and
// radius 0.2 m.
const S_SHIFT = 2 * 0.2 * (1 + Math.SQRT1_2);
const TILT = Math.asin(0.2);
// Interlagos Circuit: 19.868 m of straights and 12.172 m of arcs along the center line, added up from its
// definition (32 pieces). The net turning of 2 * PI, counterclockwise, makes the inner lane
// 0.05 * 2 * PI shorter than the center line and the outer one longer by the same amount.
const GP_CENTER = 19.868335148014545 + 12.172275269258856;
const STRAIGHT = Math.sqrt(1.5 ** 2 - 0.3 ** 2);

// Expected lane lengths, worked out by hand from the pieces of each circuit.
const EXPECTED_LENGTHS = {
  // Polygon perimeter 9.563937156161 m, minus 5.024303832001596 m
  // of corner tangencies, plus 4.073598474154766 m of circular fillets.
  serpentine: { inner: 8.29907253295519, outer: 8.927391063673149 },
  'infinite-loop': { inner: 2.4 + 1.8 * Math.PI, outer: 2.4 + 1.8 * Math.PI },
  // Polygon perimeter 12.8 m, minus twice the sum of the radii (3.1 m),
  // plus the six quarter arcs. Net turning offsets each lane by 0.1 * PI m.
  club: { inner: 6.6 + 1.45 * Math.PI, outer: 6.6 + 1.65 * Math.PI },
  oval: { inner: 4 + 0.7 * Math.PI, outer: 4 + 0.9 * Math.PI },
  speedway: { inner: 6 + 0.7 * Math.PI, outer: 6 + 0.9 * Math.PI },
  // 8.8 m of straights, outer arc radii totaling 1.6 m and inset radii 2 m,
  // all quarter turns; net lane offset is +/- 0.1 * PI.
  'speedway-infield': { inner: 8.8 + 1.7 * Math.PI, outer: 8.8 + 1.9 * Math.PI },
  // 5.9 m of straights (0.6 + 1.2 + 3.5 + 0.6), two half turns made of two
  // quarter circles each (the radii of the lanes of the first half turn add up
  // to 1.683 m - 0.1 m or + 0.1 m, those of the second one to 0.9 m or 1.1 m)
  // and two curves of 135 degrees (right and left), whose lane radii add up to
  // 0.4 m.
  chicane: {
    inner: 5.9 + ((1 + S_SHIFT - 0.1) + 0.9) * Math.PI / 2 + 0.3 * Math.PI,
    outer: 5.9 + ((1 + S_SHIFT + 0.1) + 1.1) * Math.PI / 2 + 0.3 * Math.PI,
  },
  'interlagos-circuit': {
    inner: GP_CENTER - 0.05 * 2 * Math.PI,
    outer: GP_CENTER + 0.05 * 2 * Math.PI,
  },
  teardrop: {
    inner: 2 * STRAIGHT + 0.25 * (Math.PI - 2 * TILT) + 0.55 * (Math.PI + 2 * TILT),
    outer: 2 * STRAIGHT + 0.35 * (Math.PI - 2 * TILT) + 0.65 * (Math.PI + 2 * TILT),
  },
};

test('the circuits are listed in order and found by identifier', () => {
  assert.deepEqual(
    CIRCUITS.map((circuit) => circuit.id),
    ['oval', 'speedway', 'speedway-infield', 'chicane', 'teardrop', 'club', 'infinite-loop', 'serpentine', 'interlagos-circuit'],
  );
  assert.ok(Object.isFrozen(CIRCUITS));
  for (const circuit of CIRCUITS) assert.equal(circuitById(circuit.id), circuit);
  assert.throws(() => circuitById('nowhere'), RangeError);
  assert.throws(() => circuitById(undefined), RangeError);
});

test('every circuit has its own readable name, which the built circuit keeps', () => {
  const names = CIRCUITS.map((circuit) => circuit.name);
  for (const name of names) assert.ok(typeof name === 'string' && name.trim() === name && name !== '');
  assert.equal(new Set(names).size, names.length);
  assert.deepEqual(names, ['Oval', 'Speedway', 'Speedway Infield', 'Chicane', 'Teardrop', 'Club', 'Infinite Loop', 'Labyrinth', 'Interlagos Circuit']);
  for (const definition of CIRCUITS) {
    assert.equal(buildCircuit(definition).name, definition.name);
  }
});

test('every circuit closes and has the expected lane lengths', () => {
  for (const definition of CIRCUITS) {
    const circuit = buildCircuit(definition);
    const expected = EXPECTED_LENGTHS[definition.id];
    assert.ok(expected, `no expected lengths for ${definition.id}`);
    assert.deepEqual(Object.keys(circuit.lanes), ['inner', 'outer']);
    near(circuit.lanes.inner.length, expected.inner, 1e-9, `${definition.id} inner`);
    near(circuit.lanes.outer.length, expected.outer, 1e-9, `${definition.id} outer`);
    if (definition.topology === 'figure-eight') near(circuit.lanes.inner.length, circuit.lanes.outer.length);
    else assert.ok(circuit.lanes.inner.length < circuit.lanes.outer.length, definition.id);
  }
});

test('Speedway Infield keeps the outer corners and has an asymmetric infield', () => {
  const { track } = buildCircuit(circuitById('speedway-infield'));
  const outer = track.pieces.filter(piece => piece.type === 'curve' && piece.radius === 0.4);
  assert.equal(outer.length, 4);
  for (const piece of outer) near(piece.angle, -Math.PI / 2);
  const original = buildCircuit(circuitById('speedway')).track;
  const extent = (track, axis) => {
    const values = track.pieces.flatMap(piece => [piece.start[axis], piece.end[axis]]);
    return Math.max(...values) - Math.min(...values);
  };
  near(extent(track, 'x'), extent(original, 'x'));
  near(extent(track, 'y'), extent(original, 'y'));
  near(track.pieces[0].length, 1);
  near(track.pieces.at(-1).length, 1);
  // A long horizontal hairpin fills the upper infield; a smaller detour
  // occupies the lower left, with both connected to the back straight.
  const entry = track.pieces[5].start;
  const exit = track.pieces[23].end;
  near(entry.x, 0.95); near(entry.y, -1.8);
  near(exit.x, -0.85); near(exit.y, -1.8);
  near(exit.heading, -Math.PI);
  const inset = track.pieces.slice(5, 24);
  assert.deepEqual(inset.filter(piece => piece.type === 'curve').map(piece => piece.radius), Array(10).fill(0.2));
  near(track.pieces[8].start.x, 0.55);
  near(track.pieces[8].length, 1.35);
  near(track.pieces[8].end.x, -0.8);
  near(track.pieces[8].start.y, -0.35);
  near(track.pieces[8].end.y, -0.35);
  near(track.pieces[12].length, 1.05);
  near(track.pieces[12].start.x, -0.8);
  near(track.pieces[12].end.x, 0.25);
  near(track.pieces[12].start.y, -0.9);
  near(track.pieces[12].end.y, -0.9);
  near(track.pieces[16].length, 0.25);
  near(track.pieces[16].start.x, 0.25);
  near(track.pieces[16].end.x, 0);
  near(track.pieces[16].start.y, -1.8);
  near(track.pieces[16].end.y, -1.8);
  near(track.pieces[20].start.x, -0.4);
  near(track.pieces[20].end.x, -0.45);
  near(track.pieces[20].start.y, -1.3);
  near(track.pieces[20].end.y, -1.3);
  for (const piece of inset) {
    for (const point of [piece.start, piece.end]) {
      assert.ok(point.x >= -1 - EPSILON && point.x <= 0.95 + EPSILON);
      assert.ok(point.y >= -1.8 - EPSILON && point.y <= -0.35 + EPSILON);
    }
  }
});

test('Labyrinth has varied bends, 30 and 45 degree diagonals and room between sections', () => {
  const definition = circuitById('serpentine');
  const { track } = buildCircuit(definition);
  const corners = track.pieces.filter(piece => piece.type === 'curve');
  assert.ok(new Set(corners.map(piece => piece.radius)).size >= 4);
  assert.ok(corners.every(piece => piece.radius >= 0.2), 'bends must retain a center radius of at least 20 cm');
  assert.ok(new Set(corners.map(piece => Math.round(Math.abs(piece.angle) * 180 / Math.PI))).size >= 4);
  const straights = track.pieces.filter(piece => piece.type === 'straight' && piece.length > 0.3);
  for (const angle of [Math.PI / 6, Math.PI / 4]) {
    assert.ok(straights.some(piece =>
      Math.abs(Math.abs(Math.sin(piece.start.heading)) - Math.sin(angle)) < EPSILON),
    `missing diagonal at ${angle * 180 / Math.PI} degrees`);
  }

  // Check nonlocal sections, including the curved surface, for overlaps.
  const center = createLane(track, 0);
  const step = center.length / Math.ceil(center.length / 0.02);
  const points = center.sample(step);
  assert.ok(points.some(p => p.x > -0.55 && p.x < -0.35 && Math.abs(p.y + 0.42) < EPSILON),
    'the detour must use the empty area between the finish straight and diagonal');
  near(definition.trackWidth, 0.2);
  const span = axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis]));
  assert.ok(span('x') + definition.trackWidth <= 2.8 + EPSILON
    && span('y') + definition.trackWidth <= 1.54 + EPSILON,
    'compact footprint keeps the track and car large on screen');
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) {
      const along = points[j].s - points[i].s;
      if (Math.min(along, center.length - along) < 0.6) continue;
      assert.ok(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)
        > definition.trackWidth + 0.02, `overlapping sections at samples ${i}, ${j}`);
    }
  }
});

test('Interlagos Circuit is a counterclockwise road course with a long straight, hairpins and a tight infield', () => {
  const definition = circuitById('interlagos-circuit');
  const { pieces } = buildCircuit(definition).track;
  assert.equal(pieces.length, 32);
  const curves = pieces.filter(piece => piece.type === 'curve');
  // Left and right turns, driven counterclockwise: the inner lane is on the left.
  assert.ok(curves.filter(piece => piece.angle < 0).length >= 5);
  assert.ok(curves.filter(piece => piece.angle > 0).length >= 8);
  near(curves.reduce((sum, piece) => sum + piece.angle, 0), 2 * Math.PI);
  assert.ok(definition.lanes.inner > 0 && definition.lanes.outer < 0);
  // The long back straight lies along the x axis, and the finish straight does not run along an axis.
  const longest = Math.max(...pieces.filter(piece => piece.type === 'straight').map(piece => piece.length));
  assert.ok(longest > 4 && longest < 4.5, `longest straight ${longest}`);
  assert.equal(pieces[4].length, longest);
  near(pieces[4].start.heading, 0);
  near(pieces[0].start.heading * 180 / Math.PI, -146);
  // Hairpins (more than 140 degrees) with a center radius of 0.2 to 0.25 m, and no tighter bend.
  const hairpins = curves.filter(piece => Math.abs(piece.angle) > 140 * Math.PI / 180 && piece.radius < 0.25);
  assert.ok(hairpins.length >= 4, `hairpins ${hairpins.length}`);
  assert.ok(curves.every(piece => piece.radius >= 0.2 - EPSILON));
  // The track is drawn around the slot (the inner lane, see `singleLane`), so the footprint and the gaps are
  // measured on that lane: the circuit fits in 5.6 x 4.6 m, and sections far apart along the lane keep a gap of
  // at least 0.04 m between the drawn surfaces (the nominal axis alone would give 0.12 m, but it is not drawn).
  const center = createLane(buildCircuit(definition).track, definition.lanes.inner);
  const points = center.sample(center.length / Math.ceil(center.length / 0.02));
  const span = axis => Math.max(...points.map(p => p[axis])) - Math.min(...points.map(p => p[axis]));
  assert.ok(span('x') + definition.trackWidth <= 5.6 && span('y') + definition.trackWidth <= 4.6);
  for (let i = 0; i < points.length; i += 2) {
    for (let j = i + 1; j < points.length; j += 2) {
      const along = points[j].s - points[i].s;
      if (Math.min(along, center.length - along) < 1) continue;
      assert.ok(Math.hypot(points[i].x - points[j].x, points[i].y - points[j].y)
        > definition.trackWidth + 0.04, `sections too close at samples ${i}, ${j}`);
    }
  }
});

test('the lanes of every circuit fit inside the track and its curves', () => {
  for (const definition of CIRCUITS) {
    const half = definition.trackWidth / 2;
    for (const offset of Object.values(definition.lanes)) {
      assert.ok(Math.abs(offset) < half, `${definition.id} lane ${offset}`);
    }
    for (const piece of definition.pieces) {
      if (piece.type === 'curve') {
        // The inner lane of a curve must keep a positive radius on either side.
        assert.ok(piece.radius > half, `${definition.id} radius ${piece.radius}`);
      }
    }
  }
});

test('the finish line of every circuit lies on a straight, heading along it', () => {
  for (const definition of CIRCUITS) {
    const first = definition.pieces[0];
    const last = definition.pieces[definition.pieces.length - 1];
    assert.equal(first.type, 'straight', definition.id);
    assert.equal(last.type, 'straight', definition.id);
    const clear = Math.min(first.length, last.length);
    for (const lane of Object.values(buildCircuit(definition).lanes)) {
      for (const fraction of [-1 + 1e-6, -0.5, 0, 0.5, 1 - 1e-6]) {
        assert.equal(lane.curvatureAt(fraction * clear), 0, `${definition.id} ${fraction}`);
      }
      near(lane.poseAt(0).heading, definition.start.heading);
    }
  }
});

test('the first straight of the chicane circuit has an S-bend: a long curve left, then right', () => {
  const { pieces } = buildCircuit(CHICANE).track;
  // Straight, S-bend, straight, half turn (two curves), long straight, half
  // turn (two curves), straight: there is no S-bend on the return straight.
  assert.equal(pieces.length, 10);
  assert.deepEqual(
    pieces.map((piece) => piece.type),
    ['straight', 'curve', 'curve', 'straight', 'curve', 'curve', 'straight', 'curve', 'curve', 'straight'],
  );
  const [left, right] = pieces.slice(1, 3);
  assert.ok(left.angle > 0 && right.angle < 0);
  near(left.angle, (3 * Math.PI) / 4);
  near(right.angle, (-3 * Math.PI) / 4);
  // Tighter than the half turns: this is what makes the car slow down.
  assert.equal(left.radius, 0.2);
  assert.equal(right.radius, 0.2);
  // The S-bend brings the track back to its heading, to the left of where it
  // started. Distances are measured along and across that heading.
  near(right.end.heading, left.start.heading);
  const { heading } = left.start;
  const dx = right.end.x - left.start.x;
  const dy = right.end.y - left.start.y;
  near(dx * Math.cos(heading) + dy * Math.sin(heading), 2 * 0.2 * Math.SQRT1_2, 1e-9, 'along');
  near(-dx * Math.sin(heading) + dy * Math.cos(heading), S_SHIFT, 1e-9, 'across');
});

test('the return straight of the chicane circuit is its long, fast part', () => {
  const { pieces } = buildCircuit(CHICANE).track;
  const longest = Math.max(...pieces.filter((piece) => piece.type === 'straight').map((piece) => piece.length));
  assert.equal(pieces[6].length, 3.5);
  assert.equal(pieces[6].length, longest);
  // Nothing on it but the straight: the pieces before and after are the half turns.
  assert.equal(pieces[5].type, 'curve');
  assert.equal(pieces[7].type, 'curve');
});

test('the first half turn of the chicane circuit tightens and the second widens', () => {
  const { pieces } = buildCircuit(CHICANE).track;
  const first = pieces.slice(4, 6);
  const second = pieces.slice(7, 9);
  for (const piece of [...first, ...second]) {
    assert.equal(piece.type, 'curve');
    near(piece.angle, -Math.PI / 2);
  }
  assert.equal(first[0].radius, 1.1);
  near(first[1].radius, 1 + S_SHIFT - 1.1);
  assert.ok(first[0].radius > first[1].radius);
  assert.deepEqual(second.map((piece) => piece.radius), [0.35, 0.65]);
  // Each half turn turns the heading around, clockwise, and shifts the track
  // sideways, to the right: by 1.0 m for the second one and by 1.0 m plus the
  // shift of the S-bend for the first one, which cancels it.
  for (const [[a, b], shift] of [[first, 1.0 + S_SHIFT], [second, 1.0]]) {
    near(b.end.heading - a.start.heading, -Math.PI);
    const { heading } = a.start;
    const dx = b.end.x - a.start.x;
    const dy = b.end.y - a.start.y;
    near(-dx * Math.sin(heading) + dy * Math.cos(heading), -shift, 1e-9, 'sideways');
  }
});

test('the chicane is driven clockwise and the oval counterclockwise, each on its shorter lane', () => {
  const turning = (definition) => buildCircuit(definition).track.pieces
    .reduce((sum, piece) => sum + (piece.type === 'curve' ? piece.angle : 0), 0);
  near(turning(CHICANE), -2 * Math.PI);
  near(turning(OVAL), 2 * Math.PI);
  // The inside of the circuit is to the right when driving clockwise (negative
  // offset) and to the left otherwise, and the car runs on the inner lane.
  assert.ok(CHICANE.lanes.inner < 0 && CHICANE.lanes.outer > 0);
  assert.ok(OVAL.lanes.inner > 0 && OVAL.lanes.outer < 0);
  for (const definition of [CHICANE, OVAL]) {
    const { lanes } = buildCircuit(definition);
    assert.ok(lanes.inner.length < lanes.outer.length, definition.id);
  }
});

test('the teardrop has a hairpin and a wide curve that add up to a full turn', () => {
  const [, hairpin, , wide] = buildCircuit(TEARDROP).track.pieces;
  assert.equal(hairpin.radius, 0.3);
  assert.equal(wide.radius, 0.6);
  near(hairpin.angle + wide.angle, 2 * Math.PI);
  assert.ok(hairpin.angle < Math.PI && wide.angle > Math.PI);
});

test('the club follows a clockwise rounded L with a left turn in its reentrant corner', () => {
  const { track, lanes } = buildCircuit(CLUB);
  assert.deepEqual(
    track.pieces.filter((piece) => piece.type === 'straight').map((piece) => piece.length),
    [0.8, 0.85, 0.65, 0.7, 1.85, 0.15, 1.6],
  );
  const corners = track.pieces.filter((piece) => piece.type === 'curve');
  const first = corners[0];
  near(first.radius, 1.2);
  near(first.start.x, -0.8);
  near(first.start.y, 0);
  near(first.end.x, -2);
  near(first.end.y, 1.2);
  near(lanes.inner.curvatureAt(0.9), -1 / 1.15);
  near(corners[1].radius, 0.35);
  near(corners[2].radius, 0.5);
  near(corners[1].start.x, -2);
  near(corners[1].start.y, 2.05);
  near(corners[2].end.x, -0.5);
  near(corners[2].end.y, 1.9);
  assert.equal(corners.filter((piece) => piece.angle > 0).length, 1);
  assert.equal(corners.filter((piece) => piece.angle < 0).length, 5);
  near(corners.reduce((sum, piece) => sum + piece.angle, 0), -2 * Math.PI);
  const reentrant = corners.find((piece) => piece.angle > 0);
  near(reentrant.start.x, -0.5);
  near(reentrant.start.y, 1.2);
  near(reentrant.end.x, -0.2);
  near(reentrant.end.y, 0.9);
  // The inner lane of the circuit is on the outside of this left turn.
  const s = track.pieces.slice(0, 7).reduce((sum, piece) => sum + (
    piece.type === 'straight' ? piece.length
      : Math.abs(piece.angle) * (piece.radius + Math.sign(piece.angle) * 0.05)
  ), 0);
  near(lanes.inner.curvatureAt(s + 0.1), 1 / 0.35);
  const points = lanes.inner.sample(0.02);
  near(Math.max(...points.map((point) => point.x)), 1.95, 0.001);
  near(Math.min(...points.map((point) => point.x)), -1.95, 0.001);
  near(Math.max(...points.map((point) => point.y)), 2.35, 0.001);
  near(Math.min(...points.map((point) => point.y)), 0.05, 0.001);
});

test('circuit direction follows the design rule, with zero net turning for the eight', () => {
  for (const definition of CIRCUITS) {
    const turns = definition.pieces.filter((piece) => piece.type === 'curve');
    const mixed = turns.some((piece) => piece.angle > 0)
      && turns.some((piece) => piece.angle < 0);
    const net = turns.reduce((sum, piece) => sum + piece.angle, 0);
    // Turns all the same way: counterclockwise. A mix runs the way it turns overall.
    const direction = definition.topology === 'figure-eight' ? -1 : mixed ? Math.sign(net) : 1;
    near(net, definition.topology === 'figure-eight' ? 0 : direction * 2 * Math.PI);
    assert.equal(Math.sign(definition.lanes.inner), direction, definition.id);
    assert.equal(Math.sign(definition.lanes.outer), -direction, definition.id);
  }
});

test('the horizontal eight has two opposite lobes and a perpendicular crossing', () => {
  const { track, lanes } = buildCircuit(INFINITE_LOOP);
  const first = track.pieces[1];
  const second = track.pieces[3];
  near(first.angle, -3 * Math.PI / 2);
  near(second.angle, 3 * Math.PI / 2);
  // Both diagonals pass through the origin; their headings differ by 90 degrees.
  const a = track.pieces[0], b = track.pieces[2];
  for (const [piece, distance] of [[a, 0.3], [b, 0.6]]) {
    near(piece.start.x + distance * Math.cos(piece.start.heading), 0);
    near(piece.start.y + distance * Math.sin(piece.start.heading), 0);
  }
  near(Math.abs(Math.cos(a.start.heading - b.start.heading)), 0);
  for (const lane of Object.values(lanes)) {
    const right = lane.curvatureAt(1);
    const left = lane.curvatureAt(lane.length - 1);
    assert.ok(right < 0 && left > 0);
    near(lane.length, 2.4 + 1.8 * Math.PI);
  }
  const points = lanes.inner.sample(.01);
  assert.ok(Math.max(...points.map(p=>p.x)) > 1.39);
  assert.ok(Math.min(...points.map(p=>p.x)) < -1.49);
});

test('every definition is frozen at any level', () => {
  for (const definition of CIRCUITS) {
    assert.ok(Object.isFrozen(definition), definition.id);
    assert.ok(Object.isFrozen(definition.pieces), definition.id);
    assert.ok(Object.isFrozen(definition.lanes), definition.id);
    assert.ok(Object.isFrozen(definition.start), definition.id);
    for (const piece of definition.pieces) assert.ok(Object.isFrozen(piece), definition.id);
  }
});

test('building a circuit twice gives independent equal results', () => {
  const a = buildCircuit(OVAL);
  const b = buildCircuit(OVAL);
  assert.notEqual(a.track, b.track);
  assert.equal(a.lanes.inner.length, b.lanes.inner.length);
  assert.deepEqual(a.lanes.outer.poseAt(3.3), b.lanes.outer.poseAt(3.3));
});
