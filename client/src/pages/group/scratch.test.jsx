// Temporary check for the "Expenses list with search, filters and pagination" task; deleted straight after.
import { QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import App from '../../App.jsx';
import { ToastProvider } from '../../components/Toasts.jsx';
import { AuthProvider } from '../../context/AuthContext.jsx';
import { createQueryClient } from '../../lib/queryClient.js';

const json = (status, body) => new Response(body === undefined ? null : JSON.stringify(body), { status });
const me = { id: 'u1', name: 'Prerna', email: 'p@example.com' };
const members = [{ id: 'm1', name: 'Prerna' }, { id: 'm2', name: 'Asha' }, { id: 'm3', name: 'Rohan' }];

/** 21 expenses on distinct days, newest = index 0; every 4th is a taxi (travel) paid by Asha. */
function makeExpenses(count) {
  return Array.from({ length: count }, (_, i) => ({
    id: `e${i + 1}`,
    description: i % 4 === 0 ? `Taxi ${i + 1}` : `Dinner ${i + 1}`,
    amount: 10000 + i,
    category: i % 4 === 0 ? 'travel' : 'food',
    paidBy: i % 4 === 0 ? 'm2' : 'm1',
    splitType: 'equal',
    splits: members.map((m) => ({ member: m.id, amount: 0 })),
    date: new Date(Date.UTC(2026, 11, 21 - i)).toISOString(),
  }));
}

function fakeApi(count = 21) {
  const state = { expenses: makeExpenses(count) };
  const fetch = vi.fn(async (url, init = {}) => {
    const [path, search] = url.split('?');
    const key = `${init.method ?? 'GET'} ${path}`;
    if (key === 'GET /api/auth/me') return json(200, { user: me });
    if (key === 'GET /api/groups') return json(200, { groups: [] });
    if (key === 'GET /api/groups/g1') return json(200, { group: { id: 'g1', name: 'Goa Trip', description: '', currency: 'INR', members } });
    if (key === 'GET /api/groups/g1/summary') return json(200, { summary: { currency: 'INR', totalSpent: 0, expenseCount: state.expenses.length, balances: [], suggestedSettlements: [], byCategory: [] } });
    if (key === 'GET /api/groups/g1/expenses') {
      const params = new URLSearchParams(search);
      const page = Number(params.get('page') ?? 1);
      const limit = Number(params.get('limit') ?? 20);
      let items = state.expenses;
      if (params.get('q')) items = items.filter((e) => e.description.toLowerCase().includes(params.get('q').toLowerCase()));
      if (params.get('category')) items = items.filter((e) => e.category === params.get('category'));
      if (params.get('paidBy')) items = items.filter((e) => e.paidBy === params.get('paidBy'));
      return json(200, { items: items.slice((page - 1) * limit, page * limit), pagination: { page, limit, total: items.length, totalPages: Math.ceil(items.length / limit) } });
    }
    const del = /^DELETE \/api\/groups\/g1\/expenses\/(\w+)$/.exec(key);
    if (del) {
      state.expenses = state.expenses.filter((e) => e.id !== del[1]);
      return json(204);
    }
    return json(501, { error: { message: `No fake route for ${key}` } });
  });
  vi.stubGlobal('fetch', fetch);
  return { state, requests: () => fetch.mock.calls.map(([url, init]) => `${init?.method ?? 'GET'} ${url}`) };
}

function renderGroup() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/groups/g1']}>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('list', { name: 'Expenses' })).getAllByRole('listitem');
const descriptions = () => rows().map((row) => row.querySelector('.expense-description').textContent);

it('pages through expenses, newest first, 10 a page', async () => {
  const user = userEvent.setup();
  const api = fakeApi(21);
  renderGroup();

  await waitFor(() => expect(rows()).toHaveLength(10));
  expect(screen.getByText('1–10 of 21 expenses')).toBeInTheDocument();
  expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();
  expect(descriptions()[0]).toBe('Taxi 1');
  expect(rows()[0]).toHaveTextContent('Taxi 1Travel · Paid by Asha · 21 Dec 2026₹100.00');
  expect(rows()[1]).toHaveTextContent('Dinner 2Food & drink · Paid by Prerna · 20 Dec 2026₹100.01');
  expect(within(rows()[0]).getByRole('button', { name: 'Delete Taxi 1' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Previous' })).toBeDisabled();

  await user.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(descriptions()[0]).toBe('Dinner 11'));
  expect(screen.getByText('11–20 of 21 expenses')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(descriptions()).toEqual(['Taxi 21']));
  expect(screen.getByRole('button', { name: 'Next' })).toBeDisabled();
  expect(api.requests().filter((r) => r.startsWith('GET /api/groups/g1/expenses'))).toEqual([
    'GET /api/groups/g1/expenses?page=1&limit=10',
    'GET /api/groups/g1/expenses?page=2&limit=10',
    'GET /api/groups/g1/expenses?page=3&limit=10',
  ]);

  // Deleting the only expense on page 3 lands on page 2, and refreshes the summary too.
  await user.click(screen.getByRole('button', { name: 'Delete Taxi 21' }));
  const dialog = screen.getByRole('dialog', { name: 'Delete Taxi 21?' });
  expect(dialog).toHaveTextContent('₹100.20 paid by Asha on 1 Dec 2026');
  await user.click(within(dialog).getByRole('button', { name: 'Delete expense' }));
  expect(await screen.findByText('Deleted Taxi 21')).toBeInTheDocument();
  await waitFor(() => expect(screen.getByText('Page 2 of 2')).toBeInTheDocument());
  await waitFor(() => expect(descriptions()[0]).toBe('Dinner 11'));
  expect(screen.getByText('11–20 of 20 expenses')).toBeInTheDocument();
  expect(api.requests().filter((r) => r === 'GET /api/groups/g1/summary').length).toBeGreaterThanOrEqual(2);
});

it('search waits for typing to stop, filters reset the page, and Clear brings everything back', async () => {
  const user = userEvent.setup();
  const api = fakeApi(21);
  renderGroup();
  await waitFor(() => expect(rows()).toHaveLength(10));
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await waitFor(() => expect(screen.getByText('Page 2 of 3')).toBeInTheDocument());

  await user.type(screen.getByRole('searchbox', { name: 'Search expenses' }), 'taxi');
  await waitFor(() => expect(screen.getByText('6 matches')).toBeInTheDocument());
  expect(descriptions()).toEqual(['Taxi 1', 'Taxi 5', 'Taxi 9', 'Taxi 13', 'Taxi 17', 'Taxi 21']);
  const searches = api.requests().filter((r) => r.includes('q='));
  expect(searches).toEqual(['GET /api/groups/g1/expenses?page=1&limit=10&q=taxi']);
  expect(screen.queryByRole('navigation', { name: 'Expense pages' })).not.toBeInTheDocument();

  await user.selectOptions(screen.getByLabelText('Paid by'), 'Prerna');
  await waitFor(() => expect(screen.getByText('No expenses match these filters.')).toBeInTheDocument());
  expect(screen.getByText('No matches')).toBeInTheDocument();
  await user.click(screen.getByRole('button', { name: 'Clear filters' }));
  await waitFor(() => expect(screen.getByText('1–10 of 21 expenses')).toBeInTheDocument());
  expect(screen.getByRole('searchbox', { name: 'Search expenses' })).toHaveValue('');

  await user.selectOptions(screen.getByLabelText('Category'), 'Travel');
  await waitFor(() => expect(screen.getByText('6 matches')).toBeInTheDocument());
  expect(api.requests().at(-1)).toBe('GET /api/groups/g1/expenses?page=1&limit=10&category=travel');
});

it('an empty group says so', async () => {
  fakeApi(0);
  renderGroup();
  expect(await screen.findByText(/No expenses yet/)).toBeInTheDocument();
  expect(screen.queryByRole('navigation', { name: 'Expense pages' })).not.toBeInTheDocument();
});
