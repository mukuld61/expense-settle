// End-to-end API check. Needs a running API + MongoDB:  node tests/api.integration.mjs
const B = process.env.API || 'http://localhost:5000/api';
let pass = 0, fail = 0;
const ok = (c, m) => { c ? pass++ : (fail++, console.log('  FAIL:', m)); };
const call = async (method, path, token, body) => {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, body: body && JSON.stringify(body) });
  const text = await r.text();
  return { s: r.status, d: text ? JSON.parse(text) : null };
};
const rnd = Math.random().toString(36).slice(2, 7);

// auth
let r = await call('POST', '/auth/register', null, { name: 'Tester', email: `t${rnd}@x.com`, password: 'short' });
ok(r.s === 400, 'short password rejected');
r = await call('POST', '/auth/register', null, { name: 'Tester', email: `t${rnd}@x.com`, password: 'Passw0rd!x' });
ok(r.s === 201 && r.d.token, 'register');
const T = r.d.token;
r = await call('POST', '/auth/register', null, { name: 'Dup', email: `t${rnd}@x.com`, password: 'Passw0rd!x' });
ok(r.s === 409, 'duplicate email rejected');
r = await call('POST', '/auth/login', null, { email: `t${rnd}@x.com`, password: 'wrong-pass' });
ok(r.s === 401, 'bad login rejected');
r = await call('GET', '/groups', null);
ok(r.s === 401, 'auth required');

// group + members (one guest, one future-registered by email)
r = await call('POST', '/groups', T, { name: 'Flat', members: [{ name: 'Guest' }, { name: 'Later', email: `later${rnd}@x.com` }] });
ok(r.s === 201 && r.d.members.length === 3, 'create group');
const G = r.d.id; const [me, guest, later] = r.d.members.map((m) => m.id);

// $ operator injection attempt is sanitised
r = await call('POST', '/auth/login', null, { email: { $gt: '' }, password: 'x' });
ok(r.s === 400, 'NoSQL injection payload rejected');

// expenses: ₹100 equal among 3 -> 33.34/33.33/33.33
r = await call('POST', `/groups/${G}/expenses`, T, { description: 'Rent', amount: 100, paidBy: me, splitType: 'equal', participants: [me, guest, later].map((m) => ({ member: m })) });
ok(r.s === 201 && r.d.splits.reduce((a, s) => a + s.amount, 0) === 10000, 'equal split sums to total');
const E1 = r.d.id;
r = await call('POST', `/groups/${G}/expenses`, T, { description: 'Bad pct', amount: 100, paidBy: me, splitType: 'percentage', participants: [{ member: me, value: 50 }, { member: guest, value: 40 }] });
ok(r.s === 400, 'percentage != 100 rejected');
r = await call('POST', `/groups/${G}/expenses`, T, { description: 'Bad exact', amount: 100, paidBy: me, splitType: 'exact', participants: [{ member: me, value: 50 }, { member: guest, value: 40 }] });
ok(r.s === 400, 'exact != total rejected');
r = await call('POST', `/groups/${G}/expenses`, T, { description: 'Shares', amount: 60, paidBy: guest, splitType: 'shares', participants: [{ member: me, value: 1 }, { member: guest, value: 2 }] });
ok(r.s === 201, 'shares split'); const E2 = r.d.id;

let b = (await call('GET', `/groups/${G}/balances`, T)).d;
ok(b.balances.reduce((a, x) => a + x.net, 0) === 0, 'nets sum to zero');

console.log('  nets (paise):', Object.fromEntries(b.balances.map((x) => [x.name, x.net])));

// edit recalculates, delete recalculates
r = await call('PUT', `/groups/${G}/expenses/${E1}`, T, { description: 'Rent', amount: 200, paidBy: me, splitType: 'equal', participants: [{ member: me }, { member: guest }] });
ok(r.s === 200 && r.d.amount === 20000, 'edit expense');
b = (await call('GET', `/groups/${G}/balances`, T)).d;
ok(b.balances.find((x) => x.member === later).net === 0, 'removed participant now has zero balance after edit');
ok(b.balances.reduce((a, x) => a + x.net, 0) === 0, 'still sums to zero after edit');

// settlements: overpay guard, valid payment, balances shift
const sug = b.suggested[0];
r = await call('POST', `/groups/${G}/settlements`, T, { from: sug.from, to: sug.to, amount: sug.amount / 100 + 50 });
ok(r.s === 400, 'overpayment rejected');
r = await call('POST', `/groups/${G}/settlements`, T, { from: me, to: me, amount: 1 });
ok(r.s === 400, 'self payment rejected');
r = await call('POST', `/groups/${G}/settlements`, T, { from: sug.from, to: sug.to, amount: sug.amount / 100 });
ok(r.s === 201, 'valid settlement'); const S1 = r.d.id;
b = (await call('GET', `/groups/${G}/balances`, T)).d;
ok(b.suggested.length === 0 && b.totals.pending === 0, 'fully settled after paying suggestion');
await call('DELETE', `/groups/${G}/settlements/${S1}`, T);
b = (await call('GET', `/groups/${G}/balances`, T)).d;
ok(b.totals.pending > 0, 'deleting settlement restores pending balance');

// member removal guarded
r = await call('DELETE', `/groups/${G}/members/${guest}`, T);
ok(r.s === 409, 'cannot remove member used in expenses');
r = await call('DELETE', `/groups/${G}/members/${later}`, T);
ok(r.s === 200, 'can remove unused member');
r = await call('DELETE', `/groups/${G}/members/${me}`, T);
ok(r.s === 400, 'cannot remove only admin');

// list: search / filter / pagination
for (let i = 0; i < 12; i++) await call('POST', `/groups/${G}/expenses`, T, { description: `Coffee ${i}`, amount: 10 + i, category: 'food', paidBy: me, participants: [{ member: me }, { member: guest }] });
r = await call('GET', `/groups/${G}/expenses?search=coffee&limit=5&page=3`, T);
ok(r.d.items.length === 2 && r.d.total === 12 && r.d.pages === 3, 'search + pagination');
r = await call('GET', `/groups/${G}/expenses?category=food&search=${encodeURIComponent('.*')}`, T);
ok(r.s === 200 && r.d.total === 0, 'regex chars escaped in search');

// access control: a stranger cannot see the group
const o = (await call('POST', '/auth/register', null, { name: 'Other', email: `o${rnd}@x.com`, password: 'Passw0rd!x' })).d.token;
ok((await call('GET', `/groups/${G}`, o)).s === 403, 'non-member forbidden');
ok((await call('GET', `/groups/${G}/expenses`, o)).s === 403, 'non-member cannot list expenses');

// guest later registers with the invited email -> auto-linked, can access, is not admin
const l = (await call('POST', '/auth/register', null, { name: 'Later', email: `later${rnd}@x.com`, password: 'Passw0rd!x' })).d.token;
r = await call('GET', '/groups', l);
ok(r.s === 200, 'invited-by-email list ok'); // 'Later' was removed above, so expect no access
ok(r.d.length === 0, 'removed member not linked');
r = await call('POST', `/groups/${G}/members`, T, { name: 'Later again', email: `later${rnd}@x.com` });
ok(r.s === 201, 're-add member by email');
r = await call('GET', '/groups', l);
ok(r.d.length === 1 && r.d[0].myRole === 'member', 'registered user linked + role member');
r = await call('POST', `/groups/${G}/members`, l, { name: 'X' });
ok(r.s === 403, 'non-admin cannot add members');

// dashboard
r = await call('GET', '/dashboard', T);
ok(r.s === 200 && r.d.groups.length === 1 && 'owed' in r.d.totals, 'dashboard');

// summary
r = await call('GET', `/groups/${G}/summary`, T);
ok(r.s === 200 && r.d.expenseCount === 14 && r.d.byCategory.length >= 1, 'summary aggregates');

// delete expense + group
ok((await call('DELETE', `/groups/${G}/expenses/${E2}`, T)).s === 204, 'delete expense');
ok((await call('DELETE', `/groups/${G}`, T)).s === 204, 'delete group');
ok((await call('GET', `/groups/${G}`, T)).s === 404, 'group gone');

// seeded demo: Alice dashboard
const al = (await call('POST', '/auth/login', null, { email: 'alice@demo.com', password: 'Demo@1234' })).d.token;
r = await call('GET', '/dashboard', al);
console.log('  alice totals:', r.d.totals, '| groups:', r.d.groups.map((g) => `${g.name} net=${g.myNet}`));
ok(r.d.groups.length === 1, 'seeded group visible');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
