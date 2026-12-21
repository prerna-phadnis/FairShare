import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useRef, useState } from 'react';
import { createExpense, updateExpense } from '../../api/expenses.js';
import { invalidateGroup } from '../../api/groups.js';
import { FormAlert } from '../../components/FormAlert.jsx';
import { FormField } from '../../components/FormField.jsx';
import { AlertIcon } from '../../components/Icons.jsx';
import { Modal } from '../../components/Modal.jsx';
import { Spinner } from '../../components/Spinner.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { CATEGORIES } from '../../lib/constants.js';
import { todayInputValue } from '../../lib/dates.js';
import {
  deriveExpense,
  EXPENSE_FIELDS,
  firstProblem,
  initialExpenseValues,
  SPLIT_TYPE_OPTIONS,
} from '../../lib/expenseForm.js';
import { formatMoney } from '../../lib/money.js';
import { apiErrorsToForm } from '../../lib/validation.js';
import './ExpenseForm.css';

const MIN_DATE = '2000-01-01';

function currencySymbol(currency) {
  return (
    new Intl.NumberFormat('en-IN', { style: 'currency', currency }).formatToParts(0).find((part) => part.type === 'currency')
      ?.value ?? currency
  );
}

/** "33.5%" from basis points. */
const formatBasisPoints = (bp) => `${(Math.abs(bp) / 100).toFixed(2).replace(/\.?0+$/, '')}%`;

function ExactSummary({ remaining, total, currency }) {
  if (total === null) return <span>Enter the total amount to see what's left to assign.</span>;
  if (remaining === null) return null;
  if (remaining === 0) return <span className="split-balanced">All {formatMoney(total, currency)} assigned</span>;
  return remaining > 0 ? (
    <span>{formatMoney(remaining, currency)} left to assign</span>
  ) : (
    <span className="split-over">{formatMoney(-remaining, currency)} over the total</span>
  );
}

function PercentageSummary({ remaining }) {
  if (remaining === null) return null;
  if (remaining === 0) return <span className="split-balanced">Adds up to 100%</span>;
  return remaining > 0 ? (
    <span>{formatBasisPoints(remaining)} left to assign</span>
  ) : (
    <span className="split-over">{formatBasisPoints(remaining)} over 100%</span>
  );
}

/**
 * The people an expense is split between, for the chosen split type: tick boxes with each person's
 * share (equal), an amount per person with what's left to assign (exact), or a percentage per person
 * with what's left and each person's share (percentage).
 */
function SplitEditor({ group, values, derived, onTick, onTickAll, onEntry, onTouch }) {
  const currency = group.currency;
  const symbol = currencySymbol(currency);
  const share = (id) => (derived.shares[id] === undefined ? '—' : formatMoney(derived.shares[id], currency));

  if (values.splitType === 'equal') {
    const everyone = values.equal.length === group.members.length;
    return (
      <>
        <div className="split-toolbar">
          <span className="muted">
            {values.equal.length} of {group.members.length} {group.members.length === 1 ? 'person' : 'people'}
          </span>
          <button type="button" className="btn btn-link btn-sm" onClick={() => onTickAll(!everyone)}>
            {everyone ? 'Clear' : 'Select everyone'}
          </button>
        </div>
        <ul className="split-members">
          {group.members.map((member) => {
            const checked = values.equal.includes(member.id);
            return (
              <li key={member.id} className="split-member">
                <label className="split-check">
                  <input
                    type="checkbox"
                    name="equal"
                    value={member.id}
                    checked={checked}
                    onChange={(event) => onTick(member.id, event.target.checked)}
                  />
                  <span>{member.name}</span>
                </label>
                <span className="split-share">
                  {checked ? share(member.id) : 'Not included'}
                </span>
              </li>
            );
          })}
        </ul>
      </>
    );
  }

  const kind = values.splitType;
  const entries = values[kind];
  return (
    <>
      <p className="split-toolbar muted">
        {kind === 'exact'
          ? 'Enter what each person owes. Leave someone blank to leave them out.'
          : 'Enter each person’s percentage. Leave someone blank to leave them out.'}
      </p>
      <ul className="split-members">
        {group.members.map((member) => {
          const inputId = `${kind}-${member.id}`;
          return (
            <li key={member.id} className="split-member">
              <label htmlFor={inputId} className="split-name">
                {member.name}
              </label>
              <span className="split-entry">
                {kind === 'exact' && (
                  <span className="split-affix" aria-hidden="true">
                    {symbol}
                  </span>
                )}
                <input
                  id={inputId}
                  name={inputId}
                  className="input split-input"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder={kind === 'exact' ? '0.00' : '0'}
                  value={entries[member.id] ?? ''}
                  onChange={(event) => onEntry(kind, member.id, event.target.value)}
                  onBlur={onTouch}
                />
                {kind === 'percentage' && (
                  <span className="split-affix" aria-hidden="true">
                    %
                  </span>
                )}
              </span>
              {kind === 'percentage' && (
                <span className="split-share">
                  {share(member.id)}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}

/**
 * Add an expense to a group, or edit one (`expense`). The split is checked with the same
 * shared/split.js rules the API uses, live, and Save stays disabled until everything is valid;
 * anything the server still refuses is shown under the field it is about.
 */
export function ExpenseFormModal({ group, expense = null, onClose }) {
  const editing = expense !== null;
  const queryClient = useQueryClient();
  const toast = useToast();
  const formRef = useRef(null);
  const alertRef = useRef(null);
  const splitRef = useRef(null);
  const statusId = useId();

  const [values, setValues] = useState(() => initialExpenseValues(group, expense));
  // A field's own problems show once it has been left (or, for the split, edited), so a form that
  // has just opened isn't covered in red. Problems the server reported show until the field changes.
  const [touched, setTouched] = useState({});
  const [serverErrors, setServerErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [alertFocusRequest, setAlertFocusRequest] = useState(0);

  useEffect(() => {
    if (alertFocusRequest > 0) alertRef.current?.focus();
  }, [alertFocusRequest]);

  const today = todayInputValue();
  const memberIds = group.members.map((member) => member.id);
  const derived = deriveExpense(values, { memberIds, today });

  const touch = (field) => setTouched((current) => (current[field] ? current : { ...current, [field]: true }));
  const clearServerError = (field) =>
    setServerErrors((current) => (current[field] ? { ...current, [field]: undefined } : current));

  function update(field, value) {
    setValues((current) => ({ ...current, [field]: value }));
    clearServerError(field);
  }

  function updateSplit(change) {
    setValues((current) => ({ ...current, ...change(current) }));
    clearServerError('splits');
    touch('splits');
  }

  const errorFor = (field) => serverErrors[field] ?? (touched[field] ? derived.fieldErrors[field] : undefined);
  const splitMessage = serverErrors.splits ?? (touched.splits ? derived.splitError : null);

  function focusFirstError(fieldErrors) {
    const first = EXPENSE_FIELDS.find((field) => fieldErrors[field]);
    if (!first) return;
    const element =
      first === 'splits'
        ? splitRef.current?.querySelector('.split-members input')
        : formRef.current?.elements.namedItem(first);
    if (element instanceof HTMLElement) element.focus();
  }

  const mutation = useMutation({
    mutationFn: (payload) =>
      editing ? updateExpense(group.id, expense.id, payload) : createExpense(group.id, payload),
    onSuccess: (saved) => {
      invalidateGroup(queryClient, group.id);
      toast.success(editing ? `Saved ${saved.description}` : `Added ${saved.description}`);
      onClose();
    },
    onError: (error) => {
      const { fieldErrors, formError: message } = apiErrorsToForm(error, [...EXPENSE_FIELDS, 'splitType']);
      const mapped = { ...fieldErrors, splits: fieldErrors.splits ?? fieldErrors.splitType };
      delete mapped.splitType;
      setServerErrors(mapped);
      setFormError(message);
      if (EXPENSE_FIELDS.some((field) => mapped[field])) focusFirstError(mapped);
      else setAlertFocusRequest((count) => count + 1);
    },
  });

  function handleSubmit(event) {
    event.preventDefault();
    if (mutation.isPending) return;
    if (!derived.valid) {
      setTouched(Object.fromEntries(EXPENSE_FIELDS.map((field) => [field, true])));
      focusFirstError({ ...derived.fieldErrors, splits: derived.splitError });
      return;
    }
    setFormError(null);
    mutation.mutate(derived.payload);
  }

  const close = () => {
    if (!mutation.isPending) onClose();
  };

  const problem = firstProblem(derived);
  const symbol = currencySymbol(group.currency);

  return (
    <Modal open onClose={close} title={editing ? 'Edit expense' : 'Add an expense'}>
      <form ref={formRef} className="stack expense-form" onSubmit={handleSubmit} noValidate>
        <FormAlert ref={alertRef} message={formError} />

        <FormField label="Description" error={errorFor('description')}>
          <input
            className="input"
            name="description"
            autoComplete="off"
            placeholder="Dinner, taxi, groceries…"
            value={values.description}
            onChange={(event) => update('description', event.target.value)}
            onBlur={() => touch('description')}
          />
        </FormField>

        <div className="expense-form-row">
          <FormField label={`Amount (${symbol})`} error={errorFor('amount')}>
            <input
              className="input"
              name="amount"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={values.amount}
              onChange={(event) => update('amount', event.target.value)}
              onBlur={() => touch('amount')}
            />
          </FormField>
          <FormField label="Date" error={errorFor('date')}>
            <input
              type="date"
              className="input"
              name="date"
              min={MIN_DATE}
              max={today}
              value={values.date}
              onChange={(event) => update('date', event.target.value)}
              onBlur={() => touch('date')}
            />
          </FormField>
        </div>

        <div className="expense-form-row">
          <FormField label="Paid by" error={errorFor('paidBy')}>
            <select
              className="select"
              name="paidBy"
              value={values.paidBy}
              onChange={(event) => update('paidBy', event.target.value)}
              onBlur={() => touch('paidBy')}
            >
              {!memberIds.includes(values.paidBy) && <option value="">Choose who paid</option>}
              {group.members.map((member) => (
                <option key={member.id} value={member.id}>
                  {member.name}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Category" error={errorFor('category')}>
            <select
              className="select"
              name="category"
              value={values.category}
              onChange={(event) => update('category', event.target.value)}
              onBlur={() => touch('category')}
            >
              {CATEGORIES.map((category) => (
                <option key={category.value} value={category.value}>
                  {category.icon} {category.label}
                </option>
              ))}
            </select>
          </FormField>
        </div>

        <fieldset ref={splitRef} className="split-fieldset" aria-invalid={splitMessage ? true : undefined}>
          <legend className="field-label">Split</legend>
          <div className="segmented">
            {SPLIT_TYPE_OPTIONS.map((option) => (
              <label key={option.value} className="segment">
                <input
                  type="radio"
                  className="segment-input"
                  name="splitType"
                  value={option.value}
                  checked={values.splitType === option.value}
                  onChange={() => {
                    update('splitType', option.value);
                    clearServerError('splits');
                  }}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </div>

          <SplitEditor
            group={group}
            values={values}
            derived={derived}
            onTick={(id, checked) =>
              updateSplit((current) => ({
                equal: checked ? [...current.equal, id] : current.equal.filter((member) => member !== id),
              }))
            }
            onTickAll={(all) => updateSplit(() => ({ equal: all ? memberIds : [] }))}
            onEntry={(kind, id, text) =>
              updateSplit((current) => ({ [kind]: { ...current[kind], [id]: text } }))
            }
            onTouch={() => touch('splits')}
          />

          <div className="split-status" aria-live="polite">
            {values.splitType === 'exact' && (
              <ExactSummary remaining={derived.remaining} total={derived.amount} currency={group.currency} />
            )}
            {values.splitType === 'percentage' && <PercentageSummary remaining={derived.remaining} />}
            {splitMessage && (
              <p className="field-error">
                <AlertIcon />
                <span>{splitMessage}</span>
              </p>
            )}
          </div>
        </fieldset>

        {problem && !mutation.isPending && (
          <p id={statusId} className="expense-form-status">
            Can't save yet: {problem}
          </p>
        )}

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={close} disabled={mutation.isPending}>
            Cancel
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={!derived.valid || mutation.isPending}
            aria-describedby={problem ? statusId : undefined}
          >
            {mutation.isPending && <Spinner size="sm" label={null} />}
            {mutation.isPending ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
