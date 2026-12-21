import { useEffect, useRef } from 'react';
import { FormAlert } from './FormAlert.jsx';
import { Modal } from './Modal.jsx';
import { Spinner } from './Spinner.jsx';

/**
 * "Are you sure?" for destructive actions. Focus starts on Cancel. While the action runs, both
 * buttons are disabled and Escape is ignored; if it fails, the server's message appears in the
 * dialog (and takes focus, since the confirm button lost it when it was disabled).
 */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel = 'Delete',
  pendingLabel = 'Deleting…',
  onConfirm,
  onClose,
  pending = false,
  error = null,
}) {
  const alertRef = useRef(null);

  useEffect(() => {
    if (error) alertRef.current?.focus();
  }, [error]);

  return (
    <Modal open={open} onClose={() => !pending && onClose()} title={title}>
      <div className="stack">
        <div className="confirm-message">{children}</div>
        <FormAlert ref={alertRef} message={error} />
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="button" className="btn btn-danger" onClick={onConfirm} disabled={pending}>
            {pending && <Spinner size="sm" label={null} />}
            {pending ? pendingLabel : confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
