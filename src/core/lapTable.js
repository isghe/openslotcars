/**
 * Rows of the two lap tables, as texts, from the lists of lap traces. The
 * tables themselves live in the page (`ui/lapLists.js`).
 *
 * This module is pure logic: no DOM, no clock, no randomness. The date of a
 * lap comes from its trace and is written in the local time zone.
 */

import { formatLapTime } from './lapTimer.js';

/** Seconds of a sector or of a gap: the unit is in the caption of the table. */
function seconds(value) {
  return value < 60 ? value.toFixed(3) : formatLapTime(value);
}

function twoDigits(value) {
  return String(value).padStart(2, '0');
}

/** "2026-11-28 22:15:17" in local time. */
function formatDate(recordedAt) {
  const date = new Date(recordedAt * 1000);
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())];
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map(twoDigits);
  return `${day.join('-')} ${time.join(':')}`;
}

/**
 * @param {object[]} traces The traces of one list, in the order to show.
 * @param {object|undefined} fastest The trace the gaps are measured from; it
 *   is never slower than any of `traces`.
 * @returns {Array<{number: string, time: string, gap: string,
 *   sectors: string[], date: string}>}
 */
export function lapRows(traces, fastest) {
  return traces.map((trace) => ({
    number: String(trace.number),
    time: formatLapTime(trace.time),
    gap: `+${seconds(trace.time - fastest.time)}`,
    sectors: trace.sectors.map(seconds),
    date: formatDate(trace.recordedAt),
  }));
}
