import { cloneElement, useId } from 'react';
import { AlertIcon } from './Icons.jsx';
import './FormField.css';

/**
 * A labelled form control with an optional hint and error message.
 *
 * Wrap exactly one control: <FormField label="Email" error={errors.email}><input … /></FormField>.
 * The control gets an id tied to the label, aria-invalid when there is an error, and
 * aria-describedby pointing at the hint and error so screen readers read them with the field.
 * A custom control (e.g. MemberChipsInput) must pass these props on to its own <input>.
 */
export function FormField({ label, hint, error, children, className = '' }) {
  const id = useId();
  const controlId = children.props.id ?? `${id}control`;
  const hintId = hint ? `${id}hint` : undefined;
  const errorId = error ? `${id}error` : undefined;
  const describedBy = [children.props['aria-describedby'], hintId, errorId].filter(Boolean).join(' ') || undefined;

  return (
    <div className={`field ${className}`.trim()}>
      <label htmlFor={controlId} className="field-label">
        {label}
      </label>
      {hint && (
        <p id={hintId} className="field-hint">
          {hint}
        </p>
      )}
      {cloneElement(children, {
        id: controlId,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': describedBy,
      })}
      {error && (
        <p id={errorId} className="field-error">
          <AlertIcon />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}
