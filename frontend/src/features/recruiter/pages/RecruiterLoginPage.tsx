import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { writeAccessToken } from '../../../services/session';
import { recruiterApi } from '../services/api';

export function RecruiterLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const result = await recruiterApi.login(email.trim(), password);
      if (result.user.role !== 'RECRUITER') {
        setError('This account does not have recruiter access.');
        return;
      }
      writeAccessToken(result.accessToken);
      navigate('/recruiter', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return <main className="recruiter-login-page">
    <section className="recruiter-login-card surface">
      <div className="recruiter-login-brand"><img src="/assets/hireflow-orca.png" alt="" /><span>HireFlow<small>Recruiter space</small></span></div>
      <span className="eyebrow">WELCOME BACK</span>
      <h1>Make room for good work.</h1>
      <p>Sign in to manage your company profile, open roles, and candidate reviews.</p>
      <form onSubmit={(event) => void submit(event)} className="recruiter-form">
        <label>Email address<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="recruiter-error" role="alert">{error}</p>}
        <button className="button button-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button>
      </form>
      <Link to="/" className="recruiter-back-link">Return to Candidate space</Link>
    </section>
    <aside className="recruiter-login-art"><div className="recruiter-art-orbit" /><span className="eyebrow">HIRE WITH INTENTION</span><h2>Good teams begin with a clear next step.</h2><p>Bring roles, people, and progress into one calm workspace.</p></aside>
  </main>;
}
