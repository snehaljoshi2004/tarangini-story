// Saves space on a phone: shows only a title, and the rest opens with a tap.
// On a laptop there is room for everything, so nothing is folded.

import { useSyncExternalStore } from 'react';

// Must match the laptop width in styles.css.
const LAPTOP = '(min-width: 800px)';

const isPhoneNow = () => !window.matchMedia(LAPTOP).matches;
const watchWidth = (onChange) => {
  const query = window.matchMedia(LAPTOP);
  query.addEventListener('change', onChange);
  return () => query.removeEventListener('change', onChange);
};
export const useIsPhone = () => useSyncExternalStore(watchWidth, isPhoneNow, isPhoneNow);

// Opening one section closes the others in its group. That can move the tapped title
// off the top of the screen, so bring it back into view.
function keepInView({ currentTarget: fold }) {
  if (fold.open && fold.getBoundingClientRect().top < 0) fold.scrollIntoView({ block: 'start' });
}

// Folds with the same `group` open one at a time.
export function Fold({ id, group, title, children }) {
  return (
    <details className="fold" id={id} name={group} onToggle={group ? keepInView : undefined}>
      <summary>{title}</summary>
      <div className="fold-body">{children}</div>
    </details>
  );
}
