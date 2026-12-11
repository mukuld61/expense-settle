import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import User, { publicUser } from '../models/User.js';
import Group from '../models/Group.js';
import { signToken, requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { ApiError, asyncHandler } from '../utils/http.js';

const router = Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8, 'Password must be at least 8 characters').max(100),
});
const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

router.post('/register', validate(registerSchema), asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;
  if (await User.exists({ email })) throw new ApiError(409, 'An account with this email already exists');
  const user = await User.create({ name, email, passwordHash: await bcrypt.hash(password, 10) });
  // If someone already added this email as a guest member of a group, link the account to it.
  await Group.updateMany(
    { 'members.email': email },
    { $set: { 'members.$[m].user': user._id } },
    { arrayFilters: [{ 'm.email': email, 'm.user': null }] }
  );
  res.status(201).json({ token: signToken(user), user: publicUser(user) });
}));

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

router.post('/login', validate(loginSchema), asyncHandler(async (req, res) => {
  const user = await User.findOne({ email: req.body.email }).select('+passwordHash');
  const ok = await bcrypt.compare(req.body.password, user?.passwordHash || DUMMY_HASH); // constant-ish time
  if (!user || !ok) throw new ApiError(401, 'Invalid email or password');
  res.json({ token: signToken(user), user: publicUser(user) });
}));

router.get('/me', requireAuth, asyncHandler(async (req, res) => {
  const user = await User.findById(req.userId);
  if (!user) throw new ApiError(401, 'Account no longer exists');
  res.json({ user: publicUser(user) });
}));

export default router;
