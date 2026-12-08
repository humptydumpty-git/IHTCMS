'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Check, ChevronDown, Mail, Phone, Plus, Search, UserRoundPlus, UsersRound } from 'lucide-react';
import { dateOnly, formatDate, formatNumber, formatShortDate } from '@/lib/format';
import type { ChurchState, Visitor, VisitorStatus } from '@/lib/types';
import { Avatar, Button, EmptyState, Field, Modal, PageHeading, Panel, StatCard, StatusBadge } from '@/components/ui';

interface VisitorDraft { fullName: string; visitDate: string; phone: string; email: string; invitedBy: string; notes: string }
const blankVisitor = (): VisitorDraft => ({ fullName: '', visitDate: dateOnly(), phone: '', email: '', invitedBy: '', notes: '' });
const statuses: VisitorStatus[] = ['New', 'Contacted', 'Connected', 'Converted'];

export function Visitors({ state, canEdit, canConvert = canEdit, onAdd, onStatusChange, onConvert }: { state: ChurchState; canEdit: boolean; canConvert?: boolean; onAdd: (visitor: Visitor) => void; onStatusChange: (id: string, status: VisitorStatus) => void; onConvert: (visitor: Visitor) => void }) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<VisitorDraft>(blankVisitor());
  const newVisitors = state.visitors.filter((visitor) => visitor.followUpStatus === 'New').length;
  const connected = state.visitors.filter((visitor) => visitor.followUpStatus === 'Connected' || visitor.followUpStatus === 'Converted').length;
  const filtered = useMemo(() => [...state.visitors].filter((visitor) => {
    const matches = `${visitor.fullName} ${visitor.phone ?? ''} ${visitor.email ?? ''} ${visitor.invitedBy ?? ''}`.toLowerCase().includes(query.toLowerCase());
    return matches && (filter === 'All' || visitor.followUpStatus === filter);
  }).sort((a, b) => b.visitDate.localeCompare(a.visitDate)), [state.visitors, query, filter]);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onAdd({ ...draft, id: crypto.randomUUID(), followUpStatus: 'New' });
    setModalOpen(false);
    setDraft(blankVisitor());
  };

  return (
    <div className="module-page">
      <PageHeading eyebrow="WELCOME & FOLLOW-UP" title="Visitors" description="A warm, thoughtful follow-up helps first-time guests feel seen without overwhelming them." action={canEdit ? <Button onClick={() => { setDraft(blankVisitor()); setModalOpen(true); }}><Plus size={16} /> Add visitor</Button> : undefined} />
      <div className="visitor-welcome-band"><span className="visitor-welcome-icon"><UsersRound size={21} /></span><div><strong>Every first visit is a story beginning.</strong><p>Collect only the details a guest is comfortable sharing, then follow up in a way that feels personal and pastoral.</p></div><div className="visitor-stat-pill"><span>{state.visitors.length}</span> guest records</div></div>
      <div className="stats-grid visitor-stats"><StatCard label="First follow-up needed" value={formatNumber(newVisitors)} detail="Guests not yet contacted" icon={UserRoundPlus} color="amber" /><StatCard label="Connected" value={formatNumber(connected)} detail="Connected or welcomed into membership" icon={Check} color="green" /><StatCard label="Visitors this month" value={formatNumber(state.visitors.filter((visitor) => visitor.visitDate.startsWith(dateOnly().slice(0, 7))).length)} detail="New faces in the community" icon={UsersRound} color="blue" /></div>
      <Panel title="Guest follow-up" subtitle="Keep it personal, timely and respectful" className="visitor-list-panel">
        <div className="toolbar visitor-toolbar"><label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search guests" /></label><label className="compact-filter"><select value={filter} onChange={(event) => setFilter(event.target.value)} aria-label="Filter visitor follow-up status"><option>All</option>{statuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={13} /></label></div>
        {filtered.length ? <div className="visitor-list">{filtered.map((visitor, index) => <article className="visitor-row" key={visitor.id}>
          <Avatar name={visitor.fullName} tone={['amber', 'green', 'blue', 'violet'][index % 4]} />
          <div className="visitor-main"><div className="visitor-name-line"><strong>{visitor.fullName}</strong><span>First visit · {formatDate(visitor.visitDate, { day: 'numeric', month: 'short', year: 'numeric' })}</span></div><div className="visitor-contact">{visitor.phone && <span><Phone size={12} /> {visitor.phone}</span>}{visitor.email && <span><Mail size={12} /> {visitor.email}</span>}{visitor.invitedBy && <span>Invited by {visitor.invitedBy}</span>}</div>{visitor.notes && <p>{visitor.notes}</p>}</div>
          <div className="visitor-actions"><StatusBadge>{visitor.followUpStatus}</StatusBadge>{canEdit && <label className="compact-filter status-select"><select value={visitor.followUpStatus} onChange={(event) => onStatusChange(visitor.id, event.target.value as VisitorStatus)} aria-label={`Update ${visitor.fullName} follow-up status`}>{statuses.map((status) => <option key={status}>{status}</option>)}</select><ChevronDown size={12} /></label>}{canConvert && visitor.followUpStatus !== 'Converted' && <Button variant="soft" size="sm" onClick={() => onConvert(visitor)}><UserRoundPlus size={14} /> Welcome as member</Button>}</div>
        </article>)}</div> : <EmptyState title="No guest records found" description="Try a different search or add a guest after your next service." icon={UsersRound} />}
        <div className="table-footer"><span>{filtered.length} guest records</span><span>Follow-up is optional; respect each guest’s communication preferences.</span></div>
      </Panel>

      <Modal open={modalOpen} title="Add a visitor" description="Welcome them with care. Only record the contact details they choose to share." onClose={() => setModalOpen(false)} size="md" footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" form="visitor-form">Save visitor</Button></>}>
        <form id="visitor-form" className="form-grid" onSubmit={submit}>
          <Field label="Full name" required className="span-2"><input value={draft.fullName} onChange={(event) => setDraft((current) => ({ ...current, fullName: event.target.value }))} placeholder="Guest's name" required autoFocus /></Field>
          <Field label="Date of first visit" required><input type="date" value={draft.visitDate} onChange={(event) => setDraft((current) => ({ ...current, visitDate: event.target.value }))} required /></Field>
          <Field label="Invited by"><input value={draft.invitedBy} onChange={(event) => setDraft((current) => ({ ...current, invitedBy: event.target.value }))} placeholder="Optional" /></Field>
          <Field label="Phone number"><input type="tel" value={draft.phone} onChange={(event) => setDraft((current) => ({ ...current, phone: event.target.value }))} placeholder="Optional" /></Field>
          <Field label="Email address"><input type="email" value={draft.email} onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))} placeholder="Optional" /></Field>
          <Field label="Follow-up note" className="span-2" hint="For example, a ministry they asked about or preferred contact method."><textarea rows={3} value={draft.notes} onChange={(event) => setDraft((current) => ({ ...current, notes: event.target.value }))} placeholder="Optional note…" /></Field>
        </form>
      </Modal>
    </div>
  );
}
