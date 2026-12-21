/**
 * A message about the whole form ("Incorrect email or password"). It is focusable from script
 * (tabIndex -1) so useForm can move focus to it after a failed submit.
 */
export function FormAlert({ ref, message }) {
  if (!message) return null;
  return (
    <div ref={ref} className="form-alert" role="alert" tabIndex={-1}>
      {message}
    </div>
  );
}
