import { MAX_MEMBERS_PER_GROUP } from '../config/constants.js';
import { Expense } from '../models/Expense.js';
import { Group } from '../models/Group.js';
import { Settlement } from '../models/Settlement.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';
import { buildLedger, netBalance, simplifyDebts } from './balance.service.js';

/** Same limit as the Group model's member name (account names may be up to 60 characters). */
const MEMBER_NAME_MAX_LENGTH = 40;

const sameName = (a, b) => a.toLowerCase() === b.toLowerCase();

const findMemberByName = (group, name) => group.members.find((member) => sameName(member.name, name));

/**
 * The user's groups, most recently updated first, each with { totalSpent, expenseCount }.
 * Expense changes bump the group's updatedAt, so this is "latest activity first".
 */
export async function listGroups(ownerId) {
  const groups = await Group.find({ owner: ownerId }).sort({ updatedAt: -1, _id: -1 });
  if (groups.length === 0) return [];

  const totals = await Expense.aggregate([
    { $match: { group: { $in: groups.map((group) => group._id) } } },
    { $group: { _id: '$group', totalSpent: { $sum: '$amount' }, expenseCount: { $sum: 1 } } },
  ]);
  const statsByGroup = new Map(
    totals.map(({ _id, totalSpent, expenseCount }) => [String(_id), { totalSpent, expenseCount }]),
  );

  return groups.map((group) => ({
    ...group.toJSON(),
    stats: statsByGroup.get(group.id) ?? { totalSpent: 0, expenseCount: 0 },
  }));
}

/** Create a group with the creator, under their account name, as its first member. */
export async function createGroup(ownerId, { name, description, currency, members }) {
  const owner = await User.findById(ownerId);
  if (!owner) throw ApiError.unauthorized();

  const creatorName = owner.name.slice(0, MEMBER_NAME_MAX_LENGTH).trim();
  const others = members.filter((memberName) => !sameName(memberName, creatorName));

  return Group.create({
    name,
    description,
    currency,
    owner: owner._id,
    members: [creatorName, ...others].map((memberName) => ({ name: memberName })),
  });
}

/** Who paid what, who owes whom, where the money went, and the fewest payments that settle the group. */
export async function getGroupSummary(group) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }, { amount: 1, paidBy: 1, splits: 1, category: 1 }).lean(),
    Settlement.find({ group: group._id }, { from: 1, to: 1, amount: 1 }).lean(),
  ]);

  const names = new Map(group.members.map((member) => [member.id, member.name]));
  const ledger = buildLedger([...names.keys()], expenses, settlements);
  const balances = [...ledger].map(([memberId, entry]) => ({
    memberId,
    // Members in use can't be removed, so the fallback is only a safety net.
    name: names.get(memberId) ?? 'Former member',
    paid: entry.paid,
    share: entry.share,
    net: netBalance(entry),
  }));

  const spentByCategory = new Map();
  for (const { category, amount } of expenses) {
    spentByCategory.set(category, (spentByCategory.get(category) ?? 0) + amount);
  }
  const byCategory = [...spentByCategory]
    .map(([category, amount]) => ({ category, amount }))
    .sort((a, b) => b.amount - a.amount || a.category.localeCompare(b.category));

  return {
    currency: group.currency,
    totalSpent: expenses.reduce((total, expense) => total + expense.amount, 0),
    expenseCount: expenses.length,
    balances,
    suggestedSettlements: simplifyDebts(balances.map((balance) => [balance.memberId, balance.net])),
    byCategory,
  };
}

/**
 * Mark the group as just active, so the dashboard lists it first.
 * Called after every change to its expenses or settlements.
 */
export async function touchGroup(groupId) {
  await Group.updateOne({ _id: groupId }, { $set: { updatedAt: new Date() } }, { timestamps: false });
}

/** Only name and description can change: amounts are stored in the group's currency. */
export async function updateGroup(group, { name, description }) {
  if (name !== undefined) group.name = name;
  if (description !== undefined) group.description = description;
  await group.save();
  return group;
}

export async function deleteGroup(group) {
  // There are no transactions (they need a replica set), so the children go first: if this fails
  // part-way, the group is still visible and can be deleted again, rather than leaving orphans.
  await Promise.all([Expense.deleteMany({ group: group._id }), Settlement.deleteMany({ group: group._id })]);
  await group.deleteOne();
}

export async function addMember(group, name) {
  const existing = findMemberByName(group, name);
  if (existing) throw ApiError.conflict(`${existing.name} is already a member of this group`);
  if (group.members.length >= MAX_MEMBERS_PER_GROUP) {
    throw ApiError.badRequest(`A group can have at most ${MAX_MEMBERS_PER_GROUP} members`);
  }

  group.members.push({ name });
  await group.save();
  return group;
}

/** Members who appear in an expense or a settlement can't be removed, or the balances would break. */
export async function removeMember(group, memberId) {
  const member = group.members.id(memberId);
  if (!member) throw ApiError.notFound('Member not found');
  if (group.members.length === 1) throw ApiError.badRequest('A group needs at least one member');

  const [inExpenses, inSettlements] = await Promise.all([
    Expense.exists({ group: group._id, $or: [{ paidBy: member._id }, { 'splits.member': member._id }] }),
    Settlement.exists({ group: group._id, $or: [{ from: member._id }, { to: member._id }] }),
  ]);
  if (inExpenses || inSettlements) {
    const usedIn = [inExpenses && 'expenses', inSettlements && 'settlements'].filter(Boolean).join(' and ');
    throw ApiError.conflict(
      `${member.name} can't be removed because they appear in this group's ${usedIn}. Edit or delete those first.`,
    );
  }

  group.members.pull(member._id);
  await group.save();
  return group;
}
