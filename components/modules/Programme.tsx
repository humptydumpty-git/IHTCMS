'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, CalendarPlus, Check, ChevronDown, Clock3, List, MapPin, Plus, X } from 'lucide-react';
import { dateOnly, formatDate, formatShortDate } from '@/lib/format';
import { ROLE_LABELS, type ChurchState, type ProgrammeItem, type ProgrammeStatus, type Role } from '@/lib/types';
import { RoleRecipientPicker } from '@/components/RoleRecipientPicker';
import { Button, EmptyState, Field, Modal, PageHeading, Panel, StatusBadge } from '@/components/ui';

interface ProgrammeDraft {
  title: string;
  startDate: string;
  endDate: string;
  startTime: string;
  venue: string;
  description: string;
  ministry: string;
  ministryId?: string;
  responsiblePerson: string;
  notificationRoles: Role[];
  status: ProgrammeStatus;
}
const allRoles = Object.keys(ROLE_LABELS) as Role[];
const blankProgramme = (ministry?: { id: string; name: string }): ProgrammeDraft => ({ title: '', startDate: dateOnly(), endDate: '', startTime: '09:00', venue: '', description: '', ministry: ministry?.name ?? '', ministryId: ministry?.id, responsiblePerson: '', notificationRoles: allRoles, status: 'Planned' });

export function Programme({ state, canEdit, onSave, onStatusChange, mode = 'demo', defaultMinistryId, allowChurchWide = true }: { state: ChurchState; canEdit: boolean; onSave: (item: ProgrammeItem) => void; onStatusChange: (id: string, status: ProgrammeStatus) => void; mode?: 'demo' | 'production'; defaultMinistryId?: string; allowChurchWide?: boolean }) {
  const [view, setView] = useState<'calendar' | 'list'>('calendar');
  const [monthDate, setMonthDate] = useState(() => { const now = new Date(); return new Date(now.getFullYear(), now.getMonth(), 1); });
  const [selectedDate, setSelectedDate] = useState(dateOnly());
  const [statusFilter, setStatusFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProgrammeItem | null>(null);
  const [draft, setDraft] = useState<ProgrammeDraft>(() => blankProgramme(state.ministries?.find((ministry) => ministry.id === defaultMinistryId)));
  const [roleError, setRoleError] = useState('');

  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const monthStart = new Date(year, month, 1);
  const firstOffset = (monthStart.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const paddedDays = [...Array(firstOffset).fill(null), ...Array.from({ length: daysInMonth }, (_, index) => index + 1)];
  while (paddedDays.length % 7) paddedDays.push(null);
  const visibleItems = useMemo(() => [...state.programmeItems].filter((item) => statusFilter === 'All' || item.status === statusFilter).sort((a, b) => a.startDate.localeCompare(b.startDate)), [state.programmeItems, statusFilter]);
  const itemsForMonth = visibleItems.filter((item) => {
    const itemDate = new Date(`${item.startDate}T12:00:00`);
    return itemDate.getFullYear() === year && itemDate.getMonth() === month;
  });
  const selectedItems = visibleItems.filter((item) => item.startDate === selectedDate);
  const nextItems = visibleItems.filter((item) => item.startDate >= dateOnly()).slice(0, 8);
  const monthLabel = new Intl.DateTimeFormat('en-GH', { month: 'long', year: 'numeric' }).format(monthStart);

  const defaultMinistry = state.ministries?.find((ministry) => ministry.id === defaultMinistryId && ministry.isActive);
  const startCreate = (date = dateOnly()) => { setEditing(null); setRoleError(''); setDraft({ ...blankProgramme(defaultMinistry), startDate: date }); setModalOpen(true); };
  const startEdit = (item: ProgrammeItem) => { setEditing(item); setRoleError(''); setDraft({ ...item, notificationRoles: item.notificationRoles?.length ? item.notificationRoles : allRoles, endDate: item.endDate ?? '', startTime: item.startTime ?? '', venue: item.venue ?? '', ministry: item.ministry ?? '', responsiblePerson: item.responsiblePerson ?? '' }); setModalOpen(true); };
  const updateDraft = <K extends keyof ProgrammeDraft>(key: K, value: ProgrammeDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft.notificationRoles.length === 0) {
      setRoleError('Select at least one role to receive programme reminders.');
      return;
    }
    setRoleError('');
    const item: ProgrammeItem = { ...draft, id: editing?.id ?? crypto.randomUUID() };
    if (!item.endDate) delete item.endDate;
    if (!item.startTime) delete item.startTime;
    if (!item.venue) delete item.venue;
    if (!item.ministry) delete item.ministry;
    if (!item.ministryId) delete item.ministryId;
    if (!item.responsiblePerson) delete item.responsiblePerson;
    onSave(item);
    setModalOpen(false);
  };
  const shiftMonth = (delta: number) => { setMonthDate(new Date(year, month + delta, 1)); setSelectedDate(dateOnly(new Date(year, month + delta, 1))); };
  const setYear = (nextYear: number) => { setMonthDate(new Date(nextYear, month, 1)); setSelectedDate(dateOnly(new Date(nextYear, month, 1))); };

  return (
    <div className="module-page">
      <PageHeading eyebrow="GATHER & PLAN" title="Annual programme" description="Plan services and special moments. Choose who receives the programme reminders, sent 24 hours and 1 hour before each event." action={canEdit ? <Button onClick={() => startCreate()}><Plus size={16} /> Add programme item</Button> : undefined} />
      <div className="programme-layout">
        <Panel title="Programme calendar" subtitle="Plan with clarity. Keep the whole church in the loop." className="calendar-panel">
          <div className="calendar-toolbar">
            <div className="calendar-month-tools"><button className="icon-button" onClick={() => shiftMonth(-1)} aria-label="Previous month"><ArrowLeft size={17} /></button><strong>{monthLabel}</strong><button className="icon-button" onClick={() => shiftMonth(1)} aria-label="Next month"><ArrowRight size={17} /></button></div>
            <div className="calendar-view-tools"><label className="compact-filter"><select value={year} onChange={(event) => setYear(Number(event.target.value))} aria-label="Select programme year">{[year - 1, year, year + 1, year + 2].map((item) => <option key={item} value={item}>{item}</option>)}</select><ChevronDown size={13} /></label><label className="compact-filter"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter programme status"><option>All</option><option>Planned</option><option>Completed</option><option>Cancelled</option></select><ChevronDown size={13} /></label><div className="view-toggle"><button className={view === 'calendar' ? 'active' : ''} onClick={() => setView('calendar')} aria-label="Calendar view"><CalendarDays size={15} /></button><button className={view === 'list' ? 'active' : ''} onClick={() => setView('list')} aria-label="List view"><List size={15} /></button></div></div>
          </div>

          {view === 'calendar' ? <>
            <div className="calendar-weekdays">{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => <span key={day}>{day}</span>)}</div>
            <div className="calendar-grid">
              {paddedDays.map((day, index) => {
                if (!day) return <div className="calendar-day empty" key={`empty-${index}`} />;
                const date = dateOnly(new Date(year, month, day));
                const items = itemsForMonth.filter((item) => item.startDate === date);
                return <button key={date} onClick={() => setSelectedDate(date)} className={`calendar-day ${selectedDate === date ? 'selected' : ''} ${date === dateOnly() ? 'today' : ''}`}>
                  <span className="calendar-day-number">{day}</span>
                  <span className="calendar-event-dots">{items.slice(0, 3).map((item, itemIndex) => <i key={item.id} className={`event-dot dot-${item.status.toLowerCase()}`} title={item.title} style={{ opacity: 1 - itemIndex * 0.08 }} />)}{items.length > 3 && <small>+{items.length - 3}</small>}</span>
                  <span className="calendar-event-name">{items[0]?.title ?? ''}</span>
                </button>;
              })}
            </div>
            <div className="calendar-selection">
              <div className="calendar-selection-head"><div><span>SELECTED DAY</span><strong>{formatDate(selectedDate, { weekday: 'long', day: 'numeric', month: 'long' })}</strong></div>{canEdit && <Button variant="secondary" size="sm" onClick={() => startCreate(selectedDate)}><CalendarPlus size={14} /> Add item</Button>}</div>
              {selectedItems.length ? <div className="selected-day-items">{selectedItems.map((item) => <div className="selected-day-item" key={item.id}><div className="selected-day-time">{item.startTime || '—'}</div><div className="selected-day-copy"><strong>{item.title}</strong><small><MapPin size={12} /> {item.venue || 'Venue to be confirmed'}{item.ministry && ` · ${item.ministry}`}</small></div><StatusBadge>{item.status}</StatusBadge>{canEdit && <button className="small-text-button" onClick={() => startEdit(item)}>Edit</button>}</div>)}</div> : <div className="selected-day-empty">Nothing scheduled on this day. Make a little room for something meaningful.</div>}
            </div>
          </> : <div className="programme-list-view">
            {visibleItems.length ? visibleItems.map((item) => <ProgrammeCard key={item.id} item={item} canEdit={canEdit} onEdit={() => startEdit(item)} onStatusChange={onStatusChange} />) : <EmptyState title="Your programme is clear" description="Add a service, event or ministry activity to get started." icon={CalendarDays} />}
          </div>}
        </Panel>

        <Panel title="Coming up" subtitle="The next few moments in the life of your church" action={<span className="upcoming-count">{nextItems.length} planned</span>} className="programme-upcoming-panel">
          <div className="programme-upcoming-list">
            {nextItems.length ? nextItems.map((item) => <ProgrammeCard key={item.id} item={item} compact canEdit={canEdit} onEdit={() => startEdit(item)} onStatusChange={onStatusChange} />) : <EmptyState title="No upcoming items" description="Plan your next gathering when you are ready." icon={CalendarDays} />}
          </div>
        </Panel>
      </div>

      <Modal open={modalOpen} title={editing ? 'Edit programme item' : 'Add programme item'} description="A clear programme helps people make time for what matters." onClose={() => setModalOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" form="programme-form">{editing ? 'Save changes' : 'Add to programme'}</Button></>}>
        <form id="programme-form" className="form-grid" onSubmit={submit}>
          <Field label="Programme title" required className="span-2"><input value={draft.title} onChange={(event) => updateDraft('title', event.target.value)} placeholder="e.g. Community thanksgiving service" required autoFocus /></Field>
          <Field label="Start date" required><input type="date" value={draft.startDate} onChange={(event) => updateDraft('startDate', event.target.value)} required /></Field>
          <Field label="End date"><input type="date" value={draft.endDate ?? ''} onChange={(event) => updateDraft('endDate', event.target.value)} /></Field>
          <Field label="Start time"><input type="time" value={draft.startTime ?? ''} onChange={(event) => updateDraft('startTime', event.target.value)} /></Field>
          <Field label="Venue"><input value={draft.venue ?? ''} onChange={(event) => updateDraft('venue', event.target.value)} placeholder="Venue or online" /></Field>
          {mode === 'production' && state.ministries?.length ? <Field label="Responsible ministry"><select value={draft.ministryId ?? ''} onChange={(event) => { const ministry = state.ministries?.find((item) => item.id === event.target.value); updateDraft('ministryId', ministry?.id); updateDraft('ministry', ministry?.name ?? ''); }} disabled={!allowChurchWide && state.ministries.filter((ministry) => ministry.isActive).length === 1}>{allowChurchWide && <option value="">Church-wide</option>}{state.ministries.filter((ministry) => ministry.isActive).map((ministry) => <option value={ministry.id} key={ministry.id}>{ministry.name}</option>)}</select></Field> : <Field label="Responsible ministry"><input value={draft.ministry ?? ''} onChange={(event) => { updateDraft('ministry', event.target.value); updateDraft('ministryId', undefined); }} placeholder="e.g. Youth Ministry" /></Field>}
          <Field label="Responsible person"><input value={draft.responsiblePerson ?? ''} onChange={(event) => updateDraft('responsiblePerson', event.target.value)} placeholder="Name" /></Field>
          <Field label="Status"><select value={draft.status} onChange={(event) => updateDraft('status', event.target.value as ProgrammeStatus)}><option>Planned</option><option>Completed</option><option>Cancelled</option></select></Field>
          <Field label="Description" className="span-2"><textarea rows={4} value={draft.description} onChange={(event) => updateDraft('description', event.target.value)} placeholder="A short note to help everyone prepare…" /></Field>
          <Field label="Notify these roles" className="span-2"><RoleRecipientPicker idPrefix="programme-role" value={draft.notificationRoles} onChange={(notificationRoles) => { updateDraft('notificationRoles', notificationRoles); setRoleError(''); }} /></Field>
          {roleError && <p className="auth-error span-2" role="alert">{roleError}</p>}
          <p className="form-hint span-2">Choose at least one role. People with a matching active role and an opted-in device receive the 24-hour and 1-hour push reminders.</p>
        </form>
      </Modal>
    </div>
  );
}

function ProgrammeCard({ item, compact = false, canEdit, onEdit, onStatusChange }: { item: ProgrammeItem; compact?: boolean; canEdit: boolean; onEdit: () => void; onStatusChange: (id: string, status: ProgrammeStatus) => void }) {
  return <div className={`programme-item-card ${compact ? 'compact' : ''}`}>
    <div className="programme-date-tile"><strong>{new Date(`${item.startDate}T12:00:00`).getDate()}</strong><small>{new Intl.DateTimeFormat('en-GH', { month: 'short' }).format(new Date(`${item.startDate}T12:00:00`))}</small></div>
    <div className="programme-card-body"><div className="programme-card-title-row"><strong>{item.title}</strong><StatusBadge>{item.status}</StatusBadge></div><span><Clock3 size={12} /> {item.startTime || 'Time to be confirmed'}{item.venue ? ` · ${item.venue}` : ''}</span>{!compact && <p>{item.description || 'No description added.'}</p>}<small>{item.ministry || 'Church-wide'}{item.responsiblePerson ? ` · ${item.responsiblePerson}` : ''}</small></div>
    {canEdit && <div className="programme-card-actions"><button className="small-text-button" onClick={onEdit}>Edit</button>{item.status === 'Planned' && <><button className="icon-button" title="Mark complete" onClick={() => onStatusChange(item.id, 'Completed')}><Check size={15} /></button><button className="icon-button danger-icon" title="Cancel programme item" onClick={() => onStatusChange(item.id, 'Cancelled')}><X size={15} /></button></>}</div>}
  </div>;
}
