import { useEffect, useState, type ChangeEvent, type CSSProperties, type DragEvent as ReactDragEvent, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowUpRight, Check, CircleHelp, FileText, Plus, Save, Trash2, UploadCloud } from 'lucide-react';
import type { CandidateProfile, CandidateProfileUpdate, Skill } from '../types';
import { candidateApi } from '../services/api';
import { CvFileBadge, LoadingState, Notice, PageHeading } from '../components/Ui';
import { validateProfileForm, type ProfileFieldErrors } from '../validation/profileValidation';
import { AutocompleteField, type AutocompleteSuggestion } from '../components/AutocompleteField';
import { ProfileImageEditor } from '../../shared/ProfileImageEditor';

type ProfileForm = CandidateProfileUpdate;

const emptyForm: ProfileForm = {
  currentTitle: '',
  location: '',
  phoneNumber: '',
  professionalSummary: '',
  yearsExperience: null,
  linkedinUrl: '',
  portfolioUrl: '',
};

const maxCvSize = 5 * 1024 * 1024;
const countryCodes = [
  { value: '+92', label: 'Pakistan +92' },
  { value: '+1', label: 'US/Canada +1' },
  { value: '+44', label: 'UK +44' },
  { value: '+91', label: 'India +91' },
  { value: '+971', label: 'UAE +971' },
  { value: '+61', label: 'Australia +61' },
  { value: 'other', label: 'Other country' },
];
const allowedFiles: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.doc': 'application/msword',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};

export function ProfilePage() {
  const [profile, setProfile] = useState<CandidateProfile | null>(null);
  const [form, setForm] = useState<ProfileForm>(emptyForm);
  const [catalog, setCatalog] = useState<Skill[]>([]);
  const skillsByCategory = catalog.reduce<Record<string, Skill[]>>((groups, skill) => {
    const category = skill.category || 'Other skills';
    (groups[category] ??= []).push(skill);
    return groups;
  }, {});
  const [locationSuggestions, setLocationSuggestions] = useState<AutocompleteSuggestion[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [selectedSkill, setSelectedSkill] = useState('');
  const [phoneCountryCode, setPhoneCountryCode] = useState('+92');
  const [phoneEntry, setPhoneEntry] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [skillsBusy, setSkillsBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [removingCv, setRemovingCv] = useState(false);
  const [draggingCv, setDraggingCv] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [showFieldErrors, setShowFieldErrors] = useState(false);
  const [errors, setErrors] = useState<ProfileFieldErrors>({});
  const [error, setError] = useState('');
  const [skillsError, setSkillsError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    let alive = true;
    Promise.allSettled([candidateApi.profile(), candidateApi.skillCatalog(), candidateApi.skills(), candidateApi.jobs(new URLSearchParams({ page: '1', limit: '50', sort: 'newest' }))])
      .then(([profileResult, catalogResult, skillsResult, jobsResult]) => {
        if (!alive) return;
        if (profileResult.status === 'fulfilled') {
          setProfile(profileResult.value);
          setForm(toForm(profileResult.value));
          const phoneParts = splitPhoneNumber(profileResult.value.phoneNumber);
          setPhoneCountryCode(phoneParts.countryCode);
          setPhoneEntry(phoneParts.number);
        } else {
          setError(errorMessage(profileResult.reason, 'Your profile could not be loaded.'));
        }
        if (catalogResult.status === 'fulfilled') setCatalog(catalogResult.value);
        else setSkillsError(errorMessage(catalogResult.reason, 'The shared skills list is unavailable.'));
        if (skillsResult.status === 'fulfilled') setSkills(skillsResult.value);
        else setSkillsError(errorMessage(skillsResult.reason, 'Your selected skills are unavailable.'));
        if (jobsResult.status === 'fulfilled') {
          setLocationSuggestions([...new Set(jobsResult.value.items.map((job) => job.location.trim()).filter(Boolean))]
            .map((value) => ({ value, description: 'Location from an open role' })));
        }
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  function change<K extends keyof ProfileForm>(key: K, value: ProfileForm[K]) {
    const nextForm = { ...form, [key]: value };
    setForm(nextForm);
    if (showFieldErrors) setErrors(validateProfileForm(nextForm));
  }

  function changePhoneCountry(countryCode: string) {
    setPhoneCountryCode(countryCode);
    change('phoneNumber', combinePhoneNumber(countryCode, phoneEntry));
  }

  function changePhoneEntry(number: string) {
    setPhoneEntry(number);
    change('phoneNumber', combinePhoneNumber(phoneCountryCode, number));
  }

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    const validationErrors = validateProfileForm(form);
    setShowFieldErrors(true);
    setErrors(validationErrors);
    setError('');
    setNotice('');
    if (Object.keys(validationErrors).length > 0) {
      setError('Review the highlighted fields before saving your profile.');
      return;
    }

    setSaving(true);
    try {
      const updated = await candidateApi.updateProfile(normalizeForm(form));
      setProfile(updated);
      setForm(toForm(updated));
      setErrors({});
      setShowFieldErrors(false);
      setNotice('Your profile has been saved.');
    } catch (reason) {
      setError(errorMessage(reason, 'Your profile could not be saved.'));
    } finally {
      setSaving(false);
    }
  }

  async function addSkill() {
    if (!selectedSkill || skillsBusy) return;
    setSkillsBusy(true);
    setError('');
    setNotice('');
    try {
      const added = await candidateApi.addSkill(selectedSkill);
      setSkills((current) => [...current, added]);
      setSelectedSkill('');
      setProfile(await candidateApi.profile());
      setNotice(`${added.name} added to your skills.`);
    } catch (reason) {
      setError(errorMessage(reason, 'The skill could not be added.'));
    } finally {
      setSkillsBusy(false);
    }
  }

  async function removeSkill(skill: Skill) {
    if (skillsBusy) return;
    setSkillsBusy(true);
    setError('');
    setNotice('');
    try {
      await candidateApi.removeSkill(skill.id);
      setSkills((current) => current.filter((item) => item.id !== skill.id));
      setProfile(await candidateApi.profile());
      setNotice(`${skill.name} removed from your skills.`);
    } catch (reason) {
      setError(errorMessage(reason, 'The skill could not be removed.'));
    } finally {
      setSkillsBusy(false);
    }
  }

  async function uploadCvFile(file: File | undefined, resetInput?: () => void) {
    if (!file) return;
    if (uploading) return;
    setError('');
    setNotice('');
    if (file.size > maxCvSize) {
      setError('Your CV exceeds the maximum file size of 5 MB.'); resetInput?.(); return;
    }
    const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
    const rejection = cvRejectionReason(file, extension);
    if (rejection) {
      setError(rejection);
      resetInput?.();
      return;
    }
    const expectedType = allowedFiles[extension];
    const acceptedTypes = extension === '.docx'
      ? [expectedType, 'application/zip', 'application/octet-stream']
      : [expectedType, 'application/octet-stream'];
    if (file.size === 0) {
      setError('This file is empty. Choose a PDF, DOC, or DOCX CV with content.');
      resetInput?.();
      return;
    }
    if (!expectedType || (file.type && !acceptedTypes.includes(file.type))) {
      setError('The file extension and type do not match. Choose an unmodified PDF, DOC, or DOCX document.');
      resetInput?.();
      return;
    }
    if (!(await hasExpectedCvSignature(file, extension))) {
      setError('The file extension and contents do not match. Choose an unmodified PDF, DOC, or DOCX document.');
      resetInput?.();
      return;
    }

    setUploading(true);
    try {
      const savedCv = await candidateApi.uploadCv(file);
      setProfile((current) => current ? { ...current, cv: savedCv } : current);
      setNotice('Your CV is saved securely.');
      void candidateApi.profile().then(setProfile).catch(() => undefined);
    } catch (reason) {
      setError(errorMessage(reason, 'Your CV could not be uploaded.'));
    } finally {
      setUploading(false);
      resetInput?.();
    }
  }

  function uploadCv(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    void uploadCvFile(input.files?.[0], () => { input.value = ''; });
  }

  async function removeCv() {
    if (!profile?.cv || removingCv || !window.confirm('Remove your saved CV? You can upload another one at any time.')) return;
    setRemovingCv(true);
    setError('');
    setNotice('');
    try {
      await candidateApi.removeCv();
      setProfile((current) => current ? { ...current, cv: null } : current);
      setNotice('Your CV was removed.');
      void candidateApi.profile().then(setProfile).catch(() => undefined);
    } catch (reason) {
      setError(errorMessage(reason, 'Your CV could not be removed.'));
    } finally {
      setRemovingCv(false);
    }
  }

  function handleCvDrop(event: ReactDragEvent<HTMLLabelElement>) {
    event.preventDefault();
    setDraggingCv(false);
    void uploadCvFile(event.dataTransfer.files[0]);
  }

  async function downloadCv() {
    if (downloading) return;
    setDownloading(true);
    setError('');
    try {
      const blob = await candidateApi.downloadCv();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = profile?.cv?.originalName ?? 'candidate-cv';
      anchor.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      setError(errorMessage(reason, 'Could not retrieve your CV. Please try again.'));
    } finally {
      setDownloading(false);
    }
  }

  if (loading) return <LoadingState label="Opening your profile…" />;
  if (!profile) return <div className="profile-page"><PageHeading eyebrow="Your story, in one place" title="My profile" /><Notice tone="error">{error || 'Your profile could not be loaded.'}</Notice></div>;

  const profileMilestones = profile.completionMilestones;
  const currentMilestoneIndex = profileMilestones.findIndex((milestone) => !milestone.complete);

  return (
    <div className="profile-page">
      <PageHeading
        eyebrow="Your story, in one place"
        title="My profile"
        subtitle="Share the experience, skills, and details that help the right team find you."
        action={<span className="completion-chip"><span className="completion-mini"><i style={{ width: `${profile.completion}%` }} /></span>{profile.completion}% complete</span>}
      />
      {error && <Notice tone="error">{error}</Notice>}
      {notice && <Notice tone="success"><Check size={15} />{notice}</Notice>}
      <ProfileImageEditor />

      <section className="surface profile-journey" aria-label="Profile milestones">
        <div className="profile-journey-heading"><span className="eyebrow">YOUR PROFILE CURRENT</span><span>{profileMilestones.filter((milestone) => milestone.complete).length} of {profileMilestones.length} milestones</span></div>
        <ol className="profile-milestones" style={{ '--milestone-progress': `${profile.completion}` } as CSSProperties}>
          <svg className="profile-current-path" viewBox="0 0 1000 32" preserveAspectRatio="none" aria-hidden="true"><path className="current-path-base" d="M55 16 C90 2 115 30 165 16 S225 2 275 16 S335 30 385 16 S445 2 495 16 S555 30 605 16 S665 2 715 16 S775 30 825 16 S885 2 945 16" /><path className="current-path-fill" pathLength="100" d="M55 16 C90 2 115 30 165 16 S225 2 275 16 S335 30 385 16 S445 2 495 16 S555 30 605 16 S665 2 715 16 S775 30 825 16 S885 2 945 16" /></svg>
          {profileMilestones.map((milestone, index) => (
            <li className={`${milestone.complete ? 'milestone-complete' : ''}${index === currentMilestoneIndex ? ' milestone-current' : ''}`} key={milestone.key}>
              <a className="milestone-link" href={`#${milestone.target}`} aria-current={index === currentMilestoneIndex ? 'step' : undefined}>
                <span className="milestone-node" aria-hidden="true">{milestone.complete ? <Check size={14} /> : index + 1}</span>
                <span>{milestone.label}</span>
              </a>
            </li>
          ))}
        </ol>
        <p>Each marker reflects information currently saved to your candidate profile.</p>
      </section>

      <form onSubmit={saveProfile} noValidate className="profile-form-grid">
        <div className="profile-main-column">
          <section className="surface form-section">
            <div className="section-heading compact-heading"><div><span className="eyebrow">01 · YOUR PROFESSIONAL INTRO</span><h2>Make your first impression count</h2><p>Give hiring teams a clear sense of where you’re headed.</p></div><span className="section-number">01</span></div>
            <div className="form-grid">
              <label className="field field-wide" htmlFor="candidate-title"><span>Current professional title <small>Required</small></span>
                <input id="candidate-title" value={form.currentTitle ?? ''} onChange={(event) => change('currentTitle', event.target.value)} placeholder="e.g. Frontend developer or Student" maxLength={120} required aria-invalid={Boolean(errors.currentTitle)} aria-describedby={errors.currentTitle ? 'candidate-title-error' : undefined} />
                {errors.currentTitle && <small className="field-error" id="candidate-title-error" role="alert">{errors.currentTitle}</small>}
              </label>
              <label className="field" htmlFor="candidate-location"><span>Location <small>Required</small></span>
                <AutocompleteField id="candidate-location" label="Location" value={form.location ?? ''} onChange={(value) => change('location', value)} suggestions={locationSuggestions} placeholder="City, region, or country" className="location-autocomplete" />
                {errors.location && <small className="field-error" id="candidate-location-error" role="alert">{errors.location}</small>}
              </label>
              <div className="field field-wide phone-field">
                <div className="phone-fields-row">
                  <label className="field" htmlFor="candidate-phone-code"><span>Country code</span>
                    <select id="candidate-phone-code" value={phoneCountryCode} onChange={(event) => changePhoneCountry(event.target.value)} aria-label="Phone country calling code">{countryCodes.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}</select>
                  </label>
                  <label className="field" htmlFor="candidate-phone"><span>Phone number <small>Optional</small></span>
                    <input id="candidate-phone" type="tel" inputMode="tel" autoComplete="tel-national" value={phoneEntry} onChange={(event) => changePhoneEntry(event.target.value)} placeholder={phoneCountryCode === 'other' ? '+country code and number' : '300 0000000'} maxLength={40} aria-invalid={Boolean(errors.phoneNumber)} aria-describedby={errors.phoneNumber ? 'candidate-phone-error' : 'candidate-phone-help'} />
                  </label>
                </div>
                <small className="field-hint" id="candidate-phone-help">Enter the local number without a leading zero. For other countries, include the full +country code.</small>
                {errors.phoneNumber && <small className="field-error" id="candidate-phone-error" role="alert">{errors.phoneNumber}</small>}
              </div>
              <label className="field field-wide" htmlFor="candidate-summary"><span>Professional summary <small>Required</small></span>
                <textarea id="candidate-summary" value={form.professionalSummary ?? ''} onChange={(event) => change('professionalSummary', event.target.value)} placeholder="A few lines about the work you enjoy and the strengths you bring…" rows={5} maxLength={2000} required aria-invalid={Boolean(errors.professionalSummary)} aria-describedby={errors.professionalSummary ? 'candidate-summary-error candidate-summary-count' : 'candidate-summary-count'} />
                <small className="field-hint" id="candidate-summary-count">{(form.professionalSummary ?? '').length}/2000 characters</small>
                {errors.professionalSummary && <small className="field-error" id="candidate-summary-error" role="alert">{errors.professionalSummary}</small>}
              </label>
            </div>
          </section>

          <section className="surface form-section">
            <div className="section-heading compact-heading"><div><span className="eyebrow">02 · EXPERIENCE & LINKS</span><h2>Round out the details</h2><p>These details make your profile easier to understand and verify.</p></div><span className="section-number">02</span></div>
            <div className="form-grid">
              <label className="field" htmlFor="candidate-experience"><span>Years of experience <small>Optional</small></span>
                <input id="candidate-experience" type="number" min="0" max="60" step="0.1" value={form.yearsExperience ?? ''} onChange={(event) => change('yearsExperience', event.target.value ? Number(event.target.value) : null)} placeholder="0" aria-invalid={Boolean(errors.yearsExperience)} aria-describedby={errors.yearsExperience ? 'candidate-experience-error' : undefined} />
                {errors.yearsExperience && <small className="field-error" id="candidate-experience-error" role="alert">{errors.yearsExperience}</small>}
              </label>
              <label className="field" htmlFor="candidate-linkedin"><span>LinkedIn profile <small>Optional</small></span>
                <input id="candidate-linkedin" type="url" inputMode="url" value={form.linkedinUrl ?? ''} onChange={(event) => change('linkedinUrl', event.target.value)} placeholder="https://linkedin.com/in/you" maxLength={400} aria-invalid={Boolean(errors.linkedinUrl)} aria-describedby={errors.linkedinUrl ? 'candidate-linkedin-error' : undefined} />
                {errors.linkedinUrl && <small className="field-error" id="candidate-linkedin-error" role="alert">{errors.linkedinUrl}</small>}
              </label>
              <label className="field field-wide" htmlFor="candidate-portfolio"><span>Portfolio or personal site <small>Optional</small></span>
                <input id="candidate-portfolio" type="url" inputMode="url" value={form.portfolioUrl ?? ''} onChange={(event) => change('portfolioUrl', event.target.value)} placeholder="https://your-work.example" maxLength={400} aria-invalid={Boolean(errors.portfolioUrl)} aria-describedby={errors.portfolioUrl ? 'candidate-portfolio-error' : undefined} />
                {errors.portfolioUrl && <small className="field-error" id="candidate-portfolio-error" role="alert">{errors.portfolioUrl}</small>}
              </label>
            </div>
          </section>

          <div className="form-actions"><span><CircleHelp size={15} />Visible only to you and authorized hiring teams.</span><button className="button button-primary" type="submit" disabled={saving}><Save size={16} />{saving ? 'Saving…' : 'Save profile'}</button></div>
        </div>

        <aside className="profile-side-column">
          <section className="surface skill-section" id="candidate-skills" tabIndex={-1}>
            <div className="section-heading compact-heading"><div><span className="eyebrow">03 · SKILLS</span><h2>Your toolkit</h2><p>Add skills that reflect the work you want to do.</p></div><span className="section-number">03</span></div>
            {skillsError && <Notice tone="info">Skills are unavailable: {skillsError}</Notice>}
            <div className="skill-picker"><label className="field"><span className="sr-only">Choose a skill</span><select value={selectedSkill} onChange={(event) => setSelectedSkill(event.target.value)} disabled={Boolean(skillsError) || skillsBusy}><option value="">Choose a skill…</option>{Object.entries(skillsByCategory).map(([category, items]) => <optgroup key={category} label={category}>{items.filter((skill) => !skills.some((selected) => selected.id === skill.id)).map((skill) => <option key={skill.id} value={skill.id}>{skill.name}</option>)}</optgroup>)}</select></label><button type="button" className="button button-secondary add-skill-button" onClick={addSkill} disabled={!selectedSkill || Boolean(skillsError) || skillsBusy}><Plus size={16} />{skillsBusy ? 'Updating…' : 'Add'}</button></div>
            <div className="selected-skills" aria-live="polite">{skills.length ? skills.map((skill) => <span className="selected-skill" key={skill.id}>{skill.name}<button type="button" aria-label={`Remove ${skill.name}`} onClick={() => removeSkill(skill)} disabled={skillsBusy}><Trash2 size={13} /></button></span>) : <p className="empty-inline">Your selected skills will appear here.</p>}</div>
            <p className="field-hint">Skills use the shared platform vocabulary.</p>
          </section>

          <section className="cv-section" id="candidate-cv" tabIndex={-1}>
            <div className="cv-topline"><span className="eyebrow">04 · YOUR CV</span><FileText size={18} /></div>
            <h2>Keep your experience close.</h2>
            <p>Only you and authorized hiring teams can retrieve this file.</p>
            {profile.cv ? <div className="cv-file-row"><div className="cv-file-details"><CvFileBadge name={profile.cv.originalName} /><small>{getCvFormat(profile.cv.originalName)} · {formatBytes(profile.cv.sizeBytes)} · Uploaded {new Date(profile.cv.uploadedAt).toLocaleDateString()}</small></div><div className="cv-file-actions"><button type="button" className="icon-button cv-download" aria-label={downloading ? 'Downloading saved CV' : 'Download saved CV'} onClick={downloadCv} disabled={downloading}><ArrowDownToLine size={17} /></button><button type="button" className="icon-button cv-remove" aria-label="Remove saved CV" onClick={removeCv} disabled={removingCv || uploading}>{removingCv ? '…' : <Trash2 size={16} />}</button></div></div> : <div className="cv-empty">No CV uploaded yet</div>}
            <label className={`upload-dropzone${draggingCv ? ' is-dragging' : ''}`} onDragEnter={(event) => { event.preventDefault(); setDraggingCv(true); }} onDragOver={(event) => event.preventDefault()} onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDraggingCv(false); }} onDrop={handleCvDrop}>
              <input type="file" onChange={uploadCv} disabled={uploading || removingCv} aria-label="Browse for a CV to upload or replace" aria-describedby="cv-upload-help" />
              <UploadCloud size={19} /><strong>{uploading ? 'Uploading CV…' : draggingCv ? 'Drop your CV here' : profile.cv ? 'Replace CV · browse or drop a file' : 'Browse or drop your CV here'}</strong><span id="cv-upload-help">PDF, DOC or DOCX · up to 5 MB. File contents are checked.</span>
            </label>
            <div className="privacy-note"><span className="privacy-lock">✓</span><span>Private storage<br /><small>Downloads are checked by the backend.</small></span><ArrowUpRight size={14} /></div>
          </section>
          <div className="profile-hint"><span className="hint-spark">✳</span><p>Small steps add up.</p><span>A clear title, a few skills, and one good summary go a long way.</span></div>
        </aside>
      </form>
    </div>
  );
}

function toForm(profile: CandidateProfile): ProfileForm {
  return {
    currentTitle: profile.currentTitle ?? '',
    location: profile.location ?? '',
    phoneNumber: profile.phoneNumber ?? '',
    professionalSummary: profile.professionalSummary ?? '',
    yearsExperience: profile.yearsExperience,
    linkedinUrl: profile.linkedinUrl ?? '',
    portfolioUrl: profile.portfolioUrl ?? '',
  };
}

function normalizeForm(form: ProfileForm): ProfileForm {
  return {
    currentTitle: form.currentTitle?.trim() ?? '',
    location: form.location?.trim() ?? '',
    phoneNumber: form.phoneNumber?.trim() || null,
    professionalSummary: form.professionalSummary?.trim() ?? '',
    yearsExperience: form.yearsExperience,
    linkedinUrl: form.linkedinUrl?.trim() || null,
    portfolioUrl: form.portfolioUrl?.trim() || null,
  };
}

function cvRejectionReason(file: File, extension: string): string | null {
  if (extension === '.zip' || ['application/zip', 'application/x-zip-compressed'].includes(file.type)) return 'ZIP files are not supported. Please upload a PDF, DOC, or DOCX CV.';
  if (extension === '.mp4' || extension === '.mov' || extension === '.avi' || file.type.startsWith('video/')) return 'Video files are not supported. Please upload a PDF, DOC, or DOCX CV.';
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(extension) || file.type.startsWith('image/')) return 'Image files are not supported. Please upload a document.';
  if (!Object.hasOwn(allowedFiles, extension)) return 'This file type is not supported. Please upload a PDF, DOC, or DOCX CV.';
  return null;
}

async function hasExpectedCvSignature(file: File, extension: string) {
  const bytes = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  if (extension === '.pdf') return new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
  if (extension === '.doc') return [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((byte, index) => bytes[index] === byte);
  if (extension === '.docx') return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04;
  return false;
}

function splitPhoneNumber(value: string | null) {
  const phone = value?.trim() ?? '';
  if (!phone) return { countryCode: '+92', number: '' };
  const match = countryCodes
    .filter((option) => option.value !== 'other')
    .sort((first, second) => second.value.length - first.value.length)
    .find((option) => phone.startsWith(option.value));
  if (match) return { countryCode: match.value, number: phone.slice(match.value.length).trim().replace(/^0/u, '') };
  if (phone.startsWith('+')) return { countryCode: 'other', number: phone };
  return { countryCode: '+92', number: phone.replace(/^0/u, '') };
}

function combinePhoneNumber(countryCode: string, number: string) {
  const value = number.trim();
  if (!value) return '';
  if (countryCode === 'other') return value;
  const codeDigits = countryCode.slice(1);
  const withoutDuplicateCode = value.startsWith(countryCode) ? value.slice(countryCode.length).trim() : value;
  const nationalNumber = withoutDuplicateCode.replace(/^0/u, '');
  return `+${codeDigits} ${nationalNumber}`;
}

function errorMessage(reason: unknown, fallback: string) {
  return reason instanceof Error ? reason.message : fallback;
}

function formatBytes(bytes: number) {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getCvFormat(name: string) {
  return name.split('.').pop()?.toUpperCase() ?? 'CV';
}
