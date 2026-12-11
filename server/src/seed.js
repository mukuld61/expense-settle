// Creates demo users + a sample group so the app looks alive straight away.
//   npm run seed        (login: alice@demo.com / Demo@1234)
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { env } from './config/env.js';
import User from './models/User.js';
import Group from './models/Group.js';
import Expense from './models/Expense.js';
import Settlement from './models/Settlement.js';
import { computeSplits } from './utils/splits.js';
import { toPaise } from './utils/money.js';

await mongoose.connect(env.mongoUri);
const emails = ['alice@demo.com', 'bob@demo.com', 'carol@demo.com'];
const old = await User.find({ email: { $in: emails } });
const oldGroups = await Group.find({ createdBy: { $in: old.map((u) => u._id) } });
await Promise.all([
  Expense.deleteMany({ group: { $in: oldGroups.map((g) => g._id) } }),
  Settlement.deleteMany({ group: { $in: oldGroups.map((g) => g._id) } }),
  Group.deleteMany({ _id: { $in: oldGroups.map((g) => g._id) } }),
  User.deleteMany({ email: { $in: emails } }),
]);

const passwordHash = await bcrypt.hash('Demo@1234', 10);
const [alice, bob, carol] = await User.create(
  ['Alice', 'Bob', 'Carol'].map((name, i) => ({ name, email: emails[i], passwordHash }))
);
const group = await Group.create({
  name: 'Goa Trip 2026', description: 'Beach week with the college gang', createdBy: alice._id,
  members: [
    { name: 'Alice', email: alice.email, user: alice._id, role: 'admin' },
    { name: 'Bob', email: bob.email, user: bob._id },
    { name: 'Carol', email: carol.email, user: carol._id },
    { name: 'Dev (guest)' },
  ],
});
const [A, B, C, D] = group.members.map((m) => String(m._id));
const all = (type, values = []) => [A, B, C, D].map((member, i) => ({ member, value: values[i] }));

const rows = [
  ['Villa booking', 24000, 'stay', A, 'equal', all('equal'), '2026-11-02'],
  ['Dinner at Fisherman’s Wharf', 6200, 'food', B, 'shares', all('shares', [1, 2, 1, 2]), '2026-11-03'],
  ['Scooter rentals', 3000, 'travel', C, 'percentage', [{ member: A, value: 25 }, { member: B, value: 25 }, { member: C, value: 50 }], '2026-11-03'],
  ['Groceries', 2340.5, 'food', D, 'exact', all('exact', [600, 700.5, 540, 500]), '2026-11-04'],
  ['Water sports', 8000, 'entertainment', A, 'equal', all('equal'), '2026-11-05'],
];
for (const [description, amount, category, paidBy, splitType, participants, date] of rows) {
  const total = toPaise(amount);
  await Expense.create({
    group: group._id, description, amount: total, category, paidBy, splitType, date,
    splits: computeSplits({ total, splitType, participants }), createdBy: alice._id,
  });
}
await Settlement.create({ group: group._id, from: C, to: A, amount: toPaise(2000), note: 'UPI', createdBy: carol._id });

console.log('Seeded. Login with alice@demo.com / Demo@1234 (also bob@demo.com, carol@demo.com)');
await mongoose.disconnect();
