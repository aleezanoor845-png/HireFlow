import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowUpRight, Check, CircleHelp, FileText, Plus, Save, Trash2, UploadCloud } from 'lucide-react';
import type { CandidateProfile, CandidateProfileUpdate, Skill } from '../types';
import { candidateApi } from '../services/api';
import { CvFileBadge, LoadingState, Notice, PageHeading } from '../components/Ui';

type ProfileForm = CandidateProfileUpdate;
const emptyForm: ProfileForm = { currentTitle: '', location: '', phoneNumber: '', professionalSummary: '', yearsExperience: null, linkedinUrl: '', portfolioUrl: '' };
const maxCvSize = 5 * 1024 * 1024;
const allowedTypes = ['application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
const allowedExtensions = ['.pdf', '.doc', '.docx'];

export function ProfilePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null); const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [catalog, setCatalog] = useState<Skill[]>([]); const [skills, setSkills] = useState<Skill[]>([]); const [selectedSkill, setSelectedSkill] = useState('');
  const [loading, setLoading] = useState(true); const [saving, setSaving] = useState(false); const [error, setError] = useState(''); const [skillsError, setSkillsError] = useState(''); const [notice, setNotice] = useState('');
  useEffect(() => {
    let alive = true;
    Promise.allSettled([candidateApi.profile(), candidateApi.skillCatalog(), candidateApi.skills()])
      .then(([profileResult, catalogResult, skillsResult]) => {
        if (!alive) return;
        if (profileResult.status === 'fulfilled') {
          setProfile(profileResult.value);
          setForm(toForm(profileResult.value));
        } else {
          setError(profileResult.reason instanceof Error ? profileResult.reason.message : 'Your profile could not be loaded.');
        }
        if (catalogResult.status === 'fulfilled') setCatalog(catalogResult.value);
        else setSkillsError(catalogResult.reason instanceof Error ? catalogResult.reason.message : 'The shared skills list is unavailable.');
        if (skillsResult.status === 'fulfilled') setSkills(skillsResult.value);
        else setSkillsError(skillsResult.reason instanceof Error ? skillsResult.reason.message : 'Your selected skills are unavailable.');
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);
  function change<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) { setForm((current) => ({ ...current, [key]: value })); }
  async function saveProfile(event: FormEvent) { event.preventDefault(); setSaving(true); setError(''); setNotice(''); try { const updated = await candidateApi.updateProfile(form); setProfile(updated); setForm(toForm(updated)); setNotice('Your profile has been saved.'); } catch (reason) { setError((reason as Error).message); } finally { setSaving(false); } }
  async function addSkill() { if (!selectedSkill) return; setError(''); try { const added = await candidateApi.addSkill(selectedSkill); setSkills((current) => [...current, added]); setSelectedSkill(''); setNotice(`${added.name} added to your skills.`); setProfile(await candidateApi.profile()); } catch (reason) { setError((reason as Error).message); } }
  async function removeSkill(skill: Skill) { setError(''); try { await candidateApi.removeSkill(skill.id); setSkills((current) => current.filter((item) => item.id !== skill.id)); setNotice(`${skill.name} removed from your skills.`); setProfile(await candidateApi.profile()); } catch (reason) { setError((reason as Error).message); } }
  async function uploadCv(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]; if (!file) return; setError(''); setNotice('');
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(extension)) { setError('Choose a PDF, DOC, or DOCX file.'); event.target.value = ''; return; }
    if (file.size > maxCvSize) { setError('CV files must be 5 MB or smaller.'); event.target.value = ''; return; }
    try { await candidateApi.uploadCv(file); setProfile(await candidateApi.profile()); setNotice('Your CV is saved securely.'); } catch (reason) { setError((reason as Error).message); } finally { event.target.value = ''; }
  }
  async function downloadCv() { try { const blob = await candidateApi.downloadCv(); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = profile?.cv?.originalName ?? 'candidate-cv'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); } catch (reason) { setError((reason as Error).message); } }
  if (loading) return <LoadingState label="Opening your profile…" />;
  if (!profile) return <div className="profile-page"><PageHeading eyebrow="Your story, in one place" title="My profile" /><Notice tone="error">{error || 'Your profile could not be loaded.'}</Notice></div>;
  return <div className="profile-page"><PageHeading eyebrow="Your story, in one place" title="My profile" subtitle="Share the experience, skills, and details that help the right team find you." action={<span className="completion-chip"><span className="completion-mini"><i style={{ width: `${profile?.completion ?? 0}%` }} /></span>{profile?.completion ?? 0}% complete</span>} />
    {error && <Notice tone="error">{error}</Notice>}{notice && <Notice tone="success"><Check size={15} />{notice}</Notice>}
    <form onSubmit={saveProfile} className="profile-form-grid"><div className="profile-main-column">
      <section className="surface form-section"><div className="section-heading compact-heading"><div><span className="eyebrow">01 · YOUR PROFESSIONAL INTRO</span><h2>Make your first impression count</h2><p>Give hiring teams a clear sense of where you’re headed.</p></div><span className="section-number">01</span></div><div className="form-grid">
        <label className="field field-wide"><span>Current title</span><input value={form.currentTitle ?? ''} onChange={(e) => change('currentTitle', e.target.value)} placeholder="e.g. Frontend developer" maxLength={120} /></label>
        <label className="field"><span>Location</span><input value={form.location ?? ''} onChange={(e) => change('location', e.target.value)} placeholder="City, country" maxLength={160} /></label>
        <label className="field"><span>Phone number <small>Optional</small></span><input value={form.phoneNumber ?? ''} onChange={(e) => change('phoneNumber', e.target.value)} placeholder="+92 300 0000000" maxLength={40} /></label>
        <label className="field field-wide"><span>Professional summary</span><textarea value={form.professionalSummary ?? ''} onChange={(e) => change('professionalSummary', e.target.value)} placeholder="A few lines about the work you enjoy and the strengths you bring…" rows={5} maxLength={2000} /><small className="field-hint">{(form.professionalSummary ?? '').length}/2000 characters</small></label>
      </div></section>
      <section className="surface form-section"><div className="section-heading compact-heading"><div><span className="eyebrow">02 · EXPERIENCE & LINKS</span><h2>Round out the details</h2><p>These details make your profile easier to understand and verify.</p></div><span className="section-number">02</span></div><div className="form-grid">
        <label className="field"><span>Years of experience</span><input type="number" min="0" max="60" step="0.5" value={form.yearsExperience ?? ''} onChange={(e) => change('yearsExperience', e.target.value ? Number(e.target.value) : null)} placeholder="0" /></label>
        <label className="field"><span>LinkedIn profile <small>Optional</small></span><input type="url" value={form.linkedinUrl ?? ''} onChange={(e) => change('linkedinUrl', e.target.value)} placeholder="https://linkedin.com/in/you" maxLength={400} /></label>
        <label className="field field-wide"><span>Portfolio or personal site <small>Optional</small></span><input type="url" value={form.portfolioUrl ?? ''} onChange={(e) => change('portfolioUrl', e.target.value)} placeholder="https://your-work.example" maxLength={400} /></label>
      </div></section>
      <div className="form-actions"><span><CircleHelp size={15} />Visible only to you and authorized hiring teams.</span><button className="button button-primary" disabled={saving}><Save size={16} />{saving ? 'Saving…' : 'Save profile'}</button></div>
    </div><aside className="profile-side-column">
      <section className="surface skill-section"><div className="section-heading compact-heading"><div><span className="eyebrow">03 · SKILLS</span><h2>Your toolkit</h2><p>Add skills that reflect the work you want to do.</p></div><span className="section-number">03</span></div>
        {skillsError && <Notice tone="info">Skills are unavailable: {skillsError}</Notice>}<div className="skill-picker"><label className="field"><span className="sr-only">Choose a skill</span><select value={selectedSkill} onChange={(e) => setSelectedSkill(e.target.value)} disabled={Boolean(skillsError)}><option value="">Choose a skill…</option>{catalog.filter((skill) => !skills.some((selected) => selected.id === skill.id)).map((skill) => <option key={skill.id} value={skill.id}>{skill.name} · {skill.category}</option>)}</select></label><button type="button" className="button button-secondary add-skill-button" onClick={addSkill} disabled={!selectedSkill || Boolean(skillsError)}><Plus size={16} />Add</button></div>
        <div className="selected-skills" aria-live="polite">{skills.length ? skills.map((skill) => <span className="selected-skill" key={skill.id}>{skill.name}<button type="button" aria-label={`Remove ${skill.name}`} onClick={() => removeSkill(skill)}><Trash2 size={13} /></button></span>) : <p className="empty-inline">Your selected skills will appear here.</p>}</div><p className="field-hint">Skills use the shared platform vocabulary.</p>
      </section>
      <section className="cv-section"><div className="cv-topline"><span className="eyebrow">04 · YOUR CV</span><FileText size={18} /></div><h2>Keep your experience close.</h2><p>Only you and authorized hiring teams can retrieve this file.</p>
        {profile?.cv ? <div className="cv-file-row"><CvFileBadge name={profile.cv.originalName} /><button type="button" className="icon-button cv-download" aria-label="Download saved CV" onClick={downloadCv}><ArrowDownToLine size={17} /></button></div> : <div className="cv-empty">No CV uploaded yet</div>}
        <label className="upload-dropzone"><input type="file" accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={uploadCv} /><UploadCloud size={19} /><strong>{profile?.cv ? 'Replace your CV' : 'Upload a CV'}</strong><span>PDF, DOC or DOCX · up to 5 MB</span></label>
        <div className="privacy-note"><span className="privacy-lock">✓</span><span>Private storage<br /><small>Downloads are checked by the backend.</small></span><ArrowUpRight size={14} /></div>
      </section><div className="profile-hint"><span className="hint-spark">✳</span><p>Small steps add up.</p><span>A clear title, a few skills, and one good summary go a long way.</span></div>
    </aside></form>
  </div>;
}
function toForm(profile: CandidateProfile): ProfileForm { return { currentTitle: profile.currentTitle, location: profile.location, phoneNumber: profile.phoneNumber, professionalSummary: profile.professionalSummary, yearsExperience: profile.yearsExperience, linkedinUrl: profile.linkedinUrl, portfolioUrl: profile.portfolioUrl }; }
