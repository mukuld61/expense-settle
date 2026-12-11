export const CATEGORIES = ['food', 'travel', 'stay', 'shopping', 'entertainment', 'utilities', 'rent', 'other'];
export const CAT_COLORS = ['#0f766e', '#2563eb', '#7c3aed', '#c2410c', '#be185d', '#4d7c0f', '#0369a1', '#64748b'];

export const fmt = (paise) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format((paise || 0) / 100);
export const fmtDate = (d) => new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const toInputDate = (d) => new Date(d).toISOString().slice(0, 10);
export const errMsg = (e) => e?.response?.data?.message || e?.message || 'Something went wrong';
export const monthLabel = (ym) =>
  new Date(`${ym}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });

// Same largest-remainder algorithm as the server, so the live preview matches what is saved.
export function allocate(total, weights) {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!(sum > 0)) return weights.map(() => 0);
  const raw = weights.map((w) => (total * w) / sum);
  const parts = raw.map(Math.floor);
  let rem = total - parts.reduce((a, b) => a + b, 0);
  const order = raw.map((r, i) => ({ i, f: r - parts[i] })).sort((a, b) => b.f - a.f || a.i - b.i);
  for (let k = 0; rem > 0; k = (k + 1) % order.length, rem--) parts[order[k].i] += 1;
  return parts;
}
