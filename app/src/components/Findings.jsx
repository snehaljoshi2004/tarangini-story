// What we found in the data, and how we handled it. Three levels, from most to least important.

import { useState } from 'react';
import { writeFindings } from '../data/writeFindings.js';
import { Fold, useIsPhone } from './Fold.jsx';
import Label from './Label.jsx';

const GAPS_AT_FIRST = 6;

function FoundAndHandled({ finding }) {
  return (
    <>
      <p><strong>What we found:</strong> {finding.found}</p>
      <p><strong>How we handled it:</strong> {finding.handled}</p>
    </>
  );
}

function RecordBox({ record }) {
  return (
    <div className={`record ${record.label === 'Likely' ? 'record-likely' : ''}`}>
      <strong>{record.name}</strong>
      {record.lines.map((line) => <div key={line}>{line}</div>)}
      <Label type={record.label}>{record.source ? `${record.label}, ${record.source}` : record.label}</Label>
    </div>
  );
}

export default function Findings({ result }) {
  const [showAll, setShowAll] = useState(false);
  const isPhone = useIsPhone();
  const { main, gaps, data } = writeFindings(result);
  const shownGaps = showAll ? gaps : gaps.slice(0, GAPS_AT_FIRST);

  return (
    <section className="findings" id="findings" aria-labelledby="findings-title">
      <h2 id="findings-title">What we found in the data, and how we handled it</h2>

      {!result.problems.length && <p className="nothing-found">Our checks found no problems in this file.</p>}

      {main.length > 0 && (
        <>
          <h3>Could change how you read this company</h3>
          <div className="main-findings">
            {main.map((finding) => (
              // tabIndex lets a link from the notes move keyboard focus here
              <article id={finding.id} key={finding.id} tabIndex={-1}>
                <h4>{finding.title}</h4>
                <Label type={finding.label}>{finding.label === 'Likely' ? 'Likely, not confirmed' : finding.label}</Label>
                <div className="records">
                  {finding.records.map((record) => <RecordBox key={`${record.name}${record.source}`} record={record} />)}
                </div>
                <FoundAndHandled finding={finding} />
              </article>
            ))}
          </div>
        </>
      )}

      {gaps.length > 0 && (
        <>
          <h3>Gaps and changes in the records</h3>
          <div className="gaps">
            {shownGaps.map((finding, i) => (isPhone ? (
              <Fold id={finding.id} key={`${finding.id}-${i}`} title={<h4>{finding.title}</h4>}>
                <FoundAndHandled finding={finding} />
              </Fold>
            ) : (
              <article id={finding.id} key={`${finding.id}-${i}`}>
                <h4>{finding.title}</h4>
                <FoundAndHandled finding={finding} />
              </article>
            )))}
          </div>
          {gaps.length > GAPS_AT_FIRST && (
            <button type="button" onClick={() => setShowAll(!showAll)}>
              {showAll ? 'Show fewer' : `Show all ${gaps.length}`}
            </button>
          )}
        </>
      )}

      {data.length > 0 && (
        <>
          <h3>How we handled the data</h3>
          {isPhone ? (
            <div className="gaps">
              {data.map((finding) => (
                <Fold key={finding.found} title={<h4>{finding.title}</h4>}><FoundAndHandled finding={finding} /></Fold>
              ))}
            </div>
          ) : (
            <ul className="data-handling">
              {data.map(({ found, handled }) => <li key={found}>{found} {handled}</li>)}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
