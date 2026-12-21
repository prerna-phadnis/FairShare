import { setTimeout as sleep } from 'node:timers/promises';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { Expense } from '../../src/models/Expense.js';
import { Settlement } from '../../src/models/Settlement.js';
import { app, createAgent, createExpense, createGroup, createSettlement, memberId } from '../helpers.js';

const names = (group) => group.members.map((member) => member.name);
const groupNames = async (agent) => (await agent.get('/api/groups')).body.groups.map((group) => group.name);

describe('group CRUD', () => {
  it('creates a group: 201, defaults applied, the creator added as the first member', async () => {
    const owner = await createAgent({ name: 'Prerna' });
    const res = await owner.post('/api/groups').send({ name: 'Goa Trip', members: ['Asha', 'Rohan'] });

    expect(res.status).toBe(201);
    expect(res.body.group).toMatchObject({ name: 'Goa Trip', description: '', currency: 'INR', owner: owner.user.id });
    expect(names(res.body.group)).toEqual(['Prerna', 'Asha', 'Rohan']);
    for (const member of res.body.group.members) {
      expect(member.id).toMatch(/^[a-f\d]{24}$/);
      expect(member).not.toHaveProperty('_id');
    }
  });

  it('lists only my own groups, each with { totalSpent, expenseCount }', async () => {
    const owner = await createAgent();
    const someoneElse = await createAgent();
    const mine = await createGroup(owner, { name: 'Mine' });
    await createGroup(someoneElse, { name: 'Theirs' });
    await createExpense(owner, mine, { amount: 12345 });

    const res = await owner.get('/api/groups');
    expect(res.status).toBe(200);
    expect(res.body.groups).toHaveLength(1);
    expect(res.body.groups[0]).toMatchObject({ id: mine.id, name: 'Mine', stats: { totalSpent: 12345, expenseCount: 1 } });
  });

  it('gets one group', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);

    const res = await owner.get(`/api/groups/${group.id}`);
    expect(res.status).toBe(200);
    expect(res.body.group).toEqual(group);
  });

  it('updates only the name and description', async () => {
    const owner = await createAgent();
    const someoneElse = await createAgent();
    const group = await createGroup(owner);

    const res = await owner.patch(`/api/groups/${group.id}`).send({
      name: 'Goa 2026',
      description: 'December trip',
      currency: 'USD',
      owner: someoneElse.user.id,
      members: [],
    });
    expect(res.status).toBe(200);
    expect(res.body.group).toMatchObject({ name: 'Goa 2026', description: 'December trip', currency: 'INR', owner: owner.user.id });
    expect(res.body.group.members).toEqual(group.members);
  });

  it('refuses an update with nothing to change: 400', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);

    const res = await owner.patch(`/api/groups/${group.id}`).send({});
    expect(res.status).toBe(400);
    expect(res.body.error.details).toEqual([{ field: null, message: 'Nothing to update' }]);
  });

  it('deletes a group: 204, then it is gone', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);

    expect((await owner.delete(`/api/groups/${group.id}`)).status).toBe(204);
    expect((await owner.get(`/api/groups/${group.id}`)).status).toBe(404);
    expect(await groupNames(owner)).toEqual([]);
  });

  it.each([
    ['a missing name', { members: [] }, 'name'],
    ['an unknown currency', { name: 'Trip', currency: 'XYZ' }, 'currency'],
    ['the same member twice', { name: 'Trip', members: ['Asha', 'asha'] }, 'members'],
  ])('rejects %s with 400', async (_case, body, field) => {
    const owner = await createAgent();
    const res = await owner.post('/api/groups').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.details.map((detail) => detail.field)).toContain(field);
  });

  it('needs a session: 401', async () => {
    expect((await request(app).get('/api/groups')).status).toBe(401);
    expect((await request(app).post('/api/groups').send({ name: 'Trip' })).status).toBe(401);
  });
});

describe('the creator as a member', () => {
  it('is added first and not duplicated when listed again in another case or with spaces', async () => {
    const owner = await createAgent({ name: 'Prerna' });
    const group = await createGroup(owner, { members: ['  prerna ', 'Asha'] });
    expect(names(group)).toEqual(['Prerna', 'Asha']);
  });

  it('owns the group even when the body names another owner', async () => {
    const owner = await createAgent();
    const someoneElse = await createAgent();

    const group = await createGroup(owner, { owner: someoneElse.user.id });
    expect(group.owner).toBe(owner.user.id);
    expect(await groupNames(someoneElse)).toEqual([]);
    expect((await someoneElse.get(`/api/groups/${group.id}`)).status).toBe(404);
  });
});

describe("another user's group", () => {
  it('is 404 on every route, including nested expenses, settlements and summary, and nothing changes', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);
    const expense = await createExpense(owner, group);
    const settlement = await createSettlement(owner, group);
    const before = (await owner.get(`/api/groups/${group.id}`)).body.group;
    const intruder = await createAgent({ name: 'Mallory' });

    const base = `/api/groups/${group.id}`;
    const [first, second, third] = group.members.map((member) => member.id);
    const expenseBody = { description: 'Hijack', amount: 100, paidBy: first, splitType: 'equal', splits: [{ member: first }] };
    const routes = [
      ['get', base],
      ['patch', base, { name: 'Hijacked' }],
      ['delete', base],
      ['post', `${base}/members`, { name: 'Intruder' }],
      ['delete', `${base}/members/${third}`],
      ['get', `${base}/expenses`],
      ['post', `${base}/expenses`, expenseBody],
      ['put', `${base}/expenses/${expense.id}`, expenseBody],
      ['delete', `${base}/expenses/${expense.id}`],
      ['get', `${base}/settlements`],
      ['post', `${base}/settlements`, { from: second, to: first, amount: 100 }],
      ['delete', `${base}/settlements/${settlement.id}`],
      ['get', `${base}/summary`],
    ];
    expect(routes).toHaveLength(13);

    for (const [method, url, body] of routes) {
      const pending = intruder[method](url);
      const res = await (body ? pending.send(body) : pending);
      expect(res.status, `${method.toUpperCase()} ${url}`).toBe(404);
      expect(res.body.error.message, `${method.toUpperCase()} ${url}`).toBe('Group not found');
    }

    expect((await owner.get(base)).body.group).toEqual(before);
    expect((await owner.get(`${base}/expenses`)).body.items).toEqual([expense]);
    expect((await owner.get(`${base}/settlements`)).body.settlements).toEqual([settlement]);
    expect(await groupNames(intruder)).toEqual([]);
  });
});

describe('members', () => {
  it('adds a member: 201 with the updated group', async () => {
    const owner = await createAgent({ name: 'Prerna' });
    const group = await createGroup(owner);

    const res = await owner.post(`/api/groups/${group.id}/members`).send({ name: '  Meera ' });
    expect(res.status).toBe(201);
    expect(names(res.body.group)).toEqual(['Prerna', 'Asha', 'Rohan', 'Meera']);
  });

  it.each(['asha', 'ASHA', '  Asha  ', ' aSHa'])('refuses a duplicate name %j: 409', async (name) => {
    const owner = await createAgent();
    const group = await createGroup(owner);

    const res = await owner.post(`/api/groups/${group.id}/members`).send({ name });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('Asha is already a member of this group');
  });

  it('removes an unused member: 200 with the updated group', async () => {
    const owner = await createAgent({ name: 'Prerna' });
    const group = await createGroup(owner);

    const res = await owner.delete(`/api/groups/${group.id}/members/${memberId(group, 'Rohan')}`);
    expect(res.status).toBe(200);
    expect(names(res.body.group)).toEqual(['Prerna', 'Asha']);
  });

  it.each([
    [
      'paid for an expense',
      'Asha',
      (agent, group) =>
        createExpense(agent, group, { paidBy: memberId(group, 'Asha'), splits: [{ member: memberId(group, 'Prerna') }] }),
    ],
    [
      'is only in an expense split',
      'Rohan',
      (agent, group) =>
        createExpense(agent, group, {
          paidBy: memberId(group, 'Prerna'),
          splits: [{ member: memberId(group, 'Prerna') }, { member: memberId(group, 'Rohan') }],
        }),
    ],
    [
      'sent a settlement',
      'Asha',
      (agent, group) => createSettlement(agent, group, { from: memberId(group, 'Asha'), to: memberId(group, 'Prerna') }),
    ],
    [
      'received a settlement',
      'Rohan',
      (agent, group) => createSettlement(agent, group, { from: memberId(group, 'Prerna'), to: memberId(group, 'Rohan') }),
    ],
  ])('refuses to remove a member who %s: 409 naming them, and they stay', async (_case, name, involve) => {
    const owner = await createAgent({ name: 'Prerna' });
    const group = await createGroup(owner);
    await involve(owner, group);

    const res = await owner.delete(`/api/groups/${group.id}/members/${memberId(group, name)}`);
    expect(res.status).toBe(409);
    expect(res.body.error.message).toContain(name);
    expect(names((await owner.get(`/api/groups/${group.id}`)).body.group)).toContain(name);
  });

  it('refuses to remove the last member: 400', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner, { members: [] });

    const res = await owner.delete(`/api/groups/${group.id}/members/${group.members[0].id}`);
    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('A group needs at least one member');
  });

  it('answers 404 for an unknown member and 400 for a malformed id', async () => {
    const owner = await createAgent();
    const group = await createGroup(owner);

    expect((await owner.delete(`/api/groups/${group.id}/members/000000000000000000000000`)).status).toBe(404);
    expect((await owner.delete(`/api/groups/${group.id}/members/not-an-id`)).status).toBe(400);
  });
});

describe('deleting a group', () => {
  it("deletes its expenses and settlements, and leaves other groups' alone", async () => {
    const owner = await createAgent();
    const doomed = await createGroup(owner, { name: 'Doomed' });
    const kept = await createGroup(owner, { name: 'Kept' });
    await createExpense(owner, doomed);
    await createExpense(owner, doomed);
    await createSettlement(owner, doomed);
    await createExpense(owner, kept);
    await createSettlement(owner, kept);

    expect((await owner.delete(`/api/groups/${doomed.id}`)).status).toBe(204);
    expect(await Expense.countDocuments({ group: doomed.id })).toBe(0);
    expect(await Settlement.countDocuments({ group: doomed.id })).toBe(0);
    expect(await Expense.countDocuments({ group: kept.id })).toBe(1);
    expect(await Settlement.countDocuments({ group: kept.id })).toBe(1);
    expect(await groupNames(owner)).toEqual(['Kept']);
  });
});

describe('dashboard order', () => {
  it('lists the most recently active group first: adding an expense or a settlement moves a group to the top', async () => {
    const owner = await createAgent();
    const first = await createGroup(owner, { name: 'First' });
    await sleep(5);
    const second = await createGroup(owner, { name: 'Second' });
    expect(await groupNames(owner)).toEqual(['Second', 'First']);

    await sleep(5);
    await createExpense(owner, first);
    expect(await groupNames(owner)).toEqual(['First', 'Second']);

    await sleep(5);
    await createSettlement(owner, second);
    expect(await groupNames(owner)).toEqual(['Second', 'First']);
  });
});
