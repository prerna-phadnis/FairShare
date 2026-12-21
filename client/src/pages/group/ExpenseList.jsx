import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { deleteExpense, listExpenses } from '../../api/expenses.js';
import { groupKeys, invalidateGroup } from '../../api/groups.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { PencilIcon, PlusIcon, SearchIcon, TrashIcon } from '../../components/Icons.jsx';
import { Spinner } from '../../components/Spinner.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { CATEGORIES, categoryInfo, EXPENSES_PER_PAGE } from '../../lib/constants.js';
import { formatDate, toDateInputValue } from '../../lib/dates.js';
import { formatMoney } from '../../lib/money.js';
import { useDebouncedValue } from '../../lib/useDebouncedValue.js';
import './ExpenseList.css';

const SEARCH_MAX_LENGTH = 100;

function countLabel(total, filtering) {
  if (filtering) return `${total} ${total === 1 ? 'match' : 'matches'}`;
  return `${total} ${total === 1 ? 'expense' : 'expenses'}`;
}

/** "25 expenses", "11–20 of 25 expenses", "3 matches", "No matches" (announced as filters change). */
function countStatus({ total, filtering, totalPages, first, last }) {
  if (total === undefined) return '';
  if (total === 0) return filtering ? 'No matches' : '';
  const label = countLabel(total, filtering);
  return totalPages > 1 ? `${first}–${last} of ${label}` : label;
}

function ExpenseRow({ expense, currency, payerName, onEdit, onDelete }) {
  const category = categoryInfo(expense.category);
  return (
    <li className="expense-row">
      <span className="expense-icon" aria-hidden="true">
        {category.icon}
      </span>
      <div className="expense-main">
        <p className="expense-description">{expense.description}</p>
        <p className="expense-meta">
          <span className="expense-category">{category.label}</span>
          <span aria-hidden="true"> · </span>
          <span>Paid by {payerName}</span>
          <span aria-hidden="true"> · </span>
          <time dateTime={toDateInputValue(expense.date)}>{formatDate(expense.date)}</time>
        </p>
      </div>
      <p className="expense-amount">{formatMoney(expense.amount, currency)}</p>
      <div className="expense-actions">
        {onEdit && (
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={`Edit ${expense.description}`}
            title="Edit"
            onClick={() => onEdit(expense)}
          >
            <PencilIcon />
          </button>
        )}
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label={`Delete ${expense.description}`}
          title="Delete"
          onClick={() => onDelete(expense)}
        >
          <TrashIcon />
        </button>
      </div>
    </li>
  );
}

/**
 * The group's expenses, 10 a page, newest first, with a search box (applied 300 ms after typing
 * stops), category and payer filters, and edit/delete on each row.
 */
export function ExpenseList({ group, onAddExpense, onEditExpense }) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [paidBy, setPaidBy] = useState('');
  const [toDelete, setToDelete] = useState(null);

  const q = useDebouncedValue(search.trim());
  const filtering = Boolean(q || category || paidBy);

  // The page belongs to one set of filters: change a filter and it starts again from page 1, and
  // stays there even if the filters later return to what they were (React's "adjust state while
  // rendering" pattern, so there's no render with the old page and new filters).
  const filterKey = JSON.stringify([q, category, paidBy]);
  const [pageState, setPageState] = useState({ filterKey, page: 1 });
  if (pageState.filterKey !== filterKey) setPageState({ filterKey, page: 1 });
  const page = pageState.filterKey === filterKey ? pageState.page : 1;
  const setPage = (next) => setPageState({ filterKey, page: next });

  const filters = { page, q, category, paidBy };
  const expenses = useQuery({
    queryKey: groupKeys.expenses(group.id, filters),
    queryFn: ({ signal }) => listExpenses(group.id, { ...filters, limit: EXPENSES_PER_PAGE }, { signal }),
    // Keep showing the previous page while the next one loads, instead of flashing a spinner.
    placeholderData: keepPreviousData,
  });

  const data = expenses.data;
  const totalPages = data?.pagination.totalPages ?? 0;

  // Deleting the last expense on the last page leaves that page empty: go back to the new last page.
  useEffect(() => {
    if (data && !expenses.isPlaceholderData && data.items.length === 0 && page > 1) {
      setPageState({ filterKey, page: Math.max(1, totalPages) });
    }
  }, [data, expenses.isPlaceholderData, page, totalPages, filterKey]);

  const deletion = useMutation({
    mutationFn: (expense) => deleteExpense(group.id, expense.id),
    onSuccess: (_result, expense) => {
      invalidateGroup(queryClient, group.id);
      toast.success(`Deleted ${expense.description}`);
      setToDelete(null);
    },
  });

  const memberNames = new Map(group.members.map((member) => [member.id, member.name]));
  const payerName = (id) => memberNames.get(id) ?? 'a former member';

  function clearFilters() {
    setSearch('');
    setCategory('');
    setPaidBy('');
  }

  let body;
  if (expenses.isPending) {
    body = (
      <div className="panel-loading">
        <Spinner label="Loading expenses" />
      </div>
    );
  } else if (expenses.isError) {
    body = (
      <div className="panel-message" role="alert">
        <p>{expenses.error.message}</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => expenses.refetch()}>
          Try again
        </button>
      </div>
    );
  } else if (data.items.length === 0 && data.pagination.total === 0) {
    body = filtering ? (
      <div className="panel-message">
        <p>No expenses match these filters.</p>
        <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
          Clear filters
        </button>
      </div>
    ) : (
      <div className="panel-message">
        <p>No expenses yet. Add the first one and FairShare starts working out who owes whom.</p>
        {onAddExpense && (
          <button type="button" className="btn btn-primary btn-sm" onClick={onAddExpense}>
            <PlusIcon width={16} height={16} />
            Add the first expense
          </button>
        )}
      </div>
    );
  } else {
    body = (
      <ul className="expense-rows" aria-label="Expenses" aria-busy={expenses.isFetching}>
        {data.items.map((expense) => (
          <ExpenseRow
            key={expense.id}
            expense={expense}
            currency={group.currency}
            payerName={payerName(expense.paidBy)}
            onEdit={onEditExpense}
            onDelete={(chosen) => {
              deletion.reset();
              setToDelete(chosen);
            }}
          />
        ))}
      </ul>
    );
  }

  const total = data?.pagination.total;
  const first = (page - 1) * EXPENSES_PER_PAGE + 1;
  const last = Math.min(page * EXPENSES_PER_PAGE, total ?? 0);

  return (
    <section className="panel expense-panel" aria-labelledby="expenses-heading">
      <div className="panel-header">
        <h2 id="expenses-heading" className="panel-title">
          Expenses
        </h2>
        <p className="expense-count" aria-live="polite">
          {expenses.isFetching && !expenses.isPending && <Spinner size="sm" label={null} />}
          {countStatus({ total, filtering, totalPages, first, last })}
        </p>
      </div>

      <div className="expense-filters" role="search" aria-label="Filter expenses">
        <label className="expense-search">
          <SearchIcon />
          <span className="visually-hidden">Search expenses</span>
          <input
            type="search"
            className="input"
            placeholder="Search expenses"
            maxLength={SEARCH_MAX_LENGTH}
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
        <label className="expense-filter">
          <span className="expense-filter-label">Category</span>
          <select className="select" value={category} onChange={(event) => setCategory(event.target.value)}>
            <option value="">All categories</option>
            {CATEGORIES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="expense-filter">
          <span className="expense-filter-label">Paid by</span>
          <select className="select" value={paidBy} onChange={(event) => setPaidBy(event.target.value)}>
            <option value="">Anyone</option>
            {group.members.map((member) => (
              <option key={member.id} value={member.id}>
                {member.name}
              </option>
            ))}
          </select>
        </label>
        {(search || category || paidBy) && (
          <button type="button" className="btn btn-ghost btn-sm expense-clear" onClick={clearFilters}>
            Clear
          </button>
        )}
      </div>

      {body}

      {totalPages > 1 && (
        <nav className="pagination" aria-label="Expense pages">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(page - 1)}
            disabled={page <= 1}
          >
            Previous
          </button>
          <span className="pagination-status">
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => setPage(page + 1)}
            disabled={page >= totalPages || expenses.isPlaceholderData}
          >
            Next
          </button>
        </nav>
      )}

      <ConfirmDialog
        open={toDelete !== null}
        title={`Delete ${toDelete?.description ?? 'expense'}?`}
        confirmLabel="Delete expense"
        onConfirm={() => deletion.mutate(toDelete)}
        onClose={() => setToDelete(null)}
        pending={deletion.isPending}
        error={deletion.error?.message}
      >
        {toDelete && (
          <p>
            {formatMoney(toDelete.amount, group.currency)} paid by {payerName(toDelete.paidBy)} on{' '}
            {formatDate(toDelete.date)}. Everyone's balances will be worked out again without it.
          </p>
        )}
      </ConfirmDialog>
    </section>
  );
}
