import test from 'node:test';
import assert from 'node:assert/strict';
import { allocate, computeSplits } from '../src/utils/splits.js';
import { computeBalances, simplifyDebts } from '../src/utils/balances.js';

const sum = (a) => a.reduce((x, y) => x + y, 0);

test('allocate: ₹100 split 3 ways adds up exactly', () => {
  const parts = allocate(10000, [1, 1, 1]);
  assert.deepEqual(parts, [3334, 3333, 3333]);
  assert.equal(sum(parts), 10000);
});

test('allocate: always sums to total for awkward inputs', () => {
  for (let total = 1; total < 500; total += 7) {
    for (const w of [[1, 1, 1], [2, 3, 5], [33.33, 33.33, 33.34], [1, 2, 3, 4, 5, 6, 7]]) {
      assert.equal(sum(allocate(total, w)), total);
    }
  }
});

test('equal split', () => {
  const s = computeSplits({ total: 10000, splitType: 'equal', participants: [{ member: 'a' }, { member: 'b' }, { member: 'c' }] });
  assert.equal(sum(s.map((x) => x.amount)), 10000);
});

test('percentage split must total 100', () => {
  assert.throws(() => computeSplits({ total: 1000, splitType: 'percentage', participants: [{ member: 'a', value: 60 }, { member: 'b', value: 30 }] }), /add up to 100/);
  const s = computeSplits({ total: 1000, splitType: 'percentage', participants: [{ member: 'a', value: 60 }, { member: 'b', value: 40 }] });
  assert.deepEqual(s.map((x) => x.amount), [600, 400]);
});

test('exact split must match the total', () => {
  assert.throws(() => computeSplits({ total: 1000, splitType: 'exact', participants: [{ member: 'a', value: 4 }, { member: 'b', value: 5 }] }), /add up to the total/);
  const s = computeSplits({ total: 1000, splitType: 'exact', participants: [{ member: 'a', value: 4 }, { member: 'b', value: 6 }] });
  assert.deepEqual(s.map((x) => x.amount), [400, 600]);
});

test('shares split', () => {
  const s = computeSplits({ total: 1200, splitType: 'shares', participants: [{ member: 'a', value: 1 }, { member: 'b', value: 3 }] });
  assert.deepEqual(s.map((x) => x.amount), [300, 900]);
});

test('duplicate / empty participants rejected', () => {
  assert.throws(() => computeSplits({ total: 100, splitType: 'equal', participants: [] }));
  assert.throws(() => computeSplits({ total: 100, splitType: 'equal', participants: [{ member: 'a' }, { member: 'a' }] }));
});

test('balances: payer is owed, others owe; nets always sum to zero', () => {
  const expenses = [{ paidBy: 'A', amount: 30000, splits: [{ member: 'A', amount: 10000 }, { member: 'B', amount: 10000 }, { member: 'C', amount: 10000 }] }];
  const b = computeBalances(['A', 'B', 'C'], expenses, []);
  const net = Object.fromEntries(b.map((x) => [x.member, x.net]));
  assert.deepEqual(net, { A: 20000, B: -10000, C: -10000 });
  assert.equal(sum(b.map((x) => x.net)), 0);
});

test('settlements reduce balances; deleting an expense recomputes correctly', () => {
  const e1 = { paidBy: 'A', amount: 30000, splits: [{ member: 'A', amount: 10000 }, { member: 'B', amount: 10000 }, { member: 'C', amount: 10000 }] };
  const e2 = { paidBy: 'B', amount: 6000, splits: [{ member: 'A', amount: 3000 }, { member: 'B', amount: 3000 }] };
  const settlements = [{ from: 'C', to: 'A', amount: 10000 }];
  let b = computeBalances(['A', 'B', 'C'], [e1, e2], settlements);
  assert.equal(b.find((x) => x.member === 'C').net, 0);
  assert.equal(sum(b.map((x) => x.net)), 0);
  b = computeBalances(['A', 'B', 'C'], [e1], settlements); // e2 deleted
  assert.equal(b.find((x) => x.member === 'B').net, -10000);
});

test('simplifyDebts clears everyone with at most n-1 transfers', () => {
  const balances = [
    { member: 'A', net: 5000 }, { member: 'B', net: -3000 }, { member: 'C', net: -4000 }, { member: 'D', net: 2000 },
  ];
  const t = simplifyDebts(balances);
  assert.ok(t.length <= 3);
  const net = Object.fromEntries(balances.map((b) => [b.member, b.net]));
  for (const x of t) { net[x.from] += x.amount; net[x.to] -= x.amount; }
  assert.ok(Object.values(net).every((v) => v === 0));
});
