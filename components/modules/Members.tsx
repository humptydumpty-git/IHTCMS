'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { Archive, ArrowDownToLine, ChevronDown, ChevronRight, Mail, MoreHorizontal, Phone, Plus, Search, SlidersHorizontal, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatNumber, formatShortDate, initials } from '@/lib/format';
import type { ChurchState, Member, MemberStatus } from '@/lib/types';
import { Avatar, Button, EmptyState, Field, Modal, PageHeading, StatusBadge, StatCard } from '@/components/ui';

type MemberDraft = Omit<Member, 'id' | 'createdAt'>;
const freshDraft = (): MemberDraft => ({ fullName: '', gender: 'Prefer not to say', dateOfBirth: '', phone: '', email: '', address: '', memberSince: dateOnly(), status: 'Active', householdId: '', notes: '' });

export function Members({ state, canEdit, canEditNotes, onSave, onArchive, onSaveNotes }: { state: ChurchState; canEdit: boolean; canEditNotes: boolean; onSave: (member: Member) => void; onArchive: (id: string) => void; onSaveNotes: (id: string, notes: string) => void }) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [genderFilter, setGenderFilter] = useState('All');
  const [editing, setEditing] = useState<Member | null>(null);
  const [draft, setDraft] = useState<MemberDraft>(freshDraft());
  const [formOpen, setFormOpen] = useState(false);
  const [profile, setProfile] = useState<Member | null>(null);
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteDraft, setNoteDraft] = useState('');
  const [noteMember, setNoteMember] = useState<Member | null>(null);
  const [archiving, setArchiving] = useState<Member | null>(null);

  const activeCount = state.members.filter((member) => member.status === 'Active').length;
  const newCount = state.members.filter((member) => member.memberSince.slice(0, 7) === dateOnly().slice(0, 7)).length;
  const filteredMembers = useMemo(() => state.members.filter((member) => {
    const matchesQuery = `${member.fullName} ${member.phone ?? ''} ${member.email ?? ''}`.toLowerCase().includes(query.toLowerCase());
    const matchesStatus = statusFilter === 'All' || member.status === statusFilter;
    const matchesGender = genderFilter === 'All' || member.gender === genderFilter;
    return matchesQuery && matchesStatus && matchesGender;
  }).sort((a, b) => a.fullName.localeCompare(b.fullName)), [state.members, query, statusFilter, genderFilter]);

  const openCreate = () => { setEditing(null); setDraft(freshDraft()); setFormOpen(true); };
  const openEdit = (member: Member) => {
    setEditing(member);
    setDraft({ fullName: member.fullName, gender: member.gender, dateOfBirth: member.dateOfBirth ?? '', phone: member.phone ?? '', email: member.email ?? '', address: member.address ?? '', memberSince: member.memberSince, status: member.status, householdId: member.householdId ?? '', notes: member.notes ?? '', archivedAt: member.archivedAt });
    setFormOpen(true);
  };
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const member: Member = { ...draft, notes: editing?.notes, id: editing?.id ?? `member-${crypto.randomUUID()}`, createdAt: editing?.createdAt ?? new Date().toISOString() };
    if (!member.dateOfBirth) delete member.dateOfBirth;
    if (!member.householdId) delete member.householdId;
    if (!member.archivedAt) delete member.archivedAt;
    onSave(member);
    setFormOpen(false);
  };
  const set = <K extends keyof MemberDraft>(key: K, value: MemberDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));

  return (
    <div className="module-page">
      <PageHeading eyebrow="PEOPLE & PASTORAL CARE" title="Members" description="Keep your church family connected with a trusted, up-to-date member register." action={canEdit ? <Button onClick={openCreate}><Plus size={16} /> Add member</Button> : undefined} />
      <div className="stats-grid members-stats">
        <StatCard label="Total records" value={formatNumber(state.members.length)} detail="Member register" icon={UsersRound} color="green" />
        <StatCard label="Active members" value={formatNumber(activeCount)} detail="Currently part of the church" icon={UsersRound} color="blue" />
        <StatCard label="New this month" value={formatNumber(newCount)} detail="Recently welcomed" icon={Plus} color="violet" />
      </div>

      <section className="panel member-register">
        <div className="member-tools">
          <div className="member-tools-intro"><div><h2>Member register</h2><p>Search, review and care for your church community.</p></div><span className="record-count">{filteredMembers.length} records</span></div>
          <div className="toolbar">
            <label className="search-box"><Search size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by name, phone or email" /><kbd>⌘ K</kbd></label>
            <label className="select-control"><SlidersHorizontal size={15} /><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter by member status"><option>All</option><option>Active</option><option>Inactive</option><option>Transferred</option><option>Deceased</option></select><ChevronDown size={14} /></label>
            <label className="select-control gender-select"><select value={genderFilter} onChange={(event) => setGenderFilter(event.target.value)} aria-label="Filter by gender"><option>All</option><option>Female</option><option>Male</option><option>Prefer not to say</option></select><ChevronDown size={14} /></label>
            <Button variant="secondary" size="sm" onClick={() => downloadCsv('ihtcms-members.csv', [['Name', 'Gender', 'Phone', 'Email', 'Address', 'Member since', 'Status'], ...filteredMembers.map((member) => [member.fullName, member.gender, member.phone, member.email, member.address, member.memberSince, member.status])])}><ArrowDownToLine size={15} /> Export</Button>
          </div>
        </div>
        {filteredMembers.length ? (
          <div className="table-scroll"><table className="data-table members-table"><thead><tr><th>Member</th><th>Contact</th><th>Household</th><th>Member since</th><th>Status</th><th aria-label="Actions" /></tr></thead>
            <tbody>{filteredMembers.map((member, index) => {
              const household = state.households.find((item) => item.id === member.householdId);
              return <tr key={member.id}>
                <td><button className="member-name-cell" onClick={() => setProfile(member)}><Avatar name={member.fullName} tone={['green', 'amber', 'blue', 'violet'][index % 4]} /><span><strong>{member.fullName}</strong><small>{member.gender}</small></span></button></td>
                <td><div className="contact-stack">{member.phone && <span><Phone size={12} /> {member.phone}</span>}{member.email && <span><Mail size={12} /> {member.email}</span>}{!member.phone && !member.email && <span className="muted">No contact details</span>}</div></td>
                <td>{household ? <span className="household-label">{household.name.replace('The ', '')}</span> : <span className="muted">Not linked</span>}</td>
                <td>{formatDate(member.memberSince, { day: 'numeric', month: 'short', year: 'numeric' })}</td>
                <td><StatusBadge>{member.status}</StatusBadge></td>
                <td><div className="row-actions">{canEdit && <button className="icon-button" title="Edit member" onClick={() => openEdit(member)}><MoreHorizontal size={17} /></button>}{canEdit && member.status === 'Active' && <button className="icon-button danger-icon" title="Archive member" onClick={() => setArchiving(member)}><Archive size={15} /></button>}<button className="icon-button" title="View profile" onClick={() => setProfile(member)}><ChevronRight size={17} /></button></div></td>
              </tr>;
            })}</tbody></table></div>
        ) : <EmptyState title="No members match" description="Try a different search or clear the filters to see more records." icon={UsersRound} />}
        <div className="table-footer"><span>Showing {filteredMembers.length} of {state.members.length} records</span><span>Member information is visible only to roles with access.</span></div>
      </section>

      <Modal open={formOpen} title={editing ? 'Edit member profile' : 'Add a member'} description="Keep records accurate and only collect details that are useful for pastoral care." onClose={() => setFormOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" form="member-form">{editing ? 'Save changes' : 'Add member'}</Button></>}>
        <form id="member-form" onSubmit={save} className="form-grid">
          <Field label="Full name" required className="span-2"><input value={draft.fullName} onChange={(event) => set('fullName', event.target.value)} placeholder="e.g. Ama Serwaa" required autoFocus /></Field>
          <Field label="Gender"><select value={draft.gender} onChange={(event) => set('gender', event.target.value as Member['gender'])}><option>Prefer not to say</option><option>Female</option><option>Male</option></select></Field>
          <Field label="Date of birth"><input type="date" value={draft.dateOfBirth ?? ''} onChange={(event) => set('dateOfBirth', event.target.value)} /></Field>
          <Field label="Phone number"><input type="tel" value={draft.phone ?? ''} onChange={(event) => set('phone', event.target.value)} placeholder="+233 24 000 0000" /></Field>
          <Field label="Email address"><input type="email" value={draft.email ?? ''} onChange={(event) => set('email', event.target.value)} placeholder="name@example.org" /></Field>
          <Field label="Address" className="span-2"><input value={draft.address ?? ''} onChange={(event) => set('address', event.target.value)} placeholder="Neighbourhood, city" /></Field>
          <Field label="Household"><select value={draft.householdId ?? ''} onChange={(event) => set('householdId', event.target.value)}><option value="">No household linked</option>{state.households.map((household) => <option value={household.id} key={household.id}>{household.name}</option>)}</select></Field>
          <Field label="Member since" required><input type="date" value={draft.memberSince} onChange={(event) => set('memberSince', event.target.value)} required /></Field>
          <Field label="Membership status"><select value={draft.status} onChange={(event) => set('status', event.target.value as MemberStatus)}><option>Active</option><option>Inactive</option><option>Transferred</option><option>Deceased</option></select></Field>
        </form>
      </Modal>

      <Modal open={Boolean(profile)} title={profile?.fullName ?? 'Member profile'} description="Member profile and recent participation" onClose={() => setProfile(null)} size="md" footer={<>{canEdit && profile && <Button variant="secondary" onClick={() => { setProfile(null); openEdit(profile); }}>Edit profile</Button>}{canEditNotes && profile && <Button variant="soft" onClick={() => { setNoteMember(profile); setNoteDraft(profile.notes ?? ''); setProfile(null); setNoteOpen(true); }}>{profile.notes ? 'Edit pastoral note' : 'Add pastoral note'}</Button>}<Button onClick={() => setProfile(null)}>Done</Button></>}>
        {profile && <div className="profile-detail">
          <div className="profile-top"><Avatar name={profile.fullName} size="lg" /><div><h3>{profile.fullName}</h3><StatusBadge>{profile.status}</StatusBadge></div></div>
          <div className="profile-grid"><div><small>Member since</small><strong>{formatDate(profile.memberSince)}</strong></div><div><small>Gender</small><strong>{profile.gender}</strong></div><div><small>Phone</small><strong>{profile.phone || 'Not provided'}</strong></div><div><small>Email</small><strong>{profile.email || 'Not provided'}</strong></div><div><small>Address</small><strong>{profile.address || 'Not provided'}</strong></div><div><small>Household</small><strong>{state.households.find((item) => item.id === profile.householdId)?.name ?? 'Not linked'}</strong></div></div>
          {canEditNotes && <div className="profile-notes"><span>Pastoral notes · restricted</span><p>{profile.notes || 'No pastoral notes have been added.'}</p></div>}
          <div className="profile-attendance"><span>Attendance history</span><strong>{state.attendanceSessions.filter((session) => session.memberIds.includes(profile.id)).length} individual check-ins on record</strong><small>Headcount sessions do not identify individual attendees.</small></div>
        </div>}
      </Modal>

      <Modal open={noteOpen} title={noteMember?.notes ? 'Update pastoral note' : 'Add pastoral note'} description="Keep notes factual, brief and useful for care. This section is restricted to pastoral leadership." onClose={() => setNoteOpen(false)} size="md" footer={<><Button variant="secondary" onClick={() => setNoteOpen(false)}>Cancel</Button><Button onClick={() => { if (noteMember) onSaveNotes(noteMember.id, noteDraft); setNoteOpen(false); }}>Save pastoral note</Button></>}>
        <div className="form-grid"><Field label="Pastoral note" hint="Do not record sensitive medical, financial or safeguarding details here; follow approved church procedures instead." className="span-2"><textarea rows={5} value={noteDraft} onChange={(event) => setNoteDraft(event.target.value)} placeholder="A brief note to support pastoral follow-up…" /></Field></div>
      </Modal>

      <Modal open={Boolean(archiving)} title="Archive member record?" description="This will mark the record inactive without deleting its historical references." onClose={() => setArchiving(null)} size="sm" footer={<><Button variant="secondary" onClick={() => setArchiving(null)}>Cancel</Button><Button variant="danger" onClick={() => { if (archiving) onArchive(archiving.id); setArchiving(null); }}><Archive size={15} /> Archive record</Button></>}>
        {archiving && <p className="confirm-copy">You are archiving <strong>{archiving.fullName}</strong>. The member can be reactivated later by editing their status.</p>}
      </Modal>
    </div>
  );
}
