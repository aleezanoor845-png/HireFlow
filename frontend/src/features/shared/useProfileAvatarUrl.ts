import { useEffect, useState } from 'react';
import { authApi } from '../../services/auth';

export function useProfileAvatarUrl(userId: string) {
  const [url, setUrl] = useState('');

  useEffect(() => {
    let active = true;
    let objectUrl = '';
    const load = () => authApi.avatar().then((blob) => {
      if (!active) return;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      objectUrl = blob ? URL.createObjectURL(blob) : '';
      setUrl(objectUrl);
    }).catch(() => undefined);
    const refresh = () => { setUrl(''); void load(); };
    void load();
    window.addEventListener('hireflow-avatar-updated', refresh);
    return () => {
      active = false;
      window.removeEventListener('hireflow-avatar-updated', refresh);
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [userId]);

  return url;
}
