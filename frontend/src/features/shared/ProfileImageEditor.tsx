import { useEffect, useState, type ChangeEvent } from 'react';
import { Trash2, UploadCloud } from 'lucide-react';
import { authApi } from '../../services/auth';

const maxBytes = 5 * 1024 * 1024;

export function ProfileImageEditor({ name: initialName = '' }: { name?: string }) {
  const [image, setImage] = useState('');
  const [name, setName] = useState(initialName);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    let url = '';
    authApi.me().then(({ user }) => { if (active) setName(user.fullName ?? ''); }).catch(() => undefined);
    authApi.avatar().then((blob) => {
      if (!active || !blob) return;
      url = URL.createObjectURL(blob);
      setImage(url);
    }).catch(() => undefined);
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, []);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg'].includes(file.type) || !/\.(png|jpe?g)$/i.test(file.name)) { setMessage('Choose a PNG or JPG image.'); return; }
    if (file.size > maxBytes) { setMessage('Profile images must be 5 MB or smaller.'); return; }
    setBusy(true); setMessage('');
    try {
      await authApi.uploadAvatar(file);
      const blob = await authApi.avatar();
      setImage((current) => { if (current) URL.revokeObjectURL(current); return blob ? URL.createObjectURL(blob) : ''; });
      window.dispatchEvent(new Event('hireflow-avatar-updated'));
      setMessage('Profile image updated.');
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'The profile image could not be uploaded.'); }
    finally { setBusy(false); }
  }

  async function remove() {
    setBusy(true); setMessage('');
    try {
      await authApi.removeAvatar();
      setImage((current) => { if (current) URL.revokeObjectURL(current); return ''; });
      window.dispatchEvent(new Event('hireflow-avatar-updated'));
      setMessage('Profile image removed.');
    } catch (cause) { setMessage(cause instanceof Error ? cause.message : 'The profile image could not be removed.'); }
    finally { setBusy(false); }
  }

  return <section className="surface profile-image-editor">
    <div className="profile-image-preview">{image ? <img src={image} alt={`${name || 'Account'} profile`} /> : <span>{name.trim().charAt(0).toLocaleUpperCase() || 'H'}</span>}</div>
    <div><h2>Profile photo</h2><p>PNG or JPG, up to 5 MB. This photo appears in your account menu.</p><div className="profile-image-actions"><label className="button button-secondary"><UploadCloud size={15} />Choose image<input type="file" accept="image/png,image/jpeg,.png,.jpg,.jpeg" disabled={busy} onChange={(event) => void upload(event)} /></label>{image && <button type="button" className="button button-secondary" disabled={busy} onClick={() => void remove()}><Trash2 size={15} />Remove</button>}</div>{message && <p className="profile-image-message" role="status">{message}</p>}</div>
  </section>;
}
