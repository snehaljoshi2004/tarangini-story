// STEP 5: PREPARE THE CHART
// Works out how long each bar is. The component only draws what this returns.

import { inCrore } from '../format.js';
import { LABEL } from './buildYears.js';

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

  return {
    bars,
    below: Math.abs(lowest) / range, // the share of the drawing area below the zero line
    longestLabel: Math.max(0, ...bars.map((b) => `${b.text ?? ''} ${b.mark}`.trim().length)),
  };
}
