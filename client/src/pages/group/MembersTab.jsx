import { useState } from 'react';
import api from '../../api';
import { ErrorBox } from '../../components/ui.jsx';
import { errMsg } from '../../utils.js';

export default function MembersTab({ group, isAdmin, reload }) {
  const [form, setForm] = useState({ name: '', email: '' });
  const [error, setError] = useState('');
  const base = `/groups/${group.id}/members`;

  const run = async (fn) => { setError(''); try { await fn(); reload(); } catch (e) { setError(errMsg(e)); } };
  const add = (e) => { e.preventDefault(); run(async () => { await api.post(base, form); setForm({ name: '', email: '' }); }); };

  return (
    <>
      <ErrorBox message={error} />
      <div className="card">
        <h3>Members ({group.members.length})</h3>
        <ul className="list">
          {group.members.map((m) => (
            <li key={m.id} className="row-between">
              <span>
                <strong>{m.name}</strong> {m.id === group.me && <span className="muted">(you)</span>}
                <div className="muted small">{m.email || 'guest · no email'}{m.email && !m.linked ? ' · not registered yet' : ''}</div>
              </span>
              <span className="row-actions">
                <span className={`chip ${m.role === 'admin' ? 'c-admin' : ''}`}>{m.role}</span>
                {isAdmin && <>
                  <button className="btn ghost" onClick={() => run(() => api.patch(`${base}/${m.id}`, { role: m.role === 'admin' ? 'member' : 'admin' }))}>
                    Make {m.role === 'admin' ? 'member' : 'admin'}</button>
                  <button className="btn ghost danger" onClick={() => confirm(`Remove ${m.name}?`) && run(() => api.delete(`${base}/${m.id}`))}>Remove</button>
                </>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      {isAdmin ? (
        <form className="card stack" onSubmit={add}>
          <h3>Add a member</h3>
          <div className="grid-form">
            <label>Name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={60} /></label>
            <label>Email <span className="muted">(optional)</span><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
          </div>
          <p className="hint">If the email belongs to a registered user (now or later), they get access to this group automatically.</p>
          <div><button className="btn primary">Add member</button></div>
        </form>
      ) : <p className="muted">Only group admins can add or remove members.</p>}
    </>
  );
}
