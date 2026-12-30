import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { processFilings } from '../src/data/processFilings.js';
import { writeFindings } from '../src/data/writeFindings.js';
import { writeLoanLines, writeNotes } from '../src/data/writeStory.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
const plain = (value) => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' ').replaceAll('\u2011', '-'));

const runWith = (change) => {
  const raw = load();
  change(raw.filings, (id) => raw.filings.find((f) => f.id === id));
  return processFilings(raw);
};
const result = processFilings(load());
const { main, gaps, data } = plain(writeFindings(result));

describe('The two main findings', () => {
  test('the loan shows both records exactly as filed', () => {
    const [loan] = main;
    expect(loan).toMatchObject({ title: 'The loan dates conflict', label: 'Not known' });
    expect(loan.records).toEqual([
      { name: 'Loan registered', lines: ['20 January 2020', 'Sample Bank', '₹1.2 crore'], label: 'Filed', source: 'S1102' },
      { name: 'Loan repaid', lines: ['30 June 2019', 'Sample Bank', '₹1.2 crore'], label: 'Filed', source: 'S1190' },
    ]);
    expect(loan.found).toBe('The repayment is dated 30 June 2019, before the loan was registered on 20 January 2020. The lender and amount match, but we can’t tell whether this is one loan or two, or whether any money is still owed.');
    expect(loan.handled).toBe('We show both records as filed and don’t place the loan in any year.');
  });

  test('FY 2023-24 shows the filed amount and our reading, clearly labelled', () => {
    const unit = main[1];
    expect(unit).toMatchObject({ title: 'FY 2023-24 may have been recorded in lakhs instead of crore', label: 'Likely' });
    expect(unit.records).toEqual([
      { name: 'As filed', lines: ['Revenue ₹8.91 lakh', 'Profit ₹0.77 lakh'], label: 'Filed', source: 'S1239' },
      { name: 'Our likely reading', lines: ['Revenue ₹8.91 crore', 'Profit ₹0.77 crore'], label: 'Likely' },
    ]);
    expect(unit.found).toBe('Revenue was ₹6.38 crore in FY 2022-23 (S1204) and ₹11.25 crore in FY 2024-25 (S1266). As filed, it would have dropped by about 99% in FY 2023-24, for just one year.');
    expect(unit.handled).toContain('The likely amount is not confirmed.');
  });
});

describe('The other findings', () => {
  test('gaps and changes say what was found and how it was handled', () => {
    expect(gaps.map((g) => [g.title, g.found, g.handled])).toEqual([
      ['FY 2020-21 accounts are missing',
        'This file has no accounts for this year. That doesn’t prove they were never filed.',
        'We leave a gap in the chart and story, and don’t estimate anything.'],
      ['FY 2021-22 accounts were revised',
        'There are two sets of accounts for this year. The latest (S1171) changes revenue from ₹4.03 crore to ₹4.13 crore, and profit from ₹0.32 crore to ₹0.30 crore.',
        'We use the revised figures, which replaced the originals.'],
      ['Most annual returns are missing',
        'This file has no annual return for FY 2018-19 to FY 2021-22 and FY 2023-24. The one for FY 2024-25 may not have been due yet. Shareholders went from two to five between FY 2017-18 and FY 2022-23, but we can’t see when or how.',
        'We show shareholder numbers only for the years on record and don’t guess the rest.'],
    ]);
  });

  test('data handling is a short list', () => {
    expect(data.map((d) => d.title)).toEqual(['S1081 is in the file twice', 'Mixed units and date formats', 'Records out of date order']);
    expect(data.map((d) => `${d.found} ${d.handled}`)).toEqual([
      'Filing S1081 appears twice, with its date written as 29/10/2019 and 2019-10-29. We count it once.',
      'Amounts are in rupees, lakhs and crores, and dates are written in two ways. We convert them to match and keep the originals.',
      'The records are not in date order. We sort them by filing date.',
    ]);
  });
});

describe('Links', () => {
  test('each note and the loan line link to a finding that exists', () => {
    const ids = main.map((f) => f.id);
    const links = [...writeNotes(result), ...writeLoanLines(result)].map((n) => n.findingId);
    expect(links).toEqual(['finding-unit-2023-24', 'finding-loan-dates-conflict-S1190', 'finding-loan-dates-conflict-S1190']);
    links.forEach((id) => expect(ids).toContain(id));
  });

  test('two loan conflicts get two different links', () => {
    const more = runWith((filings) => filings.push(
      { id: 'L1', form: 'Loan registered', filed: '2024-01-01', lender: 'Other Bank', amount_inr: 5_000_000 },
      { id: 'L2', form: 'Loan repaid', filed: '2023-01-01', lender: 'Other Bank', amount_inr: 5_000_000 },
    ));
    expect(new Set(writeFindings(more).main.map((f) => f.id)).size).toBe(3);
  });
});

describe('The findings follow the data', () => {
  test('fixing the loan date and the unit removes both main findings', () => {
    const fixed = runWith((_, find) => { find('S1190').filed = '2023-06-30'; find('S1239').unit = 'crores'; });
    expect(writeFindings(fixed).main).toEqual([]);
  });

  test('a doubtful latest year shows the filed amount and suggests no other', () => {
    const doubtful = runWith((_, find) => {
      find('S1239').unit = 'crores';
      Object.assign(find('S1266'), { revenue: 11.246, profit: 1.023 });
    });
    const unit = plain(writeFindings(doubtful)).main.at(-1);
    expect(unit).toMatchObject({ title: 'FY 2024-25: unit needs checking', label: 'Not known' });
    expect(unit.records.map((r) => [r.name, r.lines[0], r.label])).toEqual([
      ['FY 2024-25, as filed', 'Revenue ₹11.246 lakh', 'Filed'], ['FY 2023-24', 'Revenue ₹8.91 crore', 'Filed'],
    ]);
    expect(JSON.stringify(unit)).not.toContain('11.25 crore');
  });

  test('clean data gives no findings', () => {
    const clean = processFilings({ filings: [] });
    expect(writeFindings(clean)).toEqual({ main: [], gaps: [], data: [] });
  });

  test('every kind of wrong record gets a title and full text', () => {
    const wrong = runWith((filings, find) => {
      find('S1204').unit = 'millions';
      find('S1081').revenue = 300;
      find('S1014').financial_year = 'first year';
      find('S1171').profit = null;
      filings.push(null, { form: 'New form', filed: 'unknown' });
    });
    const all = writeFindings(wrong);
    expect(new Set(wrong.problems.map((p) => p.type)).size).toBeGreaterThan(8);
    for (const f of [...all.main, ...all.gaps]) expect(f.title && f.found && f.handled).toBeTruthy();
    expect(JSON.stringify(all)).not.toMatch(/undefined|NaN|null can|Infinity/);
  });
});
