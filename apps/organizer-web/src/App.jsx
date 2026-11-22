import React, { useEffect, useState } from 'react';
const ROLE = 'organizer';
const API = import.meta.env.VITE_API_BASE_URL || 'http://localhost:4000';
const title = ROLE === 'organizer' ? 'Organizer' : 'Attendee';
export default function App() {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ fullName: '', email: '', password: '' });
  const [user, setUser] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const token = sessionStorage.getItem('tickets_ok_access_token');
    if (!token) return;
    fetch(`${API}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(async (response) => { if (!response.ok) throw new Error('Session expired'); return response.json(); })
      .then((data) => { if (data.user?.role === ROLE) setUser(data.user); else sessionStorage.removeItem('tickets_ok_access_token'); })
      .catch(() => sessionStorage.removeItem('tickets_ok_access_token'));
  }, []);
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const path = mode === 'register' ? 'register' : 'login';
      const body = path === 'register' ? { ...form, role: ROLE } : { email: form.email, password: form.password };
      const res = await fetch(`${API}/api/auth/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error?.message || `HTTP ${res.status}`);
      if (data.user?.role !== ROLE) throw new Error('This account belongs to the other application');
      sessionStorage.setItem('tickets_ok_access_token', data.accessToken);
      setUser(data.user);
    } catch (err) { setError(err.message || 'Request failed'); }
    finally { setBusy(false); }
  };
  return <div className="shell"><header><div><span className="brand">TICKETS OK</span><small>Organizer Web Application</small></div><span className="tag">{title} Portal</span></header>
    <main>
      {!user ? <section className="card">
        <h1>{mode === 'login' ? `Sign in as ${title}` : `Create ${title} account`}</h1>
        <p>Sign in or create an account to access Tickets OK.</p>
        <form onSubmit={submit}>
          {mode === 'register' && <label>Full name<input required minLength={2} maxLength={80} value={form.fullName} onChange={e=>setForm({...form,fullName:e.target.value})} /></label>}
          <label>Email<input type="email" required value={form.email} onChange={e=>setForm({...form,email:e.target.value})} /></label>
          <label>Password<input type="password" minLength={mode === 'register' ? 8 : 1} required value={form.password} onChange={e=>setForm({...form,password:e.target.value})} /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button disabled={busy} type="submit">{busy ? 'Please wait…' : mode === 'login' ? 'Sign in' : 'Create account'}</button>
        </form>
        <button className="link" onClick={()=>{setMode(mode==='login'?'register':'login');setError('');}}>{mode === 'login' ? 'Need an account? Register' : 'Already have an account? Sign in'}</button>
      </section> : <section className="card">
        <div className="flex"><h1>Hello, {user.fullName}</h1><button className="secondary" onClick={()=>{sessionStorage.removeItem('tickets_ok_access_token');setUser(null);}}>Sign out</button></div>
        <p>Role: <strong>{user.role}</strong></p>
        <div className="placeholder"><h2>Manage events</h2><p>Event creation and management will be available here.</p></div>
      </section>}
    </main><footer>Tickets OK · Checkout is simulated.</footer>
  </div>;
}
