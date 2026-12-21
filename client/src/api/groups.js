import { api } from './client.js';

/** React Query key for the dashboard's list; invalidate it after anything that changes a group. */
export const GROUPS_KEY = ['groups'];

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
