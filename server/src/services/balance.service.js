/**
 * Balance arithmetic for a group as pure functions (no database), so it can be tested on its own.
 * Every amount is an integer number of minor units (paise/cents), so every result is exact.
 */

const emptyEntry = () => ({ paid: 0, share: 0, sent: 0, received: 0 });

/**
 * Total what each member paid for expenses, owes as their shares, and sent or received in settlements.
 * @returns {Map<string, { paid: number, share: number, sent: number, received: number }>} keyed by
 *   String(memberId), in memberIds order
 */
export function buildLedger(memberIds, expenses, settlements) {
  const ledger = new Map(memberIds.map((id) => [String(id), emptyEntry()]));
  const entryFor = (id) => {
    const key = String(id);
    // An id outside memberIds still gets an entry, so the totals always balance.
    if (!ledger.has(key)) ledger.set(key, emptyEntry());
    return ledger.get(key);
  };

  for (const expense of expenses) {
    entryFor(expense.paidBy).paid += expense.amount;
    for (const split of expense.splits) entryFor(split.member).share += split.amount;
  }
  for (const settlement of settlements) {
    entryFor(settlement.from).sent += settlement.amount;
    entryFor(settlement.to).received += settlement.amount;
  }
  return ledger;
}

/** Positive: the member gets money back. Negative: the member owes. */
export const netBalance = ({ paid, share, sent, received }) => paid - share + sent - received;

const byAmountDescThenId = (a, b) => b.amount - a.amount || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * The payments that settle every balance: debtors and creditors are each sorted by amount (largest
 * first, ties by id so the result is deterministic) and matched greedily with two pointers. Every
 * payment clears at least one person and the last one clears two, so there are at most n - 1
 * payments and every balance ends at exactly 0. The input is not modified.
 * @param {Map<string, number> | Iterable<[string, number]>} nets memberId -> net balance
 * @returns {Array<{ from: string, to: string, amount: number }>}
 */
export function simplifyDebts(nets) {
  const debtors = [];
  const creditors = [];
  let total = 0;
  for (const [id, net] of nets) {
    total += net;
    if (net < 0) debtors.push({ id: String(id), amount: -net });
    else if (net > 0) creditors.push({ id: String(id), amount: net });
  }
  if (total !== 0) throw new Error(`Balances must add up to 0, got ${total}`);

  debtors.sort(byAmountDescThenId);
  creditors.sort(byAmountDescThenId);

  const payments = [];
  let d = 0;
  let c = 0;
  while (d < debtors.length && c < creditors.length) {
    const debtor = debtors[d];
    const creditor = creditors[c];
    const amount = Math.min(debtor.amount, creditor.amount);
    payments.push({ from: debtor.id, to: creditor.id, amount });
    debtor.amount -= amount;
    creditor.amount -= amount;
    if (debtor.amount === 0) d += 1;
    if (creditor.amount === 0) c += 1;
  }
  return payments;
}
