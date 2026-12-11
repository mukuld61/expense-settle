export const serializeGroup = (g, userId) => {
  const me = g.members.find((m) => m.user && String(m.user) === userId);
  return {
    id: String(g._id),
    name: g.name,
    description: g.description,
    createdAt: g.createdAt,
    me: me ? String(me._id) : null,
    myRole: me?.role || null,
    members: g.members.map((m) => ({
      id: String(m._id),
      name: m.name,
      email: m.email || null,
      role: m.role,
      linked: !!m.user,
    })),
  };
};

export const serializeExpense = (e, viewer) => ({
  id: String(e._id),
  description: e.description,
  amount: e.amount,
  category: e.category,
  date: e.date,
  paidBy: String(e.paidBy),
  splitType: e.splitType,
  splits: e.splits.map((s) => ({ member: String(s.member), amount: s.amount, value: s.value })),
  notes: e.notes,
  canEdit: viewer.isAdmin || String(e.createdBy) === viewer.userId,
  createdAt: e.createdAt,
  updatedAt: e.updatedAt,
});

export const serializeSettlement = (s, viewer) => ({
  id: String(s._id),
  from: String(s.from),
  to: String(s.to),
  amount: s.amount,
  note: s.note,
  date: s.date,
  canEdit: viewer.isAdmin || String(s.createdBy) === viewer.userId,
});
