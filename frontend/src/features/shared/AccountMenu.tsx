import { useState } from 'react';
import { LogOut, UserRound } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import type { AuthUser } from '../../services/auth';
import { useProfileAvatarUrl } from './useProfileAvatarUrl';

type AccountMenuProps = {
  user: AuthUser;
  roleLabel: string;
  profilePath: string;
  onLogout: () => void;
};

export function AccountMenu({ user, roleLabel, profilePath, onLogout }: AccountMenuProps) {
  const [open, setOpen] = useState(false);
  const avatarUrl = useProfileAvatarUrl(user.id);
  const initial = user.fullName?.trim().charAt(0).toLocaleUpperCase() || roleLabel.charAt(0);

  return <div className="candidate-profile-control account-menu-control">
    <button type="button" className="topbar-avatar candidate-profile-trigger account-menu-trigger" aria-label="Open profile menu" aria-expanded={open} aria-haspopup="menu" onClick={() => setOpen((value) => !value)}>{avatarUrl ? <img src={avatarUrl} alt="" /> : initial}</button>
    {open && <><button className="profile-menu-dismiss" aria-label="Close profile menu" onClick={() => setOpen(false)} /><section className="candidate-profile-menu" role="menu"><div className="candidate-profile-menu-identity"><strong>{user.fullName || roleLabel}</strong><span>{user.email || ''}</span><small>{roleLabel} account</small></div><NavLink role="menuitem" to={profilePath} onClick={() => setOpen(false)}><UserRound size={21} />My Profile</NavLink><button type="button" role="menuitem" className="candidate-profile-logout" onClick={onLogout}><LogOut size={21} />Log out</button></section></>}
  </div>;
}
