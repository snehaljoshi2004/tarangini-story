// STEP 5: PREPARE THE CHART
// Works out how long each bar is. The component only draws what this returns.

import { inCrore } from '../format.js';
import { LABEL } from './buildYears.js';

// Sideways bars have losses labelled on the left and other values on the right.
// Returns the room to keep on each side, in characters. A label beside a short bar
// can use the empty space next to it, so it needs less room of its own.
const SMALLEST_AREA = 10; // the bars always have at least about this much width, in characters

function labelSpace(bars, below) {
  const room = (list, emptyShare) => Math.max(0, ...list.map((b) =>
    `${b.text} ${b.mark}`.trim().length - emptyShare(b) * SMALLEST_AREA));
  const drawn = bars.filter((b) => b.size !== null);
  return {
    leftRoom: room(drawn.filter((b) => b.isLoss), (b) => below - b.size),
    rightRoom: room(drawn.filter((b) => !b.isLoss), (b) => 1 - below - b.size),
  };
}

// `field` is "revenue" or "profit". Sizes are shares of the drawing area, from 0 to 1.
export function buildChart(years, field) {
  const values = years.map((y) => y[field]).filter((v) => v !== null);
  const highest = Math.max(0, ...values);
  const lowest = Math.min(0, ...values);
  const range = highest - lowest || 1;

  const bars = years.map((y) => {
    const value = y[field];
    const isLikely = y.label === LABEL.likely;
    const needsChecking = y.unitCheck === 'needs checking';
    return {
      year: y.year,
      text: value === null ? null : inCrore(value),
      // A missing value has no size, so it can never be drawn as a zero.
      size: value === null ? null : Math.abs(value) / range,
      isLoss: value < 0,
      state: isLikely ? 'likely' : needsChecking ? 'check' : 'filed',
      // Short word beside the value on a phone, fuller note under the year on a laptop.
      mark: isLikely ? 'Likely' : needsChecking ? 'Check unit' : '',
      notes: [
        y.markedRevised && 'Revised',
        isLikely && 'Likely, not confirmed',
        needsChecking && 'Unit needs checking',
      ].filter(Boolean),
      missing: value !== null ? null : y.hasAccounts ? 'Not available' : 'No accounts',
    };
  });

  const below = Math.abs(lowest) / range; // the share of the drawing area below the zero line
  return { bars, below, ...labelSpace(bars, below) };
}
