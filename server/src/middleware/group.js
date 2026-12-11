import Group from '../models/Group.js';
import { ApiError, asyncHandler } from '../utils/http.js';

// Loads :groupId, and makes sure the logged-in user is a member of it.
export const loadGroup = asyncHandler(async (req, _res, next) => {
  const group = await Group.findById(req.params.groupId);
  if (!group) throw new ApiError(404, 'Group not found');
  const me = group.members.find((m) => m.user && String(m.user) === req.userId);
  if (!me) throw new ApiError(403, 'You are not a member of this group');
  req.group = group;
  req.me = me;
  next();
});

export const requireAdmin = (req, _res, next) =>
  req.me.role === 'admin' ? next() : next(new ApiError(403, 'Only group admins can do this'));
