// STEP 6: WRITE THE STORY AND THE NOTES
// Each sentence comes from one rule. A rule only says what the filings show;
// when they don't give a reason, the sentence says so.

import { capital, filedAmount, fy, joinWords, money, monthYear, numberWord, shortMoney } from '../format.js';
import { LABEL } from './buildYears.js';
import { findingId, unitMixUp } from './writeFindings.js';

const COSTS = 'costs (revenue minus profit)';
const upTo = (n, decimals = 0) => `${Math.abs(n).toFixed(decimals)}%`;
const wholeNumber = (n) => Number.isInteger(n) && n > 0;

// ---------- Comparing two years ----------

// 108 (%) -> "about doubles", 344 -> "grows more than four times", -8 -> "falls 8%"
function growthVerb(percent) {
  const times = 1 + percent / 100;
  if (times >= 3) return `grows more than ${numberWord(Math.floor(times))} times`;
  if (times >= 2.15) return 'more than doubles';
  if (times >= 1.9) return 'about doubles';
  if (Math.abs(percent) < 0.5) return 'stays about the same';
  return `${percent > 0 ? 'grows' : 'falls'} ${upTo(percent)}`;
}

// The same idea after "revenue is ...": "about double FY 2019-20" or "76% higher than in FY 2022-23"
function comparedWith(percent, year) {
  const times = 1 + percent / 100;
  if (times >= 3) return `more than ${numberWord(Math.floor(times))} times FY ${year}`;
  if (times >= 2.15) return `more than double FY ${year}`;
  if (times >= 1.9) return `about double FY ${year}`;
  if (Math.abs(percent) < 0.5) return `about the same as in FY ${year}`;
  return `${upTo(percent)} ${percent > 0 ? 'higher' : 'lower'} than in FY ${year}`;
}

function intoLoss({ revenuePercent, costsPercent }) {
  const end = 'That turns a profit into a loss. The filings don’t say why';
  if (costsPercent === null) return `A profit turns into a loss. The filings don’t say why.`;
  if (revenuePercent < 0 && costsPercent >= 0) {
    return `Revenue falls ${upTo(revenuePercent, 1)}, but ${COSTS} rise ${upTo(costsPercent, 1)}. ${end} costs rose.`;
  }
  if (revenuePercent < 0) {
    return `Revenue falls ${upTo(revenuePercent, 1)}, but ${COSTS} fall only ${upTo(costsPercent, 1)}. ${end}.`;
  }
  return `Revenue grows ${upTo(revenuePercent, 1)}, but ${COSTS} grow faster, at ${upTo(costsPercent, 1)}. ${end} costs rose.`;
}

function bothProfitable({ revenuePercent, profitPercent }) {
  const [revenue, profit] = [Math.round(revenuePercent), Math.round(profitPercent)];
  const steadyGrowth = [revenuePercent, profitPercent].every((p) => p >= 0.5 && p < 90);
  if (steadyGrowth && profit - revenue >= 5) return `Profit grows faster than revenue: ${profit}% against ${revenue}%.`;
  if (steadyGrowth && revenue - profit >= 5) return `Revenue grows faster than profit: ${revenue}% against ${profit}%.`;
  return `Revenue ${growthVerb(revenuePercent)} and profit ${growthVerb(profitPercent)}.`;
}

function compareYears(year, earlier, startedLastYear) {
  const { change } = year;
  const gap = change.yearsApart > 1 ? `, ${numberWord(change.yearsApart)} years earlier` : '';
  const revenueIs = `${comparedWith(change.revenuePercent, change.from)}${gap}`;

  if (earlier.profit < 0 && year.profit >= 0) {
    if (gap) return `The company is back in profit, with revenue ${revenueIs}.`;
    const size = year.marginPercent < 5 ? 'a small profit' : 'a profit';
    if (startedLastYear) return `It moves from a loss to ${size} in its first full year.`;
    return `It moves from a loss to ${size}. Revenue ${growthVerb(change.revenuePercent)}.`;
  }
  if (earlier.profit < 0) {
    const size = year.profit < earlier.profit ? 'larger' : 'smaller';
    return `It makes another loss, ${size} than in FY ${change.from}. Revenue is ${revenueIs}.`;
  }
  if (gap) return `Revenue is ${revenueIs}. ${year.profit < 0 ? 'The company makes a loss.' : 'The company makes a profit.'}`;
  if (year.profit < 0) return intoLoss(change);
  if (change.profitPercent === null) return `Revenue ${growthVerb(change.revenuePercent)}.`;
  return bothProfitable(change);
}

function doubtfulUnit(year, earlier) {
  const [likely, filed] = year.unit === 'lakhs' ? ['crore', 'lakhs'] : ['lakhs', 'crore'];
  const asFiled = ((year.filed.revenue - earlier.revenue) / earlier.revenue) * 100;
  const difference = year.marginPercent - earlier.marginPercent;
  const margin = Math.abs(difference) < 0.5
    ? 'the profit margin barely changes'
    : `the profit margin ${difference > 0 ? 'rises' : 'falls'} to ${year.marginPercent.toFixed(1)}%`;
  const likelyVerb = year.change.revenuePercent > 0 ? 'grows' : 'falls';
  const filedVerb = asFiled > 0 ? `be about ${Math.round(asFiled / 100)} times higher` : `fall by about ${upTo(asFiled)}`;
  return `The amounts may have been ${unitMixUp(year.unit)}. `
    + `In ${likely}, revenue ${likelyVerb} about ${upTo(year.change.revenuePercent)} and ${margin}. `
    + `In ${filed}, as filed, revenue would ${filedVerb}.`;
}

// What the accounts say about this year, or why they can't say it.
function aboutTheAccounts(year, years, startedLastYear) {
  if (!year.hasAccounts) return 'With no accounts in this file, we can’t see how the business did.';
  if (year.unitCheck === 'needs checking') {
    const [other] = year.unitComparedWith;
    const direction = year.filed.revenue < years.find((y) => y.year === other).filed.revenue ? 'below' : 'above';
    return `Revenue is filed as ${filedAmount(year.filedAs.revenue, year.unit)}, far ${direction} FY ${other}. `
      + `It may have been ${unitMixUp(year.unit)}, or the change may be real, so we don’t compare this year.`;
  }
  if (year.revenue === null || year.profit === null) return 'Some figures in these accounts can’t be read, so we don’t compare this year.';
  if (!year.change) {
    if (year.revenue < 0) return 'Revenue is filed as a negative amount, so we don’t compare this year.';
    if (year.revenue === 0) return 'The accounts show no revenue.';
    return year.events.some((e) => e.form === 'Incorporation')
      ? '' // aboutTheStart covers it
      : `The first accounts in this file show a ${year.profit < 0 ? 'loss' : 'profit'}.`;
  }
  const earlier = years.find((y) => y.year === year.change.from);
  if (year.label === LABEL.likely) return doubtfulUnit(year, earlier);
  if (year.change.label === LABEL.likely) {
    // The year before is in doubt, so compare with the last year that isn't.
    const certain = year.changeFromLastCertainYear;
    const result = year.profit < 0 ? 'The company makes a loss.' : '';
    if (!certain) return result || 'The company makes a profit.';
    return `Revenue is ${comparedWith(certain.revenuePercent, certain.from)}. `
      + `We compare with that year because the FY ${year.change.from} figures are uncertain. ${result}`.trim();
  }
  return compareYears(year, earlier, startedLastYear);
}

// ---------- Other things that happened ----------

function aboutTheStart(year) {
  const start = year.events.find((e) => e.form === 'Incorporation');
  if (!start) return '';
  const count = Array.isArray(start.directors) ? start.directors.length : 0;
  const who = count ? ` with ${numberWord(count)} ${count === 1 ? 'director' : 'directors'}` : '';
  const isShort = !start.date.includes('-04-');
  const firstYear = year.label === LABEL.filed && year.unitCheck === 'ok' && year.profit !== null
    ? ` Its ${isShort ? 'short ' : ''}first year ends in a ${year.profit < 0 ? 'loss' : 'profit'}.`
    : '';
  return `The company starts in ${monthYear(start.date)}${who}.${firstYear}`;
}

function aboutDirectors(year) {
  const names = (form) => year.events.filter((e) => e.form === form && e.name).map((e) => e.name);
  const left = names('Director left');
  const joined = names('Director joined');
  const parts = [left.length && `${joinWords(left)} leaving`, joined.length && `${joinWords(joined)} joining`].filter(Boolean);
  return parts.length ? `Filings show ${parts.join(' and ')}.` : '';
}

function aboutMoneyRaised(year) {
  const raised = year.events.filter((e) => e.form === 'Share allotment' && e.raised_inr > 0);
  const total = raised.reduce((sum, e) => sum + e.raised_inr, 0);
  return total ? `The company also raises ${shortMoney(total)} by issuing shares.` : '';
}

function aboutLoans(year) {
  return ['registered', 'repaid'].map((what) => {
    const loans = year.events.filter((e) => e.form === `Loan ${what}` && e.amount_inr > 0);
    if (!loans.length) return '';
    if (loans.length > 1) {
      const total = loans.reduce((sum, e) => sum + e.amount_inr, 0);
      return `${capital(numberWord(loans.length))} loans are ${what}, ${shortMoney(total)} in total.`;
    }
    const [{ amount_inr: amount, lender }] = loans;
    return `A ${shortMoney(amount)} loan${lender ? ` from ${lender}` : ''} is ${what}.`;
  }).filter(Boolean).join(' ');
}

// Makes clear that the accounts changed, not the business.
function aboutRevision(year) {
  const first = year.earlierVersions[0];
  if (!first || [first.revenueRupees, first.profitRupees, year.filed.revenue, year.filed.profit].includes(null)) return '';
  const start = year.markedRevised
    ? 'These figures come from revised accounts that replaced the originals'
    : 'These figures come from the latest of several accounts filed for this year';
  const moved = (now, before) => (now === before ? 'the same' : now > before ? 'higher' : 'lower');
  const revenue = moved(year.filed.revenue, first.revenueRupees);
  const profit = moved(year.filed.profit, first.profitRupees);
  if (revenue === 'the same' && profit === 'the same') return `${start}, with the same revenue and profit.`;
  const difference = revenue === profit ? `revenue and profit both ${revenue}` : `revenue ${revenue} and profit ${profit}`;
  return `${start}, with ${difference}. The accounts changed, not the business.`;
}

function aboutShareholders(year, years) {
  const now = year.annualReturn?.shareholders;
  const before = years.slice(0, years.indexOf(year)).filter((y) => wholeNumber(y.annualReturn?.shareholders)).at(-1);
  if (!wholeNumber(now) || !before || before.annualReturn.shareholders === now) return '';
  const then = before.annualReturn.shareholders;
  return `The annual return lists ${numberWord(now)} ${now === 1 ? 'shareholder' : 'shareholders'}, `
    + `${now > then ? 'up' : 'down'} from ${numberWord(then)} in FY ${before.year}.`;
}

function aboutBestMargin(year, years) {
  if (year.unitCheck === 'needs checking') return ''; // we say this year isn't compared
  const margins = years.map((y) => y.marginPercent).filter((m) => m !== null);
  const isBest = year.marginPercent > 0 && margins.length > 2 && year.marginPercent === Math.max(...margins);
  return isBest ? `The profit margin, ${year.marginPercent.toFixed(1)}%, is the highest on record.` : '';
}

// ---------- Chapters ----------

const START_YEARS = 3; // "Starting up" covers at most the first three years

function chapterOf(year, index, years) {
  const startedInFile = years[0].events.some((e) => e.form === 'Incorporation');
  const troubled = (y) => !y.hasAccounts || y.revenue === null || y.profit < 0 || y.unitCheck === 'needs checking';
  const calmSinceStart = years.slice(1, index + 1).every((y) => !troubled(y));
  if (startedInFile && index < START_YEARS && calmSinceStart) return 'start';
  if (!year.hasAccounts) return aboutDirectors(year) ? 'change and gap' : 'gap';
  if (year.unitCheck === 'needs checking' || year.revenue === null || year.profit === null) return 'unclear';
  if (year.profit < 0) return 'loss';
  if (!year.change) return 'first';
  const change = year.label === LABEL.filed && year.changeFromLastCertainYear ? year.changeFromLastCertainYear : year.change;
  return change.revenuePercent >= 0 ? 'growth' : 'fall';
}

const CHAPTER_NAMES = {
  start: ['Starting up', 'Starting up'],
  'change and gap': ['A change and a gap', 'Changes and gaps'],
  gap: ['A gap in the records', 'Gaps in the records'],
  unclear: ['Figures in question', 'Figures in question'],
  loss: ['A difficult year', 'Difficult years'],
  first: ['First accounts', 'First accounts'],
  growth: ['Growth', 'Growth'],
  fall: ['A slower year', 'Slower years'],
};

const tidy = (text) => text.replace(/FY (\d{4}-\d{2})/g, (_, year) => fy(year));

// Returns [{ name, years: [{ year, text, label }] }]
export function writeStory(years) {
  const chapters = [];
  years.forEach((year, i) => {
    const startedLastYear = i > 0 && Boolean(aboutTheStart(years[i - 1]));
    const accounts = aboutTheAccounts(year, years, startedLastYear);
    const people = aboutDirectors(year);
    const sentences = [
      aboutTheStart(year),
      // With no accounts, the people come first: they are what we do know.
      ...(year.hasAccounts ? [accounts, people] : [people, accounts]),
      aboutMoneyRaised(year), aboutLoans(year), aboutRevision(year), aboutShareholders(year, years), aboutBestMargin(year, years),
    ];
    const isUnknown = !year.hasAccounts || year.revenue === null || year.profit === null || year.unitCheck === 'needs checking';
    const entry = {
      year: year.year,
      text: tidy(sentences.filter(Boolean).join(' ')),
      // Comparisons are Calculated, as the line above the story says. Only exceptions carry a label.
      label: year.label === LABEL.likely ? LABEL.likely : isUnknown ? LABEL.notKnown : null,
    };
    const type = chapterOf(year, i, years);
    if (chapters.at(-1)?.type === type) chapters.at(-1).years.push(entry);
    else chapters.push({ type, years: [entry] });
  });
  return chapters.map(({ type, years: entries }) => ({ name: CHAPTER_NAMES[type][entries.length > 1 ? 1 : 0], years: entries }));
}

// ---------- Notes about the records ----------

const loanAmount = (problem, filings) => shortMoney(filings.find((f) => f.id === problem.filings[0]).amount_inr);

// The problems that could change how someone reads the company.
export function writeNotes({ problems, years, filings }) {
  const notes = problems.filter((p) => p.level === 1).map((p) => {
    if (p.type === 'loan-dates-conflict') {
      return {
        findingId: findingId(p), type: p.type, label: LABEL.notKnown,
        title: `The status of a ${loanAmount(p, filings)} loan can’t be confirmed`,
        text: 'The filing dates conflict, so we can’t say if money is still owed.',
      };
    }
    const year = years.find((y) => y.year === p.year);
    const filed = filedAmount(year.filedAs.revenue, year.unit);
    if (p.type === 'unit-likely-wrong') {
      return {
        findingId: findingId(p), type: p.type, label: LABEL.likely,
        title: tidy(`FY ${p.year} may have been ${unitMixUp(year.unit)}`),
        text: `The filing says ${filed} in revenue. ${money(year.revenue)} fits the years before and after it much better.`,
      };
    }
    return {
      findingId: findingId(p), type: p.type, label: LABEL.notKnown,
      title: tidy(`FY ${p.year}: unit needs checking`),
      text: tidy(`The filing says ${filed} in revenue, very different from FY ${year.unitComparedWith[0]}. It may have been ${unitMixUp(year.unit)}, or the change may be real.`),
    };
  });
  // The unit note comes first, because it explains the dashed bar just above.
  return notes.sort((a, b) => b.type.startsWith('unit') - a.type.startsWith('unit'));
}

export function writeLoanLines({ problems, filings }) {
  return problems
    .filter((p) => p.type === 'loan-dates-conflict')
    .map((p) => ({
      findingId: findingId(p),
      text: `A ${loanAmount(p, filings)} loan is not placed in any year here because its filing dates conflict.`,
    }));
}
