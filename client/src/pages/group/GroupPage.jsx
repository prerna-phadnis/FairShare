import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { deleteGroup, getGroup, getSummary, GROUPS_KEY, groupKeys } from '../../api/groups.js';
import { ConfirmDialog } from '../../components/ConfirmDialog.jsx';
import { EmptyState } from '../../components/EmptyState.jsx';
import { ArrowLeftIcon, CompassIcon, PencilIcon, PlusIcon, TrashIcon } from '../../components/Icons.jsx';
import { PageSpinner } from '../../components/Spinner.jsx';
import { useToast } from '../../components/Toasts.jsx';
import { formatMoney } from '../../lib/money.js';
import { useDocumentTitle } from '../../lib/useDocumentTitle.js';
import { EditGroupModal } from './EditGroupModal.jsx';
import { ExpenseFormModal } from './ExpenseFormModal.jsx';
import { ExpenseList } from './ExpenseList.jsx';
import './GroupPage.css';

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function GroupNotFound() {
  return (
    <div className="container">
      <EmptyState
        icon={<CompassIcon />}
        title="Group not found"
        headingLevel={1}
        action={
          <Link to="/" className="btn btn-primary">
            Back to your groups
          </Link>
        }
      >
        <p>It may have been deleted, or the link is wrong.</p>
      </EmptyState>
    </div>
  );
}

function GroupHeader({ group, summary, onAddExpense, onEdit, onDelete }) {
  return (
    <header className="group-header">
      <Link to="/" className="back-link">
        <ArrowLeftIcon />
        All groups
      </Link>

      <div className="group-header-row">
        <div className="group-header-text">
          <h1 className="group-title">{group.name}</h1>
          {group.description && <p className="group-description">{group.description}</p>}
        </div>
        <div className="group-header-actions">
          <button type="button" className="btn btn-primary" onClick={onAddExpense}>
            <PlusIcon />
            Add expense
          </button>
          <button type="button" className="btn btn-secondary" onClick={onEdit}>
            <PencilIcon />
            Edit group
          </button>
          <button type="button" className="btn btn-danger-quiet" onClick={onDelete}>
            <TrashIcon />
            Delete group
          </button>
        </div>
      </div>

      <dl className="group-stats">
        <div className="group-stat">
          <dt>Total spent</dt>
          <dd className="group-stat-amount">{summary ? formatMoney(summary.totalSpent, group.currency) : '…'}</dd>
        </div>
        <div className="group-stat">
          <dt>Expenses</dt>
          <dd>{summary ? summary.expenseCount : '…'}</dd>
        </div>
        <div className="group-stat">
          <dt>Members</dt>
          <dd>{group.members.length}</dd>
        </div>
      </dl>
    </header>
  );
}

export default function GroupPage() {
  const { groupId } = useParams();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  // null while closed; { expense: null } to add one, { expense } to edit it.
  const [expenseForm, setExpenseForm] = useState(null);

  const groupQuery = useQuery({
    queryKey: groupKeys.detail(groupId),
    queryFn: ({ signal }) => getGroup(groupId, { signal }),
    // Coming from the dashboard, show the card's copy of the group while the full one loads.
    placeholderData: () => queryClient.getQueryData(GROUPS_KEY)?.find((group) => group.id === groupId),
  });
  const summaryQuery = useQuery({
    queryKey: groupKeys.summary(groupId),
    queryFn: ({ signal }) => getSummary(groupId, { signal }),
  });

  // Set once the group is deleted, so its cached data is dropped as the page goes away. Dropping it
  // any earlier would make this page, which re-renders once more before the navigation lands,
  // fetch the deleted group again.
  const deletedRef = useRef(false);
  useEffect(
    () => () => {
      if (deletedRef.current) queryClient.removeQueries({ queryKey: groupKeys.detail(groupId) });
    },
    [queryClient, groupId],
  );

  const deleteMutation = useMutation({
    mutationFn: () => deleteGroup(groupId),
    onSuccess: () => {
      deletedRef.current = true;
      queryClient.invalidateQueries({ queryKey: GROUPS_KEY, exact: true });
      toast.success(`Deleted ${groupQuery.data?.name ?? 'the group'}`);
      navigate('/', { replace: true });
    },
  });

  const group = groupQuery.data;
  useDocumentTitle(group?.name ?? 'Group');

  if (groupQuery.isPending) return <PageSpinner label="Loading the group" />;
  if (groupQuery.isError) {
    // 404: not this user's group (or deleted); 400: the id in the URL isn't a valid id.
    if ([400, 404].includes(groupQuery.error.status)) return <GroupNotFound />;
    return (
      <div className="container">
        <EmptyState
          title="We couldn't load this group"
          headingLevel={1}
          action={
            <button type="button" className="btn btn-primary" onClick={() => groupQuery.refetch()}>
              Try again
            </button>
          }
        >
          <p>{groupQuery.error.message}</p>
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="container group-page">
      <GroupHeader
        group={group}
        summary={summaryQuery.data}
        onAddExpense={() => setExpenseForm({ expense: null })}
        onEdit={() => setEditing(true)}
        onDelete={() => {
          deleteMutation.reset();
          setConfirmingDelete(true);
        }}
      />

      <div className="group-layout">
        <div className="group-main">
          <ExpenseList
            group={group}
            onAddExpense={() => setExpenseForm({ expense: null })}
            onEditExpense={(expense) => setExpenseForm({ expense })}
          />
        </div>
        <aside className="group-sidebar" aria-label="Balances and members" />
      </div>

      {editing && <EditGroupModal group={group} onClose={() => setEditing(false)} />}
      {expenseForm && (
        <ExpenseFormModal
          key={expenseForm.expense?.id ?? 'new'}
          group={group}
          expense={expenseForm.expense}
          onClose={() => setExpenseForm(null)}
        />
      )}

      <ConfirmDialog
        open={confirmingDelete}
        title={`Delete ${group.name}?`}
        confirmLabel="Delete group"
        onConfirm={() => deleteMutation.mutate()}
        onClose={() => setConfirmingDelete(false)}
        pending={deleteMutation.isPending}
        error={deleteMutation.error?.message}
      >
        <p>
          This deletes the group with all {plural(summaryQuery.data?.expenseCount ?? 0, 'expense')} and its payment
          history, for good. It can't be undone.
        </p>
      </ConfirmDialog>
    </div>
  );
}
