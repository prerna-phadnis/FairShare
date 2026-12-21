import './Spinner.css';

/**
 * A loading indicator. With a label (the default) it is announced as a status; pass label={null}
 * inside a button whose own text already says what is happening ("Logging in…").
 */
export function Spinner({ label = 'Loading', size = 'md' }) {
  if (label === null) return <span className={`spinner spinner-${size}`} aria-hidden="true" />;
  return (
    <span className="spinner-wrap" role="status">
      <span className={`spinner spinner-${size}`} aria-hidden="true" />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

/** A spinner centred in the page, for whole-page loading states. */
export function PageSpinner({ label }) {
  return (
    <div className="page-spinner">
      <Spinner size="lg" label={label} />
    </div>
  );
}
