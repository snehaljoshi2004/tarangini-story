// STEP 4: WRITE THE TEXT
// Fills in sentences from the results. Nothing here is typed for one company,
// so a different file gives a different headline.

import { fy, joinWords, money } from '../format.js';
import { LABEL } from './buildYears.js';

const LONGEST_NAME = 40;

// Only years we can rely on: filed figures with no doubt about the unit.
export function certainYears(years) {
  return years.filter((y) => y.label === LABEL.filed && y.unitCheck === 'ok' && y.revenue > 0 && y.profit !== null);
}

// "Tarangini Packaging Private Limited" -> "Tarangini Packaging"
function shortName(company) {
  const name = company?.replace(/\s+(private limited|pvt\.? ltd\.?|limited|ltd\.?)$/i, '');
  return name && name.length <= LONGEST_NAME ? name : 'This company';
}

// The browser tab. The full name is used, because the tab has nothing else to identify the company.
export const writePageTitle = (company) => (company ? `${company}: story from its filings` : 'Company filings');

export function writeHeadline({ company, years }) {
  const name = shortName(company);
  const certain = certainYears(years);
  if (!certain.length) return `${name}: what the filings show`;

  const latest = certain.at(-1);
  // Losses are not mentioned here, because the summary below the headline names those years.
  const grew = certain.length > 1 && latest.revenue > certain[0].revenue;
  // If the newest year can't be used, name the year we did use.
  const inYear = latest === years.at(-1) ? '' : ` in ${fy(latest.year)}`;
  return grew
    ? `${name} grew to ${money(latest.revenue)} in revenue${inYear}`
    : `${name} had ${money(latest.revenue)} in revenue in ${fy(latest.year)}`;
}

function growth(now, before) {
  const times = now / before;
  if (times >= 1.5) return `grew about ${times.toFixed(1)} times`;
  const percent = Math.round(Math.abs(times - 1) * 100);
  if (!percent) return 'stayed about the same';
  return `${times > 1 ? 'grew' : 'fell'} about ${percent}%`;
}

// Returns the line under the headline, and whether it contains a calculation.
export function writeSummary({ years }) {
  const sentences = [];
  const losses = years.filter((y) => y.profit < 0).map((y) => fy(y.year));
  if (losses.length > 3) sentences.push(`It filed losses for ${losses.length} years.`);
  else if (losses.length) sentences.push(`It filed ${losses.length === 1 ? 'a loss' : 'losses'} for ${joinWords(losses)}.`);

  // Compare the latest year with the first profitable year after the last loss.
  const certain = certainYears(years);
  const sinceLastLoss = certain.slice(certain.findLastIndex((y) => y.profit <= 0) + 1);
  const hasGrowth = sinceLastLoss.length > 1;
  if (hasGrowth) {
    const [first, last] = [sinceLastLoss[0], sinceLastLoss.at(-1)];
    const revenue = growth(last.revenue, first.revenue);
    const profit = growth(last.profit, first.profit);
    // "revenue grew about 2.7 times and profit about 3.4 times", without repeating "grew".
    const verb = revenue.split(' ')[0];
    const profitText = profit.startsWith(`${verb} about`) ? profit.replace(`${verb} `, '') : profit;
    sentences.push(`From ${fy(first.year)} to ${fy(last.year)}, revenue ${revenue} and profit ${profitText}.`);
  }
  return { text: sentences.join(' '), hasGrowth };
}
