import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLapLists } from '../src/ui/lapLists.js';

const ownerDocument = {
  activeElement: null,
  createElement(tag) {
    return {
      tag,
      attributes: {},
      children: [],
      textContent: '',
      blurred: 0,
      setAttribute(name, value) { this.attributes[name] = value; },
      append(...nodes) { this.children.push(...nodes); },
      addEventListener(type, listener) { this[type] = listener; },
      blur() { this.blurred += 1; },
      focus() { ownerDocument.activeElement = this; },
    };
  },
};

function table() {
  return {
    table: { hidden: true },
    empty: { hidden: false },
    body: {
      ownerDocument,
      children: [],
      replaceChildren(...nodes) { this.children = nodes; },
    },
  };
}

function setup() {
  const button = {
    attributes: {},
    blurred: 0,
    setAttribute(name, value) { this.attributes[name] = value; },
    addEventListener(type, listener) { this[type] = listener; },
    blur() { this.blurred += 1; },
  };
  const chart = {
    shown: null,
    revealed: 0,
    show(state) { this.shown = state; },
    reveal() { this.revealed += 1; },
  };
  const elements = { button, panel: { hidden: true }, fastest: table(), recent: table(), chart };
  return { ...elements, lists: createLapLists(elements) };
}

const trace = (number, time) => ({ number, time, sectors: [1, 1, 1, 1], recordedAt: 0 });
const row = (list, i) => list.body.children[i];
const pick = (list, i) => row(list, i).children[0].children[0];
const cells = (list, i) => row(list, i).children
  .map((cell) => cell.children[0]?.textContent ?? cell.textContent);

test('the button opens and closes the panel', () => {
  const { button, panel } = setup();
  button.click({ detail: 0 });
  assert.equal(panel.hidden, false);
  assert.equal(button.attributes['aria-expanded'], 'true');
  button.click({ detail: 0 });
  assert.equal(panel.hidden, true);
  assert.equal(button.attributes['aria-expanded'], 'false');
});

test('only a pointer click gives the focus back to the page', () => {
  const { button } = setup();
  button.click({ detail: 0 });
  assert.equal(button.blurred, 0);
  button.click({ detail: 1 });
  assert.equal(button.blurred, 1);
});

test('each list fills its table, with gaps from the fastest lap', () => {
  const { fastest, recent, lists } = setup();
  const quick = trace(1, 4);
  const slow = trace(2, 4.5);
  lists.show({ best: [quick, slow], recent: [slow, quick] });
  assert.deepEqual(cells(fastest, 0).slice(0, 7), ['1', '4.000 s', '+0.000', '1.000', '1.000', '1.000', '1.000']);
  assert.deepEqual(cells(recent, 0).slice(0, 3), ['2', '4.500 s', '+0.500']);
  assert.equal(cells(recent, 0).length, 8);
  assert.equal(recent.body.children[0].attributes.role, 'row');
  assert.equal(recent.body.children[0].children[0].attributes.role, 'cell');
  assert.equal(fastest.table.hidden, false);
  assert.equal(fastest.empty.hidden, true);
});

test('an empty list hides its table, also after it was filled', () => {
  const { fastest, recent, lists } = setup();
  lists.show({ best: [trace(1, 4)], recent: [] });
  assert.equal(recent.table.hidden, true);
  assert.equal(recent.empty.hidden, false);
  lists.show({ best: [], recent: [] });
  assert.equal(fastest.body.children.length, 0);
  assert.equal(fastest.table.hidden, true);
  assert.equal(fastest.empty.hidden, false);
});

test('a row is chosen for the chart, against the fastest lap, and closed again', () => {
  const { fastest, recent, chart, lists } = setup();
  const quick = trace(1, 4);
  const slow = trace(2, 4.5);
  lists.show({ best: [quick, slow], recent: [slow, quick] }, 7);
  assert.deepEqual(chart.shown, { chosen: null, reference: quick, laneLength: 7, records: [] });
  row(recent, 0).click({ detail: 1 });
  assert.deepEqual(chart.shown, { chosen: slow, reference: quick, laneLength: 7, records: [] });
  assert.equal(chart.revealed, 1);
  // The same lap is marked in both tables, and only it.
  assert.deepEqual([pick(fastest, 0), pick(fastest, 1), pick(recent, 0), pick(recent, 1)]
    .map((node) => node.attributes['aria-pressed']), ['false', 'true', 'true', 'false']);
  row(fastest, 1).click({ detail: 1 });
  assert.equal(chart.shown.chosen, null);
  assert.equal(chart.revealed, 1);
  assert.equal(pick(recent, 0).attributes['aria-pressed'], 'false');
});

test('only a pointer click takes the focus from the button of a row', () => {
  const { fastest, lists } = setup();
  lists.show({ best: [trace(1, 4)], recent: [] }, 7);
  const button = pick(fastest, 0);
  assert.equal(button.type, 'button');
  assert.equal(button.attributes['aria-label'], 'Chart of lap 1, 4.000 s');
  row(fastest, 0).click({ detail: 0 });
  assert.equal(button.blurred, 0);
  row(fastest, 0).click({ detail: 1 });
  assert.equal(button.blurred, 1);
});

test('new lists keep the chosen lap and the focus on it', () => {
  const { recent, chart, lists } = setup();
  const first = trace(1, 4.5);
  lists.show({ best: [first], recent: [first] }, 7);
  row(recent, 0).click({ detail: 0 });
  pick(recent, 0).focus();
  const quick = trace(2, 4);
  lists.show({ best: [quick, first], recent: [quick, first] }, 7);
  assert.deepEqual(chart.shown, { chosen: first, reference: quick, laneLength: 7, records: [] });
  assert.equal(ownerDocument.activeElement, pick(recent, 1));
  assert.equal(pick(recent, 1).attributes['aria-pressed'], 'true');
  assert.equal(chart.revealed, 1);
});

test('a lap that is no longer listed is no longer chosen', () => {
  const { recent, chart, lists } = setup();
  const gone = trace(1, 4.5);
  lists.show({ best: [gone], recent: [gone] }, 7);
  row(recent, 0).click({ detail: 0 });
  lists.show({ best: [], recent: [] }, 9);
  assert.deepEqual(chart.shown, { chosen: null, reference: undefined, laneLength: 9, records: [] });
});

test('a new record colors the chart again and leaves the tables', () => {
  const { recent, chart, lists } = setup();
  const lap = trace(1, 4);
  lists.show({ best: [lap], recent: [lap] }, 7, [1, 1, 1, 1]);
  assert.deepEqual(chart.shown.records, [1, 1, 1, 1]);
  const before = row(recent, 0);
  row(recent, 0).click({ detail: 0 });
  lists.setRecords([0.9, 1, 1, 1]);
  assert.deepEqual(chart.shown, { chosen: lap, reference: lap, laneLength: 7, records: [0.9, 1, 1, 1] });
  assert.equal(row(recent, 0), before);
});
