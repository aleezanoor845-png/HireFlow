import { useEffect, useState, type FormEvent } from 'react';
import { Check } from 'lucide-react';
import { authApi, type AuthUser } from '../../services/auth';
import { ProfileImageEditor } from './ProfileImageEditor';

const namePattern = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u;

export function AccountProfilePage() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [fullName, setFullName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let active = true;
    authApi.me().then(({ user: current }) => {
      if (!active) return;
      setUser(current);
      setFullName(current.fullName ?? '');
    }).catch((cause) => active && setError(cause instanceof Error ? cause.message : 'Your account could not be loaded.'));
    return () => { active = false; };
  }, []);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    const normalized = fullName.normalize('NFC').trim().replace(/\s+/gu, ' ');
    if (Array.from(normalized.matchAll(/\p{L}/gu)).length < 3 || !namePattern.test(normalized)) {
      setError('Enter a name with at least three letters. Use letters, spaces, hyphens or apostrophes.');
      return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await authApi.updateProfile(normalized);
      setUser(result.user); setFullName(result.user.fullName ?? '');
      window.dispatchEvent(new CustomEvent('hireflow-profile-updated', { detail: result.user }));
      setNotice('Your profile was updated.');
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Your profile could not be updated.'); }
    finally { setBusy(false); }
  }

  return <div className="recruiter-page account-profile-page">
    <div className="recruiter-page-heading"><div><span className="eyebrow">ACCOUNT DETAILS</span><h1>My profile</h1><p>Manage the name and profile image shown across your HireFlow workspace.</p></div></div>
    {error && <div className="recruiter-error" role="alert">{error}</div>}
    {notice && <div className="account-profile-notice" role="status"><Check size={16} />{notice}</div>}
    <ProfileImageEditor name={user?.fullName ?? ''} />
    <section className="surface account-profile-card">
      <form className="recruiter-form account-profile-form" onSubmit={(event) => void saveProfile(event)}>
        <label>Full name<input required minLength={3} maxLength={120} pattern="[\p{L}\p{M}][\p{L}\p{M} .’'-]*" title="Use at least three letters, with spaces, hyphens or apostrophes as needed." value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
        <label>Email address<input readOnly value={user?.email ?? ''} /></label>
        <label>Account type<input readOnly value={user?.role ?? ''} /></label>
        <div className="account-profile-actions"><span>Account email and role are managed by HireFlow authentication.</span><button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save profile'}</button></div>
      </form>
    </section>
  </div>;
}
