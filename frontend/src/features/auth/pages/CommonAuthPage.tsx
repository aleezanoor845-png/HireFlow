import { useState, type FormEvent } from 'react';
import { ArrowRight, Building2, CalendarDays, Eye, EyeOff, UserRound } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { authApi, AuthApiError, workspacePathForRole, type PortalRole } from '../../../services/auth';
import { clearAccessToken, writeAccessToken } from '../../../services/session';

type CommonAuthPageProps = { mode: 'login' | 'register' };

const personNamePattern = /^[\p{L}\p{M}][\p{L}\p{M} .’'-]*$/u;
const roleOptions: Array<{ value: PortalRole; label: string; Icon: typeof UserRound }> = [
  { value: 'CANDIDATE', label: 'Candidate', Icon: UserRound },
  { value: 'RECRUITER', label: 'Recruiter', Icon: Building2 },
  { value: 'INTERVIEWER', label: 'Interviewer', Icon: CalendarDays },
  { value: 'ADMIN', label: 'Administrator', Icon: Building2 },
];

function isValidRegistrationName(value: string) {
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return Array.from(name.matchAll(/\p{L}/gu)).length >= 3 && personNamePattern.test(name);
}

function normalizeRegistrationName(value: string) {
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  if (name !== name.toLocaleLowerCase() && name !== name.toLocaleUpperCase()) return name;
  return name.toLocaleLowerCase().replace(/(^|[\s.'’\u2019-])(\p{L})/gu, (_match, separator: string, letter: string) => `${separator}${letter.toLocaleUpperCase()}`);
}

function isValidEmail(value: string) { return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim()); }

export function CommonAuthPage({ mode }: CommonAuthPageProps) {
  const isRegistration = mode === 'register';
  const navigate = useNavigate();
  const [fullName, setFullName] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [email, setEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<PortalRole | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [emailAlreadyRegistered, setEmailAlreadyRegistered] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    setEmailAlreadyRegistered(false);
    if (!selectedRole) {
      setError('Select Candidate, Recruiter, or Interviewer before continuing.');
      return;
    }
    if (isRegistration && password !== confirmPassword) {
      setError('The passwords do not match. Check both fields and try again.');
      return;
    }
    if (isRegistration && !isValidRegistrationName(fullName)) {
      setError('Enter a full name with at least three letters. Names may include spaces, hyphens, apostrophes or initials.');
      return;
    }
    if (isRegistration && !isValidEmail(email)) {
      setError('Enter a valid email address. Email ownership is not verified by HireFlow.');
      return;
    }
    if (isRegistration && selectedRole === 'RECRUITER' && companyName.trim().length < 2) { setError('Enter the company name for Admin review.'); return; }
    setBusy(true);
    try {
      const result = isRegistration
        ? await authApi.registerAccount({ fullName: normalizeRegistrationName(fullName), email: email.trim().toLowerCase(), password, role: selectedRole, ...(selectedRole === 'RECRUITER' && { requestedCompanyName: companyName.trim() }) })
        : await authApi.login(email.trim(), password, selectedRole);

      if (result.user.role !== selectedRole) {
        clearAccessToken();
        setError('The account role could not be verified for the selected workspace. Please try again or contact your administrator.');
        return;
      }

      if (isRegistration && result.pendingApproval) {
        clearAccessToken();
        setPassword('');
        setError('Your account request was submitted. Sign-in is available after an Admin approves it.');
        return;
      }

      const destination = workspacePathForRole(result.user.role);
      if (!destination) {
        clearAccessToken();
        setError('This account role does not have a HireFlow workspace. Please contact support.');
        return;
      }

      if (!result.accessToken) { setError('The server did not issue a sign-in token. Try again or contact an administrator.'); return; }
      writeAccessToken(result.accessToken);
      setPassword('');
      navigate(destination, { replace: true });
    } catch (cause) {
      if (!isRegistration && cause instanceof AuthApiError && cause.status === 401) {
        setError('We could not sign you in. Check the email and password you entered. If you still cannot access your account, contact your administrator.');
      } else if (cause instanceof AuthApiError && cause.status === 403) {
        setError(cause.message);
      } else if (isRegistration && cause instanceof AuthApiError && cause.status === 409) {
        setEmailAlreadyRegistered(true);
        setError('This email cannot be used for a new account. Sign in if you already have an account.');
      } else if (cause instanceof Error) {
        setError(cause.message);
      } else {
        setError(isRegistration ? 'Your account could not be created. Please try again.' : 'Sign in failed. Please try again.');
      }
    } finally {
      setBusy(false);
    }
  }

  const emailValid = isValidEmail(email);
  const registrationFieldsValid = !isRegistration || (isValidRegistrationName(fullName) && password.length >= 12 && password === confirmPassword);
  const canSubmit = Boolean(emailValid && password && registrationFieldsValid && !busy);
  const selectedRoleLabel = roleOptions.find((option) => option.value === selectedRole)?.label;

  return <main className={`recruiter-login-page common-auth-page ${isRegistration ? 'common-auth-register' : 'common-auth-login'}`}>
    {!isRegistration && <img className="common-auth-scene" src="/assets/hireflow-login-illustration.png" alt="Illustrated creative workspace" />}
    <section className="recruiter-login-card surface">
      <div className="recruiter-login-brand"><img src="/assets/hireflow-orca.png" alt="" /><span>HireFlow<small>One shared account</small></span></div>
      <span className="eyebrow">{isRegistration ? 'START YOUR JOURNEY' : 'WELCOME TO HIREFLOW'}</span>
      <h1>{isRegistration ? 'Create your HireFlow account.' : 'Make room for good work.'}</h1>
      <p>{isRegistration ? 'Create your account to continue to the HireFlow workspace for your role.' : 'Sign in once. HireFlow will open the workspace for your account.'}</p>
      <form onSubmit={(event) => void submit(event)} className="recruiter-form">
        <fieldset className="auth-role-fieldset" aria-describedby="auth-role-hint" aria-required="true">
          <legend>{isRegistration ? 'Choose an account type' : 'Choose your workspace'}</legend>
          <div className="auth-role-options">{roleOptions.filter(({ value }) => !isRegistration || value !== 'ADMIN').map(({ value, label, Icon }) => <label className={`auth-role-option ${selectedRole === value ? 'selected' : ''}`} key={value}><input type="radio" name="role" value={value} checked={selectedRole === value} onChange={() => { setSelectedRole(value); setError(''); }} /><Icon size={17} /><span>{label}</span></label>)}</div>
          <small id="auth-role-hint">{selectedRole ? `${selectedRoleLabel} selected. ${isRegistration ? (selectedRole === 'CANDIDATE' ? 'Your account is created immediately.' : 'Your account request requires Admin approval.') : 'Your account role will be verified when you continue.'}` : 'Select one option to continue.'}</small>
        </fieldset>
        {isRegistration && <label>Full name<input autoComplete="name" required minLength={3} maxLength={120} aria-describedby="registration-name-hint" value={fullName} onBlur={() => setFullName(normalizeRegistrationName(fullName))} onChange={(event) => { setFullName(event.target.value); setError(''); }} /><small id="registration-name-hint">Use at least three letters. International names, spaces, hyphens and apostrophes are supported.</small></label>}
        {isRegistration && selectedRole === 'RECRUITER' && <label>Company name<input autoComplete="organization" required minLength={2} maxLength={160} value={companyName} onChange={(event) => { setCompanyName(event.target.value); setError(''); }} /><small>An Admin reviews this company request before you can sign in.</small></label>}
        <label>Email address<input type="email" autoComplete="username" required maxLength={254} title="Enter a valid email address." value={email} onChange={(event) => { setEmail(event.target.value); setError(''); setEmailAlreadyRegistered(false); }} />{isRegistration && <small>Use an address you can access. Email ownership verification is not available.</small>}</label>
        <label>Password<div className="common-password-control"><input type={passwordVisible ? 'text' : 'password'} autoComplete={isRegistration ? 'new-password' : 'current-password'} required minLength={isRegistration ? 12 : undefined} maxLength={128} value={password} onChange={(event) => { setPassword(event.target.value); setError(''); }} /><button type="button" className="common-password-toggle" aria-label={passwordVisible ? 'Hide password' : 'Show password'} aria-pressed={passwordVisible} onClick={() => setPasswordVisible((visible) => !visible)}>{passwordVisible ? <EyeOff size={17} /> : <Eye size={17} />}</button></div></label>
        {isRegistration && <label>Confirm password<div className="common-password-control"><input type={passwordVisible ? 'text' : 'password'} autoComplete="new-password" required minLength={12} maxLength={128} value={confirmPassword} onChange={(event) => { setConfirmPassword(event.target.value); setError(''); }} /></div></label>}
        {isRegistration && <small className="common-auth-hint">Use at least 12 characters. Recruiter and Interviewer accounts need Admin approval before sign-in.</small>}
        {error && <p className="recruiter-error" role="alert">{error}{emailAlreadyRegistered && <> <Link to="/login">Sign in</Link></>}</p>}
        <button className="button button-primary" disabled={!canSubmit}>{busy ? (isRegistration ? 'Creating account…' : 'Signing in…') : (isRegistration ? 'Create account' : 'Sign in')} <ArrowRight size={16} /></button>
      </form>
      <p className="common-auth-switch">{isRegistration ? 'Already have an account?' : 'New to HireFlow?'} <Link to={isRegistration ? '/login' : '/register'}>{isRegistration ? 'Sign in' : 'Create an account'}</Link></p>
    </section>
    {isRegistration && <aside className="recruiter-login-art"><img className="auth-page-illustration" src="/assets/hireflow-register-illustration.png" alt="Illustration of two colleagues in a calm, plant-filled workspace" /><span className="eyebrow">ONE PLATFORM · THREE SIGN-UP ROLES</span><h2>A clear next step starts with you.</h2><p>Administrator accounts are provisioned through the controlled platform process and cannot be self-registered.</p></aside>}
  </main>;
}
