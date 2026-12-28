// Turns numbers and dates into the text shown on the page.

const CRORE = 10_000_000;
const LAKH = 100_000;
const NBSP = '\u00a0'; // keeps "₹11.25 crore" on one line

const withCommas = (n, decimals) =>
  n.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

// 112460000 -> "₹11.25 crore". Very small amounts use lakhs, so they don't show as 0.00.
export function money(rupees) {
  const size = Math.abs(rupees);
  const sign = rupees < 0 ? '−' : '';
  if (size > 0 && size < CRORE / 100) return `${sign}₹${withCommas(size / LAKH, 2)}${NBSP}lakh`;
  return `${sign}₹${withCommas(size / CRORE, 2)}${NBSP}crore`;
}

// For round amounts inside a sentence: 12000000 -> "₹1.2 crore", 4500000 -> "₹45 lakh"
export function shortMoney(rupees) {
  const [size, unit] = rupees < CRORE ? [rupees / LAKH, 'lakh'] : [rupees / CRORE, 'crore'];
  return `₹${size.toLocaleString('en-IN', { maximumFractionDigits: 2 })}${NBSP}${unit}`;
}

// Any value from the file as plain text, even if it isn't text or a number.
export function asText(value) {
  if (value === undefined || value === null || value === '') return 'not given';
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

// The amount exactly as it was filed: (8.91, "lakhs") -> "₹8.91 lakh"
export function filedAmount(value, unit) {
  const names = { rupees: '', lakhs: `${NBSP}lakh`, crores: `${NBSP}crore` };
  // Something we can't read is repeated as it is, without a ₹ sign.
  if (typeof value !== 'number' || !Object.hasOwn(names, unit)) return `${asText(value)} (unit: ${asText(unit)})`;
  const number = Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 4 });
  return `${value < 0 ? '−' : ''}₹${number}${names[unit]}`;
}

const NUMBERS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
export const numberWord = (n) => NUMBERS[n] ?? n.toLocaleString('en-IN');
export const capital = (text) => text[0].toUpperCase() + text.slice(1);

// Plain number for the chart, where the unit is written once above it.
export function inCrore(rupees) {
  const sign = rupees < 0 ? '−' : '';
  const size = Math.abs(rupees) / CRORE;
  return size > 0 && size < 0.005 ? `${sign}<0.01` : `${sign}${withCommas(size, 2)}`;
}

export const fy = (year) => `FY${NBSP}${year.replace('-', '\u2011')}`;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// "2020-12-02" -> "December 2020"
export function monthYear(isoDate) {
  const [year, month] = isoDate.split('-');
  return `${MONTHS[month - 1]} ${year}`;
}

// "2020-01-20" -> "20 January 2020"
export const fullDate = (isoDate) => `${Number(isoDate.slice(8))}${NBSP}${monthYear(isoDate)}`;

// ["a", "b", "c"] -> "a, b and c"
export function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
