'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, CalendarDays, Check, CheckCircle2, Circle, Clock3, Plus, Search, Trash2, UserRoundPlus, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatNumber, formatShortDate } from '@/lib/format';
import { sessionAttendance } from '@/lib/seed';
import type { AttendanceMode, AttendanceSession, AvailableUsher, ChurchState } from '@/lib/types';
import { Avatar, Button, EmptyState, Field, Modal, PageHeading, Panel, StatCard, StatusBadge } from '@/components/ui';

interface SessionDraft {
  date: string;
  serviceId?: string;
  title: string;
  serviceType: string;
  startTime: string;
  venue: string;
  responsiblePerson: string;
  mode: AttendanceMode;
  totalAdults: number;
  totalChildren: number;
  visitorsCount: number;
}
const newSessionDraft = (services: ChurchState['services'] = []): SessionDraft => {
  const defaultService = services.find((service) => service.serviceType === 'Sunday Service') ?? services[0];
  return {
    date: dateOnly(), serviceId: defaultService?.id, title: defaultService?.title ?? 'Sunday Worship Service',
    serviceType: defaultService?.serviceType ?? 'Sunday Service', startTime: defaultService?.startTime ?? '09:00',
    venue: defaultService?.venue ?? 'Main Sanctuary', responsiblePerson: '', mode: 'headcount', totalAdults: 0, totalChildren: 0, visitorsCount: 0,
  };
};

function usherLabel(usher?: AvailableUsher): string {
  return usher?.firstName || (usher?.username ? `@${usher.username}` : 'Usher');
}

export function Attendance({ state, canEdit, canCreate = canEdit, canManageAssignments = false, editableSessionIds, actorName, onCreate, onToggleMember, onAssignUsher, onRemoveUsherAssignment, mode = 'demo' }: {
  state: ChurchState;
  canEdit: boolean;
  canCreate?: boolean;
  canManageAssignments?: boolean;
  editableSessionIds?: string[];
  actorName: string;
  onCreate: (session: AttendanceSession) => void;
  onToggleMember: (sessionId: string, memberId: string) => void;
  onAssignUsher?: (serviceId: string, userId: string) => void;
  onRemoveUsherAssignment?: (serviceId: string, userId: string) => void;
  mode?: 'demo' | 'production';
}) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<SessionDraft>(newSessionDraft(state.services));
  const [selectedId, setSelectedId] = useState('');
  const [serviceToAssign, setServiceToAssign] = useState(state.services?.[0]?.id ?? '');
  const [usherToAssign, setUsherToAssign] = useState(state.availableUshers?.[0]?.userId ?? '');
  const [memberQuery, setMemberQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('All');

  const sessions = useMemo(() => [...state.attendanceSessions].filter((item) => modeFilter === 'All' || item.mode === modeFilter).sort((a, b) => b.date.localeCompare(a.date)), [state.attendanceSessions, modeFilter]);
  const selected = state.attendanceSessions.find((session) => session.id === selectedId) ?? sessions[0] ?? null;
  const activeMembers = state.members.filter((member) => member.status === 'Active');
  const totalPeople = selected ? sessionAttendance(selected) : 0;
  const individualCheckIns = selected?.memberIds.length ?? 0;
  const average = state.attendanceSessions.length ? Math.round(state.attendanceSessions.reduce((sum, session) => sum + sessionAttendance(session), 0) / state.attendanceSessions.length) : 0;
  const filteredMembers = activeMembers.filter((member) => member.fullName.toLowerCase().includes(memberQuery.toLowerCase()));
  const canEditSelectedSession = canEdit && Boolean(selected) && (!editableSessionIds || editableSessionIds.includes(selected!.id));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const session: AttendanceSession = {
      ...draft,
      id: crypto.randomUUID(),
      totalAdults: draft.mode === 'headcount' ? Number(draft.totalAdults) : 0,
      totalChildren: draft.mode === 'headcount' ? Number(draft.totalChildren) : 0,
      visitorsCount: Number(draft.visitorsCount),
      memberIds: [],
      capturedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    onCreate(session);
    setSelectedId(session.id);
    setFormOpen(false);
    setDraft(newSessionDraft(state.services));
  };
  const updateDraft = <K extends keyof SessionDraft>(key: K, value: SessionDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const submitAssignment = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (serviceToAssign && usherToAssign) onAssignUsher?.(serviceToAssign, usherToAssign);
  };

  return (
    <div className="module-page">
      <PageHeading eyebrow="GATHERING & PARTICIPATION" title="Attendance" description="Capture service headcounts or member check-ins, then follow participation over time." action={canCreate ? <Button onClick={() => { setDraft(newSessionDraft(state.services)); setFormOpen(true); }}><Plus size={16} /> New service record</Button> : undefined} />
      <div className="stats-grid">
        <StatCard label="Last service" value={selected ? formatNumber(totalPeople) : '—'} detail={selected ? `${selected.title} · ${formatShortDate(selected.date)}` : 'No service captured yet'} icon={UsersRound} color="green" />
        <StatCard label="Average attendance" value={formatNumber(average)} detail={`Across ${state.attendanceSessions.length} recorded services`} icon={CalendarDays} color="blue" />
        <StatCard label="Individual check-ins" value={formatNumber(individualCheckIns)} detail="For the selected service" icon={CheckCircle2} color="violet" />
      </div>

      <div className="attendance-layout">
        <Panel title="Service records" subtitle="Choose a service to review or update attendance" action={<label className="compact-filter"><select value={modeFilter} onChange={(event) => setModeFilter(event.target.value)} aria-label="Filter services"><option value="All">All modes</option><option value="headcount">Headcount</option><option value="individual">Member check-in</option></select></label>} className="service-list-panel">
          <div className="service-list">
            {sessions.map((session) => (
              <button className={`service-list-item ${selected?.id === session.id ? 'selected' : ''}`} key={session.id} onClick={() => { setSelectedId(session.id); setMemberQuery(''); }}>
                <span className="service-date"><strong>{new Date(`${session.date}T12:00:00`).getDate()}</strong><small>{new Intl.DateTimeFormat('en-GH', { month: 'short' }).format(new Date(`${session.date}T12:00:00`))}</small></span>
                <span className="service-item-copy"><strong>{session.title}</strong><small><Clock3 size={12} /> {session.startTime} · {session.serviceType}</small><StatusBadge tone={session.mode}>{session.mode === 'headcount' ? 'Headcount' : 'Member check-in'}</StatusBadge></span>
                <span className="service-total">{formatNumber(sessionAttendance(session))}<small>people</small></span>
              </button>
            ))}
            {!sessions.length && <EmptyState title="No service records" description="Create your first service record to capture attendance." icon={CalendarDays} />}
          </div>
          <div className="service-list-footer"><span><span className="live-dot" /> {mode === 'demo' ? 'Saved on this device' : 'Saved in Supabase'}</span><button className="inline-export" onClick={() => downloadCsv('ihtcms-attendance.csv', [['Service', 'Date', 'Mode', 'Adults', 'Children', 'Visitors', 'Member check-ins', 'Total', 'Service leader / responsible person', 'Captured by'], ...state.attendanceSessions.map((session) => [session.title, session.date, session.mode, session.totalAdults, session.totalChildren, session.visitorsCount, session.memberIds.length, sessionAttendance(session), session.responsiblePerson, session.capturedBy])])}><ArrowDownToLine size={14} /> Export</button></div>
        </Panel>

        {selected ? <Panel title={selected.title} subtitle={`${formatDate(selected.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · ${selected.startTime} · ${selected.venue}`} action={<span className="capture-person"><Avatar name={selected.capturedBy} size="sm" /> <span>Captured by<br /><strong>{selected.capturedBy}</strong></span></span>} className="attendance-detail-panel">
          <div className="attendance-summary-band">
            <div><span>Total attendance</span><strong>{formatNumber(totalPeople)}</strong></div>
            <div><span>Visitors</span><strong>{formatNumber(selected.visitorsCount)}</strong></div>
            {selected.mode === 'headcount' ? <><div><span>Adults</span><strong>{formatNumber(selected.totalAdults)}</strong></div><div><span>Children</span><strong>{formatNumber(selected.totalChildren)}</strong></div></> : <div><span>Checked-in members</span><strong>{formatNumber(selected.memberIds.length)}</strong></div>}
          </div>
          {selected.mode === 'headcount' ? (
            <div className="headcount-note"><span className="headcount-note-icon"><UsersRound size={20} /></span><div><strong>Headcount record</strong><p>This service was recorded as a total headcount. Individual identities are not stored for this session.</p></div></div>
          ) : (
            <div className="checkin-section">
              <div className="checkin-heading"><div><strong>Member check-in</strong><span>Tap a name to mark them present.</span></div><label className="search-box checkin-search"><Search size={15} /><input value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Find a member" /></label></div>
              <div className="checkin-list">
                {filteredMembers.map((member) => {
                  const present = selected.memberIds.includes(member.id);
                  return <button key={member.id} className={`checkin-person ${present ? 'present' : ''}`} onClick={() => canEditSelectedSession && onToggleMember(selected.id, member.id)} disabled={!canEditSelectedSession}>
                    <Avatar name={member.fullName} size="sm" /><span><strong>{member.fullName}</strong><small>{member.phone || 'Active member'}</small></span>{present ? <CheckCircle2 size={19} /> : <Circle size={19} />}
                  </button>;
                })}
                {!filteredMembers.length && <div className="empty-inline">No active members match that search.</div>}
              </div>
              <div className="checkin-footnote"><Check size={13} /> {selected.memberIds.length} of {activeMembers.length} active members checked in · {selected.visitorsCount} visitors</div>
              {canEdit && !canEditSelectedSession && <div className="empty-inline">This service is not assigned to your usher account. Ask an administrator for access.</div>}
            </div>
          )}
        </Panel> : <Panel title="Select a service" subtitle="Service details and check-in tools will appear here"><EmptyState title="Nothing to review yet" description="Create a service record or select one from the list." icon={CalendarDays} /></Panel>}
      </div>

      {canManageAssignments && <Panel title="Service team assignments" subtitle="Give ushers access only to the services they are responsible for.">
        <form className="service-assignment-form" onSubmit={submitAssignment}>
          <Field label="Service template" required><select value={serviceToAssign} onChange={(event) => setServiceToAssign(event.target.value)} required><option value="">Choose a service</option>{state.services?.map((service) => <option key={service.id} value={service.id}>{service.title}</option>)}</select></Field>
          <Field label="Usher" required><select value={usherToAssign} onChange={(event) => setUsherToAssign(event.target.value)} required><option value="">Choose an usher</option>{state.availableUshers?.map((usher) => <option key={usher.userId} value={usher.userId}>{usherLabel(usher)}</option>)}</select></Field>
          <Button type="submit" disabled={!state.services?.length || !state.availableUshers?.length}><UserRoundPlus size={15} /> Assign usher</Button>
        </form>
        {!state.services?.length && <p className="form-hint">No active service templates are set up yet.</p>}
        {!state.availableUshers?.length && <p className="form-hint">No active accounts have the Usher role. Add the user's Auth profile and church role before assigning a service.</p>}
        <div className="service-assignment-list">
          {state.serviceUserAssignments?.filter((assignment) => assignment.isActive).map((assignment) => {
            const service = state.services?.find((item) => item.id === assignment.serviceId);
            const usher = state.availableUshers?.find((item) => item.userId === assignment.userId);
            const label = usherLabel(usher);
            return <div className="service-assignment-row" key={`${assignment.serviceId}-${assignment.userId}`}><span><strong>{service?.title ?? 'Service'}</strong><small>{label}</small></span><button className="icon-button" onClick={() => onRemoveUsherAssignment?.(assignment.serviceId, assignment.userId)} aria-label={`Remove ${label} from ${service?.title ?? 'service'}`}><Trash2 size={15} /></button></div>;
          })}
          {!state.serviceUserAssignments?.some((assignment) => assignment.isActive) && <div className="empty-inline">No ushers are assigned yet.</div>}
        </div>
      </Panel>}

      <Modal open={formOpen} title="Create a service record" description="Choose how attendance will be captured for this gathering." onClose={() => setFormOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" form="attendance-form">Save service record</Button></>}>
        <form id="attendance-form" className="form-grid" onSubmit={submit}>
          {mode === 'production' && state.services?.length ? <Field label="Service template" required className="span-2" hint="Linking this session lets assigned ushers record member check-ins."><select value={draft.serviceId ?? ''} onChange={(event) => {
            const service = state.services?.find((item) => item.id === event.target.value);
            setDraft((current) => ({ ...current, serviceId: service?.id, title: service?.title ?? current.title, serviceType: service?.serviceType ?? current.serviceType, startTime: service?.startTime ?? '', venue: service?.venue ?? '' }));
          }} required><option value="">Choose a service</option>{state.services.map((service) => <option value={service.id} key={service.id}>{service.title}</option>)}</select></Field> : null}
          <Field label="Service or event name" required className="span-2"><input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} required /></Field>
          {mode === 'production' && state.services?.length ? <Field label="Service type"><input value={draft.serviceType} readOnly /></Field> : <Field label="Service type"><select value={draft.serviceType} onChange={(event) => updateDraft('serviceType', event.target.value)}><option>Sunday Service</option><option>Midweek Service</option><option>Prayer Meeting</option><option>Special Programme</option><option>Other</option></select></Field>}
          <Field label="Date" required><input type="date" value={draft.date} onChange={(event) => updateDraft('date', event.target.value)} required /></Field>
          <Field label="Start time"><input type="time" value={draft.startTime} onChange={(event) => updateDraft('startTime', event.target.value)} /></Field>
          <Field label="Venue"><input value={draft.venue} onChange={(event) => updateDraft('venue', event.target.value)} placeholder="e.g. Main Sanctuary" /></Field>
          <Field label="Service leader / responsible person" className="span-2" hint="Optional. Used for service counts by pastor, preacher or coordinator in reports."><input value={draft.responsiblePerson} onChange={(event) => updateDraft('responsiblePerson', event.target.value)} maxLength={120} placeholder="e.g. Rev. Michael Mensah" /></Field>
          <Field label="Capture mode" className="span-2"><div className="mode-choice-row"><button type="button" className={`mode-choice ${draft.mode === 'headcount' ? 'active' : ''}`} onClick={() => updateDraft('mode', 'headcount')}><UsersRound size={18} /><span><strong>Headcount only</strong><small>Quick totals, no individual names.</small></span>{draft.mode === 'headcount' && <CheckCircle2 size={17} />}</button><button type="button" className={`mode-choice ${draft.mode === 'individual' ? 'active' : ''}`} onClick={() => updateDraft('mode', 'individual')}><CheckCircle2 size={18} /><span><strong>Member check-in</strong><small>Record individual members present.</small></span>{draft.mode === 'individual' && <CheckCircle2 size={17} />}</button></div></Field>
          {draft.mode === 'headcount' && <><Field label="Adults"><input type="number" min="0" value={draft.totalAdults} onChange={(event) => updateDraft('totalAdults', Number(event.target.value))} /></Field><Field label="Children"><input type="number" min="0" value={draft.totalChildren} onChange={(event) => updateDraft('totalChildren', Number(event.target.value))} /></Field></>}
          <Field label="Visitors"><input type="number" min="0" value={draft.visitorsCount} onChange={(event) => updateDraft('visitorsCount', Number(event.target.value))} /></Field>
        </form>
      </Modal>
    </div>
  );
}
