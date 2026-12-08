'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  Activity, Bell, BookOpen, Box, CalendarDays, Check, ChevronDown, Church, ClipboardCheck, HandCoins,
  LayoutDashboard, Megaphone, Menu, Settings2, ShieldCheck, UserRoundPlus, UsersRound, X,
  BarChart3, LogOut, Sparkles,
} from 'lucide-react';
import { Announcements } from '@/components/modules/Announcements';
import { Attendance } from '@/components/modules/Attendance';
import { Dashboard } from '@/components/modules/Dashboard';
import { Finance } from '@/components/modules/Finance';
import { Governance } from '@/components/modules/Governance';
import { Inventory } from '@/components/modules/Inventory';
import { Members } from '@/components/modules/Members';
import { Programme } from '@/components/modules/Programme';
import { Reports } from '@/components/modules/Reports';
import { Sermons } from '@/components/modules/Sermons';
import { Settings } from '@/components/modules/Settings';
import { Visitors } from '@/components/modules/Visitors';
import { Avatar, PageHeading, Panel } from '@/components/ui';
import { ThemeToggleButton, useColorTheme } from '@/components/ThemeToggle';
import { canAccess, canWrite, visibleModules } from '@/lib/permissions';
import { createDemoState } from '@/lib/seed';
import { dateOnly } from '@/lib/format';
import { ROLE_LABELS } from '@/lib/types';
import type { Announcement, AnnouncementStatus, AttendanceSession, ChurchProfile, ChurchState, FinancialTransaction, InventoryItem, Member, ModuleKey, ProgrammeItem, ProgrammeStatus, Role, Sermon, Visitor, VisitorStatus } from '@/lib/types';

const STORAGE_KEY = 'ihtcms-demo-workspace-v1';
const ROLE_KEY = 'ihtcms-demo-role-v1';
const roleNames: Record<Role, string> = {
  super_admin: 'Nana Ama Owusu',
  pastor: 'Rev. Michael Mensah',
  admin: 'Nana Ama Owusu',
  treasurer: 'Akosua Boateng',
  usher: 'Kojo Asante',
  ministry_leader: 'Abigail Ofori',
  viewer: 'Esi Nyarko',
};
const navItems: Array<{ key: ModuleKey; label: string; icon: typeof LayoutDashboard; group: 'workspace' | 'community' }> = [
  { key: 'dashboard', label: 'Overview', icon: LayoutDashboard, group: 'workspace' },
  { key: 'members', label: 'Members', icon: UsersRound, group: 'community' },
  { key: 'attendance', label: 'Attendance', icon: ClipboardCheck, group: 'community' },
  { key: 'programme', label: 'Programme', icon: CalendarDays, group: 'community' },
  { key: 'finance', label: 'Finance', icon: HandCoins, group: 'community' },
  { key: 'sermons', label: 'Sermons', icon: BookOpen, group: 'community' },
  { key: 'visitors', label: 'Visitors', icon: UserRoundPlus, group: 'community' },
  { key: 'announcements', label: 'Announcements', icon: Megaphone, group: 'community' },
  { key: 'inventory', label: 'Inventory', icon: Box, group: 'community' },
  { key: 'reports', label: 'Reports', icon: BarChart3, group: 'workspace' },
  { key: 'governance', label: 'Governance', icon: BookOpen, group: 'workspace' },
  { key: 'users', label: 'Church users', icon: ShieldCheck, group: 'workspace' },
  { key: 'settings', label: 'Settings', icon: Settings2, group: 'workspace' },
];
const titleFor: Record<ModuleKey, string> = {
  dashboard: 'Overview', members: 'Members', attendance: 'Attendance', programme: 'Programme', finance: 'Finance', sermons: 'Sermons', visitors: 'Visitors', announcements: 'Announcements', inventory: 'Physical inventory', reports: 'Reports', governance: 'Governance', settings: 'Settings', users: 'Church users',
};
const noticeText: Record<ModuleKey, string> = {
  dashboard: 'A steady rhythm of care, service and connection.', members: 'Member record saved.', attendance: 'Attendance record updated.', programme: 'Programme updated.', finance: 'Finance entry saved.', sermons: 'Sermon archive updated.', visitors: 'Visitor follow-up updated.', announcements: 'Noticeboard updated.', inventory: 'Inventory record saved.', reports: 'Report ready.', governance: 'Shared church governance documents.', settings: 'Workspace settings updated.', users: 'Demo account management is not connected to Supabase Auth.',
};

function makeAudit(state: ChurchState, role: Role, action: string, entity: string, entityId: string, summary: string): ChurchState['auditLogs'] {
  return [{ id: `audit-${crypto.randomUUID()}`, actorName: roleNames[role], actorRole: role, action, entity, entityId, summary, occurredAt: new Date().toISOString() }, ...state.auditLogs].slice(0, 100);
}

export function ChurchApp() {
  const [state, setState] = useState<ChurchState>(() => createDemoState());
  const [activeRole, setActiveRole] = useState<Role>('admin');
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [hydrated, setHydrated] = useState(false);
  const { theme, toggleTheme } = useColorTheme();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState('');

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as ChurchState;
        if (parsed && Array.isArray(parsed.members) && Array.isArray(parsed.transactions)) setState({
          ...parsed,
          inventoryItems: Array.isArray(parsed.inventoryItems) ? parsed.inventoryItems : [],
          memberStatusHistory: Array.isArray(parsed.memberStatusHistory) ? parsed.memberStatusHistory : [],
          attendanceCheckIns: Array.isArray(parsed.attendanceCheckIns) ? parsed.attendanceCheckIns : [],
          staffDirectory: Array.isArray(parsed.staffDirectory) ? parsed.staffDirectory : [],
        });
      }
      const savedRole = window.localStorage.getItem(ROLE_KEY) as Role | null;
      if (savedRole && Object.keys(ROLE_LABELS).includes(savedRole)) setActiveRole(savedRole);
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (hydrated) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, hydrated]);
  useEffect(() => {
    if (hydrated) window.localStorage.setItem(ROLE_KEY, activeRole);
  }, [activeRole, hydrated]);
  useEffect(() => {
    if (!canAccess(activeRole, activeModule)) setActiveModule('dashboard');
  }, [activeRole, activeModule]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  }, []);
  const navigate = (module: ModuleKey) => {
    if (!canAccess(activeRole, module)) return;
    setActiveModule(module);
    setSidebarOpen(false);
  };
  const changeRole = (role: Role) => {
    setActiveRole(role);
    if (!canAccess(role, activeModule)) setActiveModule('dashboard');
  };

  const saveMember = (member: Member) => {
    setState((current) => {
      const existing = current.members.some((item) => item.id === member.id);
      const previous = current.members.find((item) => item.id === member.id);
      const action = existing ? 'Updated' : 'Created';
      const summary = existing
        ? previous?.status !== member.status ? `Changed ${member.fullName}'s status to ${member.status}` : `Updated member record for ${member.fullName}`
        : `Added ${member.fullName} to the member register`;
      const history = previous
        ? previous.status !== member.status ? [{
          id: `status-${crypto.randomUUID()}`, churchId: member.churchId ?? 'demo-church', memberId: member.id,
          previousStatus: previous.status, newStatus: member.status, changedAt: new Date().toISOString(), isBaseline: false,
        }] : []
        : [{
          id: `status-${crypto.randomUUID()}`, churchId: member.churchId ?? 'demo-church', memberId: member.id,
          newStatus: member.status, changedAt: member.createdAt ?? new Date().toISOString(), isBaseline: false,
        }];
      return {
        ...current,
        members: existing ? current.members.map((item) => item.id === member.id ? member : item) : [member, ...current.members],
        memberStatusHistory: [...(current.memberStatusHistory ?? []), ...history],
        auditLogs: makeAudit(current, activeRole, action, 'Member', member.id, summary),
      };
    });
    showToast(noticeText.members);
  };
  const archiveMember = (id: string) => {
    setState((current) => {
      const member = current.members.find((item) => item.id === id);
      if (!member) return current;
      const changedAt = new Date().toISOString();
      const history = member.status === 'Inactive' ? [] : [{
        id: `status-${crypto.randomUUID()}`, churchId: member.churchId ?? 'demo-church', memberId: member.id,
        previousStatus: member.status, newStatus: 'Inactive' as const, changedAt, isBaseline: false,
      }];
      return {
        ...current,
        members: current.members.map((item) => item.id === id ? { ...item, status: 'Inactive', archivedAt: changedAt } : item),
        memberStatusHistory: [...(current.memberStatusHistory ?? []), ...history],
        auditLogs: makeAudit(current, activeRole, 'Archived', 'Member', id, `Archived ${member.fullName}'s member record`),
      };
    });
    showToast('Member record archived. Historical references remain intact.');
  };
  const savePastoralNote = (id: string, notes: string) => {
    setState((current) => {
      const member = current.members.find((item) => item.id === id);
      if (!member) return current;
      return { ...current, members: current.members.map((item) => item.id === id ? { ...item, notes } : item), auditLogs: makeAudit(current, activeRole, 'Updated', 'Pastoral note', id, `Updated restricted pastoral note for ${member.fullName}`) };
    });
    showToast('Pastoral note saved for authorized leadership.');
  };
  const createSession = (session: AttendanceSession) => {
    setState((current) => ({ ...current, attendanceSessions: [session, ...current.attendanceSessions], auditLogs: makeAudit(current, activeRole, 'Recorded', 'Attendance', session.id, `Created attendance record for ${session.title} on ${session.date}`) }));
    showToast(noticeText.attendance);
  };
  const toggleAttendance = (sessionId: string, memberId: string) => {
    setState((current) => {
      const session = current.attendanceSessions.find((item) => item.id === sessionId);
      const member = current.members.find((item) => item.id === memberId);
      if (!session || !member) return current;
      const present = session.memberIds.includes(memberId);
      const nextSessions = current.attendanceSessions.map((item) => item.id === sessionId ? { ...item, memberIds: present ? item.memberIds.filter((id) => id !== memberId) : [...item.memberIds, memberId] } : item);
      return { ...current, attendanceSessions: nextSessions, auditLogs: makeAudit(current, activeRole, present ? 'Removed check-in' : 'Checked in', 'Attendance', sessionId, `${present ? 'Removed' : 'Checked in'} ${member.fullName} for ${session.title}`) };
    });
  };
  const saveProgramme = (item: ProgrammeItem) => {
    setState((current) => {
      const existing = current.programmeItems.some((entry) => entry.id === item.id);
      return { ...current, programmeItems: existing ? current.programmeItems.map((entry) => entry.id === item.id ? item : entry) : [item, ...current.programmeItems], auditLogs: makeAudit(current, activeRole, existing ? 'Updated' : 'Created', 'Programme', item.id, `${existing ? 'Updated' : 'Added'} programme item “${item.title}”`) };
    });
    showToast(noticeText.programme);
  };
  const changeProgrammeStatus = (id: string, status: ProgrammeStatus) => {
    setState((current) => {
      const item = current.programmeItems.find((entry) => entry.id === id);
      if (!item) return current;
      return { ...current, programmeItems: current.programmeItems.map((entry) => entry.id === id ? { ...entry, status } : entry), auditLogs: makeAudit(current, activeRole, 'Updated', 'Programme', id, `Marked “${item.title}” as ${status.toLowerCase()}`) };
    });
    showToast(noticeText.programme);
  };
  const addTransaction = (transaction: FinancialTransaction) => {
    setState((current) => {
      const category = current.categories.find((item) => item.id === transaction.categoryId)?.name ?? 'Uncategorised';
      return { ...current, transactions: [transaction, ...current.transactions], auditLogs: makeAudit(current, activeRole, 'Recorded', 'Finance', transaction.id, `Recorded ${transaction.type.toLowerCase()} of ${transaction.amount.toLocaleString()} ${current.profile.currency} · ${category}`) };
    });
    showToast(noticeText.finance);
  };
  const saveInventoryItem = (item: InventoryItem) => {
    setState((current) => {
      const inventoryItems = current.inventoryItems ?? [];
      const exists = inventoryItems.some((entry) => entry.id === item.id);
      return {
        ...current,
        inventoryItems: exists ? inventoryItems.map((entry) => entry.id === item.id ? item : entry) : [item, ...inventoryItems],
        auditLogs: makeAudit(current, activeRole, exists ? 'Updated' : 'Created', 'Inventory', item.id, `${exists ? 'Updated' : 'Recorded'} inventory item “${item.itemName}”`),
      };
    });
    showToast(noticeText.inventory);
  };
  const saveSermon = (sermon: Sermon) => {
    setState((current) => {
      const existing = current.sermons.some((item) => item.id === sermon.id);
      return { ...current, sermons: existing ? current.sermons.map((item) => item.id === sermon.id ? sermon : item) : [sermon, ...current.sermons], auditLogs: makeAudit(current, activeRole, existing ? 'Updated' : 'Created', 'Sermon', sermon.id, `${existing ? 'Updated' : 'Added'} sermon “${sermon.title}”`) };
    });
    showToast(noticeText.sermons);
  };
  const addVisitor = (visitor: Visitor) => {
    setState((current) => ({ ...current, visitors: [visitor, ...current.visitors], auditLogs: makeAudit(current, activeRole, 'Created', 'Visitor', visitor.id, `Added visitor follow-up record for ${visitor.fullName}`) }));
    showToast(noticeText.visitors);
  };
  const changeVisitorStatus = (id: string, status: VisitorStatus) => {
    setState((current) => {
      const visitor = current.visitors.find((item) => item.id === id);
      if (!visitor) return current;
      return { ...current, visitors: current.visitors.map((item) => item.id === id ? { ...item, followUpStatus: status } : item), auditLogs: makeAudit(current, activeRole, 'Updated', 'Visitor', id, `Updated ${visitor.fullName}'s follow-up to ${status.toLowerCase()}`) };
    });
    showToast(noticeText.visitors);
  };
  const convertVisitor = (visitor: Visitor) => {
    const member: Member = {
      id: crypto.randomUUID(), fullName: visitor.fullName, gender: 'Prefer not to say', phone: visitor.phone, email: visitor.email, memberSince: dateOnly(), status: 'Active', notes: 'Welcomed into membership from visitor follow-up.', createdAt: new Date().toISOString(),
    };
    setState((current) => ({
      ...current,
      members: [member, ...current.members],
      memberStatusHistory: [...(current.memberStatusHistory ?? []), {
        id: `status-${crypto.randomUUID()}`, churchId: member.churchId ?? 'demo-church', memberId: member.id,
        newStatus: 'Active', changedAt: member.createdAt, isBaseline: false,
      }],
      visitors: current.visitors.map((item) => item.id === visitor.id ? { ...item, followUpStatus: 'Converted', convertedMemberId: member.id } : item),
      auditLogs: makeAudit(current, activeRole, 'Converted', 'Visitor', visitor.id, `Welcomed ${visitor.fullName} into the member register`),
    }));
    showToast(`${visitor.fullName} is now in the member register.`);
  };
  const saveAnnouncement = (announcement: Announcement) => {
    setState((current) => {
      const existing = current.announcements.some((item) => item.id === announcement.id);
      return { ...current, announcements: existing ? current.announcements.map((item) => item.id === announcement.id ? announcement : item) : [announcement, ...current.announcements], auditLogs: makeAudit(current, activeRole, announcement.status === 'Published' ? 'Published' : existing ? 'Updated' : 'Created', 'Announcement', announcement.id, `${announcement.status === 'Published' ? 'Published' : 'Saved'} announcement “${announcement.title}”`) };
    });
    showToast(noticeText.announcements);
  };
  const changeAnnouncementStatus = (id: string, status: AnnouncementStatus) => {
    setState((current) => {
      const notice = current.announcements.find((item) => item.id === id);
      if (!notice) return current;
      return { ...current, announcements: current.announcements.map((item) => item.id === id ? { ...item, status, publishedAt: status === 'Published' ? item.publishedAt ?? new Date().toISOString() : item.publishedAt } : item), auditLogs: makeAudit(current, activeRole, status, 'Announcement', id, `${status} announcement “${notice.title}”`) };
    });
    showToast(noticeText.announcements);
  };
  const saveProfile = (profile: ChurchProfile) => {
    setState((current) => ({ ...current, profile, auditLogs: makeAudit(current, activeRole, 'Updated', 'Settings', 'church-profile', `Updated church profile for ${profile.name}`) }));
    showToast(noticeText.settings);
  };
  const resetDemo = () => {
    const fresh = createDemoState();
    setState(fresh);
    setActiveRole('admin');
    setActiveModule('dashboard');
    showToast('Demo data restored to its original sample records.');
  };

  const groups = useMemo(() => ({
    workspace: navItems.filter((item) => item.group === 'workspace' && visibleModules(activeRole).includes(item.key)),
    community: navItems.filter((item) => item.group === 'community' && visibleModules(activeRole).includes(item.key)),
  }), [activeRole]);
  const actorName = roleNames[activeRole];
  const moduleContent: Record<ModuleKey, ReactNode> = {
    dashboard: <Dashboard state={state} role={activeRole} onNavigate={navigate} />,
    members: <Members state={state} canEdit={canWrite(activeRole, 'members')} canEditNotes={activeRole === 'super_admin' || activeRole === 'pastor'} onSave={saveMember} onArchive={archiveMember} onSaveNotes={savePastoralNote} />,
    attendance: <Attendance state={state} canEdit={canWrite(activeRole, 'attendance')} actorName={actorName} onCreate={createSession} onToggleMember={toggleAttendance} />,
    programme: <Programme state={state} canEdit={canWrite(activeRole, 'programme')} onSave={saveProgramme} onStatusChange={changeProgrammeStatus} />,
    finance: <Finance state={state} canEdit={canWrite(activeRole, 'finance')} actorName={actorName} onAdd={addTransaction} />,
    sermons: <Sermons state={state} canEdit={canWrite(activeRole, 'sermons')} onSave={saveSermon} />,
    visitors: <Visitors state={state} canEdit={canWrite(activeRole, 'visitors')} onAdd={addVisitor} onStatusChange={changeVisitorStatus} onConvert={convertVisitor} />,
    announcements: <Announcements state={state} canEdit={canWrite(activeRole, 'announcements')} actorName={actorName} onSave={saveAnnouncement} onStatusChange={changeAnnouncementStatus} />,
    inventory: <Inventory state={state} canEdit={canWrite(activeRole, 'inventory')} onSave={saveInventoryItem} />,
    reports: <Reports state={state} role={activeRole} />,
    governance: <Governance />,
    settings: <Settings state={state} role={activeRole} onSaveProfile={saveProfile} onReset={resetDemo} />,
    users: <div className="module-page"><PageHeading eyebrow="DEMO ONLY" title="Church user access" description="This browser-only preview cannot create or deactivate Supabase accounts." /><Panel title="Live account management" subtitle="Use the authenticated IHTCMS workspace to manage real church access."><p>Production user administration is secured by your active church role. Admins and Super Admins can add users and deactivate non-Super-Admin access; only a Super Admin may grant or manage Super Admin access.</p></Panel></div>,
  };
  const welcomeDate = new Intl.DateTimeFormat('en-GH', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());

  return (
    <div className={`app-shell ${sidebarOpen ? 'sidebar-is-open' : ''}`} data-theme={theme}>
      <div className="mobile-overlay" onClick={() => setSidebarOpen(false)} />
      <aside className="sidebar">
        <div className="brand-row"><div className="brand-icon"><Church size={21} strokeWidth={1.8} /></div><div className="brand-type"><strong>IHTCMS</strong><span>CHURCH MANAGEMENT</span></div><button className="sidebar-close icon-button" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
        <button className="church-switcher" onClick={() => navigate('settings')}><span className="church-switcher-mark"><Church size={16} /></span><span><strong>{state.profile.name}</strong><small>{state.profile.location}</small></span><ChevronDown size={15} /></button>
        <div className="nav-scroll">
          <nav aria-label="Main navigation">
            {groups.workspace.length > 0 && <><span className="nav-section-label">WORKSPACE</span>{groups.workspace.map((item) => <NavigationItem key={item.key} item={item} active={activeModule === item.key} onClick={() => navigate(item.key)} />)}</>}
            {groups.community.length > 0 && <><span className="nav-section-label community-label">CHURCH LIFE</span>{groups.community.map((item) => <NavigationItem key={item.key} item={item} active={activeModule === item.key} badgeCount={item.key === 'visitors' ? state.visitors.filter((visitor) => visitor.followUpStatus === 'New').length : undefined} onClick={() => navigate(item.key)} />)}</>}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><span className="help-spark"><Sparkles size={16} /></span><strong>Made for the moments that matter</strong><small>Care for people. Steward well.</small></div>
          <div className="sidebar-user"><Avatar name={actorName} size="sm" tone="mint" /><div><strong>{actorName}</strong><small>{ROLE_LABELS[activeRole]}</small></div><button className="icon-button" onClick={() => navigate('settings')} title="Open settings"><Settings2 size={15} /></button></div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu-button icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{titleFor[activeModule]}</strong></div>
          <div className="topbar-right">
            <span className="today-chip"><CalendarDays size={14} /> {welcomeDate}</span>
            <button className="topbar-notice icon-button" onClick={() => navigate(canAccess(activeRole, 'announcements') ? 'announcements' : 'dashboard')} aria-label="Open announcements"><Bell size={17} /><i /></button>
            <ThemeToggleButton theme={theme} onToggle={toggleTheme} />
            <label className="role-preview"><span>Preview role</span><select value={activeRole} onChange={(event) => changeRole(event.target.value as Role)} aria-label="Preview role">{Object.entries(ROLE_LABELS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select><ChevronDown size={13} /></label>
            <div className="topbar-avatar-wrap"><Avatar name={actorName} size="sm" /><span className="avatar-online" /></div>
          </div>
        </header>
        <div className="demo-ribbon"><ShieldCheck size={14} /><span><strong>DEMO WORKSPACE</strong> · Fictional sample data saved only in this browser. Do not enter real member, pastoral or giving information.</span><button onClick={() => navigate('settings')}>Learn more <span>→</span></button></div>
        <main className="page-content" key={activeModule}>{moduleContent[activeModule]}</main>
        <footer className="app-footer"><span>© 2026 IHTCMS</span><span>Built to support a healthy church community</span><nav className="legal-footer-links" aria-label="Legal information"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav><button onClick={() => navigate('settings')}>Settings</button></footer>
      </div>
      {toast && <div className="toast-message" role="status"><span><Check size={15} /></span>{toast}</div>}
    </div>
  );
}

function NavigationItem({ item, active, badgeCount, onClick }: { item: (typeof navItems)[number]; active: boolean; badgeCount?: number; onClick: () => void }) {
  const Icon = item.icon;
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><span className="nav-item-icon"><Icon size={17} strokeWidth={1.8} /></span><span>{item.label}</span>{badgeCount ? <span className="nav-notice-count">{badgeCount}</span> : null}</button>;
}
