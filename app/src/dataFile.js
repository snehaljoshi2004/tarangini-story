// Decides which JSON file to load. The page normally loads the real file.
// ?data=empty and the other names below load a test file. Any other name is refused,
// so nobody can use a link to make this page show their own data.

export const TEST_FILES = {
  empty: { file: 'empty.json', shows: 'a file with no filings' },
  wrong: { file: 'wrong-values.json', shows: 'wrong and missing values' },
  broken: { file: 'broken.json', shows: 'a file that is not valid JSON' },
  long: { file: 'long-name.json', shows: 'very long names' },
  many: { file: 'many-filings.json', shows: 'many years and filings' },
};

// `search` is the part of the address from "?" on. Returns { path, test }, or { unknown: true }.
export function chooseDataFile(search) {
  const name = new URLSearchParams(search).get('data');
  if (name === null) return { path: 'data/filings.json', test: null };
  if (!Object.hasOwn(TEST_FILES, name)) return { unknown: true, test: null };
  const { file, shows } = TEST_FILES[name];
  return { path: `data/tests/${file}`, test: shows };
}
