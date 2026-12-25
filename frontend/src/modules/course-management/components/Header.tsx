"use client";
import { useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import s from './Header.module.css';

type Session = { tenant?: string; institution?: string; role?: string; email?: string; name?: string; profileImage?: string };
type Props = { institution: string; onLogout: () => void; onToggle: () => void; breadcrumbs?: string[]; notificationCount?: number };
const title = (value: string) => value.split(/[-_]/).filter(Boolean).map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
export default function Header({ institution, onLogout, onToggle, notificationCount = 0 }: Props) {
  const pathname = usePathname();
  const [session, setSession] = useState<Session>({});
  const [open, setOpen] = useState<'profile' | 'notifications' | null>(null);
  const [failedImage, setFailedImage] = useState('');
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const read = () => { try { setSession(JSON.parse(sessionStorage.getItem('neurolxp-course-session') || '{}') || {}); } catch { setSession({}); } };
    read();
    window.addEventListener('storage', read);
    window.addEventListener('profileImageUpdated', read);
    return () => { window.removeEventListener('storage', read); window.removeEventListener('profileImageUpdated', read); };
  }, [pathname]);
  useEffect(() => {
    const close = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(null); };
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', key);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', key); };
  }, []);
  const role = session.role || 'Institute Admin';
  const name = session.name || (session.email ? title(session.email.split('@')[0].replace(/\./g, '-')) : role);
  const initials = name.split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  return (
    <header className={s.topHeader} ref={ref}>
        <div className={s.headerRight}>
        <button type="button" className={s.notificationButton} aria-label="Notifications" aria-expanded={open === 'notifications'} onClick={() => setOpen(v => v === 'notifications' ? null : 'notifications')}><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>{notificationCount > 0 && <span className={s.notificationDot}/>}</button>
        <div className={s.headerDivider}/>
        <button type="button" className={s.topUserProfile} aria-label="Profile menu" aria-expanded={open === 'profile'} onClick={() => setOpen(v => v === 'profile' ? null : 'profile')}>
          <span className={s.smallAvatar}><span className={s.avatarFallback}>{initials || "IA"}</span>{session.profileImage && failedImage !== session.profileImage && <img src={session.profileImage} alt="" className={s.avatarImage} onError={() => setFailedImage(session.profileImage || '')}/>}</span>
          <span className={s.topUserDetails}><span className={s.topUserName}>{name}</span><span className={s.topUserRole}>{role}</span></span><svg className={s.profileChevron} width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>
        </button>
        <button type="button" className={s.mobileMenuButton} aria-label="Toggle sidebar" onClick={onToggle}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg></button>
      </div>
      {open && <div className={s.popup}>{open === 'profile' ? <><strong>{name}</strong><small>{role} · {session.tenant || ''}</small><small>{session.institution || institution}</small><button type="button" onClick={onLogout}>Sign out</button></> : <><strong>Notifications</strong><small>{notificationCount ? `${notificationCount} unread notifications` : 'No new notifications.'}</small></>}</div>}
    </header>
  );
}
