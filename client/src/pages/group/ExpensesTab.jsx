import { useEffect, useState } from 'react';
import api from '../../api';
import ExpenseForm from '../../components/ExpenseForm.jsx';
import { Empty, ErrorBox, useDebounced } from '../../components/ui.jsx';
import { CATEGORIES, errMsg, fmt, fmtDate } from '../../utils.js';

export default function ExpensesTab({ group, version, reload }) {
  const [filters, setFilters] = useState({ search: '', category: '', paidBy: '', from: '', to: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null);
  const search = useDebounced(filters.search);
  const names = Object.fromEntries(group.members.map((m) => [m.id, m.name]));

  useEffect(() => { setPage(1); }, [search, filters.category, filters.paidBy, filters.from, filters.to]);

  useEffect(() => {
    const params = { page, limit: 8, search, category: filters.category, paidBy: filters.paidBy, from: filters.from, to: filters.to };
    Object.keys(params).forEach((k) => params[k] === '' && delete params[k]);
    api.get(`/groups/${group.id}/expenses`, { params })
      .then((r) => { setData(r.data); setError(''); })
      .catch((e) => setError(errMsg(e)));
  }, [group.id, page, search, filters.category, filters.paidBy, filters.from, filters.to, version]);

  const remove = async (e) => {
    if (!confirm(`Delete "${e.description}"? Balances will be recalculated.`)) return;
    try { await api.delete(`/groups/${group.id}/expenses/${e.id}`); reload(); } catch (err) { setError(errMsg(err)); }
  };
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  const filtered = Object.values(filters).some(Boolean);

  return (
    <>
      <div className="filters">
        <input placeholder="Search expenses…" value={filters.search} onChange={set('search')} aria-label="Search" />
        <select value={filters.category} onChange={set('category')} aria-label="Category"><option value="">All categories</option>{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select>
        <select value={filters.paidBy} onChange={set('paidBy')} aria-label="Paid by"><option value="">Anyone paid</option>{group.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        <input type="date" value={filters.from} onChange={set('from')} aria-label="From date" />
        <input type="date" value={filters.to} onChange={set('to')} aria-label="To date" />
        {filtered && <button className="btn ghost" onClick={() => setFilters({ search: '', category: '', paidBy: '', from: '', to: '' })}>Clear</button>}
      </div>
      <ErrorBox message={error} />
      {!data ? <div className="center muted">Loading…</div> : data.items.length === 0 ? (
        <Empty title={filtered ? 'No expenses match these filters' : 'No expenses yet'} hint={filtered ? 'Try clearing a filter.' : 'Use “Add expense” to record the first one.'} />
      ) : (
        <div className="card flush">
          <ul className="list">
            {data.items.map((e) => {
              const mine = e.splits.find((s) => s.member === group.me);
              return (
                <li key={e.id} className="expense">
                  <div className="exp-main">
                    <strong>{e.description}</strong>
                    <div className="muted small">
                      <span className={`chip c-${e.category}`}>{e.category}</span> {fmtDate(e.date)} · paid by {names[e.paidBy] || 'Unknown'} · split {e.splitType} among {e.splits.length}
                    </div>
                    {e.notes && <div className="small muted">“{e.notes}”</div>}
                  </div>
                  <div className="right">
                    <strong>{fmt(e.amount)}</strong>
                    <div className="muted small">{mine ? `your share ${fmt(mine.amount)}` : 'not involved'}</div>
                  </div>
                  {e.canEdit && (
                    <div className="row-actions">
                      <button className="btn ghost" onClick={() => setEditing(e)}>Edit</button>
                      <button className="btn ghost danger" onClick={() => remove(e)}>Delete</button>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      {data && data.pages > 1 && (
        <div className="pager">
          <button className="btn ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {data.page} of {data.pages} · {data.total} expenses</span>
          <button className="btn ghost" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
      {editing && <ExpenseForm group={group} expense={editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />}
    </>
  );
}
