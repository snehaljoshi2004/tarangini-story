// The two sections that stay closed until someone opens them:
// all filings by date, and the detailed figures with our assumptions.

import { Fragment, useState } from 'react';
import { writeAssumptions, writeChanges, writeFigures, writeOpenQuestions, writeTimeline } from '../data/writeDetails.js';
import { Fold, useIsPhone } from './Fold.jsx';
import Label from './Label.jsx';

const FILINGS_AT_FIRST = 50;

const Lines = ({ lines }) => lines.map((line, i) => <div key={i}>{line}</div>);

// A table on a laptop, one card per row on a phone (styles.css does this).
// The roles keep it a table for screen readers even when it looks like cards.
function Table({ caption, columns, rows }) {
  return (
    <table className="table" role="table" aria-label={caption}>
      <thead role="rowgroup">
        <tr role="row">{columns.map((c) => <th key={c.title} role="columnheader" scope="col" style={{ width: c.width }}>{c.title}</th>)}</tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map((row, i) => (
          <tr key={i} role="row">
            {columns.map((c, n) => (
              <td key={c.title} role={n ? 'cell' : 'rowheader'} className={c.className} data-title={c.phoneTitle}>
                <div>{c.show(row)}</div>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const TIMELINE = [
  { title: 'Filed on', width: '16%', className: 'card-date', show: (f) => <Lines lines={[f.date, f.dateAsFiled].filter(Boolean)} /> },
  { title: 'Filing', width: '16%', className: 'card-title', show: (f) => f.form },
  {
    title: 'Details',
    width: '42%',
    show: (f) => (
      <>
        <Lines lines={f.details} />
        {f.remarks.map((r) => (
          <div className="remark" key={r.text}>{r.label ? <Label type={r.label}>{r.text}</Label> : <><strong>Our note:</strong> {r.text}</>}</div>
        ))}
      </>
    ),
  },
  { title: 'Financial year', width: '15%', phoneTitle: 'Financial year', show: (f) => f.year },
  { title: 'ID', width: '11%', phoneTitle: 'Filing ID', show: (f) => f.id },
];

const FIGURES = [
  { title: 'Year', width: '12%', className: 'card-title', show: (f) => f.year },
  { title: 'As filed', width: '26%', phoneTitle: 'As filed', show: (f) => <Lines lines={f.filed} /> },
  { title: 'Shown on this page', width: '26%', phoneTitle: 'Shown here', show: (f) => <Lines lines={f.shown} /> },
  { title: 'Label', width: '18%', phoneTitle: 'Label', show: (f) => <><Label type={f.label} />{f.remark && <div>{f.remark}</div>}</> },
  { title: 'Filing', width: '18%', phoneTitle: 'Filing', show: (f) => f.source },
];

const CHANGES = [
  { title: 'Year', width: '10%', className: 'card-title', show: (c) => c.year },
  { title: 'Compared with', width: '24%', phoneTitle: 'Compared with', show: (c) => c.from },
  { title: 'Revenue', width: '11%', phoneTitle: 'Revenue', show: (c) => c.revenue },
  { title: 'Profit', width: '14%', phoneTitle: 'Profit', show: (c) => c.profit },
  { title: 'Costs', width: '11%', phoneTitle: 'Costs', show: (c) => c.costs },
  { title: 'Profit margin', width: '14%', phoneTitle: 'Profit margin', show: (c) => c.margin },
  { title: 'Label', width: '16%', phoneTitle: 'Label', show: (c) => <Label type={c.label} /> },
];

const MEANINGS = [
  ['Filed', 'Stated in a filing. We may show it in another unit, but the filed value is listed below.'],
  ['Calculated', 'Our arithmetic, using only filed figures.'],
  ['Likely', 'Our reading, not confirmed. Anything worked out from it is Likely too.'],
  ['Not known', 'This file can’t answer it.'],
];

function Timeline({ result }) {
  const [count, setCount] = useState(FILINGS_AT_FIRST);
  const filings = writeTimeline(result);
  const left = filings.length - count;
  return (
    <details id="filings">
      <summary>See {filings.length === 1 ? 'the 1 filing' : `all ${filings.length} filings by date`}</summary>
      <div className="details-body">
        <p className="small">Everything here is as filed, except our notes and labels.</p>
        <Table caption="All filings by date" columns={TIMELINE} rows={filings.slice(0, count)} />
        {left > 0 && (
          <button type="button" onClick={() => setCount(count + FILINGS_AT_FIRST)}>
            Show {Math.min(left, FILINGS_AT_FIRST)} more ({left} left)
          </button>
        )}
      </div>
    </details>
  );
}

// The parts of the detailed figures, in order. Parts with nothing to show are left out.
function figureParts(result) {
  const { years } = result;
  const questions = writeOpenQuestions(result);
  const assumptions = writeAssumptions(result);
  return [
    {
      title: 'What the labels mean',
      content: (
        <dl className="meanings">
          {MEANINGS.map(([type, text]) => <div key={type}><dt><Label type={type} /></dt><dd>{text}</dd></div>)}
        </dl>
      ),
    },
    years.length > 0 && {
      title: 'Figures for each year',
      content: <Table caption="Figures for each year" columns={FIGURES} rows={writeFigures(years)} />,
    },
    years.length > 0 && {
      title: 'Changes we calculated',
      content: (
        <>
          <ul>
            <li>Change = (this year − earlier year) ÷ earlier year.</li>
            <li>Costs = revenue − profit. The file has no cost figure.</li>
            <li>Profit margin = profit ÷ revenue. It is the same whether a year is read in lakhs or crore, so it is always Calculated.</li>
          </ul>
          <Table caption="Changes we calculated" columns={CHANGES} rows={writeChanges(years)} />
        </>
      ),
    },
    assumptions.length > 0 && {
      title: 'Assumptions we made',
      content: <ul>{assumptions.map((a) => <li key={a.text}>{a.text}{a.label && <> <Label type={a.label} /></>}</li>)}</ul>,
    },
    questions.length > 0 && {
      title: 'What this file can’t tell us',
      content: (
        <>
          <Label type="Not known" />
          <ul>{questions.map((q) => <li key={q}>{q}</li>)}</ul>
        </>
      ),
    },
  ].filter(Boolean);
}

function Figures({ result }) {
  const isPhone = useIsPhone();
  return (
    <details id="figures">
      <summary>See detailed figures and our assumptions</summary>
      <div className="details-body">
        {figureParts(result).map(({ title, content }) => (isPhone
          ? <Fold key={title} group="figures" title={<h3>{title}</h3>}>{content}</Fold>
          : <Fragment key={title}><h3>{title}</h3>{content}</Fragment>
        ))}
      </div>
    </details>
  );
}

export default function Details({ result }) {
  return (
    <section className="details" aria-label="Details">
      <Timeline result={result} />
      <Figures result={result} />
    </section>
  );
}
