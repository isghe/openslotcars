/**
 * Data of the chart of one lap against a reference lap: speed, throttle and gap
 * along the lane. The drawing lives in the page (`ui/lapChart.js`).
 *
 * The lines are the `points` of an SVG polyline in a box of `WIDTH` by `HEIGHT`:
 * the distance runs from the finish line on the left to the same line on the
 * right, and the largest value is at the top.
 *
 * Each sector of a line has a color: purple if the lap holds the record of that
 * sector, green if it is faster there than the other line, yellow otherwise.
 * On equal times the lap driven first wins.
 *
 * This module is pure logic: no DOM, no clock, no randomness.
 */

import { formatLapTime } from './lapTimer.js';

export const WIDTH = 1000;
export const HEIGHT = 100;

/** Smallest half range of the gap, in seconds. */
const GAP_STEP = 0.05;

/**
 * Instants of a lap along the lane, from the line at time zero to the line at
 * the lap time. Distances in metres, times in seconds.
 */
function timeline({ distance, offset, dt, time }, laneLength) {
  return {
    distance: [0, ...distance.map((mm) => mm / 1000), laneLength],
    time: [0, ...distance.map((_, i) => offset + i * dt), time],
  };
}

/** Time at a distance, interpolated; `from` is where the search starts. */
function timeAt(line, at, from) {
  let i = from;
  while (i < line.distance.length - 2 && line.distance[i + 1] < at) i += 1;
  const span = line.distance[i + 1] - line.distance[i];
  const part = span > 0 ? Math.min(1, Math.max(0, (at - line.distance[i]) / span)) : 1;
  return { time: line.time[i] + part * (line.time[i + 1] - line.time[i]), index: i };
}

/**
 * Gap of a lap to the reference, `[metres, seconds]` along the lane: positive
 * where the lap is behind. It is taken at the samples of both laps.
 */
export function lapGap(chosen, reference, laneLength) {
  const lines = [timeline(chosen, laneLength), timeline(reference, laneLength)];
  const at = [...new Set([...lines[0].distance, ...lines[1].distance])].sort((a, b) => a - b);
  const index = [0, 0];
  const gap = at.map((distance) => {
    const [own, other] = lines.map((line, i) => {
      const found = timeAt(line, distance, index[i]);
      index[i] = found.index;
      return found.time;
    });
    return [distance, own - other];
  });
  // On the line the times are those of the laps, whatever the samples say.
  gap[0] = [0, 0];
  gap[gap.length - 1] = [laneLength, chosen.time - reference.time];
  return gap;
}

function points(pairs, laneLength, min, max) {
  return pairs.map(([distance, value]) => {
    const x = (distance / laneLength) * WIDTH;
    const y = HEIGHT - ((value - min) / (max - min)) * HEIGHT;
    return `${x.toFixed(1)},${y.toFixed(2)}`;
  }).join(' ');
}

/** The samples of one quantity of a trace, as `[metres, value]`. */
function samples(trace, name, scale) {
  return trace.distance.map((mm, i) => [mm / 1000, trace[name][i] / scale]);
}

/** Whether a lap was driven before another one. */
function earlier(trace, other) {
  return trace.recordedAt < other.recordedAt
    || (trace.recordedAt === other.recordedAt && trace.number < other.number);
}

/** The four colors of one line; `other` is the lap of the other line, if any. */
function colors(trace, other, records) {
  return trace.sectors.map((time, i) => {
    const wins = other !== undefined
      && (time < other.sectors[i] || (time === other.sectors[i] && earlier(trace, other)));
    const record = records[i];
    // A record stays with the lap that set it first. Old archives do not say
    // which one it was: then the other line decides a tie.
    if (record && time === record.time) {
      const holds = record.lapNumber === undefined
        ? wins || other === undefined || time !== other.sectors[i]
        : record.lapNumber === trace.number;
      if (holds) return 'purple';
    }
    return wins ? 'green' : 'yellow';
  });
}

function describe(trace) {
  return `lap ${trace.number}, ${formatLapTime(trace.time)}`;
}

/** Value at a distance on a line of `[metres, value]`, flat beyond its ends. */
function valueAt(pairs, at) {
  const after = pairs.findIndex(([distance]) => distance >= at);
  if (after === 0) return pairs[0][1];
  if (after < 0) return pairs.at(-1)[1];
  const [from, low] = pairs[after - 1];
  const [to, high] = pairs[after];
  return low + ((at - from) / (to - from)) * (high - low);
}

/**
 * The values of the chart at one distance, as its lines show them: speed in
 * m/s, throttle in percent and gap in seconds. The other lap and the gap are
 * `null` when the chosen lap is drawn alone.
 */
export function lapValues(chosen, reference, laneLength, distance) {
  const other = reference === chosen ? undefined : reference;
  const read = (trace) => ({
    speed: valueAt(samples(trace, 'speed', 1000), distance),
    throttle: valueAt(samples(trace, 'throttle', 1), distance),
  });
  return {
    chosen: read(chosen),
    reference: other ? read(other) : null,
    gap: other ? valueAt(lapGap(chosen, other, laneLength), distance) : null,
  };
}

/**
 * @param {object} chosen The trace to show.
 * @param {object|undefined} reference The fastest trace listed; it can be the
 *   chosen one, and then only one line is drawn.
 * @param {number} laneLength Length of the lap in metres.
 * @param {Array<{time: number, lapNumber?: number}|null>} [records] The record
 *   of each sector, as kept by the lap timer.
 * @returns {{title: string, referenceTitle: string, length: string,
 *   colors: {chosen: string[], reference: string[]},
 *   speed: object, throttle: object, gap: object}} `colors` has one color per
 *   sector for each line, none for a line that is not there; the gap takes
 *   those of the chosen lap. Each quantity is
 *   `{top, middle, bottom, chosen, reference}`: three labels of the axis and the
 *   points of the two lines, empty for a line that is not there.
 */
export function lapChart(chosen, reference, laneLength, records = []) {
  const other = reference === chosen ? undefined : reference;
  const traces = other ? [chosen, other] : [chosen];

  function quantity(name, scale, top, format) {
    const line = (trace) => (trace ? points(samples(trace, name, scale), laneLength, 0, top) : '');
    return {
      top: format(top),
      middle: format(top / 2),
      bottom: format(0),
      chosen: line(chosen),
      reference: line(other),
    };
  }

  const fastestSpeed = Math.max(1, ...traces.flatMap((trace) => trace.speed)
    .map((speed) => speed / 1000));

  const gap = other ? lapGap(chosen, other, laneLength) : [];
  const largest = Math.max(0, ...gap.map(([, value]) => Math.abs(value)));
  // The tolerance keeps a gap that is a whole number of steps on its own range.
  const half = Math.max(1, Math.ceil(largest / GAP_STEP - 1e-9)) * GAP_STEP;

  let referenceTitle = '';
  if (other) referenceTitle = `Fastest: ${describe(other)}`;
  else if (reference) referenceTitle = 'This is the fastest lap listed.';

  return {
    title: `Chosen: ${describe(chosen)}`,
    referenceTitle,
    length: `${laneLength.toFixed(2)} m`,
    colors: {
      chosen: colors(chosen, other, records),
      reference: other ? colors(other, chosen, records) : [],
    },
    speed: quantity('speed', 1000, Math.ceil(fastestSpeed), (value) => String(value)),
    throttle: quantity('throttle', 1, 100, (value) => String(value)),
    gap: {
      top: `+${half.toFixed(2)}`,
      middle: '0',
      bottom: `-${half.toFixed(2)}`,
      chosen: other ? points(gap, laneLength, -half, half) : '',
      // The reference is the zero line of the grid.
      reference: '',
    },
  };
}
