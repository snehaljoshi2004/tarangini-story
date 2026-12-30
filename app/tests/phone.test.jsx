import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, test, vi } from 'vitest';
import Details from '../src/components/Details.jsx';
import Findings from '../src/components/Findings.jsx';
import { Notes, Story } from '../src/components/Story.jsx';
import { processFilings } from '../src/data/processFilings.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const result = processFilings(JSON.parse(readFileSync(file, 'utf8')));

function render(isLaptop) {
  vi.stubGlobal('window', { matchMedia: () => ({ matches: isLaptop }) });
  return renderToStaticMarkup(<><Notes result={result} /><Story result={result} /><Findings result={result} /><Details result={result} /></>);
}
afterEach(() => vi.unstubAllGlobals());

const count = (html, pattern) => html.match(pattern)?.length ?? 0;

describe('Phone and laptop', () => {
  test('the laptop has nothing folded except the two detail sections', () => {
    const laptop = render(true);
    expect(count(laptop, /<details/g)).toBe(2);
    expect(count(laptop, /class="fold"/g)).toBe(0);
  });

  test('the phone folds six findings and five parts of the figures, all closed', () => {
    const phone = render(false);
    expect(count(phone, /class="fold"/g)).toBe(11);
    expect(count(phone, /name="figures"/g)).toBe(5);
    expect(phone).not.toMatch(/<details[^>]* open/);
  });

  test('the two main findings are not folded on a phone', () => {
    const phone = render(false);
    const beforeFirstFold = phone.slice(0, phone.indexOf('class="fold"'));
    for (const words of ['The loan dates conflict', 'S1102', 'S1190', 'Our likely reading', 'S1239']) expect(beforeFirstFold).toContain(words);
  });

  test('the phone has every sentence the laptop has', () => {
    // Cut the laptop text at every tag and every full stop, then look for each piece.
    const pieces = render(true).split(/<[^>]+>/).flatMap((t) => t.split(/(?<=\.) /)).map((t) => t.trim()).filter(Boolean);
    const phone = render(false);
    expect(pieces.length).toBeGreaterThan(200);
    const missing = pieces.filter((piece) => !phone.includes(piece));
    expect(missing).toEqual([]);
  });

  test('every link leads to something on the page, on both', () => {
    for (const html of [render(true), render(false)]) {
      const links = [...html.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]);
      expect(links).toHaveLength(3);
      for (const id of links) expect(html).toContain(`id="${id}"`);
    }
  });
});
