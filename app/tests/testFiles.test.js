import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildChart } from '../src/data/chartData.js';
import { processFilings } from '../src/data/processFilings.js';
import { writeAssumptions, writeChanges, writeFigures, writeOpenQuestions, writeTimeline } from '../src/data/writeDetails.js';
import { writeFindings } from '../src/data/writeFindings.js';
import { writeNotes, writeStory } from '../src/data/writeStory.js';
import { writeHeadline, writeSummary } from '../src/data/writeText.js';
import { chooseDataFile, TEST_FILES } from '../src/dataFile.js';

const read = (name) => readFileSync(new URL(`../public/${chooseDataFile(`?data=${name}`).path}`, import.meta.url), 'utf8');
const run = (name) => processFilings(JSON.parse(read(name)));

// Everything the page writes, in one piece of text.
const everything = (r) => JSON.stringify([
  writeHeadline(r), writeSummary(r), buildChart(r.years, 'revenue'), buildChart(r.years, 'profit'), writeStory(r.years), writeNotes(r),
  writeFindings(r), writeTimeline(r), writeFigures(r.years), writeChanges(r.years), writeAssumptions(r), writeOpenQuestions(r), r.directors,
]);

describe('Choosing the file', () => {
  test('the main page loads the real file', () => {
    expect(chooseDataFile('')).toEqual({ path: 'data/filings.json', test: null });
    expect(chooseDataFile('?other=1').path).toBe('data/filings.json');
  });

  test('every test name has a file', () => {
    for (const name of Object.keys(TEST_FILES)) {
      expect(existsSync(new URL(`../public/${chooseDataFile(`?data=${name}`).path}`, import.meta.url))).toBe(true);
    }
  });

  test.each(['', 'EMPTY', '../filings', 'https://example.com/x.json', 'toString', '__proto__'])('"%s" is refused', (name) => {
    expect(chooseDataFile(`?data=${encodeURIComponent(name)}`)).toEqual({ unknown: true, test: null });
  });
});

describe('Test files', () => {
  test('empty: no years, filings or problems', () => {
    expect(run('empty')).toMatchObject({ company: 'Empty Example Private Limited', filings: [], years: [], problems: [] });
  });

  test('broken: it is not valid JSON', () => {
    expect(() => JSON.parse(read('broken'))).toThrow(SyntaxError);
  });

  test('wrong: every bad record is reported and no broken text appears', () => {
    const result = run('wrong');
    const types = new Set(result.problems.map((p) => p.type));
    for (const type of ['date-unclear', 'year-unclear', 'figures-not-usable', 'same-id-different-details', 'records-unreadable', 'revenue-negative', 'unit-needs-checking']) {
      expect(types).toContain(type);
    }
    expect(result.recordsInFile).toBe(result.filings.length + result.unreadable.length);
    expect(everything(result)).not.toMatch(/undefined|NaN|Infinity|\[object/);
  });

  test('wrong: original values that can’t be read are still shown', () => {
    const list = JSON.stringify(writeTimeline(run('wrong')));
    for (const text of ['31/02/2019', 'one lakh', 'eighty', 'millions', 'last year', 'Object Bank', 'some field: some value', '<b>Not bold</b>']) {
      expect(list).toContain(text);
    }
  });

  test('wrong: loans without a readable lender or amount are not matched', () => {
    expect(run('wrong').problems.some((p) => p.type === 'loan-dates-conflict')).toBe(false);
  });

  test('long: a long name gives a short headline', () => {
    const result = run('long');
    expect(result.company.length).toBeGreaterThan(150);
    expect(writeHeadline(result)).toMatch(/^This company grew to/);
    expect(everything(result)).not.toMatch(/undefined|NaN|\[object/);
  });

  test('many: 40 years and more than 200 filings', () => {
    const result = run('many');
    expect(result.years).toHaveLength(40);
    expect(result.filings.length).toBeGreaterThan(200);
    expect(everything(result)).not.toMatch(/undefined|NaN|Infinity|\[object/);
  });
});
