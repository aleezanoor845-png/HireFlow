import { useEffect, useRef, useState } from 'react';
import { BadgeCheck, Check, Printer, X } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { candidateApi } from '../services/api';
import type { CandidateOfferLetter } from '../services/api';
import { LoadingState, Notice, PageHeading } from '../components/Ui';
import { formatKarachiDateOnly, interviewDateKey } from '../../../utils/interview-time';

export function CandidateOffersPage() {
  const [offers, setOffers] = useState<CandidateOfferLetter[]>([]);
  const [selected, setSelected] = useState<CandidateOfferLetter | null>(null);
  const [celebrating, setCelebrating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchParams] = useSearchParams();
  const opening = useRef(new Set<string>());
  useEffect(() => { candidateApi.offers().then((items) => { setOffers(items); const offer = items.find((item) => item.id === searchParams.get('open')); if (offer) void open(offer); }).catch((cause: Error) => setError(cause.message)).finally(() => setLoading(false)); }, [searchParams]);
  async function open(offer: CandidateOfferLetter) {
    setSelected(offer); setError(''); setNotice('');
    if (!offer.candidateViewedAt && !opening.current.has(offer.id)) {
      opening.current.add(offer.id);
      try {
        const result = await candidateApi.acknowledgeOffer(offer.id);
        setOffers((items) => items.map((item) => item.id === offer.id ? { ...item, candidateViewedAt: result.candidateViewedAt } : item));
        setSelected((current) => current?.id === offer.id ? { ...current, candidateViewedAt: result.candidateViewedAt } : current);
        if (offer.status === 'PENDING' && (!offer.expiresAt || offer.expiresAt >= interviewDateKey(new Date()))) setCelebrating(true);
      } catch (cause) { setError(cause instanceof Error ? cause.message : 'Offer viewing could not be recorded.'); }
      finally { opening.current.delete(offer.id); }
    }
  }
  async function respond(status: 'ACCEPTED' | 'REJECTED') {
    if (!selected || busy) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await candidateApi.respondToOffer(selected.id, status);
      setOffers((items) => items.map((item) => item.id === selected.id ? { ...item, status: result.status as CandidateOfferLetter['status'], respondedAt: result.respondedAt ?? null } : item));
      setSelected((current) => current?.id === selected.id ? { ...current, status: result.status as CandidateOfferLetter['status'], respondedAt: result.respondedAt ?? null } : current);
      setNotice(result.status === 'EXPIRED' ? 'This offer has expired and can no longer be answered.' : `Your response was recorded: ${status.toLowerCase()}.`);
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Your response could not be saved.'); }
    finally { setBusy(false); }
  }
  if (loading) return <LoadingState label="Loading your offers…" />;
  return <div className="candidate-page"><PageHeading eyebrow="YOUR NEXT STEP" title="Offer letters" subtitle="Review offers shared by hiring teams." />{error && <Notice tone="error">{error}</Notice>}{notice && <Notice tone="success">{notice}</Notice>}{offers.length ? <div className="offer-list">{offers.map((offer) => <article key={offer.id} className="surface offer-card"><div><span className="eyebrow">{offer.companyName}</span><h2>{offer.jobTitle}</h2><p>Offer dated {new Date(`${offer.offerDate}T12:00:00`).toLocaleDateString()}</p><span className={`job-status status-${offer.status.toLowerCase()}`}>{offer.status}</span></div><button className="button button-primary" onClick={() => void open(offer)}><BadgeCheck size={16} /> Review offer</button></article>)}</div> : <section className="surface candidate-empty"><h2>No offer letters yet</h2><p>When a hiring team records an offer for you, it will appear here.</p></section>}
    {selected && <div className="offer-letter-overlay" role="dialog" aria-modal="true" aria-label="Offer letter"><article className="offer-letter surface"><div className="offer-letter-actions"><button className="button button-secondary" onClick={() => window.print()}><Printer size={15} /> Print</button><button className="button button-secondary" onClick={() => setSelected(null)}><X size={15} /> Close</button></div><span className="eyebrow">{selected.companyName}</span><h2>{selected.jobTitle}</h2><p className="offer-status-line">Offer status: <strong>{selected.expiresAt && selected.status === 'PENDING' && selected.expiresAt < interviewDateKey(new Date()) ? 'Expired' : selected.status}</strong></p><dl className="offer-detail-grid">{selected.compensationDetails && <><dt>Compensation</dt><dd>{selected.compensationDetails}</dd></>}{selected.employmentType && <><dt>Employment type</dt><dd>{selected.employmentType}</dd></>}{selected.proposedStartDate && <><dt>Proposed start</dt><dd>{formatKarachiDateOnly(selected.proposedStartDate)}</dd></>}{selected.expiresAt && <><dt>Response by</dt><dd>{formatKarachiDateOnly(selected.expiresAt)}</dd></>}</dl><pre>{selected.letterText}</pre>{selected.additionalDetails && <p className="offer-additional-details">{selected.additionalDetails}</p>}{selected.status === 'PENDING' && (!selected.expiresAt || selected.expiresAt >= interviewDateKey(new Date())) && <div className="offer-response-actions"><button disabled={busy} className="button button-primary" onClick={() => void respond('ACCEPTED')}><Check size={15} /> Accept offer</button><button disabled={busy} className="button button-secondary" onClick={() => void respond('REJECTED')}>Decline offer</button></div>}</article></div>}
    {celebrating && <div className="offer-celebration-backdrop" role="presentation"><section className="offer-celebration surface" role="dialog" aria-modal="true" aria-labelledby="offer-celebration-title"><div className="offer-confetti" aria-hidden="true">{Array.from({ length: 12 }, (_, index) => <i key={index} />)}</div><h2 id="offer-celebration-title">Congratulations! You’ve received a job offer.</h2><p>Take a moment to review the details and choose how you would like to respond.</p><div className="offer-celebration-actions"><button className="button button-primary" onClick={() => setCelebrating(false)}>Review offer details</button><button className="button button-secondary" onClick={() => setCelebrating(false)}>Close</button></div></section></div>}
  </div>;
}
