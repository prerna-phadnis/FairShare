import { describe, expect, it } from 'vitest';
import { Settlement } from '../../src/models/Settlement.js';
import { createAgent, createExpense, createGroup, createSettlement, memberId } from '../helpers.js';

/** Deterministic PRNG (mulberry32), so a failing random case can be reproduced from its seed. */
function seededRandom(seed) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const summaryOf = async (agent, group) => {
  const res = await agent.get(`/api/groups/${group.id}/summary`);
  expect(res.status).toBe(200);
  return res.body.summary;
};
const netTotal = (summary) => summary.balances.reduce((sum, balance) => sum + balance.net, 0);

async function recordSuggestedSettlements(agent, group, summary) {
  for (const payment of summary.suggestedSettlements) await createSettlement(agent, group, payment);
}

describe('summary', () => {
  it('works out the hand-checked case: A +140.00, B 0, C -140.00, and one payment C -> A 140.00', async () => {
    const owner = await createAgent({ name: 'Asha' });
    const group = await createGroup(owner, { members: ['Bala', 'Chitra'] });
    const [A, B, C] = [memberId(group, 'Asha'), memberId(group, 'Bala'), memberId(group, 'Chitra')];

    // A pays 300.00, split equally between A, B and C.
    await createExpense(owner, group, {
      amount: 30000,
      category: 'food',
      paidBy: A,
      splitType: 'equal',
      splits: [{ member: A }, { member: B }, { member: C }],
    });
    // B pays 100.00, split exactly: A 60.00, C 40.00.
    await createExpense(owner, group, {
      amount: 10000,
      category: 'travel',
      paidBy: B,
      splitType: 'exact',
      splits: [{ member: A, amount: 6000 }, { member: C, amount: 4000 }],
    });

    expect(await summaryOf(owner, group)).toEqual({
      currency: 'INR',
      totalSpent: 40000,
      expenseCount: 2,
      balances: [
        { memberId: A, name: 'Asha', paid: 30000, share: 16000, net: 14000 },
        { memberId: B, name: 'Bala', paid: 10000, share: 10000, net: 0 },
        { memberId: C, name: 'Chitra', paid: 0, share: 14000, net: -14000 },
      ],
      suggestedSettlements: [{ from: C, to: A, amount: 14000 }],
      byCategory: [
        { category: 'food', amount: 30000 },
        { category: 'travel', amount: 10000 },
      ],
    });
  });

  it('after recording the suggested payment, every balance is 0 and nothing is left to suggest', async () => {
    const owner = await createAgent({ name: 'Asha' });
    const group = await createGroup(owner, { members: ['Bala', 'Chitra'] });
    const [A, B, C] = group.members.map((member) => member.id);
    await createExpense(owner, group, { amount: 30000, paidBy: A, splits: [{ member: A }, { member: B }, { member: C }] });
    await createExpense(owner, group, {
      amount: 10000,
      paidBy: B,
      splitType: 'exact',
      splits: [{ member: A, amount: 6000 }, { member: C, amount: 4000 }],
    });

    await recordSuggestedSettlements(owner, group, await summaryOf(owner, group));

    const after = await summaryOf(owner, group);
    expect(after.balances.map((balance) => balance.net)).toEqual([0, 0, 0]);
    expect(after.suggestedSettlements).toEqual([]);
    // Settlements move balances, not spending.
    expect(after.totalSpent).toBe(40000);
    expect(after.expenseCount).toBe(2);
  });

  it('nets always sum to 0 and the suggestions always clear them, over 5 random groups of mixed expenses and settlements (seed 2026)', async () => {
    const random = seededRandom(2026);
    const int = (n) => Math.floor(random() * n);
    const owner = await createAgent({ name: 'Prerna' });

    for (let round = 0; round < 5; round += 1) {
      const group = await createGroup(owner, { name: `Random ${round}`, members: ['Asha', 'Rohan', 'Kiran', 'Meera'] });
      const ids = group.members.map((member) => member.id);
      const pick = () => ids[int(ids.length)];

      for (let count = 0; count < 8; count += 1) {
        const amount = 100 + int(1_000_000);
        const people = ids.filter(() => random() < 0.7);
        const involved = people.length >= 2 ? people : ids.slice(0, 2);
        const kind = ['equal', 'exact', 'percentage'][count % 3];
        let splits = involved.map((member) => ({ member }));
        if (kind === 'exact') {
          const first = int(amount + 1);
          splits = involved.map((member, index) => ({
            member,
            amount: index === 0 ? first : index === 1 ? amount - first : 0,
          }));
        }
        if (kind === 'percentage') {
          const first = int(10_001) / 100;
          splits = involved.map((member, index) => ({
            member,
            percentage: index === 0 ? first : index === 1 ? Math.round((100 - first) * 100) / 100 : 0,
          }));
        }
        await createExpense(owner, group, { amount, paidBy: pick(), splitType: kind, splits });
      }
      for (let count = 0; count < 2; count += 1) {
        const from = pick();
        const to = ids.find((id) => id !== from);
        await createSettlement(owner, group, { from, to, amount: 1 + int(100_000) });
      }

      const summary = await summaryOf(owner, group);
      expect(netTotal(summary), `round ${round}`).toBe(0);
      expect(summary.suggestedSettlements.length, `round ${round}`).toBeLessThanOrEqual(ids.length - 1);

      await recordSuggestedSettlements(owner, group, summary);
      const after = await summaryOf(owner, group);
      expect(after.balances.every((balance) => balance.net === 0), `round ${round}`).toBe(true);
      expect(after.suggestedSettlements, `round ${round}`).toEqual([]);
    }
  });

  it('for a group with no activity: zero totals, zero balances, nothing to settle', async () => {
    const owner = await createAgent({ name: 'Prerna' });
    const group = await createGroup(owner, { members: ['Asha'], currency: 'EUR' });

    expect(await summaryOf(owner, group)).toEqual({
      currency: 'EUR',
      totalSpent: 0,
      expenseCount: 0,
      balances: group.members.map((member) => ({ memberId: member.id, name: member.name, paid: 0, share: 0, net: 0 })),
      suggestedSettlements: [],
      byCategory: [],
    });
  });
});

describe('settlements', () => {
  it('records a settlement: 201, date defaults to today (UTC midnight), note to "", group and createdBy set by the server', async () => {
    const owner = await createAgent();
    const someoneElse = await createAgent();
    const group = await createGroup(owner);
    const otherGroup = await createGroup(owner, { name: 'Other' });
    const [first, second] = group.members.map((member) => member.id);
    const now = new Date();
    const today = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())).toISOString();

    const res = await owner
      .post(`/api/groups/${group.id}/settlements`)
      .send({ from: second, to: first, amount: 2500, group: otherGroup.id, createdBy: someoneElse.user.id });

    expect(res.status).toBe(201);
    expect(res.body.settlement).toMatchObject({
      from: second,
      to: first,
      amount: 2500,
      note: '',
      date: today,
      group: group.id,
      createdBy: owner.user.id,
    });
  });

  it('lists settlements newest date first', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);
    const march = await createSettlement(owner, group, { date: '2026-03-01', note: 'March' });
    const november = await createSettlement(owner, group, { date: '2026-11-30', note: 'November' });
    const june = await createSettlement(owner, group, { date: '2026-06-15', note: 'June' });

    const res = await owner.get(`/api/groups/${group.id}/settlements`);
    expect(res.status).toBe(200);
    expect(res.body.settlements.map((settlement) => settlement.id)).toEqual([november.id, june.id, march.id]);
  });

  it.each([
    ['a settlement to yourself', (ids) => ({ from: ids.first, to: ids.first }), 'to', 'Payer and receiver must be different people'],
    ['a sender from another group', (ids) => ({ from: ids.outsider, to: ids.first }), 'from', 'The payer must be a member of this group'],
    ['a receiver from another group', (ids) => ({ from: ids.first, to: ids.outsider }), 'to', 'The receiver must be a member of this group'],
    ['a zero amount', (ids) => ({ from: ids.second, to: ids.first, amount: 0 }), 'amount', 'Amount must be greater than zero'],
    ['a decimal amount', (ids) => ({ from: ids.second, to: ids.first, amount: 10.5 }), 'amount', 'Amount must be a whole number of paise/cents'],
  ])('rejects %s: 400 on the field, nothing saved', async (_case, change, field, message) => {
    const owner = await createAgent();
    const group = await createGroup(owner);
    const otherGroup = await createGroup(owner, { name: 'Other', members: ['Zed'] });
    const ids = { first: group.members[0].id, second: group.members[1].id, outsider: otherGroup.members[1].id };

    const res = await owner.post(`/api/groups/${group.id}/settlements`).send({ amount: 1000, ...change(ids) });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({ field, message });
    expect(await Settlement.countDocuments({ group: group.id })).toBe(0);
  });

  it('deletes a settlement: 204, then 404; a malformed id is 400', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);
    const settlement = await createSettlement(owner, group);
    const url = `/api/groups/${group.id}/settlements`;

    expect((await owner.delete(`${url}/${settlement.id}`)).status).toBe(204);
    expect((await owner.delete(`${url}/${settlement.id}`)).status).toBe(404);
    expect((await owner.delete(`${url}/not-an-id`)).status).toBe(400);
    expect((await owner.get(url)).body.settlements).toEqual([]);
  });

  it("a settlement id under another group's URL is 404, and the settlement is untouched", async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);
    const otherGroup = await createGroup(owner, { name: 'Other' });
    const foreign = await createSettlement(owner, otherGroup);

    const res = await owner.delete(`/api/groups/${group.id}/settlements/${foreign.id}`);
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Settlement not found');
    expect((await owner.get(`/api/groups/${otherGroup.id}/settlements`)).body.settlements).toEqual([foreign]);
  });
});
