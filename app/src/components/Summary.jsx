// The top of the page: who the company is, the headline and the key figures.

import { certainYears, writeHeadline, writeSummary } from '../data/writeText.js';
import { money, monthYear } from '../format.js';
import Label from './Label.jsx';

export function Header({ result, note }) {
  const dates = result.filings.filter((f) => f.date).map((f) => f.date);
  const period = dates.length > 0 && `Filings from ${monthYear(dates[0])} to ${monthYear(dates.at(-1))}.`;
  return (
    <header className="header">
      <p className="company">{result.company ?? 'Company name not given'}</p>
      <p className="small">
        {period && <span className="laptop-only">{period} </span>}
        {note}
      </p>
    </header>
  );
}

function Fact({ name, year, children }) {
  return (
    <div className="fact">
      <dt className="small">
        {name}
        {year && <>, <span className="laptop-only">FY </span>{year}</>}
      </dt>
      {children}
    </div>
  );
}

export function Summary({ result }) {
  const summary = writeSummary(result);
  const latest = certainYears(result.years).at(-1);
  const { names, asOf } = result.directors;

  return (
    <>
      <section className="intro">
        <h1>{writeHeadline(result)}</h1>
        {summary.text && <p className="lead">{summary.text}</p>}
        {summary.hasGrowth && <Label type="Calculated">Growth is calculated from filed figures</Label>}
      </section>

      <dl className="facts" aria-label="Key figures">
        {latest && (
          <>
            <Fact name="Revenue" year={latest.year}>
              <dd className="big">{money(latest.revenue)}</dd>
              <dd><Label type="Filed" /></dd>
            </Fact>
            <Fact name={latest.profit < 0 ? 'Loss' : 'Profit'} year={latest.year}>
              <dd className="big">{money(Math.abs(latest.profit))}</dd>
              <dd><Label type="Filed" /></dd>
            </Fact>
            <Fact name="Profit margin" year={latest.year}>
              <dd className="big">{latest.marginPercent.toFixed(1).replace('-', '−')}%</dd>
              <dd><Label type="Calculated" /></dd>
            </Fact>
          </>
        )}
        {names.length > 0 && (
          <Fact name="Directors">
            <dd className="names">{names.map((name) => <div key={name}>{name}</div>)}</dd>
            {asOf && <dd className="small">Based on filings up to {monthYear(asOf)}</dd>}
          </Fact>
        )}
      </dl>
    </>
  );
}
