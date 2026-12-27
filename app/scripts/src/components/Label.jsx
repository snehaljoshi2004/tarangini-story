// The four labels. Each has its own symbol and word, so it never depends on colour alone.

const SYMBOLS = { Filed: '✓', Calculated: '=', Likely: '≈', 'Not known': '?' };

export default function Label({ type, children }) {
  return (
    <span className={`label label-${type.toLowerCase().replace(' ', '-')}`}>
      <span className="label-symbol" aria-hidden="true">{SYMBOLS[type]}</span>
      {children ?? type}
    </span>
  );
}
