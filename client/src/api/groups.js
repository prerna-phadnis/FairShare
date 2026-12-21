import { api } from './client.js';

/** React Query key for the dashboard's list; invalidate it after anything that changes a group. */
export const GROUPS_KEY = ['groups'];

/**
 * Everything cached about one group lives under ['groups', groupId], so a single prefix
 * invalidation refreshes the group, its summary, its expenses (every page and filter) and its
 * settlements together.
 */
export const groupKeys = {
  list: GROUPS_KEY,
  detail: (groupId) => ['groups', groupId],
  summary: (groupId) => ['groups', groupId, 'summary'],
  expenses: (groupId, filters) => (filters ? ['groups', groupId, 'expenses', filters] : ['groups', groupId, 'expenses']),
  settlements: (groupId) => ['groups', groupId, 'settlements'],
};

/** After any change on the group page: refetch the group's data and the dashboard's totals. */
export function invalidateGroup(queryClient, groupId) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: groupKeys.detail(groupId) }),
    queryClient.invalidateQueries({ queryKey: GROUPS_KEY, exact: true }),
  ]);
}

export const groupPath = (groupId) => `/groups/${encodeURIComponent(groupId)}`;

/** The user's groups, most recently active first, each with stats: { totalSpent, expenseCount }. */
export async function listGroups({ signal } = {}) {
  const { groups } = await api.get('/groups', { signal });
  return groups;
}

/** @param {{ name: string, description?: string, currency?: string, members?: string[] }} group */
export async function createGroup(group) {
  const { group: created } = await api.post('/groups', group);
  return created;
}

export async function getGroup(groupId, { signal } = {}) {
  const { group } = await api.get(groupPath(groupId), { signal });
  return group;
}

/** Only name and description can change (amounts are stored in the group's currency). */
export async function updateGroup(groupId, { name, description }) {
  const { group } = await api.patch(groupPath(groupId), { name, description });
  return group;
}

export function deleteGroup(groupId) {
  return api.delete(groupPath(groupId));
}

/** { currency, totalSpent, expenseCount, balances, suggestedSettlements, byCategory } */
export async function getSummary(groupId, { signal } = {}) {
  const { summary } = await api.get(`${groupPath(groupId)}/summary`, { signal });
  return summary;
}

export async function addMember(groupId, name) {
  const { group } = await api.post(`${groupPath(groupId)}/members`, { name });
  return group;
}

export async function removeMember(groupId, memberId) {
  const { group } = await api.delete(`${groupPath(groupId)}/members/${encodeURIComponent(memberId)}`);
  return group;
}
