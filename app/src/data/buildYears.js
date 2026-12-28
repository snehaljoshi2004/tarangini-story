// STEP 2: BUILD THE YEARS
// Picks the accounts for each year, checks the unit, then works out the changes.
// Each figure carries a label, so a guess can never look like a fact.

import { startOfYear, yearName, yearOfDate } from './cleanFilings.js';

export const LABEL = { filed: 'Filed', calculated: 'Calculated', likely: 'Likely', notKnown: 'Not known' };

// Our own limits for the unit check. They are listed as an assumption on the page.
export const UNIT_CHECK = { suspiciousGap: 10, closeEnough: 3 };

const timesApart = (a, b) => Math.max(a / b, b / a);

// Revenue if lakhs and crores were mixed up. Other units are not guessed at.
function withUnitSwitched(year) {
  if (year.unit === 'lakhs') return year.filed.revenue * 100;
  if (year.unit === 'crores') return year.filed.revenue / 100;
  return null;
}

function looksLikeWrongUnit(year, neighbours) {
  const filed = year.filed.revenue;
  const switched = withUnitSwitched(year);
  if (switched === null) return false;
  const farBelow = neighbours.every((n) => n.filed.revenue / filed >= UNIT_CHECK.suspiciousGap);
  const farAbove = neighbours.every((n) => filed / n.filed.revenue >= UNIT_CHECK.suspiciousGap);
  const switchedFits = neighbours.every((n) => timesApart(switched, n.filed.revenue) <= UNIT_CHECK.closeEnough);
  return (farBelow || farAbove) && switchedFits;
}

function checkUnits(years) {
  const usable = years.filter((y) => y.filed.revenue > 0);

  // Middle years: both neighbours must disagree. That is strong enough for a "Likely" value.
  usable.slice(1, -1).forEach((year, i) => {
    const neighbours = [usable[i], usable[i + 2]];
    if (looksLikeWrongUnit(year, neighbours)) {
      year.unitCheck = 'likely wrong';
      year.unitComparedWith = neighbours.map((n) => n.year);
    }
  });

  // First and last years have one neighbour, so we only say "needs checking" and suggest no value.
  // Years already in doubt are skipped, or a correct last year could be flagged by mistake.
  if (usable.length < 2) return;
  for (const [year, others] of [
    [usable[0], usable.slice(1)],
    [usable.at(-1), usable.slice(0, -1).reverse()],
  ]) {
    const neighbour = others.find((y) => y.unitCheck === 'ok');
    if (neighbour && looksLikeWrongUnit(year, [neighbour])) {
      year.unitCheck = 'needs checking';
      year.unitComparedWith = [neighbour.year];
    }
  }
}

// The value the page will show. Only a "likely wrong" unit changes it, and only with a Likely label.
function chooseFigures(year) {
  const switchUnit = year.unitCheck === 'likely wrong';
  const convert = (rupees) => {
    if (rupees === null || !switchUnit) return rupees;
    return year.unit === 'lakhs' ? rupees * 100 : Math.round(rupees / 100);
  };
  year.revenue = convert(year.filed.revenue);
  year.profit = convert(year.filed.profit);
  if (year.revenue === null && year.profit === null) year.label = LABEL.notKnown;
  else year.label = switchUnit ? LABEL.likely : LABEL.filed;
}

const percent = (now, before) => ((now - before) / before) * 100;

function compare(year, earlier) {
  const costs = (y) => y.revenue - y.profit;
  return {
    from: earlier.year,
    yearsApart: startOfYear(year.year) - startOfYear(earlier.year),
    revenuePercent: percent(year.revenue, earlier.revenue),
    profitRupees: year.profit - earlier.profit,
    // A percentage means nothing when either year was a loss.
    profitPercent: earlier.profit > 0 && year.profit > 0 ? percent(year.profit, earlier.profit) : null,
    costsPercent: costs(earlier) > 0 ? percent(costs(year), costs(earlier)) : null,
    // If either value is Likely, the result is Likely too.
    label: [year, earlier].some((y) => y.label === LABEL.likely) ? LABEL.likely : LABEL.calculated,
  };
}

function addChanges(years) {
  const canCompare = (y) => y.revenue > 0 && y.profit !== null && y.unitCheck !== 'needs checking';
  years.forEach((year, i) => {
    // Both figures come from one filing in one unit, so the margin is right whichever unit it was.
    const { revenue, profit } = year.filed;
    year.marginPercent = revenue > 0 && profit !== null ? (profit / revenue) * 100 : null;

    const earlier = years.slice(0, i).filter(canCompare);
    year.change = null;
    year.changeFromLastCertainYear = null;
    if (!canCompare(year) || !earlier.length) return;
    year.change = compare(year, earlier.at(-1));
    const certain = earlier.filter((y) => y.label === LABEL.filed).at(-1);
    if (certain && certain !== earlier.at(-1)) year.changeFromLastCertainYear = compare(year, certain);
  });
}

export function buildYears(filings) {
  const starts = filings.map((f) => startOfYear(f.financial_year)).filter((s) => s !== null);
  if (!starts.length) return [];

  const first = starts.reduce((a, b) => Math.min(a, b));
  const last = starts.reduce((a, b) => Math.max(a, b));
  const years = [];
  // Go through every year in the range, so a missing year shows up as a gap.
  for (let start = first; start <= last; start += 1) {
    const name = yearName(start);
    const versions = filings.filter((f) => f.form === 'Accounts' && f.financial_year === name);
    // Filings are sorted by date, so the last one with a readable date is the newest version.
    const used = versions.filter((v) => v.date).at(-1) ?? versions.at(-1) ?? null;
    years.push({
      year: name,
      source: used?.id ?? null,
      unit: used?.unit ?? null,
      filedAs: used ? { revenue: used.original.revenue, profit: used.original.profit, unit: used.original.unit } : null,
      filed: { revenue: used?.revenueRupees ?? null, profit: used?.profitRupees ?? null },
      earlierVersions: versions.filter((v) => v !== used),
      markedRevised: used?.note === 'Revised',
      hasAccounts: versions.length > 0,
      annualReturn: filings.find((f) => f.form === 'Annual return' && f.financial_year === name) ?? null,
      // Events have no financial year of their own, so they are placed by filing date.
      events: filings.filter((f) => !['Accounts', 'Annual return'].includes(f.form) && f.date && yearOfDate(f.date) === name),
      unitCheck: 'ok',
    });
  }

  checkUnits(years);
  years.forEach(chooseFigures);
  addChanges(years);
  return years;
}

// Starts with the incorporation list, then applies each joining and leaving in date order.
export function currentDirectors(filings) {
  let names = [];
  let asOf = null;
  for (const f of filings) {
    if (f.form === 'Incorporation' && Array.isArray(f.directors)) names = [...f.directors];
    else if (f.form === 'Director joined' && f.name) names = [...names.filter((n) => n !== f.name), f.name];
    else if (f.form === 'Director left' && f.name) names = names.filter((n) => n !== f.name);
    else continue;
    asOf = f.date ?? asOf;
  }
  return { names, asOf };
}
