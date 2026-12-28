import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { readDate } from '../src/data/cleanFilings.js';
import { processFilings } from '../src/data/processFilings.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
const CRORE = 10_000_000;
const LAKH = 100_000;

// Runs the real data after a small change, to check that a rule reacts to the data and isn't fixed.
const runWith = (change) => {
  const raw = load();
  change(raw.filings);
  return processFilings(raw);
};
const find = (filings, id) => filings.find((f) => f.id === id);
const yearOf = (result, year) => result.years.find((y) => y.year === year);
const problem = (result, type) => result.problems.filter((p) => p.type === type);

describe('Important problem 1: S1081 is filed twice', () => {
  test('it is counted once and both originals are kept', () => {
    const result = processFilings(load());
    const matches = result.filings.filter((f) => f.id === 'S1081');
    expect(result.recordsInFile).toBe(19);
    expect(result.filings).toHaveLength(18);
    expect(matches).toHaveLength(1);
    expect(matches[0].date).toBe('2019-10-29');
    expect(matches[0].copies.map((c) => c.filed)).toEqual(['29/10/2019', '2019-10-29']);
    expect(problem(result, 'duplicate-filing')).toHaveLength(1);
    expect(yearOf(result, '2018-19').earlierVersions).toHaveLength(0);
  });

  test('records with the same ID but different figures are NOT merged', () => {
    const result = runWith((filings) => { find(filings, 'S1081').revenue = 300; });
    expect(result.filings.filter((f) => f.id === 'S1081')).toHaveLength(2);
    expect(problem(result, 'duplicate-filing')).toHaveLength(0);
    expect(problem(result, 'same-id-different-details')).toHaveLength(1);
  });
});

describe('Important problem 2: the loan dates conflict', () => {
  test('the status is Not known and both records are kept as filed', () => {
    const result = processFilings(load());
    const [conflict] = problem(result, 'loan-dates-conflict');
    expect(conflict.label).toBe('Not known');
    expect(conflict.level).toBe(1);
    expect(conflict.filings).toEqual(['S1102', 'S1190']);
    expect(find(result.filings, 'S1102').date).toBe('2020-01-20');
    expect(find(result.filings, 'S1190').date).toBe('2019-06-30');
  });

  test('the loan is not placed in any year', () => {
    const events = processFilings(load()).years.flatMap((y) => y.events.map((e) => e.form));
    expect(events).not.toContain('Loan registered');
    expect(events).not.toContain('Loan repaid');
  });

  test('a repayment dated after the loan is not a conflict', () => {
    const result = runWith((filings) => { find(filings, 'S1190').filed = '2023-06-30'; });
    expect(problem(result, 'loan-dates-conflict')).toHaveLength(0);
  });

  test('a different lender or amount is not treated as the same loan', () => {
    const otherLender = runWith((filings) => { find(filings, 'S1190').lender = 'Other Bank'; });
    const otherAmount = runWith((filings) => { find(filings, 'S1190').amount_inr = 5_000_000; });
    expect(problem(otherLender, 'loan-dates-conflict')).toHaveLength(0);
    expect(problem(otherAmount, 'loan-dates-conflict')).toHaveLength(0);
  });
});

describe('Important problem 3: FY 2020-21 accounts are missing', () => {
  test('the year stays in the list as a gap, never as zero', () => {
    const result = processFilings(load());
    const year = yearOf(result, '2020-21');
    expect(result.years).toHaveLength(9);
    expect(year.revenue).toBeNull();
    expect(year.profit).toBeNull();
    expect(year.change).toBeNull();
    expect(year.label).toBe('Not known');
    expect(problem(result, 'accounts-missing').map((p) => p.year)).toEqual(['2020-21']);
  });

  test('FY 2021-22 growth is marked as covering two years', () => {
    const { change } = yearOf(processFilings(load()), '2021-22');
    expect(change.from).toBe('2019-20');
    expect(change.yearsApart).toBe(2);
  });

  test('the gap is not reported if the accounts are there', () => {
    const result = runWith((filings) => filings.push({
      id: 'TEST', form: 'Accounts', filed: '2021-10-30', financial_year: '2020-21', unit: 'lakhs', revenue: 300, profit: 10,
    }));
    expect(problem(result, 'accounts-missing')).toHaveLength(0);
  });
});

describe('Important problem 4: the FY 2023-24 unit looks wrong', () => {
  test('the likely value is labelled and the filed value is kept', () => {
    const result = processFilings(load());
    const year = yearOf(result, '2023-24');
    expect(year.label).toBe('Likely');
    expect(year.revenue).toBe(8.91 * CRORE);
    expect(year.profit).toBe(0.77 * CRORE);
    expect(year.filedAs).toEqual({ revenue: 8.91, profit: 0.77, unit: 'lakhs' });
    expect(year.filed.revenue).toBe(8.91 * LAKH);
    expect(problem(result, 'unit-likely-wrong').map((p) => p.year)).toEqual(['2023-24']);
  });

  test('growth into and out of that year is Likely too', () => {
    const result = processFilings(load());
    expect(yearOf(result, '2023-24').change.label).toBe('Likely');
    expect(yearOf(result, '2024-25').change.label).toBe('Likely');
    expect(yearOf(result, '2024-25').changeFromLastCertainYear).toMatchObject({ from: '2022-23', label: 'Calculated' });
  });

  test('the correct latest year is not flagged by mistake', () => {
    expect(yearOf(processFilings(load()), '2024-25').unitCheck).toBe('ok');
  });

  test('the latest year is compared with the nearest year that is not in doubt', () => {
    // Same amount, filed in crores. Compared with the doubtful FY 2023-24, it would look wrong.
    const result = runWith((filings) => {
      Object.assign(find(filings, 'S1266'), { unit: 'crores', revenue: 11.246, profit: 1.023 });
    });
    expect(yearOf(result, '2024-25').unitCheck).toBe('ok');
    expect(yearOf(result, '2023-24').label).toBe('Likely');
  });

  test('if the unit is filed as crores, nothing is flagged', () => {
    const result = runWith((filings) => { find(filings, 'S1239').unit = 'crores'; });
    expect(yearOf(result, '2023-24').label).toBe('Filed');
    expect(result.problems.some((p) => p.type.startsWith('unit-'))).toBe(false);
  });

  test('a suspicious LATEST year shows only the filed value', () => {
    const result = runWith((filings) => {
      find(filings, 'S1239').unit = 'crores';
      Object.assign(find(filings, 'S1266'), { revenue: 11.246, profit: 1.023 });
    });
    const year = yearOf(result, '2024-25');
    expect(year.unitCheck).toBe('needs checking');
    expect(year.label).toBe('Filed');
    expect(year.revenue).toBe(1_124_600);
    expect(year.change).toBeNull();
    expect(problem(result, 'unit-needs-checking')).toHaveLength(1);
  });

  test('a large real fall is not called a unit mistake', () => {
    // 20 lakhs is far below both neighbours, but 20 crore does not fit them either.
    const result = runWith((filings) => { Object.assign(find(filings, 'S1239'), { revenue: 20, profit: 1 }); });
    expect(yearOf(result, '2023-24').label).toBe('Filed');
  });
});

describe('Figures for all nine years', () => {
  // Expected amounts in rupees, written by hand from the JSON file.
  test.each([
    ['2016-17', 1_840_000, -310_000, 'Filed', 'S1014'],
    ['2017-18', 9_640_000, 410_000, 'Filed', 'S1042'],
    ['2018-19', 21_470_000, 1_820_000, 'Filed', 'S1081'],
    ['2019-20', 19_830_000, -2_260_000, 'Filed', 'S1129'],
    ['2020-21', null, null, 'Not known', null],
    ['2021-22', 41_290_000, 2_980_000, 'Filed', 'S1171'],
    ['2022-23', 63_800_000, 5_400_000, 'Filed', 'S1204'],
    ['2023-24', 89_100_000, 7_700_000, 'Likely', 'S1239'],
    ['2024-25', 112_460_000, 10_230_000, 'Filed', 'S1266'],
  ])('%s', (name, revenue, profit, label, source) => {
    expect(yearOf(processFilings(load()), name)).toMatchObject({ revenue, profit, label, source });
  });

  test.each([
    ['2017-18', 423.9, 329.3],
    ['2018-19', 122.7, 112.9],
    ['2019-20', -7.6, 12.4],
    ['2021-22', 108.2, 73.4],
    ['2022-23', 54.5, 52.4],
    ['2023-24', 39.7, 39.4],
    ['2024-25', 26.2, 25.6],
  ])('%s change in revenue and costs', (name, revenue, costs) => {
    const { change } = yearOf(processFilings(load()), name);
    expect(change.revenuePercent).toBeCloseTo(revenue, 1);
    expect(change.costsPercent).toBeCloseTo(costs, 1);
  });

  test('profit growth is not given as a percentage when either year is a loss', () => {
    const result = processFilings(load());
    expect(yearOf(result, '2019-20').change.profitPercent).toBeNull();
    expect(yearOf(result, '2021-22').change.profitPercent).toBeNull();
    expect(yearOf(result, '2022-23').change.profitPercent).toBeCloseTo(81.2, 1);
  });
});

describe('Other records', () => {
  test('the revised FY 2021-22 accounts are used and the first version is kept', () => {
    const year = yearOf(processFilings(load()), '2021-22');
    expect(year.source).toBe('S1171');
    expect(year.markedRevised).toBe(true);
    expect(year.earlierVersions.map((v) => v.id)).toEqual(['S1166']);
  });

  test('missing annual returns are listed, but not for the latest year', () => {
    const [missing] = problem(processFilings(load()), 'annual-returns-missing');
    expect(missing.years).toEqual(['2018-19', '2019-20', '2020-21', '2021-22', '2023-24']);
  });

  test('directors follow the joining and leaving filings', () => {
    expect(processFilings(load()).directors).toEqual({ names: ['Meera Joshi', 'Farah Khan'], asOf: '2020-12-02' });
  });

  test('exactly eight problems are found', () => {
    expect(processFilings(load()).problems.map((p) => p.type)).toEqual([
      'loan-dates-conflict', 'unit-likely-wrong',
      'accounts-missing', 'accounts-filed-again', 'annual-returns-missing',
      'duplicate-filing', 'mixed-formats', 'not-in-date-order',
    ]);
  });

  test('the original data is never changed', () => {
    const raw = load();
    processFilings(raw);
    expect(raw).toEqual(load());
  });
});

describe('Empty and wrong input', () => {
  test('no filings gives no years and no problems', () => {
    const result = processFilings({ company: 'Test', filings: [] });
    expect(result.years).toEqual([]);
    expect(result.problems).toEqual([]);
  });

  test('a file without a list of filings gives a clear error', () => {
    expect(() => processFilings({})).toThrow('This file has no list of filings.');
    expect(() => processFilings(null)).toThrow('This file has no list of filings.');
  });

  test('impossible or unknown dates are not guessed', () => {
    expect(readDate('31/02/2020')).toBeNull();
    expect(readDate('10/29/2019')).toBeNull();
    expect(readDate('soon')).toBeNull();
    expect(readDate(null)).toBeNull();
  });

  test('an unknown unit or a text figure is kept but not used', () => {
    const badUnit = runWith((filings) => { find(filings, 'S1204').unit = 'millions'; });
    const textFigure = runWith((filings) => { find(filings, 'S1204').revenue = 'six'; });
    for (const result of [badUnit, textFigure]) {
      expect(yearOf(result, '2022-23').revenue).toBeNull();
      expect(yearOf(result, '2022-23').source).toBe('S1204');
      expect(problem(result, 'figures-not-usable')).toHaveLength(1);
    }
  });

  test('a bad record does not stop the others', () => {
    const result = runWith((filings) => {
      filings.push(null, 'text', { id: 'X1', form: 'New form', filed: 'unknown' });
    });
    expect(result.years).toHaveLength(9);
    expect(result.filings.at(-1).id).toBe('X1');
    expect(problem(result, 'date-unclear')).toHaveLength(1);
    expect(problem(result, 'records-unreadable')).toHaveLength(1);
  });
});
