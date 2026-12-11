import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Expense, { CATEGORIES } from '../models/Expense.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler, escapeRegex } from '../utils/http.js';
import { toPaise } from '../utils/money.js';
import { SPLIT_TYPES, computeSplits } from '../utils/splits.js';
import { serializeExpense } from '../utils/serialize.js';
import { invalidateGroup } from '../services/cache.js';

const router = Router({ mergeParams: true });
const objectId = z.string().refine(mongoose.isValidObjectId, 'Invalid id');

const expenseSchema = z.object({
  description: z.string().trim().min(1, 'Description is required').max(120),
  amount: z.coerce.number().positive('Amount must be greater than zero').max(10_000_000)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places'),
  category: z.enum(CATEGORIES).default('other'),
  date: z.coerce.date().default(() => new Date()),
  paidBy: objectId,
  splitType: z.enum(SPLIT_TYPES).default('equal'),
  participants: z.array(z.object({ member: objectId, value: z.coerce.number().optional() })).min(1, 'Select at least one participant'),
  notes: z.string().trim().max(500).optional().default(''),
});

const viewerOf = (req) => ({ userId: req.userId, isAdmin: req.me.role === 'admin' });

function buildPayload(group, body) {
  const ids = new Set(group.members.map((m) => String(m._id)));
  if (!ids.has(body.paidBy)) throw new ApiError(400, 'The payer is not a member of this group');
  if (body.participants.some((p) => !ids.has(p.member))) throw new ApiError(400, 'A participant is not a member of this group');
  const amount = toPaise(body.amount);
  return {
    description: body.description,
    amount,
    category: body.category,
    date: body.date,
    paidBy: body.paidBy,
    splitType: body.splitType,
    splits: computeSplits({ total: amount, splitType: body.splitType, participants: body.participants }),
    notes: body.notes,
  };
}

async function findExpense(req) {
  const expense = await Expense.findOne({ _id: req.params.id, group: req.group._id });
  if (!expense) throw new ApiError(404, 'Expense not found');
  return expense;
}
const assertCanEdit = (req, expense) => {
  if (req.me.role !== 'admin' && String(expense.createdBy) !== req.userId)
    throw new ApiError(403, 'Only the creator or a group admin can change this expense');
};

// Search + filters + pagination
router.get('/', asyncHandler(async (req, res) => {
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 10));
  const q = { group: req.group._id };
  if (req.query.search) q.description = { $regex: escapeRegex(String(req.query.search)), $options: 'i' };
  if (CATEGORIES.includes(req.query.category)) q.category = req.query.category;
  if (mongoose.isValidObjectId(req.query.paidBy)) q.paidBy = req.query.paidBy;
  const from = req.query.from ? new Date(req.query.from) : null;
  const to = req.query.to ? new Date(req.query.to) : null;
  if ((from && !isNaN(from)) || (to && !isNaN(to))) {
    q.date = {};
    if (from && !isNaN(from)) q.date.$gte = from;
    if (to && !isNaN(to)) q.date.$lt = new Date(to.getTime() + 24 * 3600 * 1000); // inclusive end day
  }
  const [items, total] = await Promise.all([
    Expense.find(q).sort({ date: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
    Expense.countDocuments(q),
  ]);
  const viewer = viewerOf(req);
  res.json({ items: items.map((e) => serializeExpense(e, viewer)), page, limit, total, pages: Math.ceil(total / limit) });
}));

router.post('/', validate(expenseSchema), asyncHandler(async (req, res) => {
  const expense = await Expense.create({ ...buildPayload(req.group, req.body), group: req.group._id, createdBy: req.userId });
  await invalidateGroup(req.group._id);
  res.status(201).json(serializeExpense(expense, viewerOf(req)));
}));

router.get('/:id', asyncHandler(async (req, res) =>
  res.json(serializeExpense(await findExpense(req), viewerOf(req)))));

router.put('/:id', validate(expenseSchema), asyncHandler(async (req, res) => {
  const expense = await findExpense(req);
  assertCanEdit(req, expense);
  expense.set(buildPayload(req.group, req.body)); // splits are recomputed from scratch
  await expense.save();
  await invalidateGroup(req.group._id);
  res.json(serializeExpense(expense, viewerOf(req)));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const expense = await findExpense(req);
  assertCanEdit(req, expense);
  await expense.deleteOne();
  await invalidateGroup(req.group._id);
  res.status(204).end();
}));

export default router;
