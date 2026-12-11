import { useState } from 'react';
import { useAuth } from '../auth.jsx';
import { ErrorBox } from '../components/ui.jsx';
import { errMsg } from '../utils.js';

export default function AuthPage() {
  const { login, register } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await (mode === 'login' ? login({ email: form.email, password: form.password }) : register(form));
    } catch (err) { setError(errMsg(err)); } finally { setBusy(false); }
  };

  return (
    <div className="auth">
      <section className="auth-pitch">
        <h1>SplitLedger</h1>
        <p>Who paid, who owes, and the fewest payments to square everyone up.</p>
        <ul>
          <li>Equal, exact, percentage or share-based splits</li>
          <li>Balances that stay correct when you edit or delete</li>
          <li>Suggested settlements that clear a group in the fewest transfers</li>
        </ul>
      </section>
      <form className="card auth-card" onSubmit={submit}>
        <h2>{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <ErrorBox message={error} />
        {mode === 'register' && (
          <label>Name<input value={form.name} onChange={set('name')} required minLength={2} autoComplete="name" /></label>
        )}
        <label>Email<input type="email" value={form.email} onChange={set('email')} required autoComplete="email" /></label>
        <label>Password<input type="password" value={form.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1}
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
        <button className="btn primary block" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Sign up'}</button>
        <p className="muted center-text">
          {mode === 'login' ? 'New here? ' : 'Already registered? '}
          <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
            {mode === 'login' ? 'Create an account' : 'Log in'}
          </button>
        </p>
        {/* <p className="hint center-text">Demo (after <code>npm run seed</code>): alice@demo.com / Demo@1234</p> */}
      </form>
    </div>
  );
}
