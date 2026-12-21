import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { GROUPS_KEY, listGroups } from '../api/groups.js';
import { EmptyState } from '../components/EmptyState.jsx';
import { PlusIcon, UsersIcon } from '../components/Icons.jsx';
import { NewGroupModal } from '../components/NewGroupModal.jsx';
import { PageSpinner } from '../components/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { formatMoney } from '../lib/money.js';
import { useDocumentTitle } from '../lib/useDocumentTitle.js';
import './Dashboard.css';

const MEMBERS_SHOWN = 3;

const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;

function memberSummary(members) {
  const names = members.map((member) => member.name);
  const shown = names.slice(0, MEMBERS_SHOWN).join(', ');
  const more = names.length - MEMBERS_SHOWN;
  return more > 0 ? `${shown} +${more} more` : shown;
}

function GroupCard({ group }) {
  const { totalSpent, expenseCount } = group.stats;
  return (
    <article className="group-card card">
      <div className="group-card-head">
        <h2 className="group-card-title">
          {/* The link's ::after covers the whole card, so the card is one big click target. */}
          <Link to={`/groups/${group.id}`} className="group-card-link">
            {group.name}
          </Link>
        </h2>
        <span className="group-card-currency">{group.currency}</span>
      </div>

      {group.description && <p className="group-card-description">{group.description}</p>}

      <div className="group-card-total">
        <span className="group-card-label">Total spent</span>
        <span className="group-card-amount">{formatMoney(totalSpent, group.currency)}</span>
      </div>

      <div className="group-card-footer">
        <p className="group-card-members">
          <UsersIcon width={16} height={16} />
          <span>{memberSummary(group.members)}</span>
        </p>
        <p className="group-card-counts">
          {plural(group.members.length, 'member')} · {plural(expenseCount, 'expense')}
        </p>
      </div>
    </article>
  );
}

export default function Dashboard() {
  useDocumentTitle('Your groups');
  const { user } = useAuth();
  const [creating, setCreating] = useState(false);
  const groups = useQuery({ queryKey: GROUPS_KEY, queryFn: ({ signal }) => listGroups({ signal }) });

  const openNewGroup = () => setCreating(true);
  const firstName = user?.name.split(/\s+/)[0];

  let content;
  if (groups.isPending) {
    content = <PageSpinner label="Loading your groups" />;
  } else if (groups.isError) {
    content = (
      <EmptyState
        title="We couldn't load your groups"
        action={
          <button type="button" className="btn btn-primary" onClick={() => groups.refetch()}>
            Try again
          </button>
        }
      >
        <p>{groups.error.message}</p>
      </EmptyState>
    );
  } else if (groups.data.length === 0) {
    content = (
      <EmptyState
        icon={<UsersIcon width={32} height={32} />}
        title="No groups yet"
        action={
          <button type="button" className="btn btn-primary" onClick={openNewGroup}>
            <PlusIcon />
            Create your first group
          </button>
        }
      >
        <p>Make a group for a trip, your flat or a night out, add the people in it, and FairShare works out who owes whom.</p>
      </EmptyState>
    );
  } else {
    content = (
      <ul className="group-grid" aria-label="Groups">
        {groups.data.map((group) => (
          <li key={group.id}>
            <GroupCard group={group} />
          </li>
        ))}
      </ul>
    );
  }

  return (
    <div className="container">
      <header className="page-header">
        <div>
          <h1>Your groups</h1>
          {firstName && <p className="page-subtitle">Hi {firstName}, here's where everything stands.</p>}
        </div>
        {groups.data?.length > 0 && (
          <button type="button" className="btn btn-primary" onClick={openNewGroup}>
            <PlusIcon />
            New group
          </button>
        )}
      </header>

      {content}

      {creating && <NewGroupModal onClose={() => setCreating(false)} />}
    </div>
  );
}
