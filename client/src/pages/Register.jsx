import { useState } from 'react';
import { Link, useLocation } from 'react-router';
import { FormAlert } from '../components/FormAlert.jsx';
import { FormField } from '../components/FormField.jsx';
import { Spinner } from '../components/Spinner.jsx';
import { useToast } from '../components/Toasts.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { LIMITS } from '../lib/constants.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import { useForm } from '../lib/useForm.js';
import { validateRegister } from '../lib/validation.js';
import './AuthPages.css';

export default function Register() {
  useDocumentTitle('Create an account');
  const { register } = useAuth();
  const toast = useToast();
  const location = useLocation();
  const form = useForm({ name: '', email: '', password: '' }, validateRegister);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || !form.check()) return;

    setSubmitting(true);
    try {
      const { name, email, password } = form.values;
      const user = await register({ name: name.trim(), email: email.trim(), password });
      toast.success(`Welcome to FairShare, ${user.name}`);
    } catch (error) {
      form.showApiError(error);
      setSubmitting(false);
    }
  }

  return (
    <div className="auth-page container">
      <div className="auth-card card">
        <header className="auth-header">
          <h1>Create your account</h1>
          <p className="muted">Split costs with flatmates and friends, and settle up in fewer payments.</p>
        </header>

        <form ref={form.formRef} className="stack" onSubmit={handleSubmit} noValidate>
          <FormAlert ref={form.alertRef} message={form.formError} />

          <FormField label="Your name" hint="This is how you appear in your groups" error={form.errors.name}>
            <input
              className="input"
              name="name"
              autoComplete="name"
              value={form.values.name}
              onChange={form.handleChange}
            />
          </FormField>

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

          <FormField
            label="Password"
            hint={`At least ${LIMITS.passwordMin} characters, with a letter and a number`}
            error={form.errors.password}
          >
            <input
              className="input"
              type="password"
              name="password"
              autoComplete="new-password"
              value={form.values.password}
              onChange={form.handleChange}
            />
          </FormField>

          <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
            {submitting && <Spinner size="sm" label={null} />}
            {submitting ? 'Creating your account…' : 'Create account'}
          </button>
        </form>

        <p className="auth-footer">
          Already have an account?{' '}
          <Link to="/login" state={location.state}>
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
