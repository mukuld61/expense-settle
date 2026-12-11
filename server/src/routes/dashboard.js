import { Router } from 'express';
import Group from '../models/Group.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import { requireAuth } from '../middleware/auth.js';
import { asyncHandler } from '../utils/http.js';
import { computeBalances } from '../utils/balances.js';

const router = Router();

const bucket = (list, key) => {
  const m = new Map();
  for (const item of list) {
    const k = String(item[key]);
    if (!m.has(k)) m.set(k, []);
    m.get(k).push(item);
  }
  return m;
};

// Cross-group overview for the logged-in user. Two bulk queries, no N+1.
router.get('/', requireAuth, asyncHandler(async (req, res) => {
  const groups = await Group.find({ 'members.user': req.userId }).sort({ updatedAt: -1 }).lean();
  const ids = groups.map((g) => g._id);
  const [expenses, settlements] = await Promise.all([
    Expense.find({ group: { $in: ids } }).select('group amount paidBy splits date category').lean(),
    Settlement.find({ group: { $in: ids } }).select('group from to amount').lean(),
  ]);
  const exByGroup = bucket(expenses, 'group');
  const stByGroup = bucket(settlements, 'group');

  let owed = 0;
  let owe = 0;
  const monthly = new Map();
  const categories = new Map();

  const out = groups.map((g) => {
    const meId = String(g.members.find((m) => String(m.user) === req.userId)._id);
    const ex = exByGroup.get(String(g._id)) || [];
    const st = stByGroup.get(String(g._id)) || [];
    const mine = computeBalances(g.members.map((m) => String(m._id)), ex, st).find((b) => b.member === meId);
    if (mine.net > 0) owed += mine.net;
    else owe += -mine.net;
    for (const e of ex) {
      const share = e.splits.find((s) => String(s.member) === meId);
      if (!share) continue;
      const month = e.date.toISOString().slice(0, 7);
      monthly.set(month, (monthly.get(month) || 0) + share.amount);
      categories.set(e.category, (categories.get(e.category) || 0) + share.amount);
    }
    return {
      id: String(g._id), name: g.name, description: g.description,
      memberCount: g.members.length, expenseCount: ex.length,
      totalSpend: ex.reduce((a, e) => a + e.amount, 0), myNet: mine.net,
    };
  });

  res.json({
    totals: { owed, owe, net: owed - owe },
    groups: out,
    monthly: [...monthly].sort(([a], [b]) => a.localeCompare(b)).slice(-6).map(([month, total]) => ({ month, total })),
    byCategory: [...categories].sort((a, b) => b[1] - a[1]).map(([category, total]) => ({ category, total })),
  });
}));

export default router;
