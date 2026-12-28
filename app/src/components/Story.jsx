// The notes below the chart, and what happened year by year.

import { useState } from 'react';
import { writeLoanLines, writeNotes, writeStory } from '../data/writeStory.js';
import { capital, numberWord } from '../format.js';
import Label from './Label.jsx';

const YEARS_AT_FIRST = 10;
const NOTES_AT_MOST = 3;

const LabelFor = ({ type }) => <Label type={type}>{type === 'Likely' ? 'Likely, not confirmed' : type}</Label>;

export function Notes({ result }) {
  const notes = writeNotes(result);
  if (!notes.length) return null;
  const count = notes.length === 1 ? 'One thing' : `${capital(numberWord(notes.length))} things`;
  return (
    <section className="notes" aria-labelledby="notes-title">
      <h2 id="notes-title">{count} to know about these records</h2>
      <div className="notes-list">
        {notes.slice(0, NOTES_AT_MOST).map((note) => (
          <div className="note" key={note.findingId}>
            <h3><a href={`#${note.findingId}`}>{note.title}</a></h3>
            <p>{note.text}</p>
            <LabelFor type={note.label} />
          </div>
        ))}
      </div>
      {notes.length > NOTES_AT_MOST && <p className="more-notes"><a href="#findings">See all {notes.length}</a></p>}
    </section>
  );
}

export function Story({ result }) {
  const [showAll, setShowAll] = useState(false);
  const { years } = result;
  if (!years.length) return null;

  const shown = new Set((showAll ? years : years.slice(-YEARS_AT_FIRST)).map((y) => y.year));
  const chapters = writeStory(years)
    .map((chapter) => ({ ...chapter, years: chapter.years.filter((y) => shown.has(y.year)) }))
    .filter((chapter) => chapter.years.length);

  return (
    <section className="story" aria-labelledby="story-title">
      <h2 id="story-title">What happened, year by year</h2>
      <p className="small">Comparisons are calculated from filed figures unless marked.<span className="laptop-only"> Exact figures and filing IDs are in the details at the end.</span></p>
      {chapters.map((chapter) => (
        <div className="chapter" key={chapter.years[0].year}>
          <h3>{chapter.name}</h3>
          <div>
            {chapter.years.map((entry) => (
              <div className="story-year" key={entry.year}>
                <h4>{entry.year}</h4>
                <p>{entry.text}</p>
                {entry.label && <LabelFor type={entry.label} />}
              </div>
            ))}
          </div>
        </div>
      ))}
      {years.length > YEARS_AT_FIRST && (
        <button type="button" onClick={() => setShowAll(!showAll)}>
          {showAll ? `Show the latest ${YEARS_AT_FIRST} years` : `Show all ${years.length} years`}
        </button>
      )}
      {writeLoanLines(result).map((line) => (
        <p className="story-end" key={line.findingId}>{line.text} <a href={`#${line.findingId}`}>See the loan records</a></p>
      ))}
    </section>
  );
}
