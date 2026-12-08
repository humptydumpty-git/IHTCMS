'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, BookOpen, CalendarDays, Headphones, Link2, Plus, Search, Tag, Video } from 'lucide-react';
import { dateOnly, formatDate, formatShortDate } from '@/lib/format';
import type { ChurchState, Sermon } from '@/lib/types';
import { Button, EmptyState, Field, Modal, PageHeading, Panel } from '@/components/ui';

interface SermonDraft { date: string; startTime: string; preacher: string; preacherMemberId: string; title: string; scriptures: string; summary: string; tags: string; mediaUrl: string }
const newSermonDraft = (): SermonDraft => ({ date: dateOnly(), startTime: '09:00', preacher: '', preacherMemberId: '', title: '', scriptures: '', summary: '', tags: '', mediaUrl: '' });

export function Sermons({ state, canEdit, onSave }: { state: ChurchState; canEdit: boolean; onSave: (sermon: Sermon) => void }) {
  const [query, setQuery] = useState('');
  const [preacherFilter, setPreacherFilter] = useState('All preachers');
  const [dateFilter, setDateFilter] = useState('All dates');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Sermon | null>(null);
  const [draft, setDraft] = useState<SermonDraft>(newSermonDraft());
  const preachers = [...new Set(state.sermons.map((sermon) => sermon.preacher))];
  const filtered = useMemo(() => [...state.sermons].filter((sermon) => {
    const matchesText = `${sermon.title} ${sermon.preacher} ${sermon.scriptureReferences.join(' ')} ${sermon.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase());
    const matchesPreacher = preacherFilter === 'All preachers' || sermon.preacher === preacherFilter;
    const date = new Date(`${sermon.date}T12:00:00`);
    const matchesDate = dateFilter === 'All dates' || (dateFilter === 'This month' ? sermon.date.startsWith(dateOnly().slice(0, 7)) : dateFilter === 'This year' ? sermon.date.startsWith(dateOnly().slice(0, 4)) : dateFilter === 'Last 90 days' ? date.getTime() >= Date.now() - 90 * 86_400_000 : true);
    return matchesText && matchesPreacher && matchesDate;
  }).sort((a, b) => b.date.localeCompare(a.date)), [state.sermons, query, preacherFilter, dateFilter]);

  const startCreate = () => { setEditing(null); setDraft(newSermonDraft()); setModalOpen(true); };
  const startEdit = (sermon: Sermon) => { setEditing(sermon); setDraft({ date: sermon.date, startTime: sermon.startTime, preacher: sermon.preacher, preacherMemberId: sermon.preacherMemberId ?? '', title: sermon.title, scriptures: sermon.scriptureReferences.join(', '), summary: sermon.summary, tags: sermon.tags.join(', '), mediaUrl: sermon.mediaUrl ?? '' }); setModalOpen(true); };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const sermon: Sermon = {
      id: editing?.id ?? `sermon-${crypto.randomUUID()}`,
      date: draft.date,
      startTime: draft.startTime,
      preacher: draft.preacher.trim(),
      preacherMemberId: draft.preacherMemberId || undefined,
      title: draft.title.trim(),
      scriptureReferences: draft.scriptures.split(',').map((item) => item.trim()).filter(Boolean),
      summary: draft.summary.trim(),
      tags: draft.tags.split(',').map((item) => item.trim()).filter(Boolean),
      mediaUrl: draft.mediaUrl.trim() || undefined,
    };
    onSave(sermon);
    setModalOpen(false);
  };
  const setPreacher = (memberId: string) => {
    const member = state.members.find((item) => item.id === memberId);
    setDraft((current) => ({ ...current, preacherMemberId: memberId, preacher: member?.fullName ?? '' }));
  };

  return (
    <div className="module-page">
      <PageHeading eyebrow="WORD & WORSHIP" title="Sermon archive" description="Keep messages easy to find, revisit and share — with the preacher, scripture and service details together." action={canEdit ? <Button onClick={startCreate}><Plus size={16} /> Log a sermon</Button> : undefined} />
      <div className="sermon-archive-intro"><div className="archive-icon"><BookOpen size={22} /></div><div><strong>{state.sermons.length} messages in the archive</strong><span>Search themes, speakers and scripture references from past services.</span></div><div className="archive-badges"><span><Headphones size={13} /> Audio-ready</span><span><Video size={13} /> Media links supported</span></div></div>
      <Panel title="Messages" subtitle="A thoughtful archive for the life of your church" className="sermon-archive-panel">
        <div className="toolbar sermon-toolbar"><label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search title, preacher or scripture" /></label><label className="compact-filter"><select value={preacherFilter} onChange={(event) => setPreacherFilter(event.target.value)} aria-label="Filter by preacher"><option>All preachers</option>{preachers.map((preacher) => <option key={preacher}>{preacher}</option>)}</select></label><label className="compact-filter"><select value={dateFilter} onChange={(event) => setDateFilter(event.target.value)} aria-label="Filter by date"><option>All dates</option><option>This month</option><option>Last 90 days</option><option>This year</option></select></label></div>
        <div className="sermon-grid">
          {filtered.map((sermon, index) => <article className="sermon-card" key={sermon.id}>
            <div className={`sermon-card-visual visual-${index % 4}`}><span className="visual-spark">✦</span><span className="visual-mark">✧</span><span className="visual-date">{formatShortDate(sermon.date)}</span><span className="visual-quote">“</span></div>
            <div className="sermon-card-content"><div className="sermon-card-date"><CalendarDays size={13} /> {formatDate(sermon.date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} <span>· {sermon.startTime}</span></div><h3>{sermon.title}</h3><span className="sermon-preacher">{sermon.preacher}</span>
              <p>{sermon.summary || 'A message recorded for the church archive.'}</p>
              {sermon.scriptureReferences.length > 0 && <div className="scripture-chips">{sermon.scriptureReferences.map((reference) => <span key={reference}><BookOpen size={12} /> {reference}</span>)}</div>}
              <div className="sermon-card-footer"><div className="sermon-tags">{sermon.tags.slice(0, 3).map((tag) => <span key={tag}><Tag size={11} /> {tag}</span>)}</div><div className="sermon-card-actions">{sermon.mediaUrl && <a href={sermon.mediaUrl} target="_blank" rel="noreferrer" className="media-link" aria-label="Open sermon media"><Link2 size={15} /></a>}{canEdit && <button className="small-text-button" onClick={() => startEdit(sermon)}>Edit</button>}</div></div>
            </div>
          </article>)}
        </div>
        {!filtered.length && <EmptyState title="No messages found" description="Try another search or date range, or add the next message to the archive." icon={BookOpen} />}
      </Panel>
      <div className="sermon-archive-note"><span>✦</span> Make space for reflection — the archive is here to serve your community, not add to the noise.</div>

      <Modal open={modalOpen} title={editing ? 'Edit sermon record' : 'Log a sermon'} description="Capture enough context to find this message later. A short summary is more useful than a transcript." onClose={() => setModalOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" form="sermon-form">{editing ? 'Save changes' : 'Save sermon'}</Button></>}>
        <form id="sermon-form" className="form-grid" onSubmit={submit}>
          <Field label="Sermon title or theme" required className="span-2"><input value={draft.title} onChange={(event) => setDraft((current) => ({ ...current, title: event.target.value }))} placeholder="e.g. A Faith That Makes Room" required autoFocus /></Field>
          <Field label="Date" required><input type="date" value={draft.date} onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))} required /></Field>
          <Field label="Service time"><input type="time" value={draft.startTime} onChange={(event) => setDraft((current) => ({ ...current, startTime: event.target.value }))} /></Field>
          <Field label="Preacher from members"><select value={draft.preacherMemberId} onChange={(event) => setPreacher(event.target.value)}><option value="">Guest / not in member register</option>{state.members.filter((member) => member.status === 'Active').map((member) => <option value={member.id} key={member.id}>{member.fullName}</option>)}</select></Field>
          <Field label="Preacher name" required><input value={draft.preacher} onChange={(event) => setDraft((current) => ({ ...current, preacher: event.target.value, preacherMemberId: '' }))} placeholder="Name of preacher" required /></Field>
          <Field label="Scripture references" className="span-2" hint="Separate multiple passages with commas."><input value={draft.scriptures} onChange={(event) => setDraft((current) => ({ ...current, scriptures: event.target.value }))} placeholder="e.g. Mark 2:1–12, Hebrews 11:1" /></Field>
          <Field label="Summary / outline" className="span-2"><textarea rows={5} value={draft.summary} onChange={(event) => setDraft((current) => ({ ...current, summary: event.target.value }))} placeholder="A few key thoughts from the message…" /></Field>
          <Field label="Tags" hint="Separate tags with commas."><input value={draft.tags} onChange={(event) => setDraft((current) => ({ ...current, tags: event.target.value }))} placeholder="Faith, Community" /></Field>
          <Field label="Media URL (optional)"><input type="url" value={draft.mediaUrl} onChange={(event) => setDraft((current) => ({ ...current, mediaUrl: event.target.value }))} placeholder="https://…" /></Field>
        </form>
      </Modal>
    </div>
  );
}
