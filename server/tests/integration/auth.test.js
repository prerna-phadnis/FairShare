import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AUTH_COOKIE, SESSION_TTL_SECONDS } from '../../src/config/constants.js';
import { DEFAULT_PASSWORD, app, createAgent, sessionCookie, sessionToken } from '../helpers.js';

const asha = { name: 'Asha Rao', email: 'asha@example.com', password: 'abcd1234' };
const CLEARED = /Expires=Thu, 01 Jan 1970/;

describe('register, login, me and logout', () => {
  it('registers: 201 with the user, and the new session works for /me', async () => {
    const agent = request.agent(app);
    const res = await agent.post('/api/auth/register').send(asha);

    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ name: 'Asha Rao', email: 'asha@example.com' });
    expect(res.body.user.id).toMatch(/^[a-f\d]{24}$/);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.user).toEqual(res.body.user);
  });

  it('logs in with the right password: 200 with the user and a session', async () => {
    await request(app).post('/api/auth/register').send(asha);
    const agent = request.agent(app);

    const res = await agent.post('/api/auth/login').send({ email: asha.email, password: asha.password });
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(asha.email);
    expect(sessionCookie(res)).toBeDefined();
    expect((await agent.get('/api/auth/me')).status).toBe(200);
  });

  it('logs out: 204, the cookie is cleared and /me is 401 afterwards', async () => {
    const agent = await createAgent();

    const res = await agent.post('/api/auth/logout');
    expect(res.status).toBe(204);
    expect(sessionCookie(res)).toMatch(CLEARED);
    expect((await agent.get('/api/auth/me')).status).toBe(401);
  });

  it('/me without a session is 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Please log in to continue');
  });
});

describe('email addresses are case-insensitive', () => {
  it('rejects the same email in a different case with 409', async () => {
    await request(app).post('/api/auth/register').send(asha).expect(201);

    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...asha, name: 'Someone Else', email: ' ASHA@Example.COM ' });
    expect(res.status).toBe(409);
    expect(res.body.error.message).toBe('An account with this email already exists');
    expect(sessionCookie(res)).toBeUndefined();
  });

  it('logs in with the email in any case', async () => {
    await request(app).post('/api/auth/register').send(asha).expect(201);
    const res = await request(app).post('/api/auth/login').send({ email: 'Asha@EXAMPLE.com', password: asha.password });
    expect(res.status).toBe(200);
  });
});

describe('failed logins', () => {
  it('give the same 401 for a wrong password and for an unknown email', async () => {
    await createAgent({ email: 'asha@example.com' });

    const wrongPassword = await request(app).post('/api/auth/login').send({ email: 'asha@example.com', password: 'wrong1234' });
    const unknownEmail = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: DEFAULT_PASSWORD });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual({ error: { message: 'Incorrect email or password' } });
    expect(unknownEmail.body).toEqual(wrongPassword.body);
    expect(sessionCookie(wrongPassword)).toBeUndefined();
    expect(sessionCookie(unknownEmail)).toBeUndefined();
  });
});

describe('validation', () => {
  it('register: 400 with a detail for every invalid field', async () => {
    const res = await request(app).post('/api/auth/register').send({ name: 'A', email: 'not-an-email', password: 'short' });

    expect(res.status).toBe(400);
    expect(res.body.error.message).toBe('Validation failed');
    expect(new Set(res.body.error.details.map((detail) => detail.field))).toEqual(new Set(['name', 'email', 'password']));
    expect(res.body.error.details).toContainEqual({ field: 'email', message: 'Enter a valid email address' });
    expect(res.body.error.details).toContainEqual({ field: 'password', message: 'Password must be at least 8 characters' });
  });

  it('login: 400 when the email or password is missing', async () => {
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
    expect(new Set(res.body.error.details.map((detail) => detail.field))).toEqual(new Set(['email', 'password']));
  });
});

describe('secrets never leave the server', () => {
  it('no register, login or /me response contains passwordHash or a bcrypt hash', async () => {
    const agent = request.agent(app);
    const responses = [
      await agent.post('/api/auth/register').send({ ...asha, passwordHash: 'not-a-real-hash' }),
      await agent.post('/api/auth/login').send({ email: asha.email, password: asha.password }),
      await agent.get('/api/auth/me'),
    ];

    for (const res of responses) {
      expect(res.status).toBeLessThan(300);
      const body = JSON.stringify(res.body);
      expect(body).not.toContain('passwordHash');
      expect(body).not.toMatch(/\$2[aby]\$/);
    }
  });
});

describe('session cookie', () => {
  it('is HttpOnly and SameSite=Lax, not Secure outside production, and lasts SESSION_TTL_SECONDS', async () => {
    const res = await request(app).post('/api/auth/register').send(asha);
    const cookie = sessionCookie(res);

    expect(cookie).toMatch(/;\s*HttpOnly/i);
    expect(cookie).toMatch(/;\s*SameSite=Lax/i);
    expect(cookie).toMatch(/;\s*Path=\//);
    expect(cookie).toMatch(new RegExp(`;\\s*Max-Age=${SESSION_TTL_SECONDS}(;|$)`));
    expect(cookie).not.toMatch(/;\s*Secure/i);
  });

  it('carries an HS256 token whose subject is the user id', async () => {
    const res = await request(app).post('/api/auth/register').send(asha);
    const { header, payload } = jwt.decode(sessionToken(res), { complete: true });

    expect(header.alg).toBe('HS256');
    expect(payload.sub).toBe(res.body.user.id);
    expect(payload.exp - payload.iat).toBe(SESSION_TTL_SECONDS);
  });
});

describe('tampered tokens are rejected', () => {
  const meWith = (token) => request(app).get('/api/auth/me').set('Cookie', `${AUTH_COOKIE}=${token}`);
  const base64url = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');

  it("a token whose payload was edited to another user's id (signature kept)", async () => {
    const victim = await createAgent({ email: 'victim@example.com' });
    const attacker = await request(app).post('/api/auth/register').send({ ...asha, email: 'mallory@example.com' });
    const token = sessionToken(attacker);
    expect((await meWith(token)).status).toBe(200);

    const [header, , signature] = token.split('.');
    const forged = `${header}.${base64url({ ...jwt.decode(token), sub: victim.user.id })}.${signature}`;
    const res = await meWith(forged);
    expect(res.status).toBe(401);
    expect(JSON.stringify(res.body)).not.toContain(victim.user.email);
  });

  it('a token signed with a different secret', async () => {
    const agent = await createAgent();
    const token = jwt.sign({}, 'a-different-secret-that-is-also-quite-long-indeed', {
      algorithm: 'HS256',
      subject: agent.user.id,
      expiresIn: 60,
    });
    expect((await meWith(token)).status).toBe(401);
  });

  it('an unsigned token (alg: none)', async () => {
    const agent = await createAgent();
    const now = Math.floor(Date.now() / 1000);
    const token = `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url({ sub: agent.user.id, iat: now, exp: now + 60 })}.`;
    expect((await meWith(token)).status).toBe(401);
  });

  it('an expired token, with a message saying so', async () => {
    const agent = await createAgent();
    const token = jwt.sign({ exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET, {
      algorithm: 'HS256',
      subject: agent.user.id,
    });
    const res = await meWith(token);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toBe('Your session has expired, please log in again');
  });

  it('something that is not a JWT at all', async () => {
    expect((await meWith('not-a-jwt')).status).toBe(401);
  });
});
