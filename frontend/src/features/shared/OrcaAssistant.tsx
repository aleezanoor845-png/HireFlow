import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { orcaApi, type OrcaMessage, type OrcaStatus } from './orca-api';
import { orcaAvailabilityMessage } from './orca-status';
import './orca-assistant.css';

type AssistantRole = 'CANDIDATE' | 'RECRUITER' | 'INTERVIEWER';

export function OrcaAssistant({ role, companyId }: { role: AssistantRole; companyId?: string }) {
  const [open, setOpen] = useState(false);
  const [availability, setAvailability] = useState<OrcaStatus | null>(null);
  const [statusError, setStatusError] = useState('');
  const [statusAttempt, setStatusAttempt] = useState(0);
  const [consented, setConsented] = useState(() => sessionStorage.getItem('hireflow-orca-provider-notice') === 'acknowledged');
  const [messages, setMessages] = useState<OrcaMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const unavailableMessage = availability ? orcaAvailabilityMessage(availability) : null;

  useEffect(() => {
    if (!open) return;
    let active = true;
    setAvailability(null);
    setStatusError('');
    orcaApi.status().then((value) => { if (active) setAvailability(value); }).catch(() => { if (active) setStatusError('Could not check Orca availability. Check your connection and try again.'); });
    return () => { active = false; };
  }, [open, statusAttempt]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape' && !loading) setOpen(false); };
    window.addEventListener('keydown', closeOnEscape);
    inputRef.current?.focus();
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [open, loading]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || loading || !consented || !availability?.featureEnabled || !availability.apiKeyConfigured) return;
    const nextMessages = [...messages, { role: 'user' as const, content }].slice(-10);
    setMessages(nextMessages);
    setDraft('');
    await requestReply(nextMessages);
  }

  async function requestReply(conversation: OrcaMessage[]) {
    setLoading(true);
    setError('');
    try {
      const result = await orcaApi.chat(conversation, companyId);
      setMessages((current) => [...current, { role: 'assistant' as const, content: result.reply }].slice(-12));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Orca is unavailable. Please try again.');
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  }

  function submitOnEnter(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); void send(event as unknown as FormEvent); }
  }

  return <div className="orca-assistant-root">
    {open && <section className="orca-assistant-panel" aria-label="Orca assistant" aria-live="polite">
      <header><div><span className="orca-panel-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><div><strong>Orca</strong><small>{role === 'RECRUITER' ? 'Recruiter workspace' : role === 'INTERVIEWER' ? 'Interviewer workspace' : 'Candidate workspace'}</small></div></div><button className="orca-close" aria-label="Close Orca assistant" onClick={() => setOpen(false)}><X size={18} /></button></header>
      {statusError ? <div className="orca-assistant-notice" role="alert"><strong>Orca availability could not be checked.</strong><p>{statusError}</p><button className="button button-primary" onClick={() => setStatusAttempt((attempt) => attempt + 1)}>Try again</button></div> : availability === null ? <p className="orca-assistant-state" role="status">Checking Orca availability…</p> : unavailableMessage ? <div className="orca-assistant-message orca-assistant-state"><strong>{unavailableMessage.title}</strong><p>{unavailableMessage.message}</p></div> : !consented ? <div className="orca-assistant-notice"><strong>Before you chat</strong><p>Your messages and limited role-scoped HireFlow information may be processed by the configured AI provider. Avoid entering passwords, CV text, or other sensitive details.</p><button className="button button-primary" onClick={() => { sessionStorage.setItem('hireflow-orca-provider-notice', 'acknowledged'); setConsented(true); }}>Continue to chat</button></div> : <>
        <div className="orca-assistant-messages" aria-label="Conversation">
          {!messages.length && <p className="orca-assistant-welcome">Ask about your applications, interviews, offers, or current workspace. Orca checks permitted HireFlow records before answering.</p>}
          {messages.map((message, index) => <p key={`${index}-${message.role}`} className={`orca-chat-message ${message.role}`}>{message.content}</p>)}
          {loading && <p className="orca-chat-message assistant" role="status">Checking authorized HireFlow information…</p>}
          {error && <div className="orca-chat-error" role="alert"><span>{error}</span><div><button disabled={loading || !messages.length} onClick={() => void requestReply(messages)}>Try again</button><button onClick={() => setError('')}>Dismiss</button></div></div>}
        </div>
        <form className="orca-assistant-composer" onSubmit={(event) => void send(event)}><textarea ref={inputRef} value={draft} onChange={(event) => setDraft(event.target.value)} onKeyDown={submitOnEnter} maxLength={1200} aria-label="Message Orca" placeholder="Ask Orca…" disabled={loading} /><button className="button button-primary" aria-label="Send message" disabled={!draft.trim() || loading}><Send size={17} /></button></form>
      </>}
    </section>}
    <button className={`orca-assistant-launcher ${open ? 'is-open' : ''}`} aria-label={open ? 'Close Orca assistant' : 'Open Orca assistant'} aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      {open ? <X size={22} /> : <><span className="orca-launcher-mark"><img src="/assets/hireflow-orca.png" alt="" /></span><span>Ask Orca</span><MessageCircle className="orca-launcher-chat" size={16} /></>}
    </button>
  </div>;
}
