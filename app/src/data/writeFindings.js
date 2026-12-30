// STEP 7: WRITE THE FINDINGS
// Turns each problem from findProblems.js into text: what we found, and how we handled it.
// The two main problems also show the actual records behind them.

import { filedAmount, fullDate, fy, joinWords, money, numberWord, shortMoney } from '../format.js';
import { LABEL } from './buildYears.js';
import { startOfYear } from './cleanFilings.js';

// The notes under the chart link to the same id, so both use this function.
export function findingId(problem) {
  const kind = problem.type.startsWith('unit') ? 'unit' : problem.type;
  return `finding-${[kind, problem.year ?? problem.filings.at(-1)].filter(Boolean).join('-')}`;
}

// "recorded in lakhs instead of crore", or the other way round
export const unitMixUp = (unit) =>
  (unit === 'lakhs' ? 'recorded in lakhs instead of crore' : 'recorded in crore instead of lakhs');

// ["2018-19", "2019-20", "2021-22"] -> "FY 2018-19 to FY 2019-20 and FY 2021-22"
function yearRanges(names) {
  const runs = [];
  for (const name of names) {
    const run = runs.at(-1);
    if (run && startOfYear(name) === startOfYear(run.at(-1)) + 1) run.push(name);
    else runs.push([name]);
  }
  return joinWords(runs.map((run) => (run.length > 1 ? `${fy(run[0])} to ${fy(run.at(-1))}` : fy(run[0]))));
}

// ---------- The main problems ----------

function loanFinding(problem, { filings }) {
  const records = problem.filings.map((id) => filings.find((f) => f.id === id));
  const repaid = records.at(-1);
  const registered = records[0];
  return {
    title: 'The loan dates conflict',
    records: records.map((r) => ({
      name: r.form,
      lines: [fullDate(r.date), r.lender, shortMoney(r.amount_inr)].filter(Boolean),
      label: LABEL.filed, source: r.id,
    })),
    found: `The repayment is dated ${fullDate(repaid.date)}, before the loan was registered on ${fullDate(registered.date)}. `
      + 'The lender and amount match, but we can’t tell whether this is one loan or two, or whether any money is still owed.',
    handled: 'We show both records as filed and don’t place the loan in any year.',
  };
}

function unitFinding(problem, { years }) {
  const year = years.find((y) => y.year === problem.year);
  const others = year.unitComparedWith.map((name) => years.find((y) => y.year === name));
  const isLikely = problem.type === 'unit-likely-wrong';
  const asFiled = {
    name: isLikely ? 'As filed' : `${fy(year.year)}, as filed`,
    lines: [`Revenue ${filedAmount(year.filedAs.revenue, year.unit)}`, year.filed.profit !== null && `Profit ${filedAmount(year.filedAs.profit, year.unit)}`].filter(Boolean),
    label: LABEL.filed, source: year.source,
  };
  const other = isLikely
    ? {
      name: 'Our likely reading',
      lines: [`Revenue ${money(year.revenue)}`, year.profit !== null && `Profit ${money(year.profit)}`].filter(Boolean),
      label: LABEL.likely,
    }
    : { name: fy(others[0].year), lines: [`Revenue ${money(others[0].revenue)}`], label: LABEL.filed, source: others[0].source };

  const neighbours = joinWords(others.map((y) => `${money(y.revenue)} in ${fy(y.year)} (${y.source})`));
  const share = year.filed.revenue / others[0].filed.revenue;
  const swing = share < 1 ? `dropped by about ${Math.round((1 - share) * 100)}%` : `been about ${Math.round(share)} times higher`;
  return {
    title: isLikely ? `${fy(year.year)} may have been ${unitMixUp(year.unit)}` : `${fy(year.year)}: unit needs checking`,
    records: [asFiled, other],
    found: `Revenue was ${neighbours}. As filed, it would have ${swing} in ${fy(year.year)}${isLikely ? ', for just one year' : ''}.`
      + (isLikely ? '' : ` It may have been ${unitMixUp(year.unit)}, or the change may be real.`),
    handled: isLikely
      ? 'We chart the likely amount as a dashed bar and show the filed amount in the note below the chart. The likely amount is not confirmed.'
      : 'We show only the filed amount and leave this year out of growth figures.',
  };
}

// ---------- Gaps and changes ----------

function revisedFinding(problem, { years }) {
  const year = years.find((y) => y.year === problem.year);
  const first = year.earlierVersions[0];
  const change = (name, before, after) => `${name} from ${money(before)} to ${money(after)}`;
  const hasFigures = ![first.revenueRupees, first.profitRupees, year.filed.revenue, year.filed.profit].includes(null);
  const count = year.earlierVersions.length + 1;
  return {
    title: `${fy(year.year)} accounts were ${year.markedRevised ? 'revised' : 'filed more than once'}`,
    found: `There are ${numberWord(count)} sets of accounts for this year. `
      + (hasFigures
        ? `The latest (${year.source}) changes ${change('revenue', first.revenueRupees, year.filed.revenue)}, and ${change('profit', first.profitRupees, year.filed.profit)}.`
        : `The latest is ${year.source}.`),
    handled: year.markedRevised ? 'We use the revised figures, which replaced the originals.' : 'We use the latest figures.',
  };
}

function missingReturnsFinding(problem, { years }) {
  const counted = years.filter((y) => y.annualReturn?.shareholders > 0);
  const [before, after] = [counted.at(-2), counted.at(-1)];
  const moved = before && before.annualReturn.shareholders !== after.annualReturn.shareholders
    ? ` Shareholders went from ${numberWord(before.annualReturn.shareholders)} to ${numberWord(after.annualReturn.shareholders)} `
      + `between ${fy(before.year)} and ${fy(after.year)}, but we can’t see when or how.`
    : '';
  const latest = years.at(-1).annualReturn ? '' : ` The one for ${fy(years.at(-1).year)} may not have been due yet.`;
  return {
    title: counted.length ? 'Most annual returns are missing' : 'Annual returns are missing',
    found: `This file has no annual return for ${yearRanges(problem.years)}.${latest}${moved}`,
    handled: 'We show shareholder numbers only for the years on record and don’t guess the rest.',
  };
}

const TITLES = {
  'figures-not-usable': (p) => `Some ${fy(p.year)} figures can’t be used`,
  'revenue-negative': (p) => `${fy(p.year)} revenue is negative`,
  'same-id-different-details': (p) => `${p.filings[0]} is used more than once`,
  'date-unclear': (p) => `The date of ${p.filings[0] ?? 'one record'} can’t be read`,
  'year-unclear': (p) => `The year of ${p.filings[0] ?? 'one record'} can’t be read`,
  'records-unreadable': () => 'Some entries can’t be read',
};

const WRITERS = {
  'loan-dates-conflict': loanFinding,
  'unit-likely-wrong': unitFinding,
  'unit-needs-checking': unitFinding,
  'accounts-missing': (p) => ({
    title: `${fy(p.year)} accounts are missing`,
    found: 'This file has no accounts for this year. That doesn’t prove they were never filed.',
    handled: 'We leave a gap in the chart and story, and don’t estimate anything.',
  }),
  'accounts-filed-again': revisedFinding,
  'annual-returns-missing': missingReturnsFinding,
};

// ---------- How we handled the data ----------

function dataLine(problem, { filings }) {
  if (problem.type === 'duplicate-filing') {
    const { id, copies } = filings.find((f) => f.id === problem.filings[0]);
    const times = copies.length === 2 ? 'twice' : `${numberWord(copies.length)} times`;
    const dates = [...new Set(copies.map((c) => c.filed))];
    const written = dates.length > 1 ? `, with its date written as ${joinWords(dates)}` : '';
    return { title: `${id} is in the file ${times}`, found: `Filing ${id} appears ${times}${written}.`, handled: 'We count it once.' };
  }
  if (problem.type === 'mixed-formats') {
    const parts = [
      problem.units.length > 1 && `Amounts are in ${joinWords(problem.units)}`,
      problem.hasTwoDateFormats && 'dates are written in two ways',
    ].filter(Boolean);
    const text = parts.join(', and ');
    const mixed = [problem.units.length > 1 && 'units', problem.hasTwoDateFormats && 'date formats'].filter(Boolean);
    return { title: `Mixed ${joinWords(mixed)}`, found: `${text[0].toUpperCase()}${text.slice(1)}.`, handled: 'We convert them to match and keep the originals.' };
  }
  return { title: 'Records out of date order', found: problem.found, handled: 'We sort them by filing date.' };
}

export function writeFindings(result) {
  const write = (p) => ({
    id: findingId(p),
    label: p.level === 1 ? p.label : null,
    ...(WRITERS[p.type]?.(p, result) ?? { title: TITLES[p.type](p), found: p.found, handled: p.handled }),
  });
  const level = (n) => result.problems.filter((p) => p.level === n);
  return { main: level(1).map(write), gaps: level(2).map(write), data: level(3).map((p) => dataLine(p, result)) };
}
