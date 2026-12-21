import { Settlement } from '../models/Settlement.js';
import { ApiError } from '../utils/ApiError.js';
import { startOfTodayUTC } from '../utils/date.js';
import { touchGroup } from './group.service.js';

export function listSettlements(group) {
  return Settlement.find({ group: group._id }).sort({ date: -1, createdAt: -1, _id: -1 });
}

/** Record that one member paid another back. The validator has already checked that from !== to. */
export async function createSettlement(group, { from, to, amount, date, note }, userId) {
  if (!group.hasMember(from)) throw ApiError.invalidField('from', 'The payer must be a member of this group');
  if (!group.hasMember(to)) throw ApiError.invalidField('to', 'The receiver must be a member of this group');

  const settlement = await Settlement.create({
    group: group._id,
    from,
    to,
    amount,
    date: date ?? startOfTodayUTC(),
    note,
    createdBy: userId,
  });
  await touchGroup(group._id);
  return settlement;
}

export async function deleteSettlement(group, settlementId) {
  const deleted = await Settlement.findOneAndDelete({ _id: settlementId, group: group._id });
  if (!deleted) throw ApiError.notFound('Settlement not found');
  await touchGroup(group._id);
}
