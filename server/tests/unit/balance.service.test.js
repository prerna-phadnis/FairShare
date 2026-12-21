import mongoose from 'mongoose';
import { describe, expect, it } from 'vitest';
import { computeShares } from '../../../shared/split.js';
import { buildLedger, netBalance, simplifyDebts } from '../../src/services/balance.service.js';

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

/** Balances after making the payments: paying raises the payer's net, receiving lowers it. */
function applyPayments(nets, payments) {
  const after = new Map(nets);
  for (const { from, to, amount } of payments) {
    after.set(from, after.get(from) + amount);
    after.set(to, after.get(to) - amount);
  }
  return after;
}

const nets = (ledger) => new Map([...ledger].map(([id, entry]) => [id, netBalance(entry)]));

describe('buildLedger', () => {
  it('totals what each member paid, owes, sent and received, in member order', () => {
    const ledger = buildLedger(
      ['a', 'b', 'c', 'd'],
      [
        {
          amount: 300,
          paidBy: 'a',
          splits: [
            { member: 'a', amount: 100 },
            { member: 'b', amount: 100 },
            { member: 'c', amount: 100 },
          ],
        },
        { amount: 50, paidBy: 'b', splits: [{ member: 'c', amount: 50 }] },
      ],
      [{ from: 'c', to: 'a', amount: 100 }],
    );

    expect([...ledger.keys()]).toEqual(['a', 'b', 'c', 'd']);
    expect(Object.fromEntries(ledger)).toEqual({
      a: { paid: 300, share: 100, sent: 0, received: 100 },
      b: { paid: 50, share: 100, sent: 0, received: 0 },
      c: { paid: 0, share: 150, sent: 100, received: 0 },
      d: { paid: 0, share: 0, sent: 0, received: 0 },
    });
  });

  it('accepts ObjectIds and keys the ledger by their string form', () => {
    const [x, y] = [new mongoose.Types.ObjectId(), new mongoose.Types.ObjectId()];
    const ledger = buildLedger(
      [x, y],
      [{ amount: 80, paidBy: x, splits: [{ member: new mongoose.Types.ObjectId(String(y)), amount: 80 }] }],
      [],
    );
    expect(ledger.get(String(x))).toEqual({ paid: 80, share: 0, sent: 0, received: 0 });
    expect(ledger.get(String(y))).toEqual({ paid: 0, share: 80, sent: 0, received: 0 });
    expect(ledger.size).toBe(2);
  });

  it('still records an id outside the member list, so the totals balance', () => {
    const ledger = buildLedger(['a'], [{ amount: 10, paidBy: 'a', splits: [{ member: 'gone', amount: 10 }] }], []);
    expect(ledger.get('gone')).toEqual({ paid: 0, share: 10, sent: 0, received: 0 });
    expect([...nets(ledger).values()].reduce((sum, net) => sum + net, 0)).toBe(0);
  });
});

describe('netBalance', () => {
  it.each([
    [{ paid: 30000, share: 10000, sent: 0, received: 0 }, 20000],
    [{ paid: 0, share: 10000, sent: 10000, received: 0 }, 0],
    [{ paid: 30000, share: 16000, sent: 0, received: 14000 }, 0],
    [{ paid: 0, share: 0, sent: 0, received: 500 }, -500],
  ])('%o nets to %i (paid - share + sent - received)', (entry, expected) => {
    expect(netBalance(entry)).toBe(expected);
  });
});

describe('simplifyDebts', () => {
  it('matches the largest debts with the largest credits', () => {
    // d owes 70 and e owes 30; f is owed 60 and g is owed 40.
    expect(simplifyDebts(new Map([['e', -30], ['g', 40], ['d', -70], ['f', 60]]))).toEqual([
      { from: 'd', to: 'f', amount: 60 },
      { from: 'd', to: 'g', amount: 10 },
      { from: 'e', to: 'g', amount: 30 },
    ]);
  });

  it('suggests nothing when everyone is settled', () => {
    expect(simplifyDebts(new Map([['a', 0], ['b', 0]]))).toEqual([]);
    expect(simplifyDebts(new Map())).toEqual([]);
  });

  it('is deterministic: ties are ordered by id, so input order and repeated calls give the same result', () => {
    const entries = [['x', -50], ['y', -50], ['z', 60], ['w', 40], ['v', 0]];
    const expected = [
      { from: 'x', to: 'z', amount: 50 },
      { from: 'y', to: 'z', amount: 10 },
      { from: 'y', to: 'w', amount: 40 },
    ];
    const random = seededRandom(7);
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const shuffled = [...entries].sort(() => random() - 0.5);
      expect(simplifyDebts(new Map(shuffled))).toEqual(expected);
    }
  });

  it('accepts [id, net] pairs as well as a Map', () => {
    expect(simplifyDebts([['a', 25], ['b', -25]])).toEqual([{ from: 'b', to: 'a', amount: 25 }]);
  });

  it('does not modify its input', () => {
    const input = new Map([['p', -5], ['q', 5]]);
    simplifyDebts(input);
    expect([...input]).toEqual([['p', -5], ['q', 5]]);
  });

  it("throws when the balances don't add up to 0", () => {
    expect(() => simplifyDebts(new Map([['a', 10], ['b', -9]]))).toThrow('Balances must add up to 0, got 1');
  });

  it('settles 2000 random groups (seed 20261221): at most n-1 payments, debtors pay creditors, every balance exactly 0', () => {
    const random = seededRandom(20261221);
    const int = (n) => Math.floor(random() * n);
    for (let trial = 0; trial < 2000; trial += 1) {
      const size = 2 + int(29);
      const ids = Array.from({ length: size }, (_, index) => `m${String(index).padStart(2, '0')}`);
      const others = ids.slice(1).map(() => (random() < 0.2 ? 0 : int(2_000_001) - 1_000_000));
      const balances = new Map(ids.map((id, index) => [id, index === 0 ? 0 - others.reduce((s, v) => s + v, 0) : others[index - 1]]));

      const payments = simplifyDebts(balances);
      expect(payments.length, `trial ${trial}`).toBeLessThanOrEqual(size - 1);
      for (const { from, to, amount } of payments) {
        expect(Number.isInteger(amount) && amount > 0, `trial ${trial}`).toBe(true);
        expect(balances.get(from) < 0 && balances.get(to) > 0, `trial ${trial}`).toBe(true);
      }
      for (const [id, balance] of applyPayments(balances, payments)) {
        expect(balance, `trial ${trial}, member ${id}`).toBe(0);
      }
    }
  });

  it('settles the ledger of 300 random expense and settlement histories (seed 42)', () => {
    const random = seededRandom(42);
    const int = (n) => Math.floor(random() * n);
    for (let trial = 0; trial < 300; trial += 1) {
      const members = Array.from({ length: 2 + int(8) }, (_, index) => `m${index}`);
      const pick = () => members[int(members.length)];
      const expenses = Array.from({ length: int(15) }, () => {
        const amount = 1 + int(1_000_000);
        const people = members.filter(() => random() < 0.6);
        const splits = computeShares({
          amount,
          splitType: 'equal',
          splits: (people.length ? people : [members[0]]).map((member) => ({ member })),
        });
        return { amount, paidBy: pick(), splits };
      });
      const settlements = Array.from({ length: int(5) }, () => {
        const from = pick();
        const to = members[(members.indexOf(from) + 1 + int(members.length - 1)) % members.length];
        return { from, to, amount: 1 + int(50_000) };
      });

      const balances = nets(buildLedger(members, expenses, settlements));
      expect([...balances.values()].reduce((sum, net) => sum + net, 0), `trial ${trial}`).toBe(0);
      const payments = simplifyDebts(balances);
      expect(payments.length).toBeLessThanOrEqual(members.length - 1);
      for (const [, balance] of applyPayments(balances, payments)) expect(balance, `trial ${trial}`).toBe(0);
    }
  });
});
