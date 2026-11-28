/**
 * Entry point of the telemetry window. The tables and the chart are those of
 * the game page: their markup is taken from `index.html`, and the laps come
 * from the page that opened this window.
 */

import { createTelemetryPanel } from './ui/telemetryPanel.js';
import { FEED_NAME } from './ui/telemetryFeed.js';

const status = document.getElementById('telemetry-status');
const NO_GAME = 'Open this window from the game page, with "Open in a new window" under "Lap telemetry".';

function gameFeed() {
  try {
    return window.opener?.[FEED_NAME];
  } catch {
    // The opener is a page of another site.
    return undefined;
  }
}

async function start() {
  const feed = gameFeed();
  if (!feed) {
    status.textContent = NO_GAME;
    return;
  }

  const response = await fetch('./index.html');
  if (!response.ok) throw new Error(`index.html: ${response.status}`);
  const page = new DOMParser().parseFromString(await response.text(), 'text/html');
  const panel = document.importNode(page.getElementById('telemetry-panel'), true);
  panel.querySelector('#telemetry-window').remove();
  panel.hidden = false;
  document.querySelector('main').append(panel);
  const lapLists = createTelemetryPanel(document);

  const title = document.getElementById('telemetry-title');
  let shown;
  const unsubscribe = feed.subscribe((state) => {
    // The laps already shown stay on screen when the game goes away.
    status.textContent = state ? '' : 'The game page was closed or reloaded. Open this window again from the game.';
    status.hidden = Boolean(state);
    if (!state) return;
    title.textContent = `Lap telemetry - ${state.circuitName}`;
    document.title = `OpenSlotCars - ${title.textContent}`;
    // With the same lists only the records changed: the tables can stay.
    if (state.lists === shown) lapLists.setRecords(state.records);
    else lapLists.show(state.lists, state.laneLength, state.records);
    shown = state.lists;
  });
  window.addEventListener('pagehide', unsubscribe);
}

start().catch((error) => {
  console.error('Telemetry loading failed:', error);
  status.hidden = false;
  status.textContent = 'Unable to load the telemetry. Please reload the page.';
});
