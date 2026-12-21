import { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloseIcon } from './Icons.jsx';
import './Toasts.css';

const ToastContext = createContext(null);

const MAX_VISIBLE = 4;
const DURATION_MS = { info: 5000, success: 4000, error: 8000 };

/**
 * Short-lived notifications: useToast().success('Group created'), .error(message), .info(message).
 * They are announced by screen readers through a live region that is always in the page.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const nextId = useRef(1);
  const timers = useRef(new Map());

  const dismiss = useCallback((id) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const show = useCallback(
    (message, { type = 'info', duration = DURATION_MS[type] } = {}) => {
      const id = nextId.current++;
      setToasts((current) => [...current, { id, type, message }].slice(-MAX_VISIBLE));
      if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);

  const toast = useMemo(
    () => ({
      show,
      dismiss,
      info: (message, options) => show(message, { ...options, type: 'info' }),
      success: (message, options) => show(message, { ...options, type: 'success' }),
      error: (message, options) => show(message, { ...options, type: 'error' }),
    }),
    [show, dismiss],
  );

  return (
    <ToastContext value={toast}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications" aria-live="polite">
        {toasts.map(({ id, type, message }) => (
          <div key={id} className={`toast toast-${type}`} role={type === 'error' ? 'alert' : 'status'}>
            <p className="toast-message">{message}</p>
            <button type="button" className="toast-close" aria-label="Dismiss notification" onClick={() => dismiss(id)}>
              <CloseIcon />
            </button>
          </div>
        ))}
      </div>
    </ToastContext>
  );
}

export function useToast() {
  const toast = use(ToastContext);
  if (!toast) throw new Error('useToast must be used inside <ToastProvider>');
  return toast;
}
