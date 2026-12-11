import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import api from '../../api';
import { Empty, ErrorBox } from '../../components/ui.jsx';
import { CATEGORIES, CAT_COLORS, errMsg, fmt, monthLabel } from '../../utils.js';

export default function SummaryTab({ group, version }) {
  const [s, setS] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => { api.get(`/groups/${group.id}/summary`).then((r) => setS(r.data)).catch((e) => setError(errMsg(e))); }, [group.id, version]);

  if (error) return <ErrorBox message={error} />;
  if (!s) return <div className="center muted">Loading…</div>;
  if (s.expenseCount === 0) return <Empty title="Nothing to summarise yet" hint="Add an expense to see totals and charts." />;
  const me = s.members.find((m) => m.member === group.me);

  return (
    <>
      <div className="stats">
        <div className="stat"><span className="muted">Group total</span><strong>{fmt(s.totalSpend)}</strong></div>
        <div className="stat"><span className="muted">Expenses</span><strong>{s.expenseCount}</strong></div>
        <div className="stat"><span className="muted">Average per expense</span><strong>{fmt(Math.round(s.totalSpend / s.expenseCount))}</strong></div>
        {me && <div className="stat"><span className="muted">Your share so far</span><strong>{fmt(me.owed)}</strong></div>}
      </div>
      <section className="grid-2">
        <div className="card">
          <h3>By category</h3>
          <div className="chart"><ResponsiveContainer><PieChart>
            <Pie data={s.byCategory.map((c) => ({ name: c.category, value: c.total / 100 }))} dataKey="value" nameKey="name" outerRadius={90} label={(p) => p.name}>
              {s.byCategory.map((c) => <Cell key={c.category} fill={CAT_COLORS[CATEGORIES.indexOf(c.category)] || '#64748b'} />)}
            </Pie><Tooltip formatter={(v) => fmt(v * 100)} /></PieChart></ResponsiveContainer></div>
        </div>
        <div className="card">
          <h3>By month</h3>
          <div className="chart"><ResponsiveContainer><BarChart data={s.monthly.map((m) => ({ label: monthLabel(m.month), rupees: m.total / 100 }))}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="label" /><YAxis width={55} />
            <Tooltip formatter={(v) => fmt(v * 100)} /><Bar dataKey="rupees" name="Spent" fill="#0f766e" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
        </div>
      </section>
      <div className="card">
        <h3>Paid vs. share, per member</h3>
        <div className="chart"><ResponsiveContainer><BarChart data={s.members.map((m) => ({ name: m.name, Paid: m.paid / 100, Share: m.owed / 100 }))}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" /><YAxis width={55} /><Tooltip formatter={(v) => fmt(v * 100)} /><Legend />
          <Bar dataKey="Paid" fill="#0f766e" radius={[4, 4, 0, 0]} /><Bar dataKey="Share" fill="#94a3b8" radius={[4, 4, 0, 0]} /></BarChart></ResponsiveContainer></div>
      </div>
    </>
  );
}
