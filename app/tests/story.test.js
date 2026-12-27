import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { processFilings } from '../src/data/processFilings.js';
import { writeLoanLines, writeNotes, writeStory } from '../src/data/writeStory.js';
import { shortMoney } from '../src/format.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
const plain = (text) => text.replaceAll('\u00a0', ' ').replaceAll('\u2011', '-');

const runWith = (change) => {
  const raw = load();
  change(raw.filings, (id) => raw.filings.find((f) => f.id === id));
  return processFilings(raw);
};
const entries = (result) => writeStory(result.years).flatMap((c) => c.years);
const entry = (result, year) => {
  const found = entries(result).find((e) => e.year === year);
  return { ...found, text: plain(found.text) };
};
const accounts = (financial_year, revenue, profit, unit = 'crores') => ({
  id: financial_year, form: 'Accounts', filed: `${+financial_year.slice(0, 4) + 1}-10-30`, financial_year, unit, revenue, profit,
});
const textOf = (year, ...filings) => entry(processFilings({ company: 'Test', filings }), year).text;

describe('The story for the real file', () => {
  const result = processFilings(load());

  test.each([
    ['2016-17', null, 'The company starts in July 2016 with two directors. Its short first year ends in a loss.'],
    ['2017-18', null, 'It moves from a loss to a small profit in its first full year.'],
    ['2018-19', null, 'Revenue more than doubles and profit grows more than four times. The company also raises ₹0.45 crore by issuing shares.'],
    ['2019-20', null, 'Revenue falls 7.6%, but costs (revenue minus profit) rise 12.4%. That turns a profit into a loss. The filings don’t say why costs rose.'],
    ['2020-21', 'Not known', 'Filings show Arvind Rao leaving and Farah Khan joining. With no accounts in this file, we can’t see how the business did.'],
    ['2021-22', null, 'The company is back in profit, with revenue about double FY 2019-20, two years earlier. It later revised these accounts: revenue went up and profit went down.'],
    ['2022-23', null, 'Profit grows faster than revenue: 81% against 55%. The annual return lists five shareholders, up from two in FY 2017-18.'],
    ['2023-24', 'Likely', 'If the figures are in crore, revenue grows about 40% and the profit margin barely changes. As filed, in lakhs, revenue would fall by about 99%.'],
    ['2024-25', null, 'Revenue is 76% higher than in FY 2022-23, the last year before the unit question. The profit margin, 9.1%, is the highest on record.'],
  ])('%s has the approved wording', (year, label, text) => {
    expect(entry(result, year)).toEqual({ year, label, text });
  });

  test('the chapters match the approved design', () => {
    expect(writeStory(result.years).map((c) => [c.name, c.years.length])).toEqual([
      ['Starting up', 3], ['A difficult year', 1], ['A change and a gap', 1], ['Growth', 4],
    ]);
  });

  test('the loan is not mentioned in any year, only in the line below', () => {
    expect(entries(result).some((e) => /loan/i.test(e.text))).toBe(false);
    expect(writeLoanLines(result).map(plain)).toEqual([
      'A ₹1.2 crore loan is not placed in any year here because its filing dates conflict.',
    ]);
  });

  test('the two notes have the approved wording', () => {
    expect(writeNotes(result).map((n) => [plain(n.title), plain(n.text), n.label])).toEqual([
      ['FY 2023-24 may be filed in the wrong unit', 'Filed as ₹8.91 lakhs. ₹8.91 crore fits the years around it better.', 'Likely'],
      ['The status of a ₹1.2 crore loan can’t be confirmed', 'The filing dates conflict, so we can’t say if money is still owed.', 'Not known'],
    ]);
  });
});

describe('The story follows the data', () => {
  test('without a date conflict, the loan is told in its own years and the note goes away', () => {
    const result = runWith((_, find) => { find('S1190').filed = '2023-06-30'; });
    expect(entry(result, '2019-20').text).toContain('A ₹1.2 crore loan from Sample Bank is registered.');
    expect(entry(result, '2023-24').text).toContain('A ₹1.2 crore loan from Sample Bank is repaid.');
    expect(writeNotes(result)).toHaveLength(1);
    expect(writeLoanLines(result)).toEqual([]);
  });

  test('with the unit filed as crores, FY 2023-24 and FY 2024-25 are compared normally', () => {
    const result = runWith((_, find) => { find('S1239').unit = 'crores'; });
    expect(entry(result, '2023-24')).toMatchObject({ label: null, text: 'Revenue grows 40% and profit grows 43%.' });
    expect(entry(result, '2024-25').text).toContain('Profit grows faster than revenue: 33% against 26%.');
  });

  test('a doubtful latest year is not compared and suggests no other value', () => {
    const result = runWith((_, find) => {
      find('S1239').unit = 'crores';
      Object.assign(find('S1266'), { revenue: 11.246, profit: 1.023 });
    });
    const { label, text } = entry(result, '2024-25');
    expect(label).toBe('Not known');
    expect(text).toContain('Revenue is filed as ₹11.246 lakhs, far below FY 2023-24.');
    expect(text).not.toContain('crore');
    expect(text).not.toContain('highest on record');
    expect(plain(writeNotes(result)[0].title)).toBe('The unit for FY 2024-25 needs checking');
  });

  test('a missing year with no other filings is only a gap', () => {
    const story = writeStory(processFilings({ filings: [accounts('2019-20', 2, 0.1), accounts('2021-22', 3, 0.2)] }).years);
    expect(story.map((c) => c.name)).toEqual(['First accounts', 'A gap in the records', 'Growth']);
  });

  test.each([
    ['costs fall less than revenue', [3, 0.1], [2, -0.1], /^Revenue falls 33\.3%, but costs \(revenue minus profit\) fall only 27\.6%\./],
    ['costs grow faster than revenue', [2, 0.1], [3, -0.1], /^Revenue grows 50\.0%, but costs \(revenue minus profit\) grow faster, at 63\.2%\./],
    ['a second loss', [2, -0.1], [2.2, -0.3], /^It makes another loss, larger than in FY 2019-20\. Revenue is 10% higher than in FY 2019-20\.$/],
    ['a fall in revenue and profit', [2, 0.2], [1.8, 0.1], /^Revenue falls 10% and profit falls 50%\.$/],
    ['no change', [2, 0.2], [2, 0.2], /^Revenue stays about the same and profit stays about the same\.$/],
  ])('%s', (_, before, now, expected) => {
    expect(textOf('2020-21', accounts('2019-20', ...before), accounts('2020-21', ...now))).toMatch(expected);
  });

  test('every year has some text, and no broken values, whatever is wrong', () => {
    const cases = [
      runWith((filings) => { filings.forEach((f) => { delete f.profit; }); }),
      runWith((filings) => { filings.forEach((f) => { delete f.directors; delete f.name; delete f.raised_inr; delete f.shareholders; }); }),
      runWith((filings) => { filings.forEach((f) => { if (f.revenue) f.revenue = 0; }); }),
      runWith((filings) => { filings.forEach((f) => { delete f.unit; delete f.lender; }); }),
      runWith((filings) => { filings.forEach((f) => { if (f.amount_inr) f.amount_inr = null; }); }),
    ];
    for (const result of cases) {
      for (const { text } of [...entries(result), ...writeNotes(result)]) {
        expect(text).not.toBe('');
        expect(text).not.toMatch(/undefined|null|NaN|Infinity/);
      }
    }
  });
});

test('short amounts drop only zeros after the decimal point', () => {
  expect([12_000_000, 100_000_000, 10_500_000, 1_000_000_000].map((n) => plain(shortMoney(n)))).toEqual([
    '₹1.2 crore', '₹10 crore', '₹1.05 crore', '₹100 crore',
  ]);
});
