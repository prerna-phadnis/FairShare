import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router';
import { FormAlert } from '../components/FormAlert.jsx';
import { FormField } from '../components/FormField.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { useToast } from '../components/Toasts.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { DEMO_ACCOUNT } from '../lib/constants.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import { useForm } from '../lib/useForm.js';
import { validateLogin } from '../lib/validation.js';
import './AuthPages.css';

export default function Login() {
  useDocumentTitle('Log in');
  const { login } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const form = useForm({ email: '', password: '' }, validateLogin);
  const [submitting, setSubmitting] = useState(false);
  const submitRef = useRef(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !form.check()) return;

    setSubmitting(true);
    try {
      const user = await login({ email: form.values.email.trim(), password: form.values.password });
      toast.success(`Welcome back, ${user.name}`);
      // PublicOnlyRoute now sends the user on to where they were going.
    } catch (error) {
      form.showApiError(error);
      setSubmitting(false);
    }
  }

  function fillDemoAccount() {
    form.reset({ email: DEMO_ACCOUNT.email, password: DEMO_ACCOUNT.password });
    submitRef.current?.focus();
  }

  return (
    <div className="auth-page container">
      <div className="auth-card card">
        <header className="auth-header">
          <h1>Welcome back</h1>
          <p className="muted">Log in to see your groups and balances.</p>
        </header>

        <form ref={form.formRef} className="stack" onSubmit={handleSubmit} noValidate>
          <FormAlert ref={form.alertRef} message={form.formError} />

          <FormField label="Email" error={form.errors.email}>
            <input
              className="input"
              type="email"
              name="email"
              autoComplete="email"
              inputMode="email"
              value={form.values.email}
              onChange={form.handleChange}
            />
          </FormField>

          <FormField label="Password" error={form.errors.password}>
            <input
              className="input"
              type="password"
              name="password"
              autoComplete="current-password"
              value={form.values.password}
              onChange={form.handleChange}
            />
          </FormField>

          <button ref={submitRef} type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting && <Spinner size="sm" label={null} />}
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <div className="auth-divider" aria-hidden="true">
          <span>or</span>
        </div>

        <button type="button" className="btn btn-secondary btn-block" onClick={fillDemoAccount} disabled={submitting}>
          Use demo account
        </button>

        <p className="auth-footer">
          New to FairShare?{' '}
          <Link to="/register" state={location.state}>
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
