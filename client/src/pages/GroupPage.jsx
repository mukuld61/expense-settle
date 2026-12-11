import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api';
import { ErrorBox } from '../components/ui.jsx';
import ExpenseForm from '../components/ExpenseForm.jsx';
import ExpensesTab from './group/ExpensesTab.jsx';
import BalancesTab from './group/BalancesTab.jsx';
import MembersTab from './group/MembersTab.jsx';
import SummaryTab from './group/SummaryTab.jsx';
import { errMsg } from '../utils.js';

const TABS = [['expenses', 'Expenses'], ['balances', 'Balances & settle up'], ['summary', 'Summary'], ['members', 'Members']];

export default function GroupPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [group, setGroup] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('expenses');
  const [version, setVersion] = useState(0);
  const [adding, setAdding] = useState(false);
  const reload = () => setVersion((v) => v + 1);

  useEffect(() => {
    api.get(`/groups/${id}`).then((r) => setGroup(r.data)).catch((e) => setError(errMsg(e)));
  }, [id, version]);

  const removeGroup = async () => {
    if (!confirm(`Delete "${group.name}" and all its expenses and payments? This cannot be undone.`)) return;
    try { await api.delete(`/groups/${id}`); nav('/'); } catch (e) { setError(errMsg(e)); }
  };

  if (error && !group) return <><ErrorBox message={error} /><Link to="/">← Back</Link></>;
  if (!group) return <div className="center muted">Loading…</div>;
  const isAdmin = group.myRole === 'admin';
  const common = { group, version, reload };

  return (
    <>
      <Link to="/" className="muted small">← All groups</Link>
      <div className="page-head">
        <div>
          <h1>{group.name}</h1>
          {group.description && <p className="muted">{group.description}</p>}
        </div>
        <div className="actions">
          {isAdmin && <button className="btn ghost danger" onClick={removeGroup}>Delete group</button>}
          <button className="btn primary" onClick={() => setAdding(true)}>Add expense</button>
        </div>
      </div>
      <ErrorBox message={error} />
      <nav className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'active' : ''} onClick={() => setTab(k)}>{label}</button>
        ))}
      </nav>
      {tab === 'expenses' && <ExpensesTab {...common} />}
      {tab === 'balances' && <BalancesTab {...common} />}
      {tab === 'summary' && <SummaryTab {...common} />}
      {tab === 'members' && <MembersTab {...common} isAdmin={isAdmin} />}
      {adding && <ExpenseForm group={group} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(); }} />}
    </>
  );
}
