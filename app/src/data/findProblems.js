// STEP 3: FIND PROBLEMS
// One small rule per type of problem. A rule reports what it saw; it never changes a record.
// level 1 = could change how you read the company
// level 2 = gaps and changes in the records
// level 3 = how we handled the data

import { LABEL } from './buildYears.js';
import { asText } from '../format.js';
import { RUPEES_IN, startOfYear } from './cleanFilings.js';

const ids = (records) => records.map((r) => r.id);

// A repayment dated before the matching loan was registered.
// We can't tell if it is one loan or two, so the status is Not known and no date is changed.
function loanDatesConflict({ filings }) {
  const loanKey = (f) => `${String(f.lender).trim().toLowerCase()}|${f.amount_inr}`;
  // Without a lender and an amount, two loan records can't be matched.
  const dated = filings.filter((f) => f.date && f.id && f.lender && f.amount_inr > 0);
  const registered = dated.filter((f) => f.form === 'Loan registered');
  return dated
    .filter((f) => f.form === 'Loan repaid')
    .flatMap((repaid) => {
      const matches = registered.filter((r) => loanKey(r) === loanKey(repaid));
      const hasEarlierLoan = matches.some((r) => r.date <= repaid.date);
      if (!matches.length || hasEarlierLoan) return [];
      return [{
        type: 'loan-dates-conflict', level: 1, label: LABEL.notKnown,
        filings: [...ids(matches), repaid.id],
        found: `Loan registered on ${matches[0].date}, but a repayment to the same lender for the same amount is dated ${repaid.date}.`,
        handled: 'Both records are shown. The loan status is not known, and the loan is not placed in any year.',
      }];
    });
}

function unitLooksWrong({ years }) {
  return years.filter((y) => y.unitCheck !== 'ok').map((y) => {
    const isLikely = y.unitCheck === 'likely wrong';
    return {
      type: isLikely ? 'unit-likely-wrong' : 'unit-needs-checking', level: 1,
      label: isLikely ? LABEL.likely : LABEL.notKnown, year: y.year, filings: [y.source],
      found: `Revenue is filed as ${y.filedAs.revenue} ${y.unit}, very different from ${y.unitComparedWith.join(' and ')}.`,
      handled: isLikely
        ? 'The likely value is shown with a Likely label, next to the filed value. It is not confirmed.'
        : 'Only the filed value is shown. The year is left out of growth figures.',
    };
  });
}

function accountsMissing({ years }) {
  return years.filter((y) => !y.hasAccounts).map((y) => ({
    type: 'accounts-missing', level: 2, label: LABEL.notKnown, year: y.year, filings: [],
    found: `No accounts for ${y.year} in this file. This does not prove they were never filed.`,
    handled: 'The year is shown as a gap. Nothing is estimated.',
  }));
}

function accountsFiledAgain({ years }) {
  return years.filter((y) => y.earlierVersions.length).map((y) => ({
    type: 'accounts-filed-again', level: 2, label: LABEL.filed, year: y.year,
    filings: [...ids(y.earlierVersions), y.source],
    found: `More than one set of accounts for ${y.year}. The latest is ${y.markedRevised ? 'marked "Revised"' : 'not marked as revised'}.`,
    handled: `${y.source} is used. The earlier figures are kept for comparison.`,
  }));
}

// The latest year's return may not have been due yet, so it is not counted as missing.
function annualReturnsMissing({ years }) {
  const missing = years.slice(0, -1).filter((y) => !y.annualReturn).map((y) => y.year);
  if (!missing.length) return [];
  return [{
    type: 'annual-returns-missing', level: 2, label: LABEL.notKnown, years: missing, filings: [],
    found: `No annual return in this file for ${missing.join(', ')}.`,
    handled: 'Shareholder numbers are shown only for the years on record.',
  }];
}

function figuresNotUsable({ years }) {
  return years.filter((y) => y.hasAccounts && (y.filed.revenue === null || y.filed.profit === null)).map((y) => ({
    type: 'figures-not-usable', level: 2, label: LABEL.notKnown, year: y.year, filings: [y.source],
    found: `The accounts for ${y.year} have a missing or unknown unit, or a figure that is not a number.`,
    handled: 'The filed text is kept, but it is left out of the chart and calculations.',
  }));
}

function revenueNegative({ years }) {
  return years.filter((y) => y.filed.revenue < 0).map((y) => ({
    type: 'revenue-negative', level: 2, label: LABEL.notKnown, year: y.year, filings: [y.source],
    found: `Revenue for ${y.year} is filed as a negative amount.`,
    handled: 'It is shown as filed, but left out of growth figures.',
  }));
}

function sameFilingRepeated({ filings }) {
  return filings.filter((f) => f.copies.length > 1).map((f) => ({
    type: 'duplicate-filing', level: 3, label: LABEL.filed, filings: [f.id],
    found: `${f.id} appears ${f.copies.length} times with the same details. Dates are written as ${f.copies.map((c) => c.filed).join(' and ')}.`,
    handled: 'It is counted once.',
  }));
}

function sameIdDifferentDetails({ filings }) {
  const repeated = [...new Set(ids(filings).filter((id, i, all) => id && all.indexOf(id) !== i))];
  return repeated.map((id) => ({
    type: 'same-id-different-details', level: 2, label: LABEL.notKnown, filings: [id],
    found: `${id} is used by records with different details.`,
    handled: 'All of them are kept. They are not merged.',
  }));
}

function mixedFormats({ filings }) {
  const units = [...new Set(filings.filter((f) => f.form === 'Accounts' && Object.hasOwn(RUPEES_IN, f.unit)).map((f) => f.unit))];
  const dates = filings.filter((f) => f.date).flatMap((f) => f.copies.map((c) => c.filed));
  const hasTwoDateFormats = dates.some((d) => d.includes('/')) && dates.some((d) => d.includes('-'));
  const found = [
    units.length > 1 && `Accounts use different units: ${units.join(', ')}.`,
    hasTwoDateFormats && 'Dates are written in two formats.',
  ].filter(Boolean);
  if (!found.length) return [];
  return [{
    type: 'mixed-formats', level: 3, label: LABEL.filed, filings: [], units, hasTwoDateFormats,
    found: found.join(' '),
    handled: 'Amounts and dates are converted to match. The originals are kept.',
  }];
}

function notInDateOrder({ filings, raw }) {
  const position = (f) => raw.filings.indexOf(f.original);
  const dated = filings.filter((f) => f.date);
  const isOrdered = dated.every((f, i) => i === 0 || dated[i - 1].date === f.date || position(dated[i - 1]) < position(f));
  if (isOrdered) return [];
  return [{
    type: 'not-in-date-order', level: 3, label: LABEL.filed, filings: [],
    found: 'The records are not in date order.',
    handled: 'They are sorted by filing date.',
  }];
}

function recordsUnclear({ filings, unreadable }) {
  const problems = filings.filter((f) => !f.date).map((f) => ({
    type: 'date-unclear', level: 2, label: LABEL.notKnown, filings: [f.id],
    found: f.original.filed === undefined ? 'No filing date is given.' : `The filing date "${asText(f.original.filed)}" can't be read.`,
    handled: 'The record is kept and listed under "Date unclear".',
  }));
  filings
    .filter((f) => ['Accounts', 'Annual return'].includes(f.form) && startOfYear(f.financial_year) === null)
    .forEach((f) => problems.push({
      type: 'year-unclear', level: 2, label: LABEL.notKnown, filings: [f.id],
      found: `The financial year (${asText(f.financial_year)}) can't be read.`,
      handled: 'The record is kept in the filing list, but not placed in any year.',
    }));
  if (unreadable.length) problems.push({
    type: 'records-unreadable', level: 2, label: LABEL.notKnown, filings: [],
    found: `${unreadable.length} entries in the list are not filing records.`,
    handled: 'They are counted here but can\'t be shown.',
  });
  return problems;
}

const RULES = [
  loanDatesConflict, unitLooksWrong,
  accountsMissing, accountsFiledAgain, annualReturnsMissing, figuresNotUsable, revenueNegative, sameIdDifferentDetails, recordsUnclear,
  sameFilingRepeated, mixedFormats, notInDateOrder,
];

export function findProblems(data) {
  return RULES.flatMap((rule) => rule(data)).sort((a, b) => a.level - b.level);
}
