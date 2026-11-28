/**
 * The chart of a lap chosen in the tables. The boxes and their grid are in the
 * page; only the lines, their colors and the labels change.
 *
 * Each line is painted with a gradient of two stops per sector, so that its
 * color changes sharply at the boundaries without splitting the line.
 */

import { lapChart } from '../core/lapChart.js';

/**
 * @param {{figure: HTMLElement, hint: HTMLElement, title: HTMLElement,
 *   referenceTitle: HTMLElement, referenceKey: HTMLElement, length: HTMLElement,
 *   stops: {chosen: ArrayLike<Element>, reference: ArrayLike<Element>},
 *   speed: object, throttle: object, gap: object, gapSpeed: object}} elements
 *   `gapSpeed` are the speeds in the box of the gap. Each quantity is
 *   `{top, middle, bottom, chosen, reference}`; `stops` are those of the two
 *   gradients.
 */
export function createLapChart(elements) {
  const { figure, hint, title, referenceTitle, referenceKey, length } = elements;

  return {
    /**
     * Draws the chosen lap against the reference. Without a chosen lap the
     * chart is hidden, and the hint is shown if there are laps to choose from.
     */
    show({ chosen, reference, laneLength, records }) {
      figure.hidden = !chosen;
      hint.hidden = Boolean(chosen) || !reference;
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
