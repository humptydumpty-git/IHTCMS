'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, CalendarDays, Check, CheckCircle2, Circle, Clock3, Plus, Search, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatNumber, formatShortDate } from '@/lib/format';
import { sessionAttendance } from '@/lib/seed';
import type { AttendanceMode, AttendanceSession, ChurchState } from '@/lib/types';
import { Avatar, Button, EmptyState, Field, Modal, PageHeading, Panel, StatCard, StatusBadge } from '@/components/ui';

interface SessionDraft {
  date: string;
  title: string;
  serviceType: string;
  startTime: string;
  venue: string;
  mode: AttendanceMode;
  totalAdults: number;
  totalChildren: number;
  visitorsCount: number;
}
const newSessionDraft = (): SessionDraft => ({ date: dateOnly(), title: 'Sunday Worship Service', serviceType: 'Sunday Service', startTime: '09:00', venue: 'Main Sanctuary', mode: 'headcount', totalAdults: 0, totalChildren: 0, visitorsCount: 0 });

export function Attendance({ state, canEdit, actorName, onCreate, onToggleMember }: { state: ChurchState; canEdit: boolean; actorName: string; onCreate: (session: AttendanceSession) => void; onToggleMember: (sessionId: string, memberId: string) => void }) {
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<SessionDraft>(newSessionDraft());
  const [selectedId, setSelectedId] = useState('');
  const [memberQuery, setMemberQuery] = useState('');
  const [modeFilter, setModeFilter] = useState('All');

  const sessions = useMemo(() => [...state.attendanceSessions].filter((item) => modeFilter === 'All' || item.mode === modeFilter).sort((a, b) => b.date.localeCompare(a.date)), [state.attendanceSessions, modeFilter]);
  const selected = state.attendanceSessions.find((session) => session.id === selectedId) ?? sessions[0] ?? null;
  const activeMembers = state.members.filter((member) => member.status === 'Active');
  const totalPeople = selected ? sessionAttendance(selected) : 0;
  const individualCheckIns = selected?.memberIds.length ?? 0;
  const average = state.attendanceSessions.length ? Math.round(state.attendanceSessions.reduce((sum, session) => sum + sessionAttendance(session), 0) / state.attendanceSessions.length) : 0;
  const filteredMembers = activeMembers.filter((member) => member.fullName.toLowerCase().includes(memberQuery.toLowerCase()));

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const session: AttendanceSession = {
      ...draft,
      id: `service-${crypto.randomUUID()}`,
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
    setDraft(newSessionDraft());
  };
  const updateDraft = <K extends keyof SessionDraft>(key: K, value: SessionDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="module-page">
      <PageHeading eyebrow="GATHERING & PARTICIPATION" title="Attendance" description="Capture service headcounts or member check-ins, then follow participation over time." action={canEdit ? <Button onClick={() => { setDraft(newSessionDraft()); setFormOpen(true); }}><Plus size={16} /> New service record</Button> : undefined} />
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
          <div className="service-list-footer"><span><span className="live-dot" /> Saved on this device</span><button className="inline-export" onClick={() => downloadCsv('ihtcms-attendance.csv', [['Service', 'Date', 'Mode', 'Adults', 'Children', 'Visitors', 'Member check-ins', 'Total', 'Captured by'], ...state.attendanceSessions.map((session) => [session.title, session.date, session.mode, session.totalAdults, session.totalChildren, session.visitorsCount, session.memberIds.length, sessionAttendance(session), session.capturedBy])])}><ArrowDownToLine size={14} /> Export</button></div>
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
                  return <button key={member.id} className={`checkin-person ${present ? 'present' : ''}`} onClick={() => canEdit && onToggleMember(selected.id, member.id)} disabled={!canEdit}>
                    <Avatar name={member.fullName} size="sm" /><span><strong>{member.fullName}</strong><small>{member.phone || 'Active member'}</small></span>{present ? <CheckCircle2 size={19} /> : <Circle size={19} />}
                  </button>;
                })}
                {!filteredMembers.length && <div className="empty-inline">No active members match that search.</div>}
              </div>
              <div className="checkin-footnote"><Check size={13} /> {selected.memberIds.length} of {activeMembers.length} active members checked in · {selected.visitorsCount} visitors</div>
            </div>
          )}
        </Panel> : <Panel title="Select a service" subtitle="Service details and check-in tools will appear here"><EmptyState title="Nothing to review yet" description="Create a service record or select one from the list." icon={CalendarDays} /></Panel>}
      </div>

      <Modal open={formOpen} title="Create a service record" description="Choose how attendance will be captured for this gathering." onClose={() => setFormOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" form="attendance-form">Save service record</Button></>}>
        <form id="attendance-form" className="form-grid" onSubmit={submit}>
          <Field label="Service or event name" required className="span-2"><input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} required /></Field>
          <Field label="Service type"><select value={draft.serviceType} onChange={(event) => updateDraft('serviceType', event.target.value)}><option>Sunday Service</option><option>Midweek Service</option><option>Prayer Meeting</option><option>Special Programme</option><option>Other</option></select></Field>
          <Field label="Date" required><input type="date" value={draft.date} onChange={(event) => updateDraft('date', event.target.value)} required /></Field>
          <Field label="Start time"><input type="time" value={draft.startTime} onChange={(event) => updateDraft('startTime', event.target.value)} /></Field>
          <Field label="Venue"><input value={draft.venue} onChange={(event) => updateDraft('venue', event.target.value)} placeholder="e.g. Main Sanctuary" /></Field>
          <Field label="Capture mode" className="span-2"><div className="mode-choice-row"><button type="button" className={`mode-choice ${draft.mode === 'headcount' ? 'active' : ''}`} onClick={() => updateDraft('mode', 'headcount')}><UsersRound size={18} /><span><strong>Headcount only</strong><small>Quick totals, no individual names.</small></span>{draft.mode === 'headcount' && <CheckCircle2 size={17} />}</button><button type="button" className={`mode-choice ${draft.mode === 'individual' ? 'active' : ''}`} onClick={() => updateDraft('mode', 'individual')}><CheckCircle2 size={18} /><span><strong>Member check-in</strong><small>Record individual members present.</small></span>{draft.mode === 'individual' && <CheckCircle2 size={17} />}</button></div></Field>
          {draft.mode === 'headcount' && <><Field label="Adults"><input type="number" min="0" value={draft.totalAdults} onChange={(event) => updateDraft('totalAdults', Number(event.target.value))} /></Field><Field label="Children"><input type="number" min="0" value={draft.totalChildren} onChange={(event) => updateDraft('totalChildren', Number(event.target.value))} /></Field></>}
          <Field label="Visitors"><input type="number" min="0" value={draft.visitorsCount} onChange={(event) => updateDraft('visitorsCount', Number(event.target.value))} /></Field>
        </form>
      </Modal>
    </div>
  );
}
