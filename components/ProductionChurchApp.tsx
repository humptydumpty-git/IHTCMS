'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Activity, BookOpen, Box, CalendarDays, Check, Church, ClipboardCheck, HandCoins, KeyRound, LayoutDashboard, LogOut, Menu, Megaphone, Settings2, Shield, UserRound, UserRoundPlus, UsersRound, X, BarChart3, ChevronDown } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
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
import { UserManagement } from '@/components/modules/UserManagement';
import { InstallAppButton } from '@/components/InstallAppButton';
import { PushNotificationButton } from '@/components/PushNotificationButton';
import { Avatar, Button, Field, Modal, PageHeading } from '@/components/ui';
import { ThemeToggleButton, useColorTheme, type ColorTheme } from '@/components/ThemeToggle';
import { canAccess, canWrite, visibleModules } from '@/lib/permissions';
import { getSupabaseClient } from '@/lib/supabase';
import { loadProductionContext, loadProductionState, NoIhtcmsMembershipError, toAnnouncementRow, toAnnouncementStatus, toAttendanceRow, toFinancialRow, toInventoryRow, toMemberRow, toProgrammeRow, toProgrammeStatus, toSermonRow, toVisitorRow, toVisitorStatus, type ProductionContext } from '@/lib/production-data';
import { ROLE_LABELS, type Announcement, type AnnouncementStatus, type AttendanceSession, type ChurchProfile, type ChurchState, type FinancialTransaction, type InventoryItem, type Member, type ModuleKey, type ProgrammeItem, type ProgrammeStatus, type Role, type Sermon, type Visitor, type VisitorStatus } from '@/lib/types';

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
  { key: 'users', label: 'Church users', icon: Shield, group: 'workspace' },
  { key: 'settings', label: 'Settings', icon: Settings2, group: 'workspace' },
];
const titleFor: Record<ModuleKey, string> = {
  dashboard: 'Overview', members: 'Members', attendance: 'Attendance', programme: 'Programme', finance: 'Finance', sermons: 'Sermons', visitors: 'Visitors', announcements: 'Announcements', inventory: 'Physical inventory', reports: 'Reports', governance: 'Governance', settings: 'Settings', users: 'Church users',
};

type LoginBriefing = { announcements: Announcement[]; programmeItems: ProgrammeItem[] };

function parseLoginBriefing(value: unknown): LoginBriefing | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as { announcements?: unknown; programmeItems?: unknown };
  const announcements = Array.isArray(raw.announcements) ? raw.announcements.flatMap((item): Announcement[] => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.body !== 'string') return [];
    return [{
      id: row.id, title: row.title, body: row.body, audience: typeof row.audience === 'string' ? row.audience : 'Everyone',
      notificationRoles: Array.isArray(row.notificationRoles) ? row.notificationRoles as Role[] : undefined,
      status: 'Published', publishedAt: typeof row.publishedAt === 'string' ? row.publishedAt : undefined,
      expiresAt: typeof row.expiresAt === 'string' ? row.expiresAt : undefined,
      createdBy: typeof row.createdBy === 'string' ? row.createdBy : 'IHTCMS',
    }];
  }) : [];
  const programmeItems = Array.isArray(raw.programmeItems) ? raw.programmeItems.flatMap((item): ProgrammeItem[] => {
    if (!item || typeof item !== 'object') return [];
    const row = item as Record<string, unknown>;
    if (typeof row.id !== 'string' || typeof row.title !== 'string' || typeof row.startDate !== 'string') return [];
    const status = String(row.status ?? 'planned').toLowerCase();
    return [{
      id: row.id, title: row.title, startDate: row.startDate,
      endDate: typeof row.endDate === 'string' ? row.endDate : undefined,
      startTime: typeof row.startTime === 'string' ? row.startTime : undefined,
      venue: typeof row.venue === 'string' ? row.venue : undefined,
      description: typeof row.description === 'string' ? row.description : '',
      ministry: typeof row.ministry === 'string' ? row.ministry : undefined,
      notificationRoles: Array.isArray(row.notificationRoles) ? row.notificationRoles as Role[] : undefined,
      status: status === 'completed' ? 'Completed' : status === 'cancelled' ? 'Cancelled' : 'Planned',
    }];
  }) : [];
  return announcements.length || programmeItems.length ? { announcements, programmeItems } : null;
}

export function ProductionChurchApp() {
  const client = useMemo(() => getSupabaseClient(), []);
  const authVersion = useRef(0);
  const pendingLoginAudit = useRef(false);
  const passwordUpdateInProgress = useRef(false);
  const loginBriefingRequest = useRef<{ userId: string; promise: Promise<{ data: unknown; error: unknown }> } | null>(null);
  const { theme, toggleTheme } = useColorTheme();
  const [screen, setScreen] = useState<'checking' | 'signed-out' | 'loading' | 'ready' | 'password-change' | 'no-membership' | 'error'>('checking');
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [context, setContext] = useState<ProductionContext | null>(null);
  const [state, setState] = useState<ChurchState | null>(null);
  const [activeRole, setActiveRole] = useState<Role>('viewer');
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [screenError, setScreenError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState('');
  const [showPasswordModal, setShowPasswordModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileDraft, setProfileDraft] = useState({ username: '', firstName: '', lastName: '' });
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [loginBriefing, setLoginBriefing] = useState<LoginBriefing | null>(null);

  const bootstrap = useCallback(async (user: User) => {
    const version = ++authVersion.current;
    setScreenError('');
    if (user.app_metadata?.ihtcms_password_change_required === true) {
      setCurrentUser(user);
      setContext(null);
      setState(null);
      setScreen('password-change');
      return;
    }
    setScreen('loading');
    try {
      const nextContext = await loadProductionContext(client, user);
      if (pendingLoginAudit.current) {
        pendingLoginAudit.current = false;
        const { error: auditError } = await (client as any).rpc('record_security_event', { _church_id: nextContext.churchId, _event: 'login' });
        if (auditError) pendingLoginAudit.current = true;
      }
      const nextState = await loadProductionState(client, nextContext);
      if (!loginBriefingRequest.current || loginBriefingRequest.current.userId !== user.id) {
        const promise = (client as any).rpc('consume_login_briefing', { _church_id: nextContext.churchId })
          .then(({ data, error }: { data: unknown; error: unknown }) => ({ data, error }));
        loginBriefingRequest.current = { userId: user.id, promise };
      }
      let nextBriefing: LoginBriefing | null = null;
      try {
        const { data, error } = await loginBriefingRequest.current.promise;
        if (error) throw error;
        nextBriefing = parseLoginBriefing(data);
      } catch (briefingError) {
        console.warn('IHTCMS login briefing could not be loaded.', briefingError);
        if (loginBriefingRequest.current?.userId === user.id) loginBriefingRequest.current = null;
      }
      if (version !== authVersion.current) return;
      setCurrentUser(user);
      setContext(nextContext);
      setState(nextState);
      setLoginBriefing(nextBriefing);
      setActiveRole(nextContext.role);
      setActiveModule('dashboard');
      setScreen('ready');
    } catch (error) {
      if (version !== authVersion.current) return;
      setContext(null);
      setState(null);
      if (error instanceof NoIhtcmsMembershipError) {
        setScreen('no-membership');
      } else {
        setScreenError(error instanceof Error ? error.message : 'IHTCMS could not load your workspace.');
        setScreen('error');
      }
    }
  }, [client]);

  useEffect(() => {
    let active = true;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      if (!active) return;
      if (!session) {
        authVersion.current += 1;
        pendingLoginAudit.current = false;
        setCurrentUser(null);
        setContext(null);
        setState(null);
        setLoginBriefing(null);
        loginBriefingRequest.current = null;
        setScreen('signed-out');
        return;
      }
      setCurrentUser(session.user);
      if (session.user.app_metadata?.ihtcms_password_change_required === true) {
        setContext(null);
        setState(null);
        setScreen('password-change');
        return;
      }
      if (passwordUpdateInProgress.current) return;
      window.setTimeout(() => { if (active) void bootstrap(session.user); }, 0);
    });

    void client.auth.getSession().then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setScreenError(error.message);
        setScreen('error');
      } else if (data.session) {
        setCurrentUser(data.session.user);
        void bootstrap(data.session.user);
      } else {
        setScreen('signed-out');
      }
    });

    return () => {
      active = false;
      authVersion.current += 1;
      subscription.unsubscribe();
    };
  }, [client, bootstrap]);

  useEffect(() => {
    if (screen !== 'ready' || !context) return;
    let active = true;
    let checking = false;
    const verifyChurchAccess = async () => {
      if (checking) return;
      checking = true;
      const { data, error } = await (client as any).from('user_church_roles')
        .select('role')
        .eq('church_id', context.churchId)
        .eq('user_id', context.userId)
        .eq('is_active', true)
        .limit(1);
      if (!active) { checking = false; return; }
      if (!error && (!data || data.length === 0)) {
        authVersion.current += 1;
        pendingLoginAudit.current = false;
        await client.auth.signOut({ scope: 'local' });
        setCurrentUser(null);
        setContext(null);
        setState(null);
        setLoginError('IHTCMS access to this church workspace has been removed. Contact a church administrator if you believe this is a mistake.');
        setScreen('signed-out');
        return;
      }
      checking = false;
    };
    const onVisibilityChange = () => { if (document.visibilityState === 'visible') void verifyChurchAccess(); };
    const interval = window.setInterval(() => void verifyChurchAccess(), 30_000);
    window.addEventListener('focus', verifyChurchAccess);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener('focus', verifyChurchAccess);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [client, context, screen]);

  useEffect(() => {
    if (!canAccess(activeRole, activeModule)) setActiveModule('dashboard');
  }, [activeRole, activeModule]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 3000);
  }, []);

  const signIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError('');
    setLoginBusy(true);
    // Mark before Auth emits SIGNED_IN so bootstrap cannot race past the login audit.
    pendingLoginAudit.current = true;
    try {
      const { data, error } = await client.auth.signInWithPassword({ email: loginEmail.trim(), password: loginPassword });
      if (error || !data.user) {
        pendingLoginAudit.current = false;
        setLoginError('Unable to sign in. Check your email and password, or ask the system administrator to confirm your account.');
      } else {
        setLoginPassword('');
      }
    } catch {
      pendingLoginAudit.current = false;
      setLoginError('The sign-in service could not be reached. Check your connection and try again.');
    } finally {
      setLoginBusy(false);
    }
  };

  const signOut = useCallback(async (reason: 'idle' | 'manual' = 'manual') => {
    try {
      await client.auth.signOut({ scope: 'local' });
    } finally {
      authVersion.current += 1;
      setCurrentUser(null);
      setContext(null);
      setState(null);
      setLoginPassword('');
      setLoginBriefing(null);
      loginBriefingRequest.current = null;
      pendingLoginAudit.current = false;
      setShowPasswordModal(false);
      setShowProfileModal(false);
      setLoginError(reason === 'idle' ? 'You were signed out after 15 minutes of inactivity. Sign in again to continue.' : '');
      setScreen('signed-out');
      setActiveModule('dashboard');
    }
  }, [client]);

  const openProfileEditor = () => {
    if (!context) return;
    setProfileDraft({ username: context.username, firstName: context.firstName, lastName: context.lastName });
    setProfileError('');
    setShowProfileModal(true);
  };

  const savePersonalProfile = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!context) return;
    const username = profileDraft.username.trim();
    const firstName = profileDraft.firstName.trim();
    const lastName = profileDraft.lastName.trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{2,29}$/.test(username)) {
      setProfileError('Choose a username with 3–30 letters, numbers, dots, underscores or hyphens.');
      return;
    }
    if (!firstName || !lastName || firstName.length > 80 || lastName.length > 80) {
      setProfileError('Enter a first name and last name, each no longer than 80 characters.');
      return;
    }
    setProfileSaving(true);
    setProfileError('');
    try {
      const { error } = await (client as any).from('profiles')
        .update({ username, first_name: firstName, last_name: lastName })
        .eq('id', context.userId)
        .select('id')
        .single();
      if (error) throw new Error(error.code === '23505' ? 'That username is already in use. Choose another one.' : error.message);
      setContext((current) => current ? { ...current, username, firstName, lastName, actorName: firstName } : current);
      setShowProfileModal(false);
      showToast('Your IHTCMS name and username were updated.');
    } catch (error) {
      setProfileError(error instanceof Error ? error.message : 'Your profile could not be updated.');
    } finally {
      setProfileSaving(false);
    }
  };

  useEffect(() => {
    if (screen !== 'ready' || !currentUser) return;
    const idleTimeoutMs = 15 * 60 * 1000;
    let timeoutId = 0;
    let lastActivityAt = Date.now();
    const scheduleIdleCheck = () => {
      window.clearTimeout(timeoutId);
      const remaining = idleTimeoutMs - (Date.now() - lastActivityAt);
      timeoutId = window.setTimeout(() => {
        if (Date.now() - lastActivityAt >= idleTimeoutMs) void signOut('idle');
        else scheduleIdleCheck();
      }, Math.max(0, remaining));
    };
    const onActivity = () => {
      const now = Date.now();
      if (now - lastActivityAt >= idleTimeoutMs) { void signOut('idle'); return; }
      if (now - lastActivityAt < 1000) return;
      lastActivityAt = now;
      scheduleIdleCheck();
    };
    const checkOnResume = () => {
      if (document.visibilityState === 'visible') scheduleIdleCheck();
    };
    const events: Array<keyof WindowEventMap> = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
    events.forEach((eventName) => window.addEventListener(eventName, onActivity, { passive: true }));
    window.addEventListener('focus', checkOnResume);
    document.addEventListener('visibilitychange', checkOnResume);
    scheduleIdleCheck();
    return () => {
      window.clearTimeout(timeoutId);
      events.forEach((eventName) => window.removeEventListener(eventName, onActivity));
      window.removeEventListener('focus', checkOnResume);
      document.removeEventListener('visibilitychange', checkOnResume);
    };
  }, [screen, currentUser?.id, signOut]);

  const changePassword = useCallback(async (password: string) => {
    if (!currentUser) throw new Error('Your signed-in account could not be found. Sign in again and retry.');
    const isFirstLogin = currentUser.app_metadata?.ihtcms_password_change_required === true;
    passwordUpdateInProgress.current = true;
    try {
      const auditContext = context ?? await loadProductionContext(client, currentUser);
      const { error: passwordError } = await (client as any).functions.invoke('ihtcms-user-admin', {
        body: { action: 'change_own_password', churchId: auditContext.churchId, password },
      });
      if (passwordError) throw new Error('The secure password service could not update your password. Check the requirements and retry.');

      const { data: refreshedSession, error: refreshError } = await client.auth.refreshSession();
      if (refreshError) throw new Error('Your password was updated, but the security session could not be refreshed. Sign out and sign in again with your new password.');
      if (!refreshedSession.user) throw new Error('Your password changed, but your refreshed account could not be loaded. Sign in again.');
      const updatedUser = refreshedSession.user;
      setCurrentUser(updatedUser);
      const { error: auditError } = await (client as any).rpc('record_security_event', { _church_id: auditContext.churchId, _event: 'password_changed' });
      if (auditError) console.warn('IHTCMS password-change audit event could not be recorded.');
      pendingLoginAudit.current = isFirstLogin;
      setShowPasswordModal(false);
      await bootstrap(updatedUser);
      showToast('Your password was updated.');
    } finally {
      passwordUpdateInProgress.current = false;
    }
  }, [bootstrap, client, context, currentUser, showToast]);

  const runMutation = useCallback((message: string, write: () => Promise<void>) => {
    if (!context) return;
    setSaving(true);
    void (async () => {
      try {
        await write();
        const refreshed = await loadProductionState(client, context);
        setState(refreshed);
        showToast(message);
      } catch (error) {
        showToast(error instanceof Error ? `Not saved: ${error.message}` : 'Not saved. Check your access and try again.');
      } finally {
        setSaving(false);
      }
    })();
  }, [client, context, showToast]);

  const saveMember = (member: Member) => runMutation('Member record saved to Supabase.', async () => {
    const { error } = await (client as any).from('members')
      .upsert(toMemberRow(member, context!.churchId, context!.userId), { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const archiveMember = (id: string) => runMutation('Member record archived. Historical references remain intact.', async () => {
    const { error } = await (client as any).from('members')
      .update({ status: 'inactive', archived_at: new Date().toISOString(), updated_by: context!.userId })
      .eq('church_id', context!.churchId)
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const savePastoralNote = (id: string, note: string) => runMutation('Pastoral note saved for authorized leadership.', async () => {
    const db = client as any;
    const { data: existing, error: lookupError } = await db.from('pastoral_notes')
      .select('id')
      .eq('church_id', context!.churchId)
      .eq('member_id', id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (lookupError) throw new Error(lookupError.message);
    const result = existing
      ? await db.from('pastoral_notes').update({ note }).eq('church_id', context!.churchId).eq('id', existing.id).select('id').single()
      : await db.from('pastoral_notes').insert({ church_id: context!.churchId, member_id: id, note: note.trim(), created_by: context!.userId }).select('id').single();
    if (result.error) throw new Error(result.error.message);
  });

  const createSession = (session: AttendanceSession) => runMutation('Attendance record saved to Supabase.', async () => {
    const { error } = await (client as any).from('attendance_sessions')
      .insert(toAttendanceRow(session, context!.churchId, context!.userId))
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const assignUsherToService = (serviceId: string, userId: string) => runMutation('Usher assignment saved.', async () => {
    const { error } = await (client as any).from('service_user_assignments')
      .upsert({ church_id: context!.churchId, service_id: serviceId, user_id: userId, is_active: true }, { onConflict: 'church_id,service_id,user_id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const removeUsherAssignment = (serviceId: string, userId: string) => runMutation('Usher assignment removed.', async () => {
    const { error } = await (client as any).from('service_user_assignments')
      .delete()
      .eq('church_id', context!.churchId)
      .eq('service_id', serviceId)
      .eq('user_id', userId)
      .select('id');
    if (error) throw new Error(error.message);
  });

  const toggleAttendance = (sessionId: string, memberId: string) => runMutation('Member check-in updated.', async () => {
    const session = state?.attendanceSessions.find((item) => item.id === sessionId);
    if (!session) throw new Error('The selected service could not be found. Refresh and try again.');
    const db = client as any;
    if (session.memberIds.includes(memberId)) {
      const { data, error } = await db.from('attendance_records')
        .delete()
        .eq('church_id', context!.churchId)
        .eq('session_id', sessionId)
        .eq('member_id', memberId)
        .select('id');
      if (error) throw new Error(error.message);
      if (!data?.length) throw new Error('You are not assigned to remove check-ins for this service.');
    } else {
      const { error } = await db.from('attendance_records').insert({
        church_id: context!.churchId,
        session_id: sessionId,
        member_id: memberId,
        checked_in_by: context!.userId,
      }).select('id').single();
      if (error) throw new Error(error.message);
    }
  });

  const saveProgramme = (item: ProgrammeItem) => runMutation('Programme item saved to Supabase.', async () => {
    const { error } = await (client as any).from('programme_items')
      .upsert(toProgrammeRow(item, context!.churchId, context!.userId), { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const changeProgrammeStatus = (id: string, status: ProgrammeStatus) => runMutation('Programme status updated.', async () => {
    const { error } = await (client as any).from('programme_items')
      .update({ status: toProgrammeStatus(status), updated_at: new Date().toISOString() })
      .eq('church_id', context!.churchId)
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const addTransaction = (transaction: FinancialTransaction) => runMutation('Finance entry saved to Supabase.', async () => {
    const { error } = await (client as any).from('financial_transactions')
      .insert(toFinancialRow(transaction, context!.churchId, context!.userId))
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const saveInventoryItem = (item: InventoryItem) => runMutation('Inventory item saved to Supabase.', async () => {
    const { error } = await (client as any).from('inventory_items')
      .upsert(toInventoryRow(item, context!.churchId, context!.userId), { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const saveSermon = (sermon: Sermon) => runMutation('Sermon saved to Supabase.', async () => {
    const { error } = await (client as any).from('sermons')
      .upsert(toSermonRow(sermon, context!.churchId, context!.userId), { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const addVisitor = (visitor: Visitor) => runMutation('Visitor follow-up saved to Supabase.', async () => {
    const { error } = await (client as any).from('visitors')
      .insert(toVisitorRow(visitor, context!.churchId, context!.userId))
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const changeVisitorStatus = (id: string, status: VisitorStatus) => runMutation('Visitor follow-up status updated.', async () => {
    const { error } = await (client as any).from('visitors')
      .update({ follow_up_status: toVisitorStatus(status), updated_at: new Date().toISOString() })
      .eq('church_id', context!.churchId)
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const convertVisitor = (visitor: Visitor) => runMutation('Visitor welcomed into the member register.', async () => {
    const { error } = await (client as any).rpc('convert_visitor', { _church_id: context!.churchId, _visitor_id: visitor.id });
    if (error) throw new Error(error.message);
  });

  const saveAnnouncement = (announcement: Announcement) => runMutation('Announcement saved to Supabase.', async () => {
    const { error } = await (client as any).from('announcements')
      .upsert(toAnnouncementRow(announcement, context!.churchId, context!.userId), { onConflict: 'id' })
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const changeAnnouncementStatus = (id: string, status: AnnouncementStatus) => runMutation('Announcement status updated.', async () => {
    const current = state?.announcements.find((item) => item.id === id);
    const publishedAt = status === 'Published' ? current?.publishedAt ?? new Date().toISOString() : current?.publishedAt ?? null;
    const { error } = await (client as any).from('announcements')
      .update({ status: toAnnouncementStatus(status), published_at: publishedAt })
      .eq('church_id', context!.churchId)
      .eq('id', id)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
  });

  const saveProfile = async (profile: ChurchProfile) => {
    if (!context) throw new Error('Your church session has expired. Sign in again.');
    const { error } = await (client as any).from('churches')
      .update({ name: profile.name.trim(), location: profile.location.trim() || null, currency: profile.currency, timezone: profile.timezone })
      .eq('id', context.churchId)
      .select('id')
      .single();
    if (error) throw new Error(error.message);
    const refreshed = await loadProductionState(client, context);
    setState(refreshed);
    showToast('Church profile updated.');
  };

  const refreshWorkspace = useCallback(async () => {
    if (!context) return;
    const refreshed = await loadProductionState(client, context);
    setState(refreshed);
  }, [client, context]);

  const navigate = (module: ModuleKey) => {
    if (!canAccess(activeRole, module)) return;
    setActiveModule(module);
    setSidebarOpen(false);
  };

  if (screen === 'checking' || screen === 'loading') {
    return <AccessLoading message={screen === 'checking' ? 'Checking your secure session…' : 'Loading your church workspace…'} />;
  }
  if (screen === 'signed-out') {
    return <SignInScreen email={loginEmail} password={loginPassword} busy={loginBusy} error={loginError} onEmail={setLoginEmail} onPassword={setLoginPassword} onSubmit={signIn} theme={theme} onToggleTheme={toggleTheme} />;
  }
  if (screen === 'password-change' && currentUser) {
    return <PasswordChangeScreen email={currentUser.email ?? ''} onSubmit={changePassword} onSignOut={() => void signOut()} theme={theme} onToggleTheme={toggleTheme} />;
  }
  if (screen === 'no-membership') {
    return <AccessMessage title="IHTCMS access is pending" description={`The account ${currentUser?.email ?? ''} is not assigned to a church workspace yet. A church Super Admin must provision your IHTCMS role.`} action={<Button variant="secondary" onClick={() => void signOut()}><LogOut size={15} /> Sign out</Button>} />;
  }
  if (screen === 'error') {
    return <AccessMessage title="Workspace could not be loaded" description={screenError || 'Please try again. If the issue continues, contact the system administrator.'} action={<><Button variant="secondary" onClick={() => void signOut()}><LogOut size={15} /> Sign out</Button><Button onClick={() => currentUser && void bootstrap(currentUser)}>Try again</Button></>} />;
  }
  if (!context || !state || !currentUser) return <AccessLoading message="Preparing your workspace…" />;

  const actorName = context.actorName;
  const availableModules = visibleModules(activeRole);
  const workspaceItems = navItems.filter((item) => item.group === 'workspace' && availableModules.includes(item.key));
  const communityItems = navItems.filter((item) => item.group === 'community' && availableModules.includes(item.key));
  const programmeCanEdit = canWrite(activeRole, 'programme') && (activeRole !== 'ministry_leader' || Boolean(state.ministries?.some((item) => item.isActive)));
  const moduleContent: Record<ModuleKey, ReactNode> = {
    dashboard: <Dashboard state={state} role={activeRole} actorName={context.firstName} demo={false} onNavigate={navigate} />,
    members: <Members state={state} canEdit={canWrite(activeRole, 'members')} canEditNotes={activeRole === 'super_admin' || activeRole === 'pastor'} onSave={saveMember} onArchive={archiveMember} onSaveNotes={savePastoralNote} />,
    attendance: <Attendance state={state} canEdit={canWrite(activeRole, 'attendance')} canCreate={activeRole === 'super_admin' || activeRole === 'admin'} canManageAssignments={activeRole === 'super_admin' || activeRole === 'admin'} editableSessionIds={state.editableAttendanceSessionIds} actorName={actorName} mode="production" onCreate={createSession} onToggleMember={toggleAttendance} onAssignUsher={assignUsherToService} onRemoveUsherAssignment={removeUsherAssignment} />,
    programme: <Programme state={state} canEdit={programmeCanEdit} mode="production" defaultMinistryId={activeRole === 'ministry_leader' ? state.ministries?.find((ministry) => ministry.isActive)?.id : undefined} allowChurchWide={activeRole !== 'ministry_leader'} onSave={saveProgramme} onStatusChange={changeProgrammeStatus} />,
    finance: <Finance state={state} canEdit={canWrite(activeRole, 'finance')} actorName={actorName} onAdd={addTransaction} mode="production" />,
    sermons: <Sermons state={state} canEdit={canWrite(activeRole, 'sermons')} onSave={saveSermon} />,
    visitors: <Visitors state={state} canEdit={canWrite(activeRole, 'visitors')} canConvert={activeRole === 'super_admin' || activeRole === 'admin'} onAdd={addVisitor} onStatusChange={changeVisitorStatus} onConvert={convertVisitor} />,
    announcements: <Announcements state={state} canEdit={canWrite(activeRole, 'announcements')} actorName={actorName} onSave={saveAnnouncement} onStatusChange={changeAnnouncementStatus} />,
    inventory: <Inventory state={state} canEdit={canWrite(activeRole, 'inventory')} onSave={saveInventoryItem} />,
    reports: <Reports state={state} role={activeRole} />,
    governance: <Governance />,
    settings: <Settings state={state} role={activeRole} mode="production" onSaveProfile={saveProfile} onReset={() => undefined} />,
    users: <div className="module-page"><PageHeading eyebrow="TEAM & SECURITY" title="Church user access" description="Add IHTCMS users and manage access for this church. Super Admin access remains protected by database-enforced role checks." /><UserManagement client={client} churchId={context.churchId} currentUserId={context.userId} role={activeRole} onRefresh={refreshWorkspace} /></div>,
  };
  const today = new Intl.DateTimeFormat('en-GH', { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date());

  return (
    <div className={`app-shell ${sidebarOpen ? 'sidebar-is-open' : ''}`} data-theme={theme}>
      <div className="mobile-overlay" onClick={() => setSidebarOpen(false)} />
      <aside className="sidebar">
        <div className="brand-row"><div className="brand-icon"><Church size={21} strokeWidth={1.8} /></div><div className="brand-type"><strong>IHTCMS</strong><span>CHURCH MANAGEMENT</span></div><button className="sidebar-close icon-button" onClick={() => setSidebarOpen(false)} aria-label="Close menu"><X size={18} /></button></div>
        <div className="church-switcher"><span className="church-switcher-mark"><Church size={16} /></span><span><strong>{state.profile.name}</strong><small>{state.profile.location || 'Church workspace'}</small></span></div>
        <div className="nav-scroll">
          <nav aria-label="Main navigation">
            {workspaceItems.length > 0 && <><span className="nav-section-label">WORKSPACE</span>{workspaceItems.map((item) => <NavigationItem key={item.key} item={item} active={activeModule === item.key} onClick={() => navigate(item.key)} />)}</>}
            {communityItems.length > 0 && <><span className="nav-section-label community-label">CHURCH LIFE</span>{communityItems.map((item) => <NavigationItem key={item.key} item={item} active={activeModule === item.key} badgeCount={item.key === 'visitors' ? state.visitors.filter((visitor) => visitor.followUpStatus === 'New').length : undefined} onClick={() => navigate(item.key)} />)}</>}
          </nav>
        </div>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><span className="help-spark"><Activity size={16} /></span><strong>Live church workspace</strong><small>Securely stored in Supabase</small></div>
          <div className="sidebar-user"><Avatar name={actorName} size="sm" tone="mint" /><div><strong>{actorName}</strong><small>{ROLE_LABELS[activeRole]}</small></div><button className="icon-button" onClick={() => void signOut()} title="Sign out" aria-label="Sign out"><LogOut size={15} /></button></div>
        </div>
      </aside>

      <div className="main-column">
        <header className="topbar">
          <button className="mobile-menu-button icon-button" onClick={() => setSidebarOpen(true)} aria-label="Open menu"><Menu size={20} /></button>
          <div className="breadcrumb"><span>Workspace</span><b>/</b><strong>{titleFor[activeModule]}</strong></div>
          <div className="topbar-right">
            <span className="today-chip"><CalendarDays size={14} /> {today}</span>
            {saving && <span className="live-saving-indicator">Saving…</span>}
            <InstallAppButton />
            <PushNotificationButton client={client} churchId={context.churchId} />
            <button className="icon-button profile-shortcut" onClick={openProfileEditor} aria-label="Edit your profile" title="Edit your name and username"><UserRound size={18} /></button>
            <button className="icon-button password-shortcut" onClick={() => setShowPasswordModal(true)} aria-label="Change password" title="Change password"><KeyRound size={18} /></button>
            <ThemeToggleButton theme={theme} onToggle={toggleTheme} />
            <label className="role-preview"><span>Role</span><select value={activeRole} onChange={(event) => setActiveRole(event.target.value as Role)} aria-label="Active church role">{context.roles.map((role) => <option value={role} key={role}>{ROLE_LABELS[role]}</option>)}</select><ChevronDown size={13} /></label>
            <div className="topbar-avatar-wrap"><Avatar name={actorName} size="sm" /><span className="avatar-online" /></div>
          </div>
        </header>
        <div className="live-ribbon"><span className="live-dot" /><strong>LIVE WORKSPACE</strong><span>Records are stored in Supabase and access is enforced by your assigned church role.</span></div>
        <main className="page-content" key={activeModule}>{moduleContent[activeModule]}</main>
        <footer className="app-footer"><span>© 2026 IHTCMS</span><span>Live records · role-controlled access</span><nav className="legal-footer-links" aria-label="Legal information"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav><button onClick={() => navigate('settings')}>Settings</button></footer>
      </div>
      {toast && <div className="toast-message" role="status"><span><Check size={15} /></span>{toast}</div>}
      <Modal open={Boolean(loginBriefing)} title="Welcome back — here is what is new" description="A short, role-relevant briefing for your church workspace." onClose={() => setLoginBriefing(null)} size="md" footer={<Button onClick={() => setLoginBriefing(null)}>Continue to workspace</Button>}>
        {loginBriefing && <div className="login-briefing">
          {loginBriefing.announcements.length > 0 && <section className="login-briefing-section"><div className="login-briefing-heading"><Megaphone size={18} /><h3>New announcements</h3><span>{loginBriefing.announcements.length}</span></div>{loginBriefing.announcements.map((item) => <article className="login-briefing-card" key={item.id}><strong>{item.title}</strong><p>{item.body}</p>{item.publishedAt && <small>Published {new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(item.publishedAt))}</small>}</article>)}{canAccess(activeRole, 'announcements') && <Button variant="secondary" onClick={() => { setLoginBriefing(null); navigate('announcements'); }}>Open announcements</Button>}</section>}
          {loginBriefing.programmeItems.length > 0 && <section className="login-briefing-section"><div className="login-briefing-heading"><CalendarDays size={18} /><h3>Upcoming programme preparation</h3><span>{loginBriefing.programmeItems.length}</span></div>{loginBriefing.programmeItems.map((item) => <article className="login-briefing-card" key={item.id}><strong>{item.title}</strong><p>{new Intl.DateTimeFormat('en-GH', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(`${item.startDate}T12:00:00`))}{item.startTime ? ` · ${item.startTime}` : ''}{item.venue ? ` · ${item.venue}` : ''}</p>{item.description && <small>{item.description}</small>}</article>)}{canAccess(activeRole, 'programme') && <Button variant="secondary" onClick={() => { setLoginBriefing(null); navigate('programme'); }}>Open programme</Button>}</section>}
        </div>}
      </Modal>
      <Modal open={showProfileModal} title="Your profile name" description="Separate your username, first name and last name. This changes your IHTCMS display name only; you still sign in with your email address." onClose={() => { if (!profileSaving) setShowProfileModal(false); }} size="sm" footer={<><Button variant="secondary" disabled={profileSaving} onClick={() => setShowProfileModal(false)}>Cancel</Button><Button type="submit" form="personal-profile-form" disabled={profileSaving}>{profileSaving ? 'Saving…' : 'Save profile'}</Button></>}>
        <form id="personal-profile-form" className="user-create-form" onSubmit={savePersonalProfile}>
          <Field label="Username" required hint="3–30 letters, numbers, dots, underscores or hyphens."><input autoComplete="nickname" value={profileDraft.username} onChange={(event) => setProfileDraft((current) => ({ ...current, username: event.target.value }))} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,29}" maxLength={30} required /></Field>
          <div className="user-name-fields"><Field label="First name" required><input autoComplete="given-name" value={profileDraft.firstName} onChange={(event) => setProfileDraft((current) => ({ ...current, firstName: event.target.value }))} maxLength={80} required /></Field><Field label="Last name" required><input autoComplete="family-name" value={profileDraft.lastName} onChange={(event) => setProfileDraft((current) => ({ ...current, lastName: event.target.value }))} maxLength={80} required /></Field></div>
          {profileError && <p className="auth-error" role="alert">{profileError}</p>}
        </form>
      </Modal>
      <Modal open={showPasswordModal} title="Change your password" description="Use a unique password that you do not share. This Supabase identity may also be used by other connected apps." onClose={() => setShowPasswordModal(false)} size="sm">
        <PasswordUpdateForm onSubmit={changePassword} forced={false} />
      </Modal>
    </div>
  );
}

function SignInScreen({ email, password, busy, error, onEmail, onPassword, onSubmit, theme, onToggleTheme }: { email: string; password: string; busy: boolean; error: string; onEmail: (value: string) => void; onPassword: (value: string) => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void; theme: ColorTheme; onToggleTheme: () => void }) {
  return (
    <main className="auth-screen">
      <div className="auth-theme-toggle"><ThemeToggleButton theme={theme} onToggle={onToggleTheme} /></div>
      <section className="auth-card">
        <div className="auth-brand"><span className="auth-brand-icon"><Church size={23} /></span><div><strong>IHTCMS</strong><small>CHURCH MANAGEMENT</small></div></div>
        <span className="auth-eyebrow">SECURE CHURCH WORKSPACE</span>
        <h1>Welcome back</h1>
        <p className="auth-intro">Sign in with the account assigned to your church's IHTCMS workspace.</p>
        <form onSubmit={onSubmit} className="auth-form">
          <Field label="Email address" required><input type="email" autoComplete="username" value={email} onChange={(event) => onEmail(event.target.value)} required autoFocus /></Field>
          <Field label="Password" required><input type="password" autoComplete="current-password" value={password} onChange={(event) => onPassword(event.target.value)} required /></Field>
          {error && <p className="auth-error" role="alert">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in securely'}</Button>
        </form>
        <div className="auth-footnote"><span><span className="live-dot" /> Database-backed records</span><p>Access is invitation-only. Public sign-up is disabled. Ask your church administrator to provision an account if you do not have one.</p><nav className="legal-footer-links" aria-label="Legal information"><a href="/privacy">Privacy</a><a href="/terms">Terms</a></nav></div>
      </section>
    </main>
  );
}

function PasswordChangeScreen({ email, onSubmit, onSignOut, theme, onToggleTheme }: { email: string; onSubmit: (password: string) => Promise<void>; onSignOut: () => void; theme: ColorTheme; onToggleTheme: () => void }) {
  return (
    <main className="auth-screen password-required-screen">
      <div className="auth-theme-toggle"><ThemeToggleButton theme={theme} onToggle={onToggleTheme} /></div>
      <section className="auth-card password-required-card">
        <div className="auth-brand"><span className="auth-brand-icon"><Church size={23} /></span><div><strong>IHTCMS</strong><small>CHURCH MANAGEMENT</small></div></div>
        <span className="auth-eyebrow">REQUIRED FIRST-LOGIN STEP</span>
        <h1>Set your password</h1>
        <p className="auth-intro">Welcome{email ? `, ${email}` : ''}. Replace the temporary password before entering your church workspace.</p>
        <PasswordUpdateForm onSubmit={onSubmit} forced />
        <div className="auth-footnote password-signout"><Button variant="ghost" onClick={onSignOut}><LogOut size={15} /> Sign out</Button></div>
      </section>
    </main>
  );
}

function PasswordUpdateForm({ onSubmit, forced }: { onSubmit: (password: string) => Promise<void>; forced: boolean }) {
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    if (password.length < 10) {
      setError('Choose a password with at least 10 characters.');
      return;
    }
    if (password !== confirmation) {
      setError('The passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await onSubmit(password);
      setPassword('');
      setConfirmation('');
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : 'The password could not be updated. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="auth-form password-update-form" onSubmit={submit}>
      <Field label="New password" required hint="Use at least 10 characters. This password applies to this Supabase identity wherever it is used."><input type="password" autoComplete="new-password" minLength={10} value={password} onChange={(event) => setPassword(event.target.value)} required autoFocus={forced} /></Field>
      <Field label="Confirm new password" required><input type="password" autoComplete="new-password" minLength={10} value={confirmation} onChange={(event) => setConfirmation(event.target.value)} required /></Field>
      {error && <p className="auth-error" role="alert">{error}</p>}
      <Button type="submit" disabled={busy}><KeyRound size={16} />{busy ? 'Updating password…' : forced ? 'Set password and continue' : 'Update password'}</Button>
    </form>
  );
}

function AccessLoading({ message }: { message: string }) {
  return <main className="auth-screen"><section className="auth-card auth-loading"><div className="auth-brand"><span className="auth-brand-icon"><Church size={23} /></span><div><strong>IHTCMS</strong><small>CHURCH MANAGEMENT</small></div></div><span className="auth-spinner" /><p>{message}</p></section></main>;
}

function AccessMessage({ title, description, action }: { title: string; description: string; action: ReactNode }) {
  return <main className="auth-screen"><section className="auth-card auth-message"><div className="auth-brand"><span className="auth-brand-icon"><Church size={23} /></span><div><strong>IHTCMS</strong><small>CHURCH MANAGEMENT</small></div></div><span className="auth-eyebrow">SECURE CHURCH WORKSPACE</span><h1>{title}</h1><p className="auth-intro">{description}</p><div className="auth-action-row">{action}</div><div className="auth-footnote"><p>Church data remains private until an administrator grants your account an IHTCMS role.</p></div></section></main>;
}

function NavigationItem({ item, active, badgeCount, onClick }: { item: (typeof navItems)[number]; active: boolean; badgeCount?: number; onClick: () => void }) {
  const Icon = item.icon;
  return <button className={`nav-item ${active ? 'active' : ''}`} onClick={onClick}><span className="nav-item-icon"><Icon size={17} strokeWidth={1.8} /></span><span>{item.label}</span>{badgeCount ? <span className="nav-notice-count">{badgeCount}</span> : null}</button>;
}
