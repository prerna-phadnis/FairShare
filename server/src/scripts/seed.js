/**
 * Recreate the demo account and its data: `npm run seed -w server`.
 *
 * Safe to run any number of times: it removes only the demo user's own groups (with their expenses
 * and settlements) and account, then builds them again through the same Zod schemas and services
 * the API uses, so the demo data follows exactly the API's rules. Amounts are in paise.
 */
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { env } from '../config/env.js';
import { Group } from '../models/Group.js';
import { User } from '../models/User.js';
import * as authService from '../services/auth.service.js';
import * as expenseService from '../services/expense.service.js';
import * as groupService from '../services/group.service.js';
import * as settlementService from '../services/settlement.service.js';
import { startOfTodayUTC } from '../utils/date.js';
import { expenseBodySchema } from '../validators/expense.validators.js';
import { createGroupSchema } from '../validators/group.validators.js';
import { settlementBodySchema } from '../validators/settlement.validators.js';

const DEMO_USER = { name: 'Aarav', email: 'demo@fairshare.app', password: 'Demo@1234' };

const DAY_MS = 24 * 60 * 60 * 1000;
const dateDaysAgo = (days) => new Date(startOfTodayUTC().getTime() - days * DAY_MS);

const equal = (...names) => ({ splitType: 'equal', splits: names.map((name) => ({ name })) });
const exact = (amounts) => ({
  splitType: 'exact',
  splits: Object.entries(amounts).map(([name, amount]) => ({ name, amount })),
});
const byPercentage = (percentages) => ({
  splitType: 'percentage',
  splits: Object.entries(percentages).map(([name, percentage]) => ({ name, percentage })),
});

// Flat 302 is created first so that Goa Trip, the richer example, tops the dashboard.
const DEMO_GROUPS = [
  {
    name: 'Flat 302',
    description: 'Rent and bills for the flat',
    currency: 'INR',
    members: ['Ishaan', 'Tara'],
    expenses: [
      { description: 'Monthly rent', amount: 4_500_000, category: 'rent', paidBy: 'Aarav', daysAgo: 20, ...equal('Aarav', 'Ishaan', 'Tara') }, // ₹45,000
      { description: 'Electricity bill', amount: 234_000, category: 'utilities', paidBy: 'Ishaan', daysAgo: 12, ...equal('Aarav', 'Ishaan', 'Tara') }, // ₹2,340
      { description: 'Wi-Fi', amount: 99_900, category: 'utilities', paidBy: 'Tara', daysAgo: 10, ...equal('Aarav', 'Ishaan', 'Tara') }, // ₹999
      { description: 'Weekly groceries', amount: 287_540, category: 'groceries', paidBy: 'Tara', daysAgo: 5, ...exact({ Aarav: 100_000, Ishaan: 87_540, Tara: 100_000 }) }, // ₹2,875.40
      { description: 'Cooking gas cylinder', amount: 110_000, category: 'utilities', paidBy: 'Aarav', daysAgo: 2, ...byPercentage({ Aarav: 40, Ishaan: 30, Tara: 30 }) }, // ₹1,100
    ],
    settlements: [],
  },
  {
    name: 'Goa Trip',
    description: 'Long weekend in North Goa',
    currency: 'INR',
    members: ['Diya', 'Kabir', 'Meera'],
    expenses: [
      { description: 'Flights to Goa', amount: 2_400_000, category: 'travel', paidBy: 'Aarav', daysAgo: 26, ...equal('Aarav', 'Diya', 'Kabir', 'Meera') }, // ₹24,000
      { description: 'Villa, 3 nights', amount: 1_800_000, category: 'stay', paidBy: 'Kabir', daysAgo: 25, ...byPercentage({ Aarav: 30, Diya: 30, Kabir: 20, Meera: 20 }) }, // ₹18,000
      { description: 'Groceries for the villa', amount: 128_775, category: 'groceries', paidBy: 'Aarav', daysAgo: 25, ...equal('Aarav', 'Diya', 'Kabir', 'Meera') }, // ₹1,287.75
      { description: 'Beach shack dinner', amount: 345_050, category: 'food', paidBy: 'Diya', daysAgo: 24, ...equal('Aarav', 'Diya', 'Kabir', 'Meera') }, // ₹3,450.50
      { description: 'Scooter rental', amount: 210_000, category: 'travel', paidBy: 'Meera', daysAgo: 24, ...exact({ Aarav: 70_000, Kabir: 70_000, Meera: 70_000 }) }, // ₹2,100
      { description: 'Water sports at Calangute', amount: 600_000, category: 'entertainment', paidBy: 'Diya', daysAgo: 23, ...exact({ Diya: 200_000, Kabir: 200_000, Meera: 200_000 }) }, // ₹6,000
      { description: 'Seafood thali lunch', amount: 499_900, category: 'food', paidBy: 'Kabir', daysAgo: 22, ...byPercentage({ Aarav: 33.33, Kabir: 33.33, Meera: 33.34 }) }, // ₹4,999
      { description: 'Souvenirs at Anjuna market', amount: 85_000, category: 'shopping', paidBy: 'Meera', daysAgo: 21, ...exact({ Meera: 50_000, Diya: 35_000 }) }, // ₹850
    ],
    settlements: [{ from: 'Meera', to: 'Aarav', amount: 500_000, note: 'UPI', daysAgo: 18 }], // ₹5,000
  },
];

/** Delete the demo account with its groups, expenses and settlements. Nobody else's data is touched. */
async function removeDemoData() {
  const user = await User.findOne({ email: DEMO_USER.email });
  if (!user) return;
  for (const group of await Group.find({ owner: user._id })) await groupService.deleteGroup(group);
  await user.deleteOne();
}

async function createDemoGroup(owner, { expenses, settlements, ...details }) {
  const group = await groupService.createGroup(owner.id, createGroupSchema.parse(details));
  const memberId = (name) => {
    const member = group.members.find((candidate) => candidate.name === name);
    if (!member) throw new Error(`${group.name} has no member called ${name}`);
    return member.id;
  };

  for (const { daysAgo, paidBy, splits, ...expense } of expenses) {
    const body = expenseBodySchema.parse({
      ...expense,
      paidBy: memberId(paidBy),
      splits: splits.map(({ name, ...share }) => ({ member: memberId(name), ...share })),
      date: dateDaysAgo(daysAgo),
    });
    await expenseService.createExpense(group, body, owner.id);
  }
  for (const { daysAgo, from, to, ...settlement } of settlements) {
    const body = settlementBodySchema.parse({
      ...settlement,
      from: memberId(from),
      to: memberId(to),
      date: dateDaysAgo(daysAgo),
    });
    await settlementService.createSettlement(group, body, owner.id);
  }
  return group;
}

async function seed() {
  await removeDemoData();
  const owner = await authService.register(DEMO_USER);
  console.log('Seeded the demo account:');
  for (const definition of DEMO_GROUPS) {
    const group = await createDemoGroup(owner, definition);
    console.log(
      `  ${group.name}: ${group.members.length} members, ${definition.expenses.length} expenses, ` +
        `${definition.settlements.length} settlement(s)`,
    );
  }
  console.log(`Log in with ${DEMO_USER.email} / ${DEMO_USER.password}`);
}

try {
  await connectDatabase(env.MONGODB_URI);
  await seed();
} catch (error) {
  console.error('Seeding failed:', error);
  process.exitCode = 1;
} finally {
  await disconnectDatabase();
}
