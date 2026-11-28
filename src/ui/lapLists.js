/**
 * The collapsible panel with the tables of the fastest and of the latest laps.
 * It is closed when the page opens.
 *
 * On a narrow screen the style sheet lays each row out as a grid, which can
 * take the table roles away from the elements: they are therefore written
 * explicitly, here and in the page.
 */

import { lapRows } from '../core/lapTable.js';

/**
 * @param {{button: HTMLElement, panel: HTMLElement,
 *   fastest: {table: HTMLElement, body: HTMLElement, empty: HTMLElement},
 *   recent: {table: HTMLElement, body: HTMLElement, empty: HTMLElement}}} elements
 */
export function createLapLists({ button, panel, fastest, recent }) {
  button.addEventListener('click', (event) => {
    const open = panel.hidden;
    panel.hidden = !open;
    button.setAttribute('aria-expanded', String(open));
    // After a pointer click, Space belongs to the game again.
    if (event.detail !== 0) button.blur();
  });

  function fill({ table, body, empty }, rows) {
    const element = (tag, role, text) => {
      const node = body.ownerDocument.createElement(tag);
      node.setAttribute('role', role);
      if (text !== undefined) node.textContent = text;
      return node;
    };
    body.replaceChildren(...rows.map((row) => {
      const line = element('tr', 'row');
      const cells = [row.number, row.time, row.gap, ...row.sectors, row.date]
        .map((text) => element('td', 'cell', text));
      line.append(...cells);
      return line;
    }));
    table.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
  }

  return {
    /** Shows the lists of a lap recorder. Call it only when they change. */
    show(lists) {
      fill(fastest, lapRows(lists.best, lists.best[0]));
      fill(recent, lapRows(lists.recent, lists.best[0]));
    },
  };
}
