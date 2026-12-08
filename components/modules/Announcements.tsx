'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Archive, BellRing, CalendarDays, Check, Megaphone, Plus, Send, UsersRound } from 'lucide-react';
import { dateOnly, formatDate, formatShortDate } from '@/lib/format';
import { ROLE_LABELS, type Announcement, type AnnouncementStatus, type ChurchState, type Role } from '@/lib/types';
import { RoleRecipientPicker } from '@/components/RoleRecipientPicker';
import { Button, EmptyState, Field, Modal, PageHeading, Panel, StatusBadge } from '@/components/ui';

const allRoles = Object.keys(ROLE_LABELS) as Role[];
interface AnnouncementDraft { title: string; body: string; audience: string; notificationRoles: Role[]; status: AnnouncementStatus; expiresAt: string }
const blankAnnouncement = (): AnnouncementDraft => ({ title: '', body: '', audience: 'Everyone', notificationRoles: allRoles, status: 'Draft', expiresAt: '' });

export function Announcements({ state, canEdit, actorName, onSave, onStatusChange }: { state: ChurchState; canEdit: boolean; actorName: string; onSave: (announcement: Announcement) => void; onStatusChange: (id: string, status: AnnouncementStatus) => void }) {
  const [filter, setFilter] = useState<'All' | AnnouncementStatus>('All');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [draft, setDraft] = useState<AnnouncementDraft>(blankAnnouncement());
  const [roleError, setRoleError] = useState('');
  const visible = useMemo(() => [...state.announcements].filter((item) => filter === 'All' || item.status === filter).sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')), [state.announcements, filter]);
  const startCreate = () => { setEditing(null); setRoleError(''); setDraft(blankAnnouncement()); setModalOpen(true); };
  const startEdit = (item: Announcement) => {
    setEditing(item);
    setRoleError('');
    setDraft({ title: item.title, body: item.body, audience: item.audience, notificationRoles: item.notificationRoles?.length ? item.notificationRoles : allRoles, status: item.status, expiresAt: item.expiresAt ?? '' });
    setModalOpen(true);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (draft.notificationRoles.length === 0) { setRoleError('Select at least one role to receive this announcement.'); return; }
    const status = draft.status;
    const announcement: Announcement = {
      id: editing?.id ?? crypto.randomUUID(),
      title: draft.title.trim(), body: draft.body.trim(), audience: draft.audience,
      notificationRoles: draft.notificationRoles,
      status, publishedAt: status === 'Published' ? (editing?.publishedAt ?? new Date().toISOString()) : undefined,
      expiresAt: draft.expiresAt || undefined, createdBy: editing?.createdBy ?? actorName,
    };
    onSave(announcement);
    setModalOpen(false);
  };

  return (
    <div className="module-page">
      <PageHeading eyebrow="STAY CONNECTED" title="Announcements" description="Share timely church updates. Publishing sends a push notification to opted-in people in the selected roles." action={canEdit ? <Button onClick={startCreate}><Plus size={16} /> Write an announcement</Button> : undefined} />
      <div className="announcement-banner"><div className="announcement-banner-icon"><Megaphone size={21} /></div><div><strong>Clear communication, with a pastoral touch.</strong><p>Keep notices timely and relevant. Avoid putting sensitive personal or pastoral information in a lock-screen notification.</p></div><div className="announcement-counts"><span><strong>{state.announcements.filter((item) => item.status === 'Published').length}</strong> published</span><span><strong>{state.announcements.filter((item) => item.status === 'Draft').length}</strong> drafts</span></div></div>
      <Panel title="Noticeboard" subtitle="A shared place for what the community needs to know" className="announcements-panel">
        <div className="announcement-filters">{(['All', 'Published', 'Draft', 'Archived'] as const).map((status) => <button key={status} className={filter === status ? 'active' : ''} onClick={() => setFilter(status)}>{status}</button>)}</div>
        {visible.length ? <div className="announcement-grid">{visible.map((item, index) => <article className={`announcement-card announcement-card-${index % 3}`} key={item.id}>
          <div className="announcement-card-top"><span className="announcement-card-icon"><BellRing size={17} /></span><StatusBadge>{item.status}</StatusBadge></div>
          <h3>{item.title}</h3><p>{item.body}</p>
          <div className="announcement-meta"><span><UsersRound size={13} /> {item.audience}</span>{item.publishedAt && <span><CalendarDays size={13} /> {formatShortDate(item.publishedAt.slice(0, 10))}</span>}</div>
          {item.expiresAt && <div className="announcement-expires">Visible until {formatDate(item.expiresAt)}</div>}
          <div className="announcement-card-footer"><span>By {item.createdBy}</span><div>{canEdit && <button className="small-text-button" onClick={() => startEdit(item)}>Edit</button>}{canEdit && item.status === 'Draft' && <Button size="sm" variant="soft" onClick={() => onStatusChange(item.id, 'Published')}><Send size={13} /> Publish</Button>}{canEdit && item.status === 'Published' && <button className="small-text-button" onClick={() => onStatusChange(item.id, 'Archived')}><Archive size={13} /> Archive</button>}{canEdit && item.status === 'Archived' && <button className="small-text-button" onClick={() => onStatusChange(item.id, 'Draft')}><Check size={13} /> Restore draft</button>}</div></div>
        </article>)}</div> : <EmptyState title="No announcements yet" description="Create a short notice for a service, programme or ministry when there is something helpful to share." icon={Megaphone} />}
      </Panel>

      <Modal open={modalOpen} title={editing ? 'Edit announcement' : 'Write an announcement'} description="Keep the message clear, kind and relevant to the people receiving it." onClose={() => setModalOpen(false)} size="md" footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" form="announcement-form">{draft.status === 'Published' ? 'Save & publish' : 'Save draft'}</Button></>}>
        <form id="announcement-form" className="form-grid" onSubmit={submit}>
          <Field label="Title" required className="span-2"><input value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="A short, clear headline" required autoFocus /></Field>
          <Field label="Announcement" required className="span-2"><textarea rows={5} value={draft.body} onChange={(event) => setDraft((current) => ({ ...current, body: event.target.value }))} placeholder="Share the key details…" required /></Field>
          <Field label="Audience"><select value={draft.audience} onChange={(event) => setDraft((current) => ({ ...current, audience: event.target.value }))}><option>Everyone</option><option>Members</option><option>Leaders</option><option>Youth Ministry</option><option>Prayer Ministry</option><option>Care Ministry</option></select></Field>
          <Field label="Visible until"><input type="date" value={draft.expiresAt} onChange={(event) => setDraft((current) => ({ ...current, expiresAt: event.target.value }))} min={dateOnly()} /></Field>
          <Field label="Notify these roles" className="span-2"><RoleRecipientPicker idPrefix="announcement-role" value={draft.notificationRoles} onChange={(notificationRoles) => { setDraft((current) => ({ ...current, notificationRoles })); setRoleError(''); }} /></Field>
          {roleError && <p className="auth-error span-2" role="alert">{roleError}</p>}
          <Field label="Publish status" className="span-2"><select value={draft.status} onChange={(event) => setDraft((current) => ({ ...current, status: event.target.value as AnnouncementStatus }))}><option>Draft</option><option>Published</option></select></Field>
          <p className="form-hint span-2">A publish sends a push notification only to users with a matching active role who have opted in. No email or SMS is sent.</p>
        </form>
      </Modal>
    </div>
  );
}
