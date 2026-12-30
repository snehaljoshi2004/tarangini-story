# Tarangini Packaging: a company's story

Turns one made-up company's filings into a story a business owner can understand in a minute.

**Live page:** https://snehaljoshi2004.github.io/tarangini-story/

It opens without signing in and works on a phone and a laptop.

## Run it on your PC

You need Node.js 22.12 or newer in the 22 series. Check with `node -v`.

```
cd app
npm install
npm run dev
```

- `npm run dev` starts the page. Open the address it prints, usually http://localhost:5173. Press Ctrl+C to stop.
- `npm run data` prints the figures, yearly changes and problems found.
- `npm test` runs the automated tests.

## Test files

The real data doesn't cover every problem a file can have, so I added five test files. Each one opens from its own link:

| Test | What it shows |
|---|---|
| [Empty filings](https://snehaljoshi2004.github.io/tarangini-story/?data=empty) | The company has no filings. The page says so instead of showing an empty chart or zeros. |
| [Wrong or missing values](https://snehaljoshi2004.github.io/tarangini-story/?data=wrong) | Bad dates, unknown units, text instead of numbers and missing fields. The page keeps working, and lists what it couldn't use. |
| [Broken file](https://snehaljoshi2004.github.io/tarangini-story/?data=broken) | The file is not valid JSON. The page shows a clear message and a "Try again" button. |
| [Very long names](https://snehaljoshi2004.github.io/tarangini-story/?data=long) | A very long company name, director and lender. The text wraps and nothing is cut off. |
| [Many years and filings](https://snehaljoshi2004.github.io/tarangini-story/?data=many) | 40 years and more than 200 filings. The page shows the latest years first, with buttons to see the rest. |

The files are in `app/public/data/tests`. Only these names work, and each page says it shows test data. On your PC, use the same ending, for example http://localhost:5173/?data=empty.

## How the data is processed

| Step | File in `app/src/data` | What it does |
|---|---|---|
| 1 | `cleanFilings.js` | Reads both date formats, converts units to rupees, counts repeated filings once, sorts by date |
| 2 | `buildYears.js` | Picks the accounts for each year, checks the unit, works out the changes |
| 3 | `findProblems.js` | Runs one rule for each type of problem |
| 4 | `writeText.js` | Fills in the headline and summary from the results |
| 5 | `chartData.js` | Works out the length and marks of each chart bar |
| 6 | `writeStory.js` | Writes the yearly story and the notes, one rule per sentence |
| 7 | `writeFindings.js` | Writes what was found and how it was handled |
| 8 | `writeDetails.js` | Writes the filing list, the detailed figures and the assumptions |

`processFilings.js` runs steps 1 to 3 in order. The page then uses steps 4 to 8 for its text and chart. The original records are never changed.

## Labels

- **Filed:** stated in a filing.
- **Calculated:** our arithmetic on filed figures.
- **Likely:** our reading, not confirmed. Anything worked out from a Likely value is also Likely.
- **Not known:** the file can't answer it.

## Assumptions

- FY 2023-24 is read as crore, not lakhs. This is likely, not confirmed.
- A unit is questioned only if revenue is at least 10 times away from its neighbours, and swapping lakhs and crores brings it within 3 times of them. We chose these limits.
- The first and last years have only one neighbour, so they are marked "needs checking" and no other value is suggested.
- The latest accounts for a year replace earlier ones.
- Events without a financial year are placed by filing date.
- "Costs" means revenue minus profit. The file has no cost figure.

## Known limits

- Two wrong units in a row could be missed.
- The unit check covers mix-ups between lakhs and crores only.
- The story covers the years between the first and last financial year in the file. Events outside those years are not told in the story.

## How I used AI

I built this project with Claude, in one long chat. Claude wrote the code, the tests and most of the wording, including this README. My part was deciding what to build, checking the results and asking for changes.

- **Data first:** I asked Claude to study the filings before any design or code. I had already noticed the duplicate filing, the loan dates and the change of unit, and asked it to check those and look for more.
- **Decisions I made:** I wanted a clear difference between what is filed, calculated, likely and not known. Claude suggested keeping the loan status unclear and showing the FY 2023-24 amount as likely, and I agreed because the file can't confirm either one.
- **Things I questioned:** I asked what would happen if the latest year had the wrong unit, because the first version of that rule would have missed it. I also pointed out a headline that made FY 2019-20 sound like the only loss, and a story that mostly repeated the chart.
- **Design:** I reviewed the layouts before coding started, then asked for changes to the colours, the headline, the order of the sections and the phone version.
- **Testing:** I ran the tests on my PC as the project grew, checked the page on my own phone, and changed the loan date to see whether the results changed correctly.

The page itself doesn't use AI. Its text comes from fixed rules, so the same file always gives the same result.

The full AI conversations are in the [`ai-chats`](ai-chats) folder.
