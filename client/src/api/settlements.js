import { api } from './client.js';
import { groupPath } from './groups.js';

const settlementsPath = (groupId) => `${groupPath(groupId)}/settlements`;

/** Repayments recorded in the group, newest first. */
export async function listSettlements(groupId, { signal } = {}) {
  const { settlements } = await api.get(settlementsPath(groupId), { signal });
  return settlements;
}

/** @param {{ from: string, to: string, amount: number, date?: string, note?: string }} settlement */
export async function createSettlement(groupId, settlement) {
  const { settlement: created } = await api.post(settlementsPath(groupId), settlement);
  return created;
}

export function deleteSettlement(groupId, settlementId) {
  return api.delete(`${settlementsPath(groupId)}/${encodeURIComponent(settlementId)}`);
}
