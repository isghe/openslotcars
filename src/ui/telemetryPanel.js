/**
 * Finds the elements of the telemetry panel in a document, the game page or the
 * telemetry window, and wires the lap tables and the chart to them.
 */

import { createLapLists } from './lapLists.js';
import { createLapChart } from './lapChart.js';

/**
 * @param {Document} document The document that holds the panel.
 * @param {{button?: HTMLElement}} [options] `button` opens and closes the
 *   panel; without it the panel is always open.
 */
export function createTelemetryPanel(document, { button } = {}) {
  const byId = (id) => document.getElementById(id);
  const table = (name) => ({
    table: byId(`${name}-table`),
    body: byId(`${name}-rows`),
    empty: byId(`${name}-empty`),
  });
  const quantity = (name) => ({
    top: byId(`${name}-top`),
    middle: byId(`${name}-middle`),
    bottom: byId(`${name}-bottom`),
    chosen: byId(`${name}-chosen`),
    reference: byId(`${name}-reference`),
  });
  const box = (name) => ({
    box: byId(`${name}-box`),
    cursor: byId(`${name}-cursor`),
    readout: byId(`${name}-readout`),
  });
  const chart = createLapChart({
    figure: byId('lap-chart'),
    hint: byId('lap-chart-hint'),
    title: byId('lap-chart-title'),
    referenceTitle: byId('lap-chart-reference-title'),
    referenceKey: byId('lap-chart-reference-key'),
    length: byId('lap-chart-length'),
    stops: {
      chosen: byId('chart-chosen-colors').children,
      reference: byId('chart-reference-colors').children,
    },
    speed: quantity('speed'),
    throttle: quantity('throttle'),
    gap: quantity('gap'),
    gapSpeed: quantity('gap-speed'),
    boxes: { speed: box('speed'), throttle: box('throttle'), gap: box('gap') },
  });
  return createLapLists({
    chart,
    button,
    panel: byId('telemetry-panel'),
    fastest: table('fastest'),
    recent: table('recent'),
  });
}
