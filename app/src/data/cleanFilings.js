// STEP 1: CHECK AND CLEAN
// Makes the records comparable. Every cleaned record keeps its original in `original`.

export const RUPEES_IN = { rupees: 1, lakhs: 100_000, crores: 10_000_000 };

// Reads 2019-10-29 and 29/10/2019. Returns "2019-10-29", or null if it isn't a real date.
export function readDate(text) {
  if (typeof text !== 'string') return null;
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const indian = text.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!iso && !indian) return null;
  const [year, month, day] = iso ? iso.slice(1) : indian.slice(1).reverse();
  const date = new Date(Date.UTC(+year, +month - 1, +day));
  const isReal = date.getUTCMonth() === +month - 1 && date.getUTCDate() === +day;
  return isReal ? `${year}-${month}-${day}` : null;
}

// "2019-20" -> 2019. Returns null if the text isn't a valid financial year.
export function startOfYear(text) {
  const match = typeof text === 'string' && text.match(/^((?:19|20)\d{2})-(\d{2})$/);
  if (!match) return null;
  const start = +match[1];
  return (start + 1) % 100 === +match[2] ? start : null;
}

export const yearName = (start) => `${start}-${String((start + 1) % 100).padStart(2, '0')}`;

// Financial years run from April to March, so January 2020 falls in 2019-20.
export function yearOfDate(isoDate) {
  const [year, month] = isoDate.split('-').map(Number);
  return yearName(month >= 4 ? year : year - 1);
}

// Converts to whole rupees, so all years can be compared. Returns null if it can't.
function toRupees(value, unit) {
  const isUsable = typeof value === 'number' && Number.isFinite(value) && Object.hasOwn(RUPEES_IN, unit);
  return isUsable ? Math.round(value * RUPEES_IN[unit]) : null;
}

// Text and number fields that hold something else (a list, an object) are treated as not given.
// The page shows the original value in the filing list, so nothing is hidden.
const TEXT_FIELDS = ['id', 'form', 'name', 'lender', 'note'];
const NUMBER_FIELDS = ['capital_inr', 'raised_inr', 'amount_inr', 'shares', 'shareholders'];

const readText = (value) => (['string', 'number'].includes(typeof value) && String(value).trim() ? String(value).trim() : undefined);
const readNumber = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : undefined);

function cleanRecord(original) {
  const record = { ...original, original, date: readDate(original.filed) };
  for (const field of TEXT_FIELDS) record[field] = readText(original[field]);
  for (const field of NUMBER_FIELDS) record[field] = readNumber(original[field]);
  if (Array.isArray(original.directors)) record.directors = original.directors.map(readText).filter(Boolean);
  if (original.form === 'Accounts') {
    record.revenueRupees = toRupees(original.revenue, original.unit);
    record.profitRupees = toRupees(original.profit, original.unit);
  }
  return record;
}

// Two records are the same filing only if EVERYTHING matches once the dates are read the same way.
function contentOf(record) {
  const { filed, ...rest } = record.original;
  const sorted = Object.entries(rest).sort(([a], [b]) => a.localeCompare(b));
  return JSON.stringify([record.date ?? filed, sorted]);
}

export function cleanFilings(raw) {
  if (!raw || !Array.isArray(raw.filings)) throw new Error('This file has no list of filings.');

  const filings = [];
  const unreadable = [];
  for (const original of raw.filings) {
    if (!original || typeof original !== 'object' || Array.isArray(original)) {
      unreadable.push(original);
      continue;
    }
    const record = cleanRecord(original);
    const same = record.id && filings.find((f) => f.id === record.id && contentOf(f) === contentOf(record));
    if (same) same.copies.push(original);
    else filings.push({ ...record, copies: [original] });
  }

  // Oldest first. Records with an unclear date go last instead of being dropped.
  filings.sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999'));

  const company = typeof raw.company === 'string' && raw.company.trim() ? raw.company.trim() : null;
  return { company, filings, unreadable, recordsInFile: raw.filings.length };
}
