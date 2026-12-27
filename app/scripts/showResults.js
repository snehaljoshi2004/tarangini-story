// Prints the processed data, so it can be checked before there is a page.
// Run with: npm run data

import { readFileSync } from 'node:fs';
import { processFilings } from '../src/data/processFilings.js';

const file = new URL('../public/data/filings.json', import.meta.url);
const result = processFilings(JSON.parse(readFileSync(file, 'utf8')));

const crore = (rupees) => (rupees === null ? '-' : (rupees / 10_000_000).toFixed(4));
const percent = (n) => (n === null || n === undefined ? '-' : `${n > 0 ? '+' : ''}${n.toFixed(1)}%`);

function printTable(title, headings, rows) {
  const widths = headings.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
  const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ').trimEnd();
  console.log(`\n${title}\n`);
  console.log(line(headings));
  console.log(widths.map((w) => '-'.repeat(w)).join('  '));
  rows.forEach((r) => console.log(line(r)));
}

console.log(result.company ?? 'Company name not given');
console.log(`${result.recordsInFile} records in the file, ${result.filings.length} filings after removing repeats.`);
console.log(`Directors: ${result.directors.names.join(', ')} (last director filing: ${result.directors.asOf})`);

printTable('1. FIGURES FOR EACH YEAR', ['Year', 'Filed revenue / profit', 'Revenue (crore)', 'Profit (crore)', 'Label', 'Margin', 'Filing'],
  result.years.map((y) => [
    y.year,
    y.filedAs ? `${y.filedAs.revenue} / ${y.filedAs.profit} ${y.filedAs.unit}` : 'No accounts in this file',
    crore(y.revenue), crore(y.profit), y.label, percent(y.marginPercent).replace('+', ''), y.source ?? '-',
  ]));

const changeRow = (year, c) => [
  year, c.from + (c.yearsApart > 1 ? ` (${c.yearsApart} years)` : ''), percent(c.revenuePercent),
  `${c.profitRupees > 0 ? '+' : ''}${crore(c.profitRupees)} crore`, percent(c.profitPercent), percent(c.costsPercent), c.label,
];
printTable('2. CHANGES (costs = revenue minus profit)', ['Year', 'Compared with', 'Revenue', 'Profit change', 'Profit %', 'Costs', 'Label'],
  result.years.flatMap((y) => {
    if (!y.change) return [[y.year, '-', '-', '-', '-', '-', y.hasAccounts ? 'Nothing earlier to compare' : y.label]];
    return [y.change, y.changeFromLastCertainYear].filter(Boolean).map((c) => changeRow(y.year, c));
  }));

printTable('3. EVENTS AND SHAREHOLDERS (events are placed by filing date)', ['Year', 'Events', 'Shareholders'],
  result.years.map((y) => [
    y.year,
    y.events.map((e) => `${e.form}${e.name ? `: ${e.name}` : ''} (${e.id})`).join(', ') || '-',
    y.annualReturn ? `${y.annualReturn.shareholders} (${y.annualReturn.id})` : 'No annual return in this file',
  ]));

console.log('\n4. PROBLEMS FOUND AND HOW THEY ARE HANDLED');
result.problems.forEach((p, i) => {
  console.log(`\n${i + 1}. [Level ${p.level}] [${p.label}] ${p.type}${p.filings.length ? ` (${p.filings.join(', ')})` : ''}`);
  console.log(`   Found:   ${p.found}`);
  console.log(`   Handled: ${p.handled}`);
});
