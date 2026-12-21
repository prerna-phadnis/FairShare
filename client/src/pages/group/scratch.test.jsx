// Temporary check for the "Group page shell, header, edit and delete group" task; deleted straight after.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import App from '../../App.jsx';
import { ToastProvider } from '../../components/Toasts.jsx';
import { AuthProvider } from '../../context/AuthContext.jsx';
import { createQueryClient } from '../../lib/queryClient.js';

const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status: status });
const me = { id: 'u1', name: 'Prerna', email: 'p@example.com' };

function fakeApi(overrides = {}) {
  const state = {
    group: { id: 'g1', name: 'Goa Trip', description: 'Beach week', currency: 'INR', members: [{ id: 'm1', name: 'Prerna' }, { id: 'm2', name: 'Asha' }, { id: 'm3', name: 'Rohan' }] },
    summary: { currency: 'INR', totalSpent: 125050, expenseCount: 2, balances: [], suggestedSettlements: [], byCategory: [] },
  };
  const handlers = {
    'GET /api/auth/me': () => json(200, { user: me }),
    'GET /api/groups': () => json(200, { groups: [] }),
    'GET /api/groups/g1': () => json(200, { group: state.group }),
    'GET /api/groups/g1/summary': () => json(200, { summary: state.summary }),
    'PATCH /api/groups/g1': (init) => {
      Object.assign(state.group, JSON.parse(init.body));
      return json(200, { group: state.group });
    },
    'DELETE /api/groups/g1': () => json(204),
    ...overrides,
  };
  const fetch = vi.fn(async (url, init = {}) => {
    const key = `${init.method ?? 'GET'} ${url.split('?')[0]}`;
    return handlers[key] ? handlers[key](init) : json(501, { error: { message: `No fake route for ${key}` } });
  });
  vi.stubGlobal('fetch', fetch);
  return { fetch, state, requests: () => fetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`) };
}

let lastClient;
function renderAt(path) {
  lastClient = createQueryClient();
  render(
    <QueryClientProvider client={lastClient}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('shows the header with total spent, and edits the group', async () => {
  const user = userEvent.setup();
  const api = fakeApi();
  renderAt('/groups/g1');

  expect(await screen.findByRole('heading', { level: 1, name: 'Goa Trip' })).toBeInTheDocument();
  expect(screen.getByText('Beach week')).toBeInTheDocument();
  expect(await screen.findByText('₹1,250.50')).toBeInTheDocument();
  const stats = screen.getByText('Total spent').closest('dl');
  expect(stats).toHaveTextContent('Total spent₹1,250.50Expenses2Members3');
  expect(screen.getByRole('link', { name: 'All groups' })).toHaveAttribute('href', '/');
  await waitFor(() => expect(document.title).toBe('Goa Trip · FairShare'));
  expect(screen.getByRole('complementary', { name: 'Balances and members' })).toBeInTheDocument();

  await user.click(screen.getByRole('button', { name: 'Edit group' }));
  const dialog = screen.getByRole('dialog', { name: 'Edit group' });
  const name = within(dialog).getByLabelText('Group name');
  expect(name).toHaveValue('Goa Trip');
  expect(name).toHaveFocus();
  expect(dialog).toHaveTextContent("Currency: INR · Indian Rupee. It can't be changed");
  await user.clear(name);
  await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
  expect(name).toHaveAccessibleDescription('Group name is required');
  await user.type(name, '  Goa 2026 ');
  await user.clear(within(dialog).getByLabelText('Description'));
  await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

  expect(await screen.findByText('Saved changes to Goa 2026')).toBeInTheDocument();
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(await screen.findByRole('heading', { level: 1, name: 'Goa 2026' })).toBeInTheDocument();
  expect(screen.queryByText('Beach week')).not.toBeInTheDocument();
  expect(api.requests()).toContain('PATCH /api/groups/g1');
  expect(JSON.parse(api.fetch.mock.calls.find(([, init]) => init?.method === 'PATCH')[1].body)).toEqual({ name: 'Goa 2026', description: '' });
  // The group and summary were refetched after the change.
  expect(api.requests().filter((r) => r === 'GET /api/groups/g1')).toHaveLength(2);
  expect(api.requests().filter((r) => r === 'GET /api/groups/g1/summary')).toHaveLength(2);
});

it('delete: Cancel keeps the group; a failure shows in the dialog; success goes to the dashboard', async () => {
  const user = userEvent.setup();
  let fail = true;
  const api = fakeApi({ 'DELETE /api/groups/g1': () => (fail ? json(500, { error: { message: 'Database is down' } }) : json(204)) });
  renderAt('/groups/g1');
  await screen.findByRole('heading', { level: 1, name: 'Goa Trip' });
  await screen.findByText('₹1,250.50');

  await user.click(screen.getByRole('button', { name: 'Delete group' }));
  let dialog = screen.getByRole('dialog', { name: 'Delete Goa Trip?' });
  expect(dialog).toHaveTextContent('This deletes the group with all 2 expenses and its payment history');
  expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  expect(api.requests()).not.toContain('DELETE /api/groups/g1');

  await user.click(screen.getByRole('button', { name: 'Delete group' }));
  dialog = screen.getByRole('dialog', { name: 'Delete Goa Trip?' });
  await user.click(within(dialog).getByRole('button', { name: 'Delete group' }));
  const alert = await within(dialog).findByRole('alert');
  expect(alert).toHaveTextContent('Database is down');
  expect(alert).toHaveFocus();

  fail = false;
  await user.click(within(dialog).getByRole('button', { name: 'Delete group' }));
  expect(await screen.findByRole('heading', { name: 'Your groups' })).toBeInTheDocument();
  expect(screen.getByText('Deleted Goa Trip')).toBeInTheDocument();
  expect(api.requests().filter((r) => r === 'DELETE /api/groups/g1')).toHaveLength(2);
  // The deleted group's own data isn't fetched again after leaving.
  const getsAfterDelete = api.requests().slice(api.requests().lastIndexOf('DELETE /api/groups/g1') + 1);
  expect(getsAfterDelete.filter((r) => r.startsWith('GET /api/groups/g1'))).toEqual([]);
  expect(lastClient.getQueryCache().findAll({ queryKey: ['groups', 'g1'] })).toEqual([]);
});

it.each([
  [404, 'Group not found'],
  [400, 'Group is not a valid id'],
])('a %i shows "Group not found"', async (status, message) => {
  fakeApi({ 'GET /api/groups/g1': () => json(status, { error: { message } }), 'GET /api/groups/g1/summary': () => json(status, { error: { message } }) });
  renderAt('/groups/g1');
  expect(await screen.findByRole('heading', { level: 1, name: 'Group not found' })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Back to your groups' })).toHaveAttribute('href', '/');
});
