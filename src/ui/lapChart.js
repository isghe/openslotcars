/**
 * The chart of a lap chosen in the tables. The boxes and their grid are in the
 * page; only the lines and the labels change.
 */

import { lapChart } from '../core/lapChart.js';

/**
 * @param {{figure: HTMLElement, hint: HTMLElement, title: HTMLElement,
 *   referenceTitle: HTMLElement, referenceKey: HTMLElement, length: HTMLElement,
 *   speed: object, throttle: object, gap: object}} elements Each quantity is
 *   `{top, middle, bottom, chosen, reference}`.
 */
export function createLapChart(elements) {
  const { figure, hint, title, referenceTitle, referenceKey, length } = elements;

  return {
    /**
     * Draws the chosen lap against the reference. Without a chosen lap the
     * chart is hidden, and the hint is shown if there are laps to choose from.
     */
    show({ chosen, reference, laneLength }) {
      figure.hidden = !chosen;
      hint.hidden = Boolean(chosen) || !reference;
      if (!chosen) return;
      const data = lapChart(chosen, reference, laneLength);
      title.textContent = data.title;
      referenceTitle.textContent = data.referenceTitle;
      // The sample of the dashed line only goes with a second lap.
      referenceKey.hidden = !data.speed.reference;
      length.textContent = data.length;
      for (const name of ['speed', 'throttle', 'gap']) {
        const { top, middle, bottom, chosen: own, reference: other } = elements[name];
        top.textContent = data[name].top;
        middle.textContent = data[name].middle;
        bottom.textContent = data[name].bottom;
        own.setAttribute('points', data[name].chosen);
        other?.setAttribute('points', data[name].reference);
      }
    },

    /** Brings the chart into view, after the player chose a lap. */
    reveal() {
      figure.scrollIntoView({ block: 'nearest' });
    },
  };
}
