import { describe, expect, it } from 'vitest';
import { Expense } from '../../src/models/Expense.js';
import { createAgent, createExpense, createGroup } from '../helpers.js';

/** An owner with a group of Prerna, Asha and Rohan, plus a member of another group ("outsider"). */
async function setup() {
  const owner = await createAgent({ name: 'Prerna' });
  const group = await createGroup(owner, { members: ['Asha', 'Rohan'] });
  const otherGroup = await createGroup(owner, { name: 'Other', members: ['Zed'] });
  const [P, A, R] = group.members.map((member) => member.id);
  const outsider = otherGroup.members[1].id;
  return { owner, group, otherGroup, P, A, R, outsider, url: `/api/groups/${group.id}/expenses` };
}

const CHOOSE_SOMEONE = 'Choose at least one person to split with';
/** A stored document exactly as the API would send it (ObjectIds and dates become strings). */
const asJson = (document) => JSON.parse(JSON.stringify(document));
const shareAmounts = (expense) => expense.splits.map((split) => split.amount);
const descriptions = (res) => res.body.items.map((expense) => expense.description);

describe('empty splits (regression: the message used to be reported twice)', () => {
  it.each(['post', 'put'])('%s with "splits": [] reports the message exactly once', async (method) => {
    const { owner, group, P, url } = await setup();
    const existing = await createExpense(owner, group);
    const target = method === 'post' ? url : `${url}/${existing.id}`;

    const res = await owner[method](target).send({ description: 'Dinner', amount: 30000, paidBy: P, splitType: 'equal', splits: [] });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: 'splits', message: CHOOSE_SOMEONE }]);
  });

  it('still reports it (once) when another field is invalid too', async () => {
    const { owner, P, url } = await setup();

    const res = await owner.post(url).send({ description: 'Dinner', paidBy: P, splitType: 'equal', splits: [] });

    expect(res.status).toBe(400);
    const messages = res.body.error.details.map((detail) => detail.message);
    expect(messages.filter((message) => message === CHOOSE_SOMEONE)).toHaveLength(1);
    expect(res.body.error.details.map((detail) => detail.field)).toContain('amount');
  });
});

describe('stored shares', () => {
  it('equal: the leftover paise go to the first members (100.00 / 3 = 33.34, 33.33, 33.33)', async () => {
    const { owner, group, P, A, R } = await setup();
    const expense = await createExpense(owner, group, {
      amount: 10000,
      splitType: 'equal',
      splits: [{ member: P }, { member: A }, { member: R }],
    });

    expect(expense.splits).toEqual([
      { member: P, amount: 3334 },
      { member: A, amount: 3333 },
      { member: R, amount: 3333 },
    ]);
    expect(asJson(await Expense.findById(expense.id)).splits).toEqual(expense.splits);
  });

  it('exact: the shares are stored as given', async () => {
    const { owner, group, P, R } = await setup();
    const expense = await createExpense(owner, group, {
      amount: 5000,
      splitType: 'exact',
      splits: [{ member: P, amount: 2000 }, { member: R, amount: 3000 }],
    });

    expect(expense.splits).toEqual([
      { member: P, amount: 2000 },
      { member: R, amount: 3000 },
    ]);
  });

  it('percentage: largest remainder (100.01 at 33.33/33.33/33.34 = 33.33, 33.33, 33.35), percentages kept', async () => {
    const { owner, group, P, A, R } = await setup();
    const expense = await createExpense(owner, group, {
      amount: 10001,
      splitType: 'percentage',
      splits: [{ member: P, percentage: 33.33 }, { member: A, percentage: 33.33 }, { member: R, percentage: 33.34 }],
    });

    expect(expense.splits).toEqual([
      { member: P, amount: 3333, percentage: 33.33 },
      { member: A, amount: 3333, percentage: 33.33 },
      { member: R, amount: 3335, percentage: 33.34 },
    ]);
  });
});

describe('validation', () => {
  const valid = ({ P, A }) => ({ description: 'Dinner', amount: 30000, paidBy: P, splitType: 'equal', splits: [{ member: P }, { member: A }] });

  it.each([
    ['a payer from another group', ({ outsider }) => ({ paidBy: outsider }), 'paidBy', 'The payer must be a member of this group'],
    [
      'a split member from another group',
      ({ P, outsider }) => ({ splits: [{ member: P }, { member: outsider }] }),
      'splits',
      'Everyone in the split must be a member of this group',
    ],
    [
      'exact shares that do not add up to the amount',
      ({ P, A }) => ({ splitType: 'exact', splits: [{ member: P, amount: 10000 }, { member: A, amount: 10000 }] }),
      'splits',
      'Shares are 100.00 short of the total',
    ],
    [
      'percentages that do not add up to 100',
      ({ P, A }) => ({ splitType: 'percentage', splits: [{ member: P, percentage: 60 }, { member: A, percentage: 30 }] }),
      'splits',
      'Percentages add up to 90%, they must add up to 100%',
    ],
    ['a date in the future', () => ({ date: '2999-01-01' }), 'date', 'Date cannot be in the future'],
    ['a decimal amount', () => ({ amount: 100.5 }), 'amount', 'Amount must be a whole number of paise/cents'],
  ])('rejects %s: 400 on the field, nothing saved', async (_case, change, field, message) => {
    const context = await setup();

    const res = await context.owner.post(context.url).send({ ...valid(context), ...change(context) });

    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual({ field, message });
    expect(await Expense.countDocuments({ group: context.group.id })).toBe(0);
  });

  it('ignores unknown and server-owned fields in the body', async () => {
    const context = await setup();
    const someoneElse = await createAgent();

    const res = await context.owner.post(context.url).send({
      ...valid(context),
      _id: '000000000000000000000000',
      group: context.otherGroup.id,
      createdBy: someoneElse.user.id,
      isSettled: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.expense.id).not.toBe('000000000000000000000000');
    expect(res.body.expense.group).toBe(context.group.id);
    expect(res.body.expense.createdBy).toBe(context.owner.user.id);
    expect(res.body.expense).not.toHaveProperty('isSettled');
  });
});

describe('update and delete', () => {
  it('PUT replaces the expense, recomputes the shares and keeps the stored date when none is sent', async () => {
    const { owner, group, url, P, A, R } = await setup();
    const original = await createExpense(owner, group, { date: '2026-03-14' });

    const res = await owner.put(`${url}/${original.id}`).send({
      description: 'Dinner (edited)',
      amount: 10001,
      category: 'food',
      paidBy: A,
      splitType: 'percentage',
      splits: [{ member: P, percentage: 33.33 }, { member: A, percentage: 33.33 }, { member: R, percentage: 33.34 }],
    });

    expect(res.status).toBe(200);
    expect(res.body.expense).toMatchObject({
      id: original.id,
      description: 'Dinner (edited)',
      amount: 10001,
      paidBy: A,
      splitType: 'percentage',
      date: '2026-03-14T00:00:00.000Z',
      createdBy: owner.user.id,
    });
    expect(shareAmounts(res.body.expense)).toEqual([3333, 3333, 3335]);
    expect(await Expense.countDocuments({ group: group.id })).toBe(1);
  });

  it('PUT with a date changes the date', async () => {
    const { owner, group, url, P } = await setup();
    const original = await createExpense(owner, group, { date: '2026-03-14' });

    const res = await owner
      .put(`${url}/${original.id}`)
      .send({ description: 'Dinner', amount: 100, paidBy: P, splitType: 'equal', splits: [{ member: P }], date: '2026-04-01' });

    expect(res.status).toBe(200);
    expect(res.body.expense.date).toBe('2026-04-01T00:00:00.000Z');
  });

  it("an expense id under another group's URL is 404, and the expense is untouched", async () => {
    const { owner, otherGroup, url, P } = await setup();
    const foreign = await createExpense(owner, otherGroup);
    const body = { description: 'Moved?', amount: 100, paidBy: P, splitType: 'equal', splits: [{ member: P }] };

    const put = await owner.put(`${url}/${foreign.id}`).send(body);
    const del = await owner.delete(`${url}/${foreign.id}`);

    expect(put.status).toBe(404);
    expect(put.body.error.message).toBe('Expense not found');
    expect(del.status).toBe(404);
    expect(asJson(await Expense.findById(foreign.id))).toEqual(foreign);
  });

  it('an unknown expense id is 404 and a malformed one is 400', async () => {
    const { owner, url, P } = await setup();
    const body = { description: 'X', amount: 100, paidBy: P, splitType: 'equal', splits: [{ member: P }] };

    expect((await owner.put(`${url}/000000000000000000000000`).send(body)).status).toBe(404);
    expect((await owner.delete(`${url}/000000000000000000000000`)).status).toBe(404);
    expect((await owner.put(`${url}/not-an-id`).send(body)).status).toBe(400);
    expect((await owner.delete(`${url}/not-an-id`)).status).toBe(400);
  });

  it('DELETE: 204, then the expense is gone (a second delete is 404)', async () => {
    const { owner, group, url } = await setup();
    const expense = await createExpense(owner, group);

    expect((await owner.delete(`${url}/${expense.id}`)).status).toBe(204);
    expect((await owner.delete(`${url}/${expense.id}`)).status).toBe(404);
    expect(await Expense.countDocuments({ group: group.id })).toBe(0);
  });
});

describe('listing', () => {
  it('pages 25 expenses at limit 10 as 10 / 10 / 5 / 0, newest date first, with no expense on two pages', async () => {
    const { owner, group, url } = await setup();
    // Created out of date order, so the order has to come from sorting.
    for (let index = 0; index < 25; index += 1) {
      const day = ((index * 7) % 25) + 1;
      await createExpense(owner, group, {
        description: `Day ${String(day).padStart(2, '0')}`,
        date: `2026-01-${String(day).padStart(2, '0')}`,
      });
    }

    const pages = [];
    for (const page of [1, 2, 3, 4]) {
      const res = await owner.get(`${url}?page=${page}&limit=10`);
      expect(res.status).toBe(200);
      expect(res.body.pagination).toEqual({ page, limit: 10, total: 25, totalPages: 3 });
      pages.push(res.body.items);
    }

    expect(pages.map((items) => items.length)).toEqual([10, 10, 5, 0]);
    const listed = pages.flat();
    expect(new Set(listed.map((expense) => expense.id)).size).toBe(25);
    const expected = Array.from({ length: 25 }, (_, index) => `Day ${String(25 - index).padStart(2, '0')}`);
    expect(listed.map((expense) => expense.description)).toEqual(expected);
  });

  it('lists expenses on the same date newest-created first', async () => {
    const { owner, group, url } = await setup();
    await createExpense(owner, group, { description: 'Earlier', date: '2026-02-01' });
    await createExpense(owner, group, { description: 'Later', date: '2026-02-01' });

    expect(descriptions(await owner.get(url))).toEqual(['Later', 'Earlier']);
  });

  it('filters by category and by payer, alone and combined', async () => {
    const { owner, group, url, P, A } = await setup();
    await createExpense(owner, group, { description: 'Food by P', category: 'food', paidBy: P });
    await createExpense(owner, group, { description: 'Food by A', category: 'food', paidBy: A });
    await createExpense(owner, group, { description: 'Taxi by A', category: 'travel', paidBy: A });

    expect(descriptions(await owner.get(`${url}?category=food`)).sort()).toEqual(['Food by A', 'Food by P']);
    expect(descriptions(await owner.get(`${url}?paidBy=${A}`)).sort()).toEqual(['Food by A', 'Taxi by A']);
    expect(descriptions(await owner.get(`${url}?category=food&paidBy=${A}`))).toEqual(['Food by A']);
    expect((await owner.get(`${url}?category=rent`)).body.pagination.total).toBe(0);
  });

  it('searches descriptions case-insensitively and matches regex characters literally', async () => {
    const { owner, group, url } = await setup();
    for (const description of ['Pizza (large)', 'Pizza large', 'Pizzas', 'Anything .* goes', 'Lunch']) {
      await createExpense(owner, group, { description });
    }
    const search = async (q) => descriptions(await owner.get(`${url}?q=${encodeURIComponent(q)}`)).sort();

    // As a raw regex, "pizza (large)" would also match "Pizza large", and ".*" would match everything.
    expect(await search('pizza (LARGE)')).toEqual(['Pizza (large)']);
    expect(await search('.*')).toEqual(['Anything .* goes']);
    expect(await search('PIZZA')).toEqual(['Pizza (large)', 'Pizza large', 'Pizzas']);
    expect(await search('sushi')).toEqual([]);
  });

  it.each(['limit=1000', 'page=0', 'category=bogus', 'paidBy=not-an-id'])('rejects ?%s with 400', async (query) => {
    const { owner, url } = await setup();
    expect((await owner.get(`${url}?${query}`)).status).toBe(400);
  });

  it('treats paidBy[$ne]=… as an unknown parameter (Express 5 simple query parser) and returns the unfiltered list', async () => {
    const { owner, group, url, P, A } = await setup();
    await createExpense(owner, group, { paidBy: P });
    await createExpense(owner, group, { paidBy: P });
    await createExpense(owner, group, { paidBy: A });

    const res = await owner.get(`${url}?paidBy[$ne]=${P}`);
    expect(res.status).toBe(200);
    expect(res.body.pagination.total).toBe(3);
    expect(res.body.items).toHaveLength(3);
  });
});
