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

// A normal space, so a very large amount can wrap before "crore".
const bigMoney = (rupees) => money(rupees).replace('\u00a0', ' ');

function Fact({ name, year, className = '', children }) {
  return (
    <div className={`fact ${className}`}>
      <dt className="small">
        {name}
        {year && <>, <span className="nowrap"><span className="laptop-only">FY </span>{year}</span></>}
      </dt>
      {children}
    </div>
  );
}

// On a laptop this is the fourth key figure. On a phone it is shown lower down, after the financial story.
function Directors({ directors: { names, asOf } }) {
  if (!names.length) return null;
  return (
    <Fact name="Directors" className="directors">
      <dd className="names">{names.map((name) => <div key={name}>{name}</div>)}</dd>
      {asOf && <dd className="small">Based on filings up to {monthYear(asOf)}</dd>}
    </Fact>
  );
}

export function DirectorsOnPhone({ directors }) {
  return <dl className="directors-phone"><Directors directors={directors} /></dl>;
}

export function Summary({ result }) {
  const summary = writeSummary(result);
  const latest = certainYears(result.years).at(-1);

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
              <dd className="big">{bigMoney(latest.revenue)}</dd>
              <dd><Label type="Filed" /></dd>
            </Fact>
            <Fact name={latest.profit < 0 ? 'Loss' : 'Profit'} year={latest.year}>
              <dd className="big">{bigMoney(Math.abs(latest.profit))}</dd>
              <dd><Label type="Filed" /></dd>
            </Fact>
            <Fact name="Profit margin" year={latest.year} className="margin">
              <dd className="big">{latest.marginPercent.toFixed(1).replace('-', '−')}%</dd>
              <dd><Label type="Calculated" /></dd>
            </Fact>
          </>
        )}
        <Directors directors={result.directors} />
      </dl>
    </>
  );
}
