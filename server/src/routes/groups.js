import { Router } from 'express';
import { z } from 'zod';
import Group from '../models/Group.js';
import User from '../models/User.js';
import Expense from '../models/Expense.js';
import Settlement from '../models/Settlement.js';
import { requireAuth } from '../middleware/auth.js';
import { loadGroup, requireAdmin } from '../middleware/group.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../utils/http.js';
import { serializeGroup } from '../utils/serialize.js';
import { cached, invalidateGroup } from '../services/cache.js';
import { buildBalances, buildSummary } from '../services/groupService.js';
import expensesRouter from './expenses.js';
import settlementsRouter from './settlements.js';

const router = Router();
router.use(requireAuth);

const emailField = z
  .string().trim().toLowerCase().optional()
  .transform((v) => v || undefined)
  .refine((v) => !v || /^\S+@\S+\.\S+$/.test(v), 'Invalid email');
const memberSchema = z.object({ name: z.string().trim().min(1).max(60), email: emailField });
const groupSchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(''),
  members: z.array(memberSchema).max(50).optional().default([]),
});

// ---- groups -------------------------------------------------------------
router.get('/', asyncHandler(async (req, res) => {
  const groups = await Group.find({ 'members.user': req.userId }).sort({ updatedAt: -1 });
  res.json(groups.map((g) => serializeGroup(g, req.userId)));
}));

router.post('/', validate(groupSchema), asyncHandler(async (req, res) => {
  const owner = await User.findById(req.userId);
  const members = [{ name: owner.name, email: owner.email, user: owner._id, role: 'admin' }];
  for (const m of req.body.members) {
    if (m.email && members.some((x) => x.email === m.email)) continue;
    const linked = m.email ? await User.findOne({ email: m.email }) : null;
    members.push({ name: m.name, email: m.email, user: linked?._id ?? null, role: 'member' });
  }
  const group = await Group.create({ name: req.body.name, description: req.body.description, members, createdBy: owner._id });
  res.status(201).json(serializeGroup(group, req.userId));
}));

router.get('/:groupId', loadGroup, (req, res) => res.json(serializeGroup(req.group, req.userId)));

router.put('/:groupId', loadGroup, requireAdmin,
  validate(groupSchema.pick({ name: true, description: true })),
  asyncHandler(async (req, res) => {
    req.group.name = req.body.name;
    req.group.description = req.body.description;
    await req.group.save();
    res.json(serializeGroup(req.group, req.userId));
  }));

router.delete('/:groupId', loadGroup, requireAdmin, asyncHandler(async (req, res) => {
  await Promise.all([
    Expense.deleteMany({ group: req.group._id }),
    Settlement.deleteMany({ group: req.group._id }),
    req.group.deleteOne(),
  ]);
  await invalidateGroup(req.group._id);
  res.status(204).end();
}));

// ---- members ------------------------------------------------------------
router.post('/:groupId/members', loadGroup, requireAdmin, validate(memberSchema), asyncHandler(async (req, res) => {
  const { name, email } = req.body;
  if (email && req.group.members.some((m) => m.email === email))
    throw new ApiError(409, 'A member with this email is already in the group');
  const linked = email ? await User.findOne({ email }) : null;
  req.group.members.push({ name, email, user: linked?._id ?? null, role: 'member' });
  await req.group.save();
  await invalidateGroup(req.group._id);
  res.status(201).json(serializeGroup(req.group, req.userId));
}));

router.patch('/:groupId/members/:memberId', loadGroup, requireAdmin,
  validate(z.object({ name: z.string().trim().min(1).max(60).optional(), role: z.enum(['admin', 'member']).optional() })),
  asyncHandler(async (req, res) => {
    const member = req.group.members.id(req.params.memberId);
    if (!member) throw new ApiError(404, 'Member not found');
    if (req.body.role === 'member' && member.role === 'admin' && req.group.members.filter((m) => m.role === 'admin').length === 1)
      throw new ApiError(400, 'A group needs at least one admin');
    if (req.body.name) member.name = req.body.name;
    if (req.body.role) member.role = req.body.role;
    await req.group.save();
    await invalidateGroup(req.group._id);
    res.json(serializeGroup(req.group, req.userId));
  }));

router.delete('/:groupId/members/:memberId', loadGroup, requireAdmin, asyncHandler(async (req, res) => {
  const member = req.group.members.id(req.params.memberId);
  if (!member) throw new ApiError(404, 'Member not found');
  if (member.role === 'admin' && req.group.members.filter((m) => m.role === 'admin').length === 1)
    throw new ApiError(400, 'You cannot remove the only admin');
  const id = member._id;
  const [usedInExpense, usedInSettlement] = await Promise.all([
    Expense.exists({ group: req.group._id, $or: [{ paidBy: id }, { 'splits.member': id }] }),
    Settlement.exists({ group: req.group._id, $or: [{ from: id }, { to: id }] }),
  ]);
  if (usedInExpense || usedInSettlement)
    throw new ApiError(409, `${member.name} is part of existing expenses or settlements. Delete or edit those first.`);
  member.deleteOne();
  await req.group.save();
  await invalidateGroup(req.group._id);
  res.json(serializeGroup(req.group, req.userId));
}));

// ---- derived data -------------------------------------------------------
router.get('/:groupId/balances', loadGroup, asyncHandler(async (req, res) =>
  res.json(await cached(`g:${req.group._id}:balances`, 60, () => buildBalances(req.group)))));

router.get('/:groupId/summary', loadGroup, asyncHandler(async (req, res) =>
  res.json(await cached(`g:${req.group._id}:summary`, 60, () => buildSummary(req.group)))));

router.use('/:groupId/expenses', loadGroup, expensesRouter);
router.use('/:groupId/settlements', loadGroup, settlementsRouter);

export default router;
