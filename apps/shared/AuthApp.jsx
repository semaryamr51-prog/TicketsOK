import React, { useEffect, useState } from 'react';
import { AuthProvider, ProtectedRoute, useAuth } from './auth.jsx';
import logoLight from './assets/tickets-ok-logo-light.png';
import logo from './assets/tickets-ok-logo.png';

function RoleChoice({ role, onError }) {
  const other = role === 'organizer' ? 'attendee' : 'organizer';
  const otherUrl = role === 'organizer'
    ? (import.meta.env.VITE_ATTENDEE_APP_URL || 'http://localhost:5174')
    : (import.meta.env.VITE_ORGANIZER_APP_URL || 'http://localhost:5173');
  return (
    <div className="tk-role-selector" role="group" aria-label="Account type">
      {['attendee', 'organizer'].map((item) => item === role ? (
        <span className="tk-role-option tk-role-active" key={item} aria-current="true">{item === 'organizer' ? '▣' : '♧'} {item === 'organizer' ? 'Organizer' : 'Attendee'}</span>
      ) : (
        <a className="tk-role-option" href={otherUrl} key={item} onClick={() => onError('')}>{item === other ? (item === 'organizer' ? '▣ Organizer' : '♧ Attendee') : item}</a>
      ))}
    </div>
  );
}

function Brand({ light = false, small = false }) {
  return <img src={light ? logoLight : logo} className={`tk-logo ${small ? 'tk-logo-small' : ''}`} alt="Tickets OK" />;
}

function InputField({ label, name, type = 'text', value, onChange, placeholder, autoComplete, minLength, maxLength, required = true, showToggle = false }) {
  const [visible, setVisible] = useState(false);
  const actualType = showToggle && visible ? 'text' : type;
  return <label className="tk-field" htmlFor={`tk-${name}`}>
    <span className="tk-label">{label}</span>
    <span className="tk-field-wrap">
      <input id={`tk-${name}`} name={name} type={actualType} placeholder={placeholder} value={value} onChange={onChange} autoComplete={autoComplete} required={required} minLength={minLength} maxLength={maxLength} className="tk-input" />
      {showToggle && <button type="button" className="tk-visibility" onClick={() => setVisible(!visible)} aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}>{visible ? 'Hide' : 'Show'}</button>}
    </span>
  </label>;
}

function AuthCard({ role, view, setView }) {
  const { login, register } = useAuth();
  const [values, setValues] = useState({ fullName: '', email: '', password: '', confirm: '' });
  const [remember, setRemember] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (event) => setValues((current) => ({ ...current, [event.target.name]: event.target.value }));
  const changeView = (nextView) => {
    setError('');
    setValues((current) => ({ ...current, password: '', confirm: '' }));
    setView(nextView);
  };
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (view === 'register' && values.password !== values.confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      if (view === 'login') await login(values.email, values.password, remember);
      else await register(values.fullName, values.email, values.password, remember);
    } catch (err) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="tk-auth-card" aria-labelledby="tk-auth-heading">
    <div className="tk-auth-logo"><Brand /></div>
    <h1 id="tk-auth-heading">{view === 'login' ? 'Sign in to your account' : 'Create your account'}</h1>
    <p className="tk-subtitle">{view === 'login' ? 'Discover events, book tickets, or manage your events.' : 'Join Tickets OK to discover events and manage your experience.'}</p>
    <RoleChoice role={role} onError={setError} />
    <form onSubmit={submit} className="tk-auth-form">
      {view === 'register' && <InputField label="Full name" name="fullName" placeholder="Enter your full name" value={values.fullName} onChange={update} autoComplete="name" minLength={2} maxLength={80} />}
      <InputField label="Email address" name="email" type="email" placeholder="Enter your email address" value={values.email} onChange={update} autoComplete="email" />
      <InputField label="Password" name="password" type="password" placeholder={view === 'login' ? 'Enter your password' : 'Create a password'} value={values.password} onChange={update} autoComplete={view === 'login' ? 'current-password' : 'new-password'} minLength={view === 'register' ? 8 : 1} maxLength={view === 'register' ? 128 : undefined} showToggle />
      {view === 'register' && <InputField label="Confirm password" name="confirm" type="password" placeholder="Confirm your password" value={values.confirm} onChange={update} autoComplete="new-password" minLength={8} maxLength={128} showToggle />}
      <label className="tk-check"><input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} /> <span>Remember me</span></label>
      {error && <div className="tk-error-alert" role="alert">{error}</div>}
      <button className="tk-primary-button" type="submit" disabled={busy}>{busy ? 'Please wait…' : view === 'login' ? 'Sign in' : 'Create account'} <span aria-hidden="true">→</span></button>
    </form>
    <div className="tk-auth-switch">{view === 'login' ? "Don't have an account?" : 'Already have an account?'} <button type="button" onClick={() => changeView(view === 'login' ? 'register' : 'login')}>{view === 'login' ? 'Create account' : 'Sign in'}</button></div>
  </section>;
}

function Hero({ view }) {
  return <section className="tk-hero" aria-label="Tickets OK event experiences">
    <div className="tk-hero-content">
      <div className="tk-hero-kicker">YOUR TICKET TO WHAT'S NEXT</div>
      <h2>{view === 'login' ? <>Discover and book amazing <em>events near you.</em></> : <>Your gateway to <em>amazing events.</em></>}</h2>
      <p>Concerts, festivals, sports, conferences and more — all in one place with Tickets OK.</p>
    </div>
    <div className="tk-hero-benefits">
      <div><span className="tk-benefit-icon" aria-hidden="true">⌁</span><strong>Find events</strong><small>Discover great experiences</small></div>
      <div><span className="tk-benefit-icon tk-benefit-teal" aria-hidden="true">✓</span><strong>Book easily</strong><small>Your tickets in one place</small></div>
      <div><span className="tk-benefit-icon" aria-hidden="true">◇</span><strong>Get ready</strong><small>Enjoy every moment</small></div>
    </div>
  </section>;
}

function SignedIn({ role, children }) {
  const { user, logout } = useAuth();
  return <div className="tk-signed-in">
    <div className="tk-account-panel">
      <div className="tk-account-badge">{role === 'organizer' ? 'Organizer' : 'Attendee'} account</div>
      <h1>Welcome, {user.fullName}</h1>
      <p>Signed in as <strong>{user.email}</strong>.</p>
      <button type="button" className="tk-secondary-button" onClick={logout}>Sign out</button>
    </div>
    <div className="tk-content-area">{children || <div className="tk-empty-state"><h2>{role === 'organizer' ? 'Organizer workspace' : 'Attendee workspace'}</h2><p>{role === 'organizer' ? 'Your organizer features will appear here.' : 'Your event discovery features will appear here.'}</p></div>}</div>
  </div>;
}

function Experience({ role, children, navigation }) {
  const { status } = useAuth();
  const [view, setView] = useState('login');
  useEffect(() => {
    if (status === 'authenticated') setView('login');
  }, [status]);
  return <div className="tk-app">
    <header className="tk-header"><div className="tk-header-inner"><Brand light small /><div className="tk-header-actions"><span className="tk-portal-name">{role === 'organizer' ? 'Organizer portal' : 'Attendee portal'}</span>{status === 'authenticated' && navigation}{status === 'guest' && <button type="button" className="tk-header-link" onClick={() => setView(view === 'login' ? 'register' : 'login')}>{view === 'login' ? 'Create account' : 'Sign in'}</button>}</div></div></header>
    {status === 'loading' ? <main className="tk-loading" role="status">Checking your session…</main>
      : status === 'unavailable' ? <main className="tk-loading"><p>Unable to verify your session. Check the connection to the server and reload this page.</p></main>
      : status === 'guest' ? <main className="tk-auth-layout"><Hero view={view} /><AuthCard role={role} view={view} setView={setView} /></main>
      : <ProtectedRoute role={role}><SignedIn role={role}>{children}</SignedIn></ProtectedRoute>}
    <footer className="tk-footer">© Tickets OK</footer>
  </div>;
}

export default function AuthApp({ role, children, navigation }) {
  return <AuthProvider role={role}><Experience role={role} navigation={navigation}>{children}</Experience></AuthProvider>;
}
