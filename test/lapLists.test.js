import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createLapLists } from '../src/ui/lapLists.js';

const ownerDocument = {
  createElement(tag) {
    return {
      tag,
      attributes: {},
      children: [],
      textContent: '',
      setAttribute(name, value) { this.attributes[name] = value; },
      append(...nodes) { this.children.push(...nodes); },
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
  const elements = { button, panel: { hidden: true }, fastest: table(), recent: table() };
  return { ...elements, lists: createLapLists(elements) };
}

const trace = (number, time) => ({ number, time, sectors: [1, 1, 1, 1], recordedAt: 0 });
const cells = (list, i) => list.body.children[i].children.map((cell) => cell.textContent);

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
