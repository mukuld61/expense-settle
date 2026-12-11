import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import Settlement from '../models/Settlement.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { toPaise } from '../utils/money.js';
import { serializeSettlement } from '../utils/serialize.js';
import { buildBalances } from '../services/groupService.js';
import { invalidateGroup } from '../services/cache.js';

const router = Router({ mergeParams: true });
const objectId = z.string().refine(mongoose.isValidObjectId, 'Invalid id');
const schema = z.object({
  from: objectId,
  to: objectId,
  amount: z.coerce.number().positive().max(10_000_000)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, 'Use at most 2 decimal places'),
  note: z.string().trim().max(200).optional().default(''),
  date: z.coerce.date().default(() => new Date()),
});
const viewerOf = (req) => ({ userId: req.userId, isAdmin: req.me.role === 'admin' });

router.get('/', asyncHandler(async (req, res) => {
  const list = await Settlement.find({ group: req.group._id }).sort({ date: -1, _id: -1 }).lean();
  res.json(list.map((s) => serializeSettlement(s, viewerOf(req))));
}));

router.post('/', validate(schema), asyncHandler(async (req, res) => {
  const { from, to, note, date } = req.body;
  const amount = toPaise(req.body.amount);
  const ids = req.group.members.map((m) => String(m._id));
  if (!ids.includes(from) || !ids.includes(to)) throw new ApiError(400, 'Both people must be members of this group');
  if (from === to) throw new ApiError(400, 'A member cannot pay themselves');
  if (req.me.role !== 'admin' && ![from, to].includes(String(req.me._id)))
    throw new ApiError(403, 'You can only record payments that involve you');

  // Guard against overpaying: the payer must actually owe, the receiver must actually be owed.
  const { balances } = await buildBalances(req.group);
  const net = (id) => balances.find((b) => b.member === id)?.net ?? 0;
  const owes = -net(from);
  const owed = net(to);
  const rupees = (p) => (p / 100).toFixed(2);
  if (owes <= 0) throw new ApiError(400, 'This member does not owe anything right now');
  if (owed <= 0) throw new ApiError(400, 'The receiving member is not owed anything right now');
  if (amount > owes) throw new ApiError(400, `Amount exceeds what this member owes (₹${rupees(owes)})`);
  if (amount > owed) throw new ApiError(400, `Amount exceeds what the receiver is owed (₹${rupees(owed)})`);

  const settlement = await Settlement.create({ group: req.group._id, from, to, amount, note, date, createdBy: req.userId });
  await invalidateGroup(req.group._id);
  res.status(201).json(serializeSettlement(settlement, viewerOf(req)));
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const settlement = await Settlement.findOne({ _id: req.params.id, group: req.group._id });
  if (!settlement) throw new ApiError(404, 'Settlement not found');
  if (req.me.role !== 'admin' && String(settlement.createdBy) !== req.userId)
    throw new ApiError(403, 'Only the creator or a group admin can delete this payment');
  await settlement.deleteOne();
  await invalidateGroup(req.group._id);
  res.status(204).end();
}));

export default router;
