// Revenue and profit by year. Upright columns on a laptop, sideways bars on a phone.
// Both use the same HTML; styles.css decides the direction.

import { useState } from 'react';
import { buildChart } from '../data/chartData.js';

const YEARS_AT_FIRST = 10;
const MOST_COLUMNS = 12; // more than this is too tight for columns, so a laptop uses rows too

function Bar({ bar }) {
  return (
    <li className={`bar-item ${bar.state} ${bar.isLoss ? 'loss' : ''}`} style={{ '--size': bar.size ?? 0 }}>
      <span className="bar-year">{bar.year}</span>
      <span className="bar-track">
        {bar.missing ? (
          <span className="bar-missing">
            {bar.missing}
            {bar.missing === 'No accounts' && <span className="column-only"> in this file</span>}
          </span>
        ) : (
          <>
            <span className="bar" />
            <span className="bar-value">
              {bar.text}
              {bar.mark && <span className="bar-mark"> {bar.mark}</span>}
            </span>
          </>
        )}
      </span>
      <span className="bar-notes">{bar.notes.map((note) => <span key={note}>{note}</span>)}</span>
    </li>
  );
}

function Panel({ title, years, field }) {
  const { bars, below, leftRoom, rightRoom } = buildChart(years, field);
  return (
    <div className={`panel panel-${field}`}>
      <h3>{title}</h3>
      <ol
        className={below > 0 ? 'bars has-losses' : 'bars'}
        style={{ '--below': below, '--left-room': leftRoom, '--right-room': rightRoom }}
      >
        {bars.map((bar) => <Bar key={bar.year} bar={bar} />)}
      </ol>
    </div>
  );
}

export default function Chart({ years }) {
  const [showAll, setShowAll] = useState(false);
  const shown = showAll ? years : years.slice(-YEARS_AT_FIRST);
  const hasAccounts = years.some((y) => y.hasAccounts);

  return (
    <section className={`chart ${shown.length <= MOST_COLUMNS ? 'columns' : ''}`} aria-labelledby="chart-title">
      <h2 id="chart-title">Revenue and profit</h2>
      {hasAccounts ? (
        <>
          <p className="small">In ₹ crore, by financial year. Figures are as filed unless marked.</p>
          <Panel title="Revenue" years={shown} field="revenue" />
          <Panel title="Profit or loss" years={shown} field="profit" />
          {years.length > YEARS_AT_FIRST && (
            <button type="button" onClick={() => setShowAll(!showAll)}>
              {showAll ? `Show the latest ${YEARS_AT_FIRST} years` : `Show all ${years.length} years`}
            </button>
          )}
        </>
      ) : (
        <p className="small">No accounts in this file, so there is nothing to chart.</p>
      )}
    </section>
  );
}
