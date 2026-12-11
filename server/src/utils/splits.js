import { ApiError } from './http.js';
import { toPaise } from './money.js';

export const SPLIT_TYPES = ['equal', 'exact', 'percentage', 'shares'];

/**
 * Largest-remainder allocation: divides `total` (integer paise) in proportion to
 * `weights`, guaranteeing the parts are integers that add up to exactly `total`.
 */
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) throw new ApiError(400, 'Split weights must add up to more than zero');
  const raw = weights.map((w) => (total * w) / sum);
  const parts = raw.map(Math.floor);
  let remainder = total - parts.reduce((a, b) => a + b, 0);
  const order = raw
    .map((r, i) => ({ i, frac: r - parts[i] }))
    .sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (let k = 0; remainder > 0; k = (k + 1) % order.length, remainder--) parts[order[k].i] += 1;
  return parts;
}

/**
 * participants: [{ member, value? }]
 *  - equal:      value ignored
 *  - shares:     value = number of shares (> 0)
 *  - percentage: value = percent, all must add up to 100
 *  - exact:      value = rupees, all must add up to the expense total
 * Returns [{ member, amount (paise), value }]
 */
export function computeSplits({ total, splitType, participants }) {
  if (!Number.isInteger(total) || total <= 0) throw new ApiError(400, 'Amount must be greater than zero');
  if (!participants?.length) throw new ApiError(400, 'Select at least one participant');
  const ids = participants.map((p) => String(p.member));
  if (new Set(ids).size !== ids.length) throw new ApiError(400, 'A participant is listed more than once');

  let amounts;
  switch (splitType) {
    case 'equal':
      amounts = allocate(total, ids.map(() => 1));
      break;
    case 'shares': {
      const w = participants.map((p) => Number(p.value));
      if (w.some((x) => !(x > 0))) throw new ApiError(400, 'Every share must be greater than zero');
      amounts = allocate(total, w);
      break;
    }
    case 'percentage': {
      const w = participants.map((p) => Number(p.value));
      if (w.some((x) => !(x >= 0))) throw new ApiError(400, 'Percentages cannot be negative');
      const sum = w.reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 0.01)
        throw new ApiError(400, `Percentages must add up to 100 (currently ${+sum.toFixed(2)})`);
      amounts = allocate(total, w);
      break;
    }
    case 'exact': {
      amounts = participants.map((p) => toPaise(p.value));
      if (amounts.some((a) => !Number.isInteger(a) || a < 0)) throw new ApiError(400, 'Invalid exact amount');
      const sum = amounts.reduce((a, b) => a + b, 0);
      if (sum !== total)
        throw new ApiError(400, `Exact amounts must add up to the total (difference ${((total - sum) / 100).toFixed(2)})`);
      break;
    }
    default:
      throw new ApiError(400, 'Unknown split type');
  }
  return participants.map((p, i) => ({ member: ids[i], amount: amounts[i], value: p.value ?? null }));
}
