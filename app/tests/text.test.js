import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { processFilings } from '../src/data/processFilings.js';
import { certainYears, writeHeadline, writePageTitle, writeSummary } from '../src/data/writeText.js';
import { money } from '../src/format.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
// Compare plain text: turn no-break spaces and hyphens into normal ones.
const plain = (text) => text.replaceAll('\u00a0', ' ').replaceAll('\u2011', '-');

const accounts = (financial_year, revenue, profit, unit = 'crores') => ({
  id: financial_year, form: 'Accounts', filed: `${+financial_year.slice(0, 4) + 1}-10-30`, financial_year, unit, revenue, profit,
});
const story = (company, ...filings) => {
  const result = processFilings({ company, filings });
  return { headline: plain(writeHeadline(result)), summary: plain(writeSummary(result).text) };
};

describe('Headline and summary', () => {
  test('the real file gives the approved wording', () => {
    const result = processFilings(load());
    expect(plain(writeHeadline(result))).toBe('Tarangini Packaging grew to ₹11.25 crore in revenue');
    expect(plain(writeSummary(result).text)).toBe(
      'It filed losses for FY 2016-17 and FY 2019-20. From FY 2021-22 to FY 2024-25, revenue grew about 2.7 times and profit about 3.4 times.',
    );
  });

  test('no losses means no mention of losses', () => {
    const { headline, summary } = story('Asha Foods Limited', accounts('2020-21', 2, 0.1), accounts('2021-22', 3, 0.1));
    expect(headline).toBe('Asha Foods grew to ₹3.00 crore in revenue');
    expect(summary).toBe('From FY 2020-21 to FY 2021-22, revenue grew about 1.5 times and profit stayed about the same.');
  });

  test('a fall is never called growth', () => {
    const { headline, summary } = story('Asha Foods', accounts('2020-21', 3, 0.3), accounts('2021-22', 2.4, 0.2));
    expect(headline).toBe('Asha Foods had ₹2.40 crore in revenue in FY 2021-22');
    expect(summary).toBe('From FY 2020-21 to FY 2021-22, revenue fell about 20% and profit about 33%.');
  });

  test('one year of accounts makes no growth claim', () => {
    expect(story('Asha Foods', accounts('2020-21', 2, -0.1))).toEqual({
      headline: 'Asha Foods had ₹2.00 crore in revenue in FY 2020-21',
      summary: 'It filed a loss for FY 2020-21.',
    });
  });

  test('no accounts, no name and a very long name all give a safe headline', () => {
    expect(story('Asha Foods').headline).toBe('Asha Foods: what the filings show');
    expect(story(undefined).headline).toBe('This company: what the filings show');
    expect(story('Very '.repeat(20)).headline).toBe('This company: what the filings show');
  });

  test('a latest year with a doubtful unit is not used in the headline', () => {
    const raw = load();
    Object.assign(raw.filings.find((f) => f.id === 'S1239'), { unit: 'crores' });
    Object.assign(raw.filings.find((f) => f.id === 'S1266'), { revenue: 11.246, profit: 1.023 });
    const result = processFilings(raw);
    expect(certainYears(result.years).at(-1).year).toBe('2023-24');
    expect(plain(writeHeadline(result))).toBe('Tarangini Packaging grew to ₹8.91 crore in revenue in FY 2023-24');
  });
});

test('the browser tab uses the company name from the data', () => {
  expect(writePageTitle(processFilings(load()).company)).toBe('Tarangini Packaging Private Limited: story from its filings');
  expect(writePageTitle(processFilings({ filings: [] }).company)).toBe('Company filings');
});

test('very small amounts are not shown as zero', () => {
  expect(plain(money(50_000))).toBe('₹0.50 lakh');
  expect(plain(money(-310_000))).toBe('−₹0.03 crore');
});
