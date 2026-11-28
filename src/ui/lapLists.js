/**
 * The panel with the tables of the fastest and of the latest laps. In the game
 * page a button opens and closes it, and it is closed when the page opens; in
 * the telemetry window there is no such button.
 *
 * A row can be chosen, with a pointer anywhere on it or with the button of its
 * lap number, to see its chart against the fastest lap; choosing it again
 * closes the chart. The records of the sectors only color the chart.
 *
 * On a narrow screen the style sheet lays each row out as a grid, which can
 * take the table roles away from the elements: they are therefore written
 * explicitly, here and in the page.
 */

import { lapRows } from '../core/lapTable.js';

/**
 * @param {{button?: HTMLElement, panel: HTMLElement,
 *   fastest: {table: HTMLElement, body: HTMLElement, empty: HTMLElement},
 *   recent: {table: HTMLElement, body: HTMLElement, empty: HTMLElement},
 *   chart: {show: Function, reveal: Function}}} elements
 */
export function createLapLists({ button, panel, fastest, recent, chart }) {
  let lists = { best: [], recent: [] };
  let laneLength;
  let records = [];
  let chosen = null;
  // The button of each row, with its trace, for the two tables.
  const picks = new Map([[fastest, []], [recent, []]]);

  button?.addEventListener('click', (event) => {
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    // After a pointer click, Space belongs to the game again.
    if (event.detail !== 0) button.blur();
  });

  /** Marks the chosen rows and draws the chart. */
  function update() {
    for (const rows of picks.values()) {
      for (const { trace, pick } of rows) {
        pick.setAttribute('aria-pressed', String(trace === chosen));
      }
    }
    chart.show({ chosen, reference: lists.best[0], laneLength, records });
  }

  function choose(trace) {
    chosen = trace === chosen ? null : trace;
    update();
    if (chosen) chart.reveal();
  }

  function fill(list, traces) {
    const { table, body, empty } = list;
    const element = (tag, role, text) => {
      const node = body.ownerDocument.createElement(tag);
      if (role) node.setAttribute('role', role);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    // The rows are replaced: the focus has to follow its lap.
    const focused = picks.get(list)
      .find(({ pick }) => pick === body.ownerDocument.activeElement)?.trace;
    const made = [];
    body.replaceChildren(...lapRows(traces, lists.best[0]).map((row, i) => {
      const trace = traces[i];
      const line = element('tr', 'row');
      const pick = element('button', null, row.number);
      pick.type = 'button';
      pick.className = 'lap-pick';
      pick.setAttribute('aria-label', `Chart of lap ${row.number}, ${row.time}`);
      const first = element('td', 'cell');
      first.append(pick);
      const cells = [row.time, row.gap, ...row.sectors, row.date]
        .map((text) => element('td', 'cell', text));
      line.append(first, ...cells);
      // The click of the button reaches the row too.
      line.addEventListener('click', (event) => {
        // After a pointer click, Space belongs to the game again.
        if (event.detail !== 0) pick.blur();
        choose(trace);
      });
      made.push({ trace, pick });
      return line;
    }));
    picks.set(list, made);
    made.find(({ trace }) => trace === focused)?.pick.focus({ preventScroll: true });
    table.hidden = traces.length === 0;
    empty.hidden = traces.length > 0;
  }

  return {
    /**
     * Shows the lists of a lap recorder, of a lap of `length` metres, with the
     * record of each sector. Call it only when the lists change.
     */
    show(next, length, sectorRecords = []) {
      lists = next;
      laneLength = length;
      records = sectorRecords;
      if (!lists.best.includes(chosen) && !lists.recent.includes(chosen)) chosen = null;
      fill(fastest, lists.best);
      fill(recent, lists.recent);
      update();
    },

    /** Colors the chart again after a record changed, without new tables. */
    setRecords(sectorRecords) {
      records = sectorRecords;
      update();
    },
  };
}
