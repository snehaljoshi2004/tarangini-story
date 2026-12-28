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
    ['2018-19', null, 'Revenue more than doubles and profit grows more than four times. The company also raises ₹45 lakh by issuing shares.'],
    ['2019-20', null, 'Revenue falls 7.6%, but costs (revenue minus profit) rise 12.4%. That turns a profit into a loss. The filings don’t say why costs rose.'],
    ['2020-21', 'Not known', 'Filings show Arvind Rao leaving and Farah Khan joining. With no accounts in this file, we can’t see how the business did.'],
    ['2021-22', null, 'The company is back in profit, with revenue about double FY 2019-20, two years earlier. These figures come from revised accounts that replaced the originals, with revenue higher and profit lower. The accounts changed, not the business.'],
    ['2022-23', null, 'Profit grows faster than revenue: 81% against 55%. The annual return lists five shareholders, up from two in FY 2017-18.'],
    ['2023-24', 'Likely', 'The amounts may have been recorded in lakhs instead of crore. In crore, revenue grows about 40% and the profit margin barely changes. In lakhs, as filed, revenue would fall by about 99%.'],
    ['2024-25', null, 'Revenue is 76% higher than in FY 2022-23. We compare with that year because the FY 2023-24 figures are uncertain. The profit margin, 9.1%, is the highest on record.'],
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
    expect(writeLoanLines(result).map((line) => plain(line.text))).toEqual([
      'A ₹1.2 crore loan is not placed in any year here because its filing dates conflict.',
    ]);
  });

  test('the two notes have the approved wording', () => {
    expect(writeNotes(result).map((n) => [plain(n.title), plain(n.text), n.label])).toEqual([
      ['FY 2023-24 may have been recorded in lakhs instead of crore', 'The filing says ₹8.91 lakh in revenue. ₹8.91 crore fits the years before and after it much better.', 'Likely'],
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
    expect(text).toContain('Revenue is filed as ₹11.246 lakh, far below FY 2023-24.');
    expect(text).toContain('It may have been recorded in lakhs instead of crore, or the change may be real');
    expect(text).not.toMatch(/₹[\d.]+ crore/);
    expect(text).not.toContain('highest on record');
    expect(plain(writeNotes(result)[0].title)).toBe('FY 2024-25: unit needs checking');
  });

  test('accounts filed again without a "Revised" note are not called revised', () => {
    const { text } = entry(runWith((_, find) => { delete find('S1171').note; }), '2021-22');
    expect(text).toContain('These figures come from the latest of several accounts filed for this year, with revenue higher and profit lower.');
    expect(text).not.toContain('revised');
  });

  test('several loans in one year are told as one total', () => {
    const loan = (id, amount_inr) => ({ id, form: 'Loan registered', filed: '2020-06-01', lender: `Bank ${id}`, amount_inr });
    const text = textOf('2020-21', accounts('2019-20', 2, 0.2), accounts('2020-21', 3, 0.3), loan('A', 2_000_000), loan('B', 2_500_000));
    expect(text).toContain('Two loans are registered, ₹45 lakh in total.');
  });

  test('negative revenue is not called "no revenue"', () => {
    expect(textOf('2020-21', accounts('2019-20', 2, 0.2), accounts('2020-21', -1, -2))).toBe('Revenue is filed as a negative amount, so we don’t compare this year.');
  });

  test('a unit mix-up the other way round is described the other way round', () => {
    const years = [accounts('2019-20', 80, 8, 'lakhs'), accounts('2020-21', 95, 9, 'crores'), accounts('2021-22', 120, 12, 'lakhs')];
    expect(textOf('2020-21', ...years)).toMatch(/^The amounts may have been recorded in crore instead of lakhs\. In lakhs, revenue grows about 19%/);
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

test('amounts in a sentence use lakh below one crore', () => {
  expect([4_500_000, 9_999_000, 10_000_000, 12_000_000, 100_000_000].map((n) => plain(shortMoney(n)))).toEqual([
    '₹45 lakh', '₹99.99 lakh', '₹1 crore', '₹1.2 crore', '₹10 crore',
  ]);
});
