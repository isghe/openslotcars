import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const css = await readFile(new URL('../style.css', import.meta.url), 'utf8');

/** The declarations of the rule with exactly this selector. */
function declarations(selector) {
  const escaped = selector.replace(/[.#]/g, '\\$&');
  const match = css.match(new RegExp(`(?:^|[}/])\\s*${escaped}\\s*\\{([^}]*)\\}`));
  assert.ok(match, `no rule for ${selector}`);
  return match[1];
}

// The tiles above the track must not change height while playing, or the track below moves. A text that can wrap
// onto a second line (an off-track current lap, a list of three-digit lap numbers in a narrow tile) reserves
// two lines of its own.
for (const selector of ['#current-lap', '#best-sector-laps']) {
  test(`${selector} always reserves two lines, so the track does not move when its text wraps`, () => {
    const minimum = declarations(selector).match(/min-height:\s*([\d.]+)em/);
    assert.ok(minimum, `${selector} has no min-height in em`);
    assert.ok(Number(minimum[1]) >= 3, `${selector}: min-height ${minimum[1]}em is less than two lines of 1.5`);
  });
}
