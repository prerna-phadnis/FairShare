import { useEffect, useRef, useState } from 'react';
import { apiErrorsToForm } from './validation.js';

/**
 * Form state shared by the app's forms.
 *
 * - Fields are checked on submit; after that, a field that shows an error is re-checked as it
 *   changes, so the message goes away as soon as it is fixed (and doesn't nag while typing before).
 * - The first field with an error gets focus.
 * - Server errors land under their fields, or in `formError` when they belong to no field. In that
 *   case the alert gets focus: the submit button was disabled while it had focus, and browsers
 *   drop focus from a disabled element, which would leave keyboard users at the top of the page.
 *
 * Inputs need a `name` matching their key in `initialValues`, the <form> needs `ref={formRef}`,
 * and the form-level message is shown with <FormAlert ref={alertRef} message={formError} />.
 */
export function useForm(initialValues, validate) {
  const formRef = useRef(null);
  const alertRef = useRef(null);
  const fieldNames = useRef(Object.keys(initialValues)).current;
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  // Bumped to ask for the alert to be focused once it has rendered (with the button enabled again).
  const [alertFocusRequest, setAlertFocusRequest] = useState(0);

  useEffect(() => {
    if (alertFocusRequest > 0) alertRef.current?.focus();
  }, [alertFocusRequest]);

  function focusFirstError(fieldErrors) {
    const first = fieldNames.find((name) => fieldErrors[name]);
    const element = first && formRef.current?.elements.namedItem(first);
    if (element instanceof HTMLElement) element.focus();
  }

  function setField(name, value) {
    const next = { ...values, [name]: value };
    setValues(next);
    if (errors[name]) setErrors((current) => ({ ...current, [name]: validate(next)[name] }));
  }

  /** onChange handler for plain inputs: <input name="email" onChange={handleChange} />. */
  function handleChange(event) {
    setField(event.target.name, event.target.value);
  }

  /** Show (or clear, with undefined) one field's message, e.g. from a custom control. */
  function setError(name, message) {
    setErrors((current) => ({ ...current, [name]: message }));
  }

  /**
   * Run the client-side checks; returns true when the form can be sent. Pass `candidate` to check
   * values that were just changed in the same event (state updates are not visible until re-render),
   * and `extraErrors` for problems found outside `validate` (e.g. a half-typed member name).
   */
  function check(candidate = values, extraErrors = {}) {
    const found = { ...validate(candidate) };
    for (const [name, message] of Object.entries(extraErrors)) if (message) found[name] = message;
    setErrors(found);
    setFormError(null);
    focusFirstError(found);
    return Object.keys(found).length === 0;
  }

  function showApiError(error) {
    const { fieldErrors, formError: message } = apiErrorsToForm(error, fieldNames);
    setErrors(fieldErrors);
    setFormError(message);
    if (Object.keys(fieldErrors).length > 0) focusFirstError(fieldErrors);
    else setAlertFocusRequest((count) => count + 1);
  }

  /** Replace every value at once and clear all messages (e.g. "Use demo account"). */
  function reset(nextValues = initialValues) {
    setValues(nextValues);
    setErrors({});
    setFormError(null);
  }

  return {
    formRef,
    alertRef,
    values,
    errors,
    formError,
    setField,
    setError,
    handleChange,
    check,
    showApiError,
    reset,
  };
}
