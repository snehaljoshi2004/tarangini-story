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
  if (size > 0 && size < CRORE / 100) return `${sign}₹${withCommas(size / LAKH, 2)}${NBSP}lakhs`;
  return `${sign}₹${withCommas(size / CRORE, 2)}${NBSP}crore`;
}

// 12000000 -> "₹1.2 crore", for round amounts inside a sentence.
export const shortMoney = (rupees) => money(rupees).replace(/\.(\d*?)0+(?=\u00a0)/, (_, kept) => (kept ? `.${kept}` : ''));

// The amount exactly as it was filed: (8.91, "lakhs") -> "₹8.91 lakhs"
export function filedAmount(value, unit) {
  const number = `₹${value.toLocaleString('en-IN', { maximumFractionDigits: 4 })}`;
  return unit === 'rupees' ? number : `${number}${NBSP}${unit === 'crores' ? 'crore' : unit}`;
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

// ["a", "b", "c"] -> "a, b and c"
export function joinWords(words) {
  return words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}
