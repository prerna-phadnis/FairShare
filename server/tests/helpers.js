import request from 'supertest';
import { createApp } from '../src/app.js';
import { AUTH_COOKIE } from '../src/config/constants.js';

/** One app per test file; tests/setup.js gives each file its own in-memory database. */
export const app = createApp();

export const DEFAULT_PASSWORD = 'abcd1234';

let registered = 0;

function expectStatus(res, status, action) {
  if (res.status !== status) {
    throw new Error(`${action} returned ${res.status} instead of ${status}: ${JSON.stringify(res.body)}`);
  }
}

/**
 * Register a new user and return a supertest agent that keeps their session cookie.
 * The registered user is available as agent.user.
 */
export async function createAgent({ name = 'Prerna', email, password = DEFAULT_PASSWORD } = {}) {
  registered += 1;
  const agent = request.agent(app);
  const res = await agent
    .post('/api/auth/register')
    .send({ name, email: email ?? `user${registered}@example.com`, password });
  expectStatus(res, 201, 'Registering a test user');
  agent.user = res.body.user;
  return agent;
}

/** A group owned by the agent's user; the user is added as the first member automatically. */
export async function createGroup(agent, overrides = {}) {
  const res = await agent.post('/api/groups').send({ name: 'Goa Trip', members: ['Asha', 'Rohan'], ...overrides });
  expectStatus(res, 201, 'Creating a test group');
  return res.body.group;
}

/** By default: ₹300.00 of food paid by the first member, split equally between everyone. */
export async function createExpense(agent, group, overrides = {}) {
  const res = await agent.post(`/api/groups/${group.id}/expenses`).send({
    description: 'Dinner',
    amount: 30000,
    category: 'food',
    paidBy: group.members[0].id,
    splitType: 'equal',
    splits: group.members.map((member) => ({ member: member.id })),
    ...overrides,
  });
  expectStatus(res, 201, 'Creating a test expense');
  return res.body.expense;
}

/** By default: the second member pays the first ₹10.00. */
export async function createSettlement(agent, group, overrides = {}) {
  const res = await agent.post(`/api/groups/${group.id}/settlements`).send({
    from: group.members[1].id,
    to: group.members[0].id,
    amount: 1000,
    ...overrides,
  });
  expectStatus(res, 201, 'Creating a test settlement');
  return res.body.settlement;
}

export function memberId(group, name) {
  const member = group.members.find((candidate) => candidate.name === name);
  if (!member) throw new Error(`${group.name} has no member called ${name}`);
  return member.id;
}

/** The session cookie a response set, e.g. "fairshare_token=…; Max-Age=…; Path=/; HttpOnly; SameSite=Lax". */
export function sessionCookie(res) {
  return [res.headers['set-cookie'] ?? []].flat().find((cookie) => cookie.startsWith(`${AUTH_COOKIE}=`));
}

/** The JWT inside a response's session cookie. */
export function sessionToken(res) {
  return sessionCookie(res)?.split(';')[0].slice(AUTH_COOKIE.length + 1);
}
