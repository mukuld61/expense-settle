import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import { computeBalances, simplifyDebts } from '../utils/balances.js';

export async function buildBalances(group) {
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: group._id }).select('amount paidBy splits').lean(),
    Settlement.find({ group: group._id }).select('from to amount').lean(),
  ]);
  const names = new Map(group.members.map((m) => [String(m._id), m.name]));
  const balances = computeBalances(group.members.map((m) => String(m._id)), expenses, settlements);
  const suggested = simplifyDebts(balances);
  return {
    balances: balances.map((b) => ({ ...b, name: names.get(b.member) })),
    suggested: suggested.map((s) => ({ ...s, fromName: names.get(s.from), toName: names.get(s.to) })),
    totals: {
      spent: expenses.reduce((a, e) => a + e.amount, 0),
      settled: settlements.reduce((a, s) => a + s.amount, 0),
      pending: suggested.reduce((a, s) => a + s.amount, 0),
    },
  };
}

export async function buildSummary(group) {
  const match = { $match: { group: group._id } };
  const [byCategory, monthly, totals, bal] = await Promise.all([
    Expense.aggregate([match, { $group: { _id: '$category', total: { $sum: '$amount' }, count: { $sum: 1 } } }, { $sort: { total: -1 } }]),
    Expense.aggregate([match, { $group: { _id: { $dateToString: { format: '%Y-%m', date: '$date' } }, total: { $sum: '$amount' } } }, { $sort: { _id: 1 } }]),
    Expense.aggregate([match, { $group: { _id: null, total: { $sum: '$amount' }, count: { $sum: 1 } } }]),
    buildBalances(group),
  ]);
  return {
    totalSpend: totals[0]?.total || 0,
    expenseCount: totals[0]?.count || 0,
    byCategory: byCategory.map((c) => ({ category: c._id, total: c.total, count: c.count })),
    monthly: monthly.map((m) => ({ month: m._id, total: m.total })),
    members: bal.balances,
  };
}
