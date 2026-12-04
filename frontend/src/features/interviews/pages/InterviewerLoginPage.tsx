import { useState, type FormEvent } from 'react';
import { ArrowRight } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { writeAccessToken } from '../../../services/session';
import { interviewerApi } from '../services/api';

export function InterviewerLoginPage() {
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
      const result = await interviewerApi.login(email.trim(), password);
      if (result.user.role !== 'INTERVIEWER') {
        setError('This account does not have interviewer access.');
        return;
      }
      writeAccessToken(result.accessToken);
      navigate('/interviewer', { replace: true });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign in failed. Please try again.');
    } finally {
      setBusy(false);
      setPassword('');
    }
  }

  return <main className="recruiter-login-page">
    <section className="recruiter-login-card surface">
      <div className="recruiter-login-brand"><img src="/assets/hireflow-orca.png" alt="" /><span>HireFlow<small>Interviewer space</small></span></div>
      <span className="eyebrow">WELCOME BACK</span>
      <h1>Make every conversation count.</h1>
      <p>Review your interview schedule and share a thoughtful evaluation.</p>
      <form onSubmit={(event) => void submit(event)} className="recruiter-form">
        <label>Email address<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        {error && <p className="recruiter-error" role="alert">{error}</p>}
        <button className="button button-primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'} <ArrowRight size={16} /></button>
      </form>
      <Link to="/" className="recruiter-back-link">Return to Candidate space</Link>
    </section>
    <aside className="recruiter-login-art"><div className="recruiter-art-orbit" /><span className="eyebrow">A CLEAR NEXT STEP</span><h2>Good questions make room for good work.</h2><p>Bring care and consistency to every conversation.</p></aside>
  </main>;
}
