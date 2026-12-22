/**
 * The chart of a lap chosen in the tables. The boxes and their grid are in the
 * page; only the lines, their colors and the labels change.
 *
 * Each line is painted with a gradient of two stops per sector, so that its
 * color changes sharply at the boundaries without splitting the line.
 *
 * A pointer over a box, or a finger on it, marks the same distance in every box
 * and writes the values there above each one.
 */

import { WIDTH, lapChart, lapValues } from '../core/lapChart.js';

/** The text above each box, from the values at the marked distance. */
const READOUTS = {
  speed: ({ chosen, reference }) => compare(chosen.speed.toFixed(2), reference?.speed.toFixed(2), ' m/s'),
  throttle: ({ chosen, reference }) => compare(chosen.throttle.toFixed(0), reference?.throttle.toFixed(0), '%'),
  gap: ({ chosen, reference, gap }) => {
    const speeds = [chosen, reference].filter(Boolean).map(({ speed }) => speed.toFixed(2)).join(' / ');
    const behind = gap === null ? '' : `gap ${gap > 0 ? '+' : ''}${gap.toFixed(3)} s, `;
    return `${behind}${speeds} m/s`;
  },
};

function compare(chosen, reference, unit) {
  if (reference === undefined) return `chosen ${chosen}${unit}`;
  return `chosen ${chosen}, fastest ${reference}${unit}`;
}

/**
 * @param {{figure: HTMLElement, hint: HTMLElement, title: HTMLElement,
 *   referenceTitle: HTMLElement, referenceKey: HTMLElement, length: HTMLElement,
 *   stops: {chosen: ArrayLike<Element>, reference: ArrayLike<Element>},
 *   speed: object, throttle: object, gap: object, gapSpeed: object,
 *   boxes: Record<'speed'|'throttle'|'gap',
 *     {box: Element, cursor: Element, readout: HTMLElement}>}} elements
 *   `gapSpeed` are the speeds in the box of the gap. Each quantity is
 *   `{top, middle, bottom, chosen, reference}`; `stops` are those of the two
 *   gradients.
 */
export function createLapChart(elements) {
  const { figure, hint, title, referenceTitle, referenceKey, length, boxes } = elements;

  // The laps on screen, and the marked distance as a fraction of the lap.
  let drawn = null;
  let marked = null;

  /** Draws the cursor and the values of the marked distance, or removes them. */
  function mark() {
    const shown = drawn !== null && marked !== null;
    const distance = shown ? marked * drawn.laneLength : 0;
    const values = shown && lapValues(drawn.chosen, drawn.reference, drawn.laneLength, distance);
    for (const [name, { cursor, readout }] of Object.entries(boxes)) {
      cursor.setAttribute('visibility', shown ? 'visible' : 'hidden');
      if (shown) {
        cursor.setAttribute('x1', (marked * WIDTH).toFixed(1));
        cursor.setAttribute('x2', (marked * WIDTH).toFixed(1));
      }
      readout.textContent = shown ? `${distance.toFixed(2)} m: ${READOUTS[name](values)}` : '';
    }
  }

  for (const { box } of Object.values(boxes)) {
    const follow = (event) => {
      const { left, width } = box.getBoundingClientRect();
      if (!(width > 0)) return;
      marked = Math.min(1, Math.max(0, (event.clientX - left) / width));
      mark();
    };
    box.addEventListener('pointerdown', follow);
    box.addEventListener('pointermove', follow);
    // A finger leaves when it is lifted: its values stay, to be read.
    box.addEventListener('pointerleave', (event) => {
      if (event.pointerType !== 'mouse') return;
      marked = null;
      mark();
    });
  }

  return {
    /**
     * Draws the chosen lap against the reference. Without a chosen lap the
     * chart is hidden, and the hint is shown if there are laps to choose from.
     */
    show({ chosen, reference, laneLength, records }) {
      figure.hidden = !chosen;
      hint.hidden = Boolean(chosen) || !reference;
      drawn = chosen ? { chosen, reference, laneLength } : null;
      if (!chosen) marked = null;
      // New tables redraw the chart: the values under the pointer follow.
      mark();
      if (!chosen) return;
      const data = lapChart(chosen, reference, laneLength, records);
      for (const line of ['chosen', 'reference']) {
        Array.from(elements.stops[line]).forEach((stop, i) => {
          stop.setAttribute('data-color', data.colors[line][Math.floor(i / 2)] ?? 'yellow');
        });
      }
      title.textContent = data.title;
      referenceTitle.textContent = data.referenceTitle;
      // The sample of the dashed line only goes with a second lap.
      referenceKey.hidden = !data.speed.reference;
      length.textContent = data.length;
      // The box of the gap shows the speeds too, with their own scale.
      for (const name of ['speed', 'throttle', 'gap', 'gapSpeed']) {
        const shown = data[name === 'gapSpeed' ? 'speed' : name];
        const { top, middle, bottom, chosen: own, reference: other } = elements[name];
        top.textContent = shown.top;
        middle.textContent = shown.middle;
        bottom.textContent = shown.bottom;
        own.setAttribute('points', shown.chosen);
        other?.setAttribute('points', shown.reference);
      }
    },

    /** Brings the chart into view, after the player chose a lap. */
    reveal() {
      figure.scrollIntoView({ block: 'nearest' });
    },
  };
}
