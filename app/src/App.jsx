// Loads the filings, processes them once, then shows the result.

import { useEffect, useState } from 'react';
import Chart from './components/Chart.jsx';
import { Notes, Story } from './components/Story.jsx';
import Findings from './components/Findings.jsx';
import { DirectorsOnPhone, Header, Summary } from './components/Summary.jsx';
import { processFilings } from './data/processFilings.js';
import { writePageTitle } from './data/writeText.js';

const DATA_FILE = `${import.meta.env.BASE_URL}data/filings.json`;

async function loadFilings() {
  const response = await fetch(DATA_FILE);
  if (!response.ok) throw new Error(`The file could not be loaded (${response.status}).`);
  const raw = await response.json();
  return { result: processFilings(raw), note: typeof raw.note === 'string' ? raw.note : null };
}

export default function App() {
  const [state, setState] = useState({ status: 'loading' });

  const load = () => {
    setState({ status: 'loading' });
    loadFilings()
      .then((data) => setState({ status: 'ready', ...data }))
      .catch((error) => {
        console.error(error);
        setState({ status: 'error' });
      });
  };
  useEffect(load, []);

  const company = state.result?.company;
  useEffect(() => { document.title = writePageTitle(company); }, [company]);

  if (state.status === 'loading') return <main className="page message" role="status">Loading the filings…</main>;

  if (state.status === 'error') {
    return (
      <main className="page message" role="alert">
        <h1>We couldn’t read the filings</h1>
        <p>The file may be missing or damaged.</p>
        <button type="button" onClick={load}>Try again</button>
      </main>
    );
  }

  const { result, note } = state;
  return (
    <main className="page">
      <Header result={result} note={note} />
      {result.filings.length ? (
        <>
          <Summary result={result} />
          <Chart years={result.years} />
          <Notes result={result} />
          <Story result={result} />
          <DirectorsOnPhone directors={result.directors} />
          <Findings result={result} />
        </>
      ) : (
        <p className="lead empty">No filings to show yet.</p>
      )}
    </main>
  );
}
