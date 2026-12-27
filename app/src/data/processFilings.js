// Runs the three steps in order. The page will call only this function.

import { buildYears, currentDirectors } from './buildYears.js';
import { cleanFilings } from './cleanFilings.js';
import { findProblems } from './findProblems.js';

export function processFilings(raw) {
  const cleaned = cleanFilings(raw);
  const years = buildYears(cleaned.filings);
  const problems = findProblems({ ...cleaned, years, raw });

  // A loan with conflicting dates must not appear in any year.
  const disputed = problems.filter((p) => p.type === 'loan-dates-conflict').flatMap((p) => p.filings);
  years.forEach((y) => { y.events = y.events.filter((e) => !disputed.includes(e.id)); });

  return { ...cleaned, years, problems, directors: currentDirectors(cleaned.filings) };
}
