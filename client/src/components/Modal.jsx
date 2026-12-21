import { useEffect, useId, useRef } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './Icons.jsx';
import './Modal.css';

const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(',');

const focusableIn = (element) => [...element.querySelectorAll(FOCUSABLE)];

/**
 * A modal dialog. While open it keeps keyboard focus inside itself (Tab and Shift+Tab wrap around),
 * closes on Escape or a click on the backdrop, stops the page behind it from scrolling, and puts
 * focus back on whatever opened it when it closes.
 *
 * `onClose` is called for Escape, the backdrop and the close button; the parent decides whether to
 * actually close (e.g. not while a save is in flight).
 */
export function Modal({ open, onClose, title, children }) {
  if (!open) return null;
  return createPortal(
    <ModalDialog onClose={onClose} title={title}>
      {children}
    </ModalDialog>,
    document.body,
  );
}

function ModalDialog({ onClose, title, children }) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);

  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    const dialog = dialogRef.current;
    const opener = document.activeElement;

    // Start on the first field of the body rather than the close button in the header.
    const body = dialog.querySelector('.modal-body');
    const first = (body && focusableIn(body)[0]) ?? focusableIn(dialog)[0] ?? dialog;
    first.focus();

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== 'Tab') return;

      const focusable = focusableIn(dialog);
      if (focusable.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const firstElement = focusable[0];
      const lastElement = focusable.at(-1);
      const active = document.activeElement;
      const outside = !dialog.contains(active);

      if (event.shiftKey && (outside || active === firstElement || active === dialog)) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && (outside || active === lastElement)) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, []);

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCloseRef.current();
      }}
    >
      <div ref={dialogRef} className="modal" role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <header className="modal-header">
          <h2 id={titleId} className="modal-title">
            {title}
          </h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={() => onCloseRef.current()}>
            <CloseIcon />
          </button>
        </header>
        <div className="modal-body">{children}</div>
      </div>
    </div>
  );
}
