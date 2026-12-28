# Tarangini Packaging: a company's story

Turns one made-up company's filings into a story a business owner can understand in a minute.

**Status:** the data part, the top of the page, the chart, the notes, the yearly story and the findings are ready. The full filing list and detailed figures come next.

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

`processFilings.js` runs steps 1 to 3 in order. The page then uses steps 4 to 7 for its text and chart. The original records are never changed.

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
