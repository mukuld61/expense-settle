import { useMemo, useState } from 'react';
import api from '../api';
import { ErrorBox, Modal } from './ui.jsx';
import { CATEGORIES, allocate, errMsg, fmt, toInputDate } from '../utils.js';

const TYPES = [
  ['equal', 'Equally'],
  ['exact', 'Exact amounts'],
  ['percentage', 'Percentages'],
  ['shares', 'Shares'],
];

export default function ExpenseForm({ group, expense, onClose, onSaved }) {
  const editing = !!expense;
  const [form, setForm] = useState({
    description: expense?.description ?? '',
    amount: expense ? String(expense.amount / 100) : '',
    category: expense?.category ?? 'food',
    date: toInputDate(expense?.date ?? new Date()),
    paidBy: expense?.paidBy ?? group.me ?? group.members[0].id,
    splitType: expense?.splitType ?? 'equal',
    notes: expense?.notes ?? '',
  });
  // per-member: selected + raw value (percent / shares / rupees)
  const [rows, setRows] = useState(() => {
    const init = {};
    for (const m of group.members) {
      const s = expense?.splits.find((x) => x.member === m.id);
      init[m.id] = {
        on: expense ? !!s : true,
        value: s ? String(s.value ?? (expense.splitType === 'exact' ? s.amount / 100 : '')) : '',
      };
    }
    return init;
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const setF = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const setRow = (id, patch) => setRows({ ...rows, [id]: { ...rows[id], ...patch } });
  const selected = group.members.filter((m) => rows[m.id].on);
  const totalPaise = Math.round(Number(form.amount || 0) * 100);

  // live preview, mirrors the server's algorithm
  const preview = useMemo(() => {
    const t = form.splitType;
    const vals = selected.map((m) => Number(rows[m.id].value) || 0);
    let amounts = [];
    let note = '';
    if (t === 'equal') amounts = allocate(totalPaise, selected.map(() => 1));
    else if (t === 'shares') amounts = allocate(totalPaise, vals);
    else if (t === 'percentage') {
      const sum = vals.reduce((a, b) => a + b, 0);
      amounts = allocate(totalPaise, vals);
      note = Math.abs(sum - 100) > 0.01 ? `Percentages total ${+sum.toFixed(2)}% — must be 100%` : '';
    } else {
      amounts = vals.map((v) => Math.round(v * 100));
      const diff = totalPaise - amounts.reduce((a, b) => a + b, 0);
      note = diff !== 0 ? `${diff > 0 ? 'Remaining' : 'Over by'} ${fmt(Math.abs(diff))}` : '';
    }
    return { amounts, note };
  }, [form.splitType, totalPaise, rows, group.members]); // eslint-disable-line

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (selected.length === 0) return setError('Select at least one participant');
    setBusy(true);
    const payload = {
      ...form,
      amount: Number(form.amount),
      participants: selected.map((m) => ({
        member: m.id,
        value: form.splitType === 'equal' ? undefined : Number(rows[m.id].value),
      })),
    };
    try {
      if (editing) await api.put(`/groups/${group.id}/expenses/${expense.id}`, payload);
      else await api.post(`/groups/${group.id}/expenses`, payload);
      onSaved();
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  };

  const unit = { exact: '₹', percentage: '%', shares: 'shares' }[form.splitType];

  return (
    <Modal title={editing ? 'Edit expense' : 'Add expense'} onClose={onClose} wide>
      <form onSubmit={submit} className="stack">
        <ErrorBox message={error} />
        <div className="grid-form">
          <label className="span-2">Description<input value={form.description} onChange={setF('description')} required maxLength={120} autoFocus /></label>
          <label>Amount (₹)<input type="number" step="0.01" min="0.01" value={form.amount} onChange={setF('amount')} required /></label>
          <label>Date<input type="date" value={form.date} onChange={setF('date')} required /></label>
          <label>Category
            <select value={form.category} onChange={setF('category')}>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></label>
          <label>Paid by
            <select value={form.paidBy} onChange={setF('paidBy')}>{group.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
        </div>

        <div>
          <div className="seg" role="tablist" aria-label="Split method">
            {TYPES.map(([v, label]) => (
              <button type="button" key={v} className={form.splitType === v ? 'active' : ''} onClick={() => setForm({ ...form, splitType: v })}>{label}</button>
            ))}
          </div>
          <ul className="people">
            {group.members.map((m, i) => {
              const r = rows[m.id];
              const idx = selected.findIndex((s) => s.id === m.id);
              return (
                <li key={m.id}>
                  <label className="check">
                    <input type="checkbox" checked={r.on} onChange={(e) => setRow(m.id, { on: e.target.checked })} /> {m.name}
                  </label>
                  {r.on && form.splitType !== 'equal' && (
                    <span className="val"><input type="number" step="any" min="0" value={r.value} onChange={(e) => setRow(m.id, { value: e.target.value })} required aria-label={`${m.name} ${unit}`} /> <span className="muted">{unit}</span></span>
                  )}
                  <span className="share">{r.on && totalPaise > 0 && preview.amounts[idx] != null ? fmt(preview.amounts[idx]) : '—'}</span>
                </li>
              );
            })}
          </ul>
          {preview.note && <p className="warn">{preview.note}</p>}
        </div>

        <label>Notes <span className="muted">(optional)</span><input value={form.notes} onChange={setF('notes')} maxLength={500} /></label>
        <div className="actions">
          <button type="button" className="btn ghost" onClick={onClose}>Cancel</button>
          <button className="btn primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : 'Add expense'}</button>
        </div>
      </form>
    </Modal>
  );
}
