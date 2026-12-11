/**
 * Balances are always DERIVED from expenses + settlements (never stored), so
 * editing or deleting a record can never leave a stale balance behind.
 *
 * net > 0  -> the member is owed money
 * net < 0  -> the member owes money
 */
export function computeBalances(memberIds, expenses, settlements) {
  const map = new Map();
  const row = (id) => {
    const k = String(id);
    if (!map.has(k)) map.set(k, { member: k, paid: 0, owed: 0, sent: 0, received: 0 });
    return map.get(k);
  };
  memberIds.forEach(row);
  for (const e of expenses) {
    row(e.paidBy).paid += e.amount;
    for (const s of e.splits) row(s.member).owed += s.amount;
  }
  for (const s of settlements) {
    row(s.from).sent += s.amount; // paying back reduces what you owe
    row(s.to).received += s.amount; // being paid back reduces what you're owed
  }
  return [...map.values()].map((r) => ({ ...r, net: r.paid - r.owed + r.sent - r.received }));
}

/**
 * Greedy debt simplification: repeatedly match the biggest debtor with the biggest
 * creditor. Produces at most (n - 1) transfers and clears every balance.
 */
export function simplifyDebts(balances) {
  const creditors = [];
  const debtors = [];
  for (const b of balances) {
    if (b.net > 0) creditors.push({ member: b.member, amount: b.net });
    else if (b.net < 0) debtors.push({ member: b.member, amount: -b.net });
  }
  creditors.sort((a, b) => b.amount - a.amount);
  debtors.sort((a, b) => b.amount - a.amount);

  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    transfers.push({ from: debtors[i].member, to: creditors[j].member, amount });
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (debtors[i].amount === 0) i++;
    if (creditors[j].amount === 0) j++;
  }
  return transfers;
}
