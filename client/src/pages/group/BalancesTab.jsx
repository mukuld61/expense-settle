import { useEffect, useState } from 'react';
import api from '../../api';
import { Amount, Empty, ErrorBox } from '../../components/ui.jsx';
import { errMsg, fmt, fmtDate } from '../../utils.js';

export default function BalancesTab({ group, version, reload }) {
  const [bal, setBal] = useState(null);
  const [history, setHistory] = useState([]);
  const [error, setError] = useState('');
  const names = Object.fromEntries(group.members.map((m) => [m.id, m.name]));

  useEffect(() => {
    Promise.all([api.get(`/groups/${group.id}/balances`), api.get(`/groups/${group.id}/settlements`)])
      .then(([b, h]) => { setBal(b.data); setHistory(h.data); setError(''); })
      .catch((e) => setError(errMsg(e)));
  }, [group.id, version]);

  const settle = async (t) => {
    if (!confirm(`Record that ${t.fromName} paid ${t.toName} ${fmt(t.amount)}?`)) return;
    try {
      await api.post(`/groups/${group.id}/settlements`, { from: t.from, to: t.to, amount: Number((t.amount / 100).toFixed(2)), note: 'Settled via app' });
      reload();
    } catch (e) { setError(errMsg(e)); }
  };
  const undo = async (s) => {
    if (!confirm('Delete this payment record? Balances will be recalculated.')) return;
    try { await api.delete(`/groups/${group.id}/settlements/${s.id}`); reload(); } catch (e) { setError(errMsg(e)); }
  };

  if (!bal) return <><ErrorBox message={error} /><div className="center muted">Loading…</div></>;
  return (
    <>
      <ErrorBox message={error} />
      <div className="stats">
        <div className="stat"><span className="muted">Total spent</span><strong>{fmt(bal.totals.spent)}</strong></div>
        <div className="stat"><span className="muted">Already settled</span><strong>{fmt(bal.totals.settled)}</strong></div>
        <div className="stat"><span className="muted">Still pending</span><strong className={bal.totals.pending ? 'neg' : 'pos'}>{fmt(bal.totals.pending)}</strong></div>
      </div>

      <section className="grid-2">
        <div className="card">
          <h3>Pending settlements</h3>
          {bal.suggested.length === 0 ? <Empty title="All settled up 🎉" hint="Nobody owes anything right now." /> : (
            <ul className="list">
              {bal.suggested.map((t) => (
                <li key={`${t.from}-${t.to}`} className="row-between">
                  <span><strong>{t.fromName}</strong> pays <strong>{t.toName}</strong><br /><span className="strong-amt">{fmt(t.amount)}</span></span>
                  {([t.from, t.to].includes(group.me) || group.myRole === 'admin') &&
                    <button className="btn primary" onClick={() => settle(t)}>Mark as paid</button>}
                </li>
              ))}
            </ul>
          )}
          <p className="hint">Suggestions use the fewest payments that clear every balance.</p>
        </div>

        <div className="card">
          <h3>Member balances</h3>
          <table>
            <thead><tr><th>Member</th><th className="num">Paid</th><th className="num">Share</th><th className="num">Net</th></tr></thead>
            <tbody>
              {bal.balances.map((b) => (
                <tr key={b.member}>
                  <td>{b.name}{b.member === group.me && <span className="muted"> (you)</span>}</td>
                  <td className="num">{fmt(b.paid)}</td><td className="num">{fmt(b.owed)}</td>
                  <td className="num"><Amount paise={b.net} signed /></td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="hint">Net = paid − share + payments sent − payments received. Positive means the member is owed.</p>
        </div>
      </section>

      <div className="card">
        <h3>Payment history</h3>
        {history.length === 0 ? <p className="muted">No payments recorded yet.</p> : (
          <ul className="list">
            {history.map((s) => (
              <li key={s.id} className="row-between">
                <span><strong>{names[s.from]}</strong> paid <strong>{names[s.to]}</strong> {fmt(s.amount)}<br />
                  <span className="muted small">{fmtDate(s.date)}{s.note ? ` · ${s.note}` : ''}</span></span>
                {s.canEdit && <button className="btn ghost danger" onClick={() => undo(s)}>Delete</button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
