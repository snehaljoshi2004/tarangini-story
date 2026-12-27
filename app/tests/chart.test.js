import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { buildChart } from '../src/data/chartData.js';
import { processFilings } from '../src/data/processFilings.js';
import { inCrore } from '../src/format.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
const { years } = processFilings(load());
const revenue = buildChart(years, 'revenue');
const profit = buildChart(years, 'profit');
const barFor = (chart, year) => chart.bars.find((b) => b.year === year);

describe('Chart', () => {
  test('all nine years show the right values', () => {
    expect(revenue.bars.map((b) => b.text)).toEqual(['0.18', '0.96', '2.15', '1.98', null, '4.13', '6.38', '8.91', '11.25']);
    expect(profit.bars.map((b) => b.text)).toEqual(['−0.03', '0.04', '0.18', '−0.23', null, '0.30', '0.54', '0.77', '1.02']);
  });

  test('bar lengths match the figures', () => {
    expect(barFor(revenue, '2024-25').size).toBe(1);
    expect(barFor(revenue, '2022-23').size).toBeCloseTo(6.38 / 11.246, 5);
    // Profit runs from -0.226 to 1.023, so both sides of the zero line share one scale.
    expect(barFor(profit, '2024-25').size).toBeCloseTo(1.023 / 1.249, 5);
    expect(barFor(profit, '2019-20').size).toBeCloseTo(0.226 / 1.249, 5);
    expect(profit.below).toBeCloseTo(0.226 / 1.249, 5);
    expect(revenue.below).toBe(0);
  });

  test('losses keep room on the left, and only when there are losses', () => {
    expect(profit.leftRoom).toBe('−0.23'.length);
    expect(revenue.leftRoom).toBe(0);
    // "8.91 Likely" is the longest value, but its shorter bar leaves some room to spare.
    expect(revenue.rightRoom).toBeLessThan('8.91 Likely'.length);
    expect(revenue.rightRoom).toBeGreaterThan('11.25'.length);
  });

  test('the missing year has no bar in either chart', () => {
    for (const chart of [revenue, profit]) {
      expect(barFor(chart, '2020-21')).toMatchObject({ size: null, text: null, missing: 'No accounts' });
    }
  });

  test('only FY 2023-24 is marked Likely, and only FY 2021-22 Revised', () => {
    for (const chart of [revenue, profit]) {
      expect(chart.bars.filter((b) => b.state === 'likely').map((b) => b.year)).toEqual(['2023-24']);
      expect(chart.bars.filter((b) => b.notes.includes('Revised')).map((b) => b.year)).toEqual(['2021-22']);
    }
  });

  test('only the two loss years are drawn as losses', () => {
    expect(profit.bars.filter((b) => b.isLoss).map((b) => b.year)).toEqual(['2016-17', '2019-20']);
  });

  test('a latest year with a doubtful unit shows the filed value and is marked', () => {
    const raw = load();
    raw.filings.find((f) => f.id === 'S1239').unit = 'crores';
    Object.assign(raw.filings.find((f) => f.id === 'S1266'), { revenue: 11.246, profit: 1.023 });
    const bar = barFor(buildChart(processFilings(raw).years, 'revenue'), '2024-25');
    expect(bar).toMatchObject({ text: '0.11', state: 'check', mark: 'Check unit', notes: ['Unit needs checking'] });
  });

  test('figures that cannot be used are not drawn', () => {
    const raw = load();
    raw.filings.find((f) => f.id === 'S1204').unit = 'millions';
    expect(barFor(buildChart(processFilings(raw).years, 'revenue'), '2022-23')).toMatchObject({ size: null, missing: 'Not available' });
  });
});

test('a tiny amount is not shown as 0.00', () => {
  expect(inCrore(20_000)).toBe('<0.01');
  expect(inCrore(-20_000)).toBe('−<0.01');
  expect(inCrore(0)).toBe('0.00');
});
