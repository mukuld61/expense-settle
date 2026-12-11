import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../api';
import { Amount, Empty, ErrorBox, Modal } from '../components/ui.jsx';
import { CATEGORIES, CAT_COLORS, errMsg, fmt, monthLabel } from '../utils.js';

function NewGroupModal({ onClose }) {
  const nav = useNavigate();
  const [form, setForm] = useState({ name: '', description: '', people: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true); setError('');
    // one person per line: "Name" or "Name, email@x.com"
    const members = form.people.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const [name, email] = l.split(',').map((s) => s.trim());
      return { name, email };
    });
    try {
      const { data } = await api.post('/groups', { name: form.name, description: form.description, members });
      nav(`/groups/${data.id}`);
    } catch (err) { setError(errMsg(err)); setBusy(false); }
  };

  return (
    <Modal title="New group" onClose={onClose}>
      <form onSubmit={submit} className="stack">
        <ErrorBox message={error} />
        <label>Group name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={2} autoFocus /></label>
        <label>Description <span className="muted">(optional)</span>
          <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={300} /></label>
        <label>Members <span className="muted">(optional, one per line: Name, email)</span>
          <textarea rows={4} value={form.people} placeholder={'Bob, bob@example.com\nCarol'} onChange={(e) => setForm({ ...form, people: e.target.value })} /></label>
        <p className="hint">You are added as admin. Guests without an email can be linked later.</p>
        <button className="btn primary" disabled={busy}>{busy ? 'Creating…' : 'Create group'}</button>
      </form>
    </Modal>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);

  useEffect(() => { api.get('/dashboard').then((r) => setData(r.data)).catch((e) => setError(errMsg(e))); }, []);

  if (error) return <ErrorBox message={error} />;
  if (!data) return <div className="center muted">Loading…</div>;
  const { totals, groups, monthly, byCategory } = data;

  return (
    <>
      <div className="page-head">
        <h1>Your balances</h1>
        <button className="btn primary" onClick={() => setCreating(true)}>New group</button>
      </div>

      <div className="stats">
        <div className="stat"><span className="muted">You are owed</span><strong className="pos">{fmt(totals.owed)}</strong></div>
        <div className="stat"><span className="muted">You owe</span><strong className="neg">{fmt(totals.owe)}</strong></div>
        <div className="stat"><span className="muted">Net position</span><strong><Amount paise={totals.net} signed /></strong></div>
      </div>

      <section className="grid-2">
        <div className="card">
          <h3>Groups</h3>
          {groups.length === 0 ? (
            <Empty title="No groups yet" hint="Create a group to start splitting expenses."><button className="btn primary" onClick={() => setCreating(true)}>Create your first group</button></Empty>
          ) : (
            <ul className="list">
              {groups.map((g) => (
                <li key={g.id}>
                  <Link to={`/groups/${g.id}`} className="row-link">
                    <div>
                      <strong>{g.name}</strong>
                      <div className="muted small">{g.memberCount} members · {g.expenseCount} expenses · {fmt(g.totalSpend)} total</div>
                    </div>
                    <div className="right">
                      <Amount paise={g.myNet} signed />
                      <div className="muted small">{g.myNet > 0 ? 'you are owed' : g.myNet < 0 ? 'you owe' : 'settled up'}</div>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="card">
          <h3>Your spending by month</h3>
          {monthly.length === 0 ? <p className="muted">Your share of expenses will chart here.</p> : (
            <div className="chart">
              <ResponsiveContainer>
                <BarChart data={monthly.map((m) => ({ ...m, label: monthLabel(m.month), rupees: m.total / 100 }))}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" /><YAxis width={55} />
                  <Tooltip formatter={(v) => fmt(v * 100)} />
                  <Bar dataKey="rupees" name="Your share" fill="#0f766e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>

      {byCategory.length > 0 && (
        <div className="card">
          <h3>Where your money goes</h3>
          <div className="chart">
            <ResponsiveContainer>
              <PieChart>
                <Pie data={byCategory.map((c) => ({ name: c.category, value: c.total / 100 }))} dataKey="value" nameKey="name" innerRadius={50} outerRadius={90} label={(p) => p.name}>
                  {byCategory.map((c) => <Cell key={c.category} fill={CAT_COLORS[CATEGORIES.indexOf(c.category)] || '#64748b'} />)}
                </Pie>
                <Tooltip formatter={(v) => fmt(v * 100)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {creating && <NewGroupModal onClose={() => setCreating(false)} />}
    </>
  );
}
