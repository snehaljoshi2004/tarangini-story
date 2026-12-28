import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { processFilings } from '../src/data/processFilings.js';
import { writeAssumptions, writeChanges, writeFigures, writeOpenQuestions, writeTimeline } from '../src/data/writeDetails.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const load = () => JSON.parse(readFileSync(file, 'utf8'));
const plain = (value) => JSON.parse(JSON.stringify(value).replaceAll('\u00a0', ' ').replaceAll('\u2011', '-'));
const runWith = (change) => {
  const raw = load();
  change(raw.filings, (id) => raw.filings.find((f) => f.id === id));
  return processFilings(raw);
};
const result = processFilings(load());
const timeline = plain(writeTimeline(result));
const filing = (id, list = timeline) => list.find((f) => f.id === id);

describe('All filings', () => {
  test('all 18 filings are listed in date order', () => {
    expect(timeline.map((f) => f.id)).toEqual([
      'S1001', 'S1014', 'S1015', 'S1042', 'S1043', 'S1077', 'S1190', 'S1081', 'S1102',
      'S1130', 'S1131', 'S1129', 'S1166', 'S1171', 'S1204', 'S1205', 'S1239', 'S1266',
    ]);
  });

  test('each kind of filing shows its original values', () => {
    const details = Object.fromEntries(timeline.map((f) => [f.id, f.details]));
    expect(details.S1001).toEqual(['Directors: Meera Joshi and Arvind Rao', 'Capital: ₹1,00,000 (₹1 lakh)']);
    expect(details.S1014).toEqual(['Revenue: ₹18,40,000', 'Profit: −₹3,10,000']);
    expect(details.S1015).toEqual(['Shareholders: 2']);
    expect(details.S1077).toEqual(['Shares: 15,000', 'Raised: ₹45,00,000 (₹45 lakh)']);
    expect(details.S1102).toEqual(['Lender: Sample Bank', 'Amount: ₹1,20,00,000 (₹1.2 crore)']);
    expect(details.S1130).toEqual(['Name: Arvind Rao']);
    expect(details.S1171).toEqual(['Revenue: ₹412.9 lakh', 'Profit: ₹29.8 lakh', 'Note in the filing: Revised']);
    expect(details.S1239).toEqual(['Revenue: ₹8.91 lakh', 'Profit: ₹0.77 lakh']);
  });

  test('the financial year is shown only when the filing states it', () => {
    expect(filing('S1129')).toMatchObject({ date: '12 January 2021', year: '2019-20' });
    expect(filing('S1130')).toMatchObject({ date: '2 December 2020', year: 'Not stated' });
  });
});

describe('The S1190 clue', () => {
  const texts = (f) => f.remarks.map((r) => r.text);

  test('it is a clue, not proof, and changes nothing', () => {
    const [status, clue] = filing('S1190').remarks;
    expect(status).toEqual({ label: 'Not known', text: 'Loan status not known: dates conflict with S1102' });
    expect(clue.text).toBe('Clue: S1190 falls between S1171 (15 December 2022) and S1204 (29 October 2023), so the repayment date may need checking. '
      + 'That doesn’t prove it is wrong, because IDs in this file don’t always follow date order.');
    expect(filing('S1190').date).toBe('30 June 2019');
    expect(result.problems.find((p) => p.type === 'loan-dates-conflict').label).toBe('Not known');
  });

  test('S1102 has no clue, because its ID fits its date', () => {
    expect(texts(filing('S1102'))).toEqual(['Loan status not known: dates conflict with S1190']);
  });

  test('there is no clue without a loan conflict, or when the ID fits', () => {
    const noConflict = runWith((_, find) => { find('S1190').filed = '2023-06-30'; });
    const fits = runWith((_, find) => { find('S1190').id = 'S1080'; });
    expect(filing('S1190', writeTimeline(noConflict)).remarks).toEqual([]);
    expect(texts(filing('S1080', writeTimeline(fits)))).toHaveLength(1);
  });

  test('an ID that is not a number gives no clue and no error', () => {
    const odd = runWith((_, find) => { find('S1190').id = 'loan-x'; });
    expect(texts(filing('loan-x', writeTimeline(odd)))).toHaveLength(1);
  });
});

describe('Figures and changes', () => {
  test('filed values stay beside the converted ones', () => {
    const rows = plain(writeFigures(result.years));
    expect(rows).toHaveLength(9);
    expect(rows[0]).toMatchObject({ filed: ['Revenue ₹18,40,000', 'Profit −₹3,10,000'], shown: ['Revenue ₹0.18 crore', 'Profit −₹0.03 crore'], label: 'Filed' });
    expect(rows[4]).toMatchObject({ filed: ['No accounts in this file'], label: 'Not known' });
    expect(rows[5]).toMatchObject({ filed: ['Revenue ₹412.9 lakh', 'Profit ₹29.8 lakh'], remark: 'Revised', source: 'S1171, replaces S1166' });
    expect(rows[6]).toMatchObject({ filed: ['Revenue ₹6.38 crore', 'Profit ₹0.54 crore'], label: 'Filed' });
    expect(rows[7]).toMatchObject({ filed: ['Revenue ₹8.91 lakh', 'Profit ₹0.77 lakh'], shown: ['Revenue ₹8.91 crore', 'Profit ₹0.77 crore'], label: 'Likely' });
  });

  test('every change has the right label and numbers', () => {
    expect(plain(writeChanges(result.years)).map((c) => [c.year, c.from, c.revenue, c.profit, c.costs, c.margin, c.label])).toEqual([
      ['2016-17', 'Nothing earlier to compare', '–', '–', '–', '−16.8%', 'Calculated'],
      ['2017-18', 'FY 2016-17', '+423.9%', 'Loss to profit', '+329.3%', '4.3%', 'Calculated'],
      ['2018-19', 'FY 2017-18', '+122.7%', '+343.9%', '+112.9%', '8.5%', 'Calculated'],
      ['2019-20', 'FY 2018-19', '−7.6%', 'Profit to loss', '+12.4%', '−11.4%', 'Calculated'],
      ['2020-21', 'No accounts', '–', '–', '–', '–', 'Not known'],
      ['2021-22', 'FY 2019-20, two years earlier', '+108.2%', 'Loss to profit', '+73.4%', '7.2%', 'Calculated'],
      ['2022-23', 'FY 2021-22', '+54.5%', '+81.2%', '+52.4%', '8.5%', 'Calculated'],
      ['2023-24', 'FY 2022-23', '+39.7%', '+42.6%', '+39.4%', '8.6%', 'Likely'],
      ['2024-25', 'FY 2023-24', '+26.2%', '+32.9%', '+25.6%', '9.1%', 'Likely'],
      ['2024-25', 'FY 2022-23, two years earlier', '+76.3%', '+89.4%', '+75.1%', '9.1%', 'Calculated'],
    ]);
  });
});

describe('Assumptions and open questions', () => {
  test('the unit reading is the only assumption marked Likely', () => {
    const list = plain(writeAssumptions(result));
    expect(list.filter((a) => a.label).map((a) => a.text)).toEqual(['FY 2023-24 amounts are read in crore, not lakhs. Growth worked out from them is also Likely.']);
    expect(list).toHaveLength(7);
  });

  test('open questions cover every unknown', () => {
    expect(plain(writeOpenQuestions(result))).toEqual([
      'Whether the ₹1.2 crore loan is one loan or two, and whether any money is still owed.',
      'Whether the FY 2023-24 amounts were really meant in crore.',
      'How the business did in FY 2020-21.',
      'Why the FY 2021-22 accounts were revised.',
      'When and how the number of shareholders changed.',
      'Why directors changed, and on what date. The file gives only the filing date.',
      'Whether profit is before or after tax.',
    ]);
  });

  test('assumptions a file does not need are left out', () => {
    const simple = processFilings({ filings: [{ id: 'A', form: 'Accounts', filed: '2021-10-30', financial_year: '2020-21', unit: 'lakhs', revenue: 5, profit: 1 }] });
    expect(writeAssumptions(simple)).toHaveLength(1);
    expect(writeOpenQuestions(simple)).toEqual(['Whether profit is before or after tax.']);
  });
});
