'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDownToLine, Check, Database, KeyRound, RotateCcw, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { formatDate, timeAgo } from '@/lib/format';
import { canAccess, canWrite } from '@/lib/permissions';
import { ROLE_LABELS } from '@/lib/types';
import type { ChurchProfile, ChurchState, ModuleKey, Role } from '@/lib/types';
import { Button, Field, Modal, PageHeading, Panel, StatusBadge } from '@/components/ui';

const modules: Array<{ key: ModuleKey; label: string }> = [
  { key: 'dashboard', label: 'Dashboard' }, { key: 'members', label: 'Members' }, { key: 'attendance', label: 'Attendance' }, { key: 'programme', label: 'Programme' }, { key: 'finance', label: 'Finance' }, { key: 'sermons', label: 'Sermons' }, { key: 'visitors', label: 'Visitors' }, { key: 'announcements', label: 'Announcements' }, { key: 'reports', label: 'Reports' }, { key: 'settings', label: 'Settings' },
];
const roles = Object.keys(ROLE_LABELS) as Role[];

export function Settings({ state, role, onSaveProfile, onReset }: { state: ChurchState; role: Role; onSaveProfile: (profile: ChurchProfile) => void; onReset: () => void }) {
  const [profile, setProfile] = useState<ChurchProfile>(state.profile);
  const [showReset, setShowReset] = useState(false);
  const [saved, setSaved] = useState(false);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    onSaveProfile(profile);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2200);
  };
  const exportBackup = () => {
    const rows = [['IHTCMS demo backup', new Date().toISOString()], ['Data section', 'Record count'], ...Object.entries(state).filter(([, value]) => Array.isArray(value)).map(([key, value]) => [key, (value as unknown[]).length])];
    downloadCsv('ihtcms-data-inventory.csv', rows);
  };

  return (
    <div className="module-page">
      <PageHeading eyebrow="WORKSPACE & SECURITY" title="Settings" description="Manage the church profile, review role boundaries and understand how this demo stores data." />
      <div className="settings-banner"><span><ShieldCheck size={21} /></span><div><strong>Access is role-aware in this demo.</strong><p>Production use needs verified sign-in, server-enforced authorization and private database policies. This browser-only workspace is for testing workflows.</p></div><StatusBadge tone="draft">Demo mode</StatusBadge></div>
      <div className="settings-grid">
        <Panel title="Church profile" subtitle="Shown in the workspace and financial summaries">
          <form className="settings-form" onSubmit={submit}>
            <Field label="Church name" required><input value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} required /></Field>
            <Field label="Location"><input value={profile.location} onChange={(event) => setProfile((current) => ({ ...current, location: event.target.value }))} /></Field>
            <div className="settings-form-row"><Field label="Currency"><select value={profile.currency} onChange={(event) => setProfile((current) => ({ ...current, currency: event.target.value as ChurchProfile['currency'] }))}><option value="GHS">GHS · Ghana cedi</option><option value="USD">USD · US dollar</option><option value="GBP">GBP · Pound sterling</option><option value="NGN">NGN · Naira</option></select></Field><Field label="Timezone"><select value={profile.timezone} onChange={(event) => setProfile((current) => ({ ...current, timezone: event.target.value }))}><option value="Africa/Accra">Africa/Accra</option><option value="UTC">UTC</option><option value="Africa/Lagos">Africa/Lagos</option><option value="Europe/London">Europe/London</option></select></Field></div>
            <div className="settings-save-row"><span>{saved ? <><Check size={14} /> Saved to this browser</> : 'Local demo settings only'}</span><Button type="submit">Save profile</Button></div>
          </form>
        </Panel>

        <Panel title="Data & backup" subtitle="Simple safeguards for the current demo workspace">
          <div className="data-safeguard-list"><div><span className="safeguard-icon"><Database size={16} /></span><div><strong>Browser storage</strong><p>Demo records live in this browser's local storage. Clearing browser data removes them.</p></div></div><div><span className="safeguard-icon"><ArrowDownToLine size={16} /></span><div><strong>Export before sharing</strong><p>CSV exports are available in Members, Attendance, Finance and Reports.</p></div></div><div><span className="safeguard-icon"><KeyRound size={16} /></span><div><strong>No production login</strong><p>Do not enter real pastoral notes, member details or giving data in this demo.</p></div></div></div>
          <div className="settings-button-row"><Button variant="secondary" onClick={exportBackup}><ArrowDownToLine size={15} /> Export data inventory</Button><Button variant="danger" onClick={() => setShowReset(true)}><RotateCcw size={15} /> Reset demo data</Button></div>
        </Panel>

        <Panel title="Role access overview" subtitle="Suggested access boundaries from the analysis brief" className="role-matrix-panel">
          <div className="role-matrix-scroll"><table className="role-matrix"><thead><tr><th>Role</th>{modules.map((module) => <th key={module.key}>{module.label}</th>)}</tr></thead><tbody>{roles.map((item) => <tr key={item}><th>{ROLE_LABELS[item]}</th>{modules.map((module) => <td key={module.key}><span className={`role-cell ${canAccess(item, module.key) ? (canWrite(item, module.key) ? 'write' : 'read') : 'none'}`}>{canAccess(item, module.key) ? canWrite(item, module.key) ? 'Edit' : 'View' : '—'}</span></td>)}</tr>)}</tbody></table></div>
          <div className="role-matrix-legend"><span><i className="write-dot" /> Edit / manage</span><span><i className="read-dot" /> Read-only</span><span><i className="none-dot" /> No access</span></div>
          <p className="matrix-note">Ministry leaders should only see their assigned ministry's activities once group-level access is implemented. Usher service assignment is not enforced in this demo.</p>
        </Panel>

        <Panel title="Recent audit activity" subtitle="Critical demo actions are recorded locally" action={<span className="upcoming-count">{state.auditLogs.length} entries</span>}>
          <div className="audit-list">{[...state.auditLogs].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt)).slice(0, 7).map((entry) => <div className="audit-row" key={entry.id}><span className="audit-mark"><Sparkles size={13} /></span><div><strong>{entry.summary}</strong><small>{entry.actorName} · {entry.action} {entry.entity.toLowerCase()}</small></div><span className="audit-time" title={formatDate(entry.occurredAt.slice(0, 10))}>{timeAgo(entry.occurredAt)}</span></div>)}</div>
        </Panel>
      </div>
      <div className="settings-bottom-note"><UsersRound size={15} /><span>Before rollout: confirm who owns member records, define a retention policy and train users on role boundaries.</span></div>

      <Modal open={showReset} title="Reset demo workspace?" description="This restores the sample records and clears any changes saved in this browser." onClose={() => setShowReset(false)} size="sm" footer={<><Button variant="secondary" onClick={() => setShowReset(false)}>Keep my data</Button><Button variant="danger" onClick={() => { onReset(); setShowReset(false); }}>Reset demo data</Button></>}>
        <p className="confirm-copy">Your local edits will be replaced by the original fictional demo data. This does not affect any server or database.</p>
      </Modal>
    </div>
  );
}
