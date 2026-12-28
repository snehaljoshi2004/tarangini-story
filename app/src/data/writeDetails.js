// STEP 8: WRITE THE DETAILS
// The full filing list, the figures behind the page, and the assumptions.
// These sections are closed at first, for readers who want to check our work.

import { asText, filedAmount, fullDate, fy, joinWords, money, numberWord, shortMoney } from '../format.js';
import { LABEL, UNIT_CHECK } from './buildYears.js';
import { startOfYear } from './cleanFilings.js';
import { unitMixUp } from './writeFindings.js';

// ---------- All filings ----------

// Fields shown in their own column or sentence. Anything else in a record is listed as it is.
const COMMON = ['id', 'form', 'filed', 'financial_year', 'note'];

// ₹1,20,00,000 (₹1.2 crore): the exact filed amount, then an easier one to read
function rupees(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return asText(value);
  const exact = filedAmount(value, 'rupees');
  return value >= 100_000 ? `${exact} (${shortMoney(value)})` : exact;
}
const people = (value) => (Array.isArray(value) ? joinWords(value.map(asText)) : asText(value));

const DETAILS = {
  Incorporation: { directors: (v) => `Directors: ${people(v)}`, capital_inr: (v) => `Capital: ${rupees(v)}` },
  Accounts: { revenue: (v, r) => `Revenue: ${filedAmount(v, r.unit)}`, profit: (v, r) => `Profit: ${filedAmount(v, r.unit)}`, unit: () => null },
  'Annual return': { shareholders: (v) => `Shareholders: ${asText(v)}` },
  'Share allotment': { shares: (v) => `Shares: ${typeof v === 'number' ? v.toLocaleString('en-IN') : asText(v)}`, raised_inr: (v) => `Raised: ${rupees(v)}` },
  'Loan registered': { lender: (v) => `Lender: ${asText(v)}`, amount_inr: (v) => `Amount: ${rupees(v)}` },
  'Loan repaid': { lender: (v) => `Lender: ${asText(v)}`, amount_inr: (v) => `Amount: ${rupees(v)}` },
  'Director left': { name: (v) => `Name: ${asText(v)}` },
  'Director joined': { name: (v) => `Name: ${asText(v)}` },
};

function detailsOf({ original }) {
  const known = Object.hasOwn(DETAILS, original.form) ? DETAILS[original.form] : {};
  const lines = Object.entries(original)
    .filter(([key]) => !COMMON.includes(key))
    .map(([key, value]) => (Object.hasOwn(known, key) ? known[key](value, original) : `${key.replaceAll('_', ' ')}: ${asText(value)}`));
  if (original.note !== undefined) lines.push(`Note in the filing: ${asText(original.note)}`);
  return lines.filter(Boolean);
}

const idParts = (id) => id?.match(/^(\D*)(\d+)$/)?.slice(1);

// Does the filing ID sit among filings from a very different time? This is only a clue:
// it never changes a date or a status.
export function idClue(filing, filings, disputed) {
  const parts = idParts(filing.id);
  if (!parts || !filing.date) return null;
  const others = filings
    .filter((f) => f.date && !disputed.includes(f.id) && idParts(f.id)?.[0] === parts[0])
    .sort((a, b) => idParts(a.id)[1] - idParts(b.id)[1]);
  const before = others.filter((f) => +idParts(f.id)[1] < +parts[1]).at(-1);
  const after = others.find((f) => +idParts(f.id)[1] > +parts[1]);
  if (!before || !after || before.date > after.date) return null;
  if (filing.date >= before.date && filing.date <= after.date) return null;

  const notAlwaysInOrder = others.some((f, i) => i > 0 && f.date < others[i - 1].date);
  return `Clue: ${filing.id} falls between ${before.id} (${fullDate(before.date)}) and ${after.id} (${fullDate(after.date)}), `
    + `so ${filing.form === 'Loan repaid' ? 'the repayment' : 'this'} date may need checking. `
    + 'That doesn’t prove it is wrong'
    + `${notAlwaysInOrder ? ', because IDs in this file don’t always follow date order' : ''}.`;
}

// Our own remarks about a filing, kept apart from what was filed.
function remarksOn(filing, { filings, years, problems }) {
  const remarks = [];
  const conflicts = problems.filter((p) => p.type === 'loan-dates-conflict');
  const conflict = filing.id && conflicts.find((p) => p.filings.includes(filing.id));
  if (conflict) {
    const others = conflict.filings.filter((id) => id !== filing.id);
    remarks.push({ label: LABEL.notKnown, text: `Loan status not known: dates conflict with ${joinWords(others)}` });
    const clue = idClue(filing, filings, conflicts.flatMap((p) => p.filings));
    if (clue) remarks.push({ text: clue });
  }
  if (filing.copies.length > 1) {
    const dates = [...new Set(filing.copies.map((c) => c.filed))];
    const written = dates.length > 1 ? `, with the date written as ${joinWords(dates)}` : '';
    remarks.push({ text: `Appears ${filing.copies.length === 2 ? 'twice' : `${numberWord(filing.copies.length)} times`} in the file${written}. Counted once.` });
  }
  for (const year of years) {
    if (year.earlierVersions.includes(filing)) remarks.push({ text: `Replaced by ${year.source && year.source !== filing.id ? year.source : 'a later record'}.` });
    if (year.source !== null && year.source === filing.id && !year.earlierVersions.includes(filing)) {
      if (year.unitCheck === 'likely wrong') remarks.push({ label: LABEL.likely, text: `Likely ${unitMixUp(year.unit)}` });
      if (year.unitCheck === 'needs checking') remarks.push({ label: LABEL.notKnown, text: 'Unit needs checking' });
    }
  }
  return remarks;
}

export function writeTimeline(result) {
  return result.filings.map((filing) => {
    const { financial_year: year, filed } = filing.original;
    const isGiven = year !== null && year !== undefined;
    return {
      id: filing.id ?? 'No ID',
      date: filing.date ? fullDate(filing.date) : 'Date unclear',
      // The filed text is shown only when we couldn't read it.
      dateAsFiled: filing.date ? null : filed === undefined ? 'Not given' : `“${asText(filed)}”`,
      form: filing.form ?? 'Form not given',
      year: !isGiven ? 'Not stated' : startOfYear(year) === null ? `${asText(year)} (unclear)` : year,
      details: detailsOf(filing),
      remarks: remarksOn(filing, result),
    };
  });
}

// ---------- Figures by year ----------

export function writeFigures(years) {
  const line = (name, value) => (value === null ? `${name} not used` : `${name} ${money(value)}`);
  return years.map((y) => {
    if (!y.hasAccounts) {
      return { year: y.year, filed: ['No accounts in this file'], shown: ['Left as a gap'], label: LABEL.notKnown, source: '–' };
    }
    const { revenue, profit, unit } = y.filedAs;
    const replaced = y.earlierVersions.map((v) => v.id).filter((id) => id && id !== y.source);
    const isUsable = y.revenue !== null && y.profit !== null;
    return {
      year: y.year,
      filed: [`Revenue ${filedAmount(revenue, unit)}`, `Profit ${filedAmount(profit, unit)}`],
      shown: [line('Revenue', y.revenue), line('Profit', y.profit)],
      label: isUsable ? y.label : LABEL.notKnown,
      remark: y.unitCheck === 'needs checking' ? 'Unit needs checking' : y.markedRevised ? 'Revised' : null,
      source: `${y.source ?? 'No ID'}${replaced.length ? `, replaces ${joinWords(replaced)}` : ''}`,
    };
  });
}

// ---------- Changes we calculated ----------

const signed = (n) => (n === null ? '–' : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(1)}%`);
const margin = (y) => (y.marginPercent === null ? '–' : `${y.marginPercent < 0 ? '−' : ''}${Math.abs(y.marginPercent).toFixed(1)}%`);

function profitChange(now, before, percent) {
  if (percent !== null) return now >= 0 ? signed(percent) : 'Profit to loss';
  if (before > 0) return 'Profit to loss';
  if (before === 0) return '–';
  if (now >= 0) return 'Loss to profit';
  return now < before ? 'Larger loss' : 'Smaller loss';
}

export function writeChanges(years) {
  return years.flatMap((y) => {
    const none = { revenue: '–', profit: '–', costs: '–', margin: margin(y) };
    if (!y.hasAccounts) return [{ year: y.year, from: 'No accounts', ...none, label: LABEL.notKnown }];
    if (!y.change) {
      const isDoubtful = y.unitCheck === 'needs checking' || !(y.revenue > 0) || y.profit === null;
      return [{
        year: y.year, ...none,
        from: isDoubtful ? 'Not compared' : 'Nothing earlier to compare',
        label: y.marginPercent === null ? LABEL.notKnown : LABEL.calculated,
      }];
    }
    return [y.change, y.changeFromLastCertainYear].filter(Boolean).map((c) => ({
      year: y.year,
      from: `${fy(c.from)}${c.yearsApart > 1 ? `, ${numberWord(c.yearsApart)} years earlier` : ''}`,
      revenue: signed(c.revenuePercent),
      profit: profitChange(y.profit, years.find((e) => e.year === c.from).profit, c.profitPercent),
      costs: signed(c.costsPercent),
      margin: margin(y),
      label: c.label,
    }));
  });
}

// ---------- Assumptions and open questions ----------

// Only the assumptions this file actually needs.
export function writeAssumptions({ filings, years, problems, directors }) {
  const has = (type) => problems.some((p) => p.type === type);
  const written = filings.filter((f) => f.date).flatMap((f) => f.copies.map((c) => c.filed));
  const slashDate = written.find((d) => d.includes('/'));
  const revised = years.filter((y) => y.earlierVersions.length).map((y) => fy(y.year));
  return [
    ...years.filter((y) => y.unitCheck === 'likely wrong').map((y) => ({
      label: LABEL.likely,
      text: `${fy(y.year)} amounts are read in ${y.unit === 'lakhs' ? 'crore, not lakhs' : 'lakhs, not crore'}. Growth worked out from them is also Likely.`,
    })),
    years.length > 0 && {
      text: `We question a unit only if revenue is at least ${UNIT_CHECK.suspiciousGap} times away from the nearest years, and switching between lakhs and crore brings it within ${UNIT_CHECK.closeEnough} times. We chose these limits. Two wrong years in a row could be missed.`,
    },
    revised.length > 0 && { text: `The latest accounts for ${joinWords(revised)} replace the earlier ones.` },
    has('duplicate-filing') && { text: 'Records that match in every detail are one filing.' },
    slashDate && { text: `Dates such as ${slashDate} are read as day, month, year.` },
    years.some((y) => y.events.length) && { text: 'Financial years run from April to March. Filings that state no financial year are placed by filing date.' },
    directors.names.length > 0 && { text: 'The directors shown assume that no other changes are missing from this file.' },
  ].filter(Boolean);
}

export function writeOpenQuestions({ filings, years, problems }) {
  const of = (type) => problems.filter((p) => p.type === type);
  const amount = (p) => shortMoney(filings.find((f) => f.id === p.filings[0]).amount_inr);
  const counts = new Set(years.map((y) => y.annualReturn?.shareholders).filter((n) => n > 0));
  const movedDirectors = filings.some((f) => ['Director left', 'Director joined'].includes(f.form));
  return [
    ...of('loan-dates-conflict').map((p) => `Whether the ${amount(p)} loan is one loan or two, and whether any money is still owed.`),
    ...of('unit-likely-wrong').map((p) => `Whether the ${fy(p.year)} amounts were really meant in ${years.find((y) => y.year === p.year).unit === 'lakhs' ? 'crore' : 'lakhs'}.`),
    ...of('unit-needs-checking').map((p) => `Whether the unit for ${fy(p.year)} is right.`),
    of('accounts-missing').length > 0 && `How the business did in ${joinWords(of('accounts-missing').map((p) => fy(p.year)))}.`,
    years.some((y) => y.markedRevised) && `Why the ${joinWords(years.filter((y) => y.markedRevised).map((y) => fy(y.year)))} accounts were revised.`,
    counts.size > 1 && 'When and how the number of shareholders changed.',
    movedDirectors && 'Why directors changed, and on what date. The file gives only the filing date.',
    years.some((y) => y.hasAccounts) && 'Whether profit is before or after tax.',
  ].filter(Boolean);
}
