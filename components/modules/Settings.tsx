'use client';

import { useState, type FormEvent } from 'react';
import { ArrowDownToLine, Check, Database, Download, KeyRound, RotateCcw, Search, ShieldCheck, Sparkles, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { formatDate, timeAgo } from '@/lib/format';
import { canAccess, canWrite } from '@/lib/permissions';
import { ROLE_LABELS } from '@/lib/types';
import type { ChurchProfile, ChurchState, ModuleKey, Role } from '@/lib/types';
import type { IhtcmsSupabaseClient } from '@/lib/supabase';
import { Button, Field, Modal, PageHeading, Panel, StatusBadge } from '@/components/ui';
import { UserManagement } from '@/components/modules/UserManagement';

const modules: Array<{ key: ModuleKey; label: string }> = [
  { key: 'dashboard', label: 'Dashboard' }, { key: 'members', label: 'Members' }, { key: 'attendance', label: 'Attendance' }, { key: 'programme', label: 'Programme' }, { key: 'finance', label: 'Finance' }, { key: 'sermons', label: 'Sermons' }, { key: 'visitors', label: 'Visitors' }, { key: 'announcements', label: 'Announcements' }, { key: 'reports', label: 'Reports' }, { key: 'settings', label: 'Settings' },
];
const roles = Object.keys(ROLE_LABELS) as Role[];

export function Settings({ state, role, onSaveProfile, onReset, mode = 'demo', client, churchId, currentUserId, onRefresh }: { state: ChurchState; role: Role; onSaveProfile: (profile: ChurchProfile) => void | Promise<void>; onReset: () => void; mode?: 'demo' | 'production'; client?: IhtcmsSupabaseClient; churchId?: string; currentUserId?: string; onRefresh?: () => void | Promise<void> }) {
  const [profile, setProfile] = useState<ChurchProfile>(state.profile);
  const [showReset, setShowReset] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSaved(false);
    setSaveError('');
    try {
      await onSaveProfile(profile);
      setSaved(true);
      window.setTimeout(() => setSaved(false), 2200);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'The church profile could not be saved.');
    }
  };
  const exportBackup = () => {
    const rows = [[`IHTCMS ${mode === 'demo' ? 'demo' : 'production'} inventory`, new Date().toISOString()], ['Data section', 'Record count'], ...Object.entries(state).filter(([, value]) => Array.isArray(value)).map(([key, value]) => [key, (value as unknown[]).length])];
    downloadCsv('ihtcms-data-inventory.csv', rows);
  };
  const auditRows = [...state.auditLogs]
    .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt))
    .filter((entry) => `${entry.actorName} ${entry.actorRole} ${entry.action} ${entry.entity} ${entry.summary}`.toLowerCase().includes(auditSearch.trim().toLowerCase()));
  const exportAudit = () => downloadCsv('ihtcms-audit-log.csv', [
    ['Occurred at', 'Actor', 'Role', 'Action', 'Record type', 'Summary'],
    ...auditRows.map((entry) => [entry.occurredAt, entry.actorName, ROLE_LABELS[entry.actorRole], entry.action, entry.entity, entry.summary]),
  ]);

  return (
    <div className="module-page">
      <PageHeading eyebrow="WORKSPACE & SECURITY" title="Settings" description={mode === 'demo' ? 'Manage the church profile, review role boundaries and understand how this demo stores data.' : 'Manage the church profile and review the security boundaries protecting live records.'} />
      <div className="settings-banner"><span><ShieldCheck size={21} /></span><div><strong>{mode === 'demo' ? 'Access is role-aware in this demo.' : 'Supabase Auth and row-level security protect live access.'}</strong><p>{mode === 'demo' ? 'Production use needs verified sign-in, server-enforced authorization and private database policies. This browser-only workspace is for testing workflows.' : 'Records are stored in the IHTCMS schema. Database policies enforce church membership, role access, pastoral-note privacy and finance boundaries.'}</p></div><StatusBadge tone={mode === 'demo' ? 'draft' : 'connected'}>{mode === 'demo' ? 'Demo mode' : 'Production'}</StatusBadge></div>
      <div className="settings-grid">
        <Panel title="Church profile" subtitle="Shown in the workspace and financial summaries">
          <form className="settings-form" onSubmit={submit}>
            <Field label="Church name" required><input value={profile.name} onChange={(event) => setProfile((current) => ({ ...current, name: event.target.value }))} required /></Field>
            <Field label="Location"><input value={profile.location} onChange={(event) => setProfile((current) => ({ ...current, location: event.target.value }))} /></Field>
            <div className="settings-form-row"><Field label="Currency"><select value={profile.currency} onChange={(event) => setProfile((current) => ({ ...current, currency: event.target.value as ChurchProfile['currency'] }))}><option value="GHS">GHS · Ghana cedi</option><option value="USD">USD · US dollar</option><option value="GBP">GBP · Pound sterling</option><option value="NGN">NGN · Naira</option></select></Field><Field label="Timezone"><select value={profile.timezone} onChange={(event) => setProfile((current) => ({ ...current, timezone: event.target.value }))}><option value="Africa/Accra">Africa/Accra</option><option value="UTC">UTC</option><option value="Africa/Lagos">Africa/Lagos</option><option value="Europe/London">Europe/London</option></select></Field></div>
            {saveError && <p className="auth-error" role="alert">{saveError}</p>}
            <div className="settings-save-row"><span>{saved ? <><Check size={14} /> Saved to {mode === 'demo' ? 'this browser' : 'Supabase'}</> : mode === 'demo' ? 'Local demo settings only' : 'Changes require Super Admin access'}</span><Button type="submit">Save profile</Button></div>
          </form>
        </Panel>

        <Panel title="Data & backup" subtitle={mode === 'demo' ? 'Simple safeguards for the current demo workspace' : 'Production records are stored in the church database'}>
          <div className="data-safeguard-list"><div><span className="safeguard-icon"><Database size={16} /></span><div><strong>{mode === 'demo' ? 'Browser storage' : 'Supabase database'}</strong><p>{mode === 'demo' ? "Demo records live in this browser's local storage. Clearing browser data removes them." : 'Live records are saved to the isolated IHTCMS schema and protected by row-level security.'}</p></div></div><div><span className="safeguard-icon"><ArrowDownToLine size={16} /></span><div><strong>Export before sharing</strong><p>CSV exports are available in Members, Attendance, Finance and Reports.</p></div></div><div><span className="safeguard-icon"><KeyRound size={16} /></span><div><strong>{mode === 'demo' ? 'No production login' : 'Authenticated access'}</strong><p>{mode === 'demo' ? 'Do not enter real pastoral notes, member details or giving data in this demo.' : 'Sign-in uses Supabase Auth. Never share your password; access is granted by church role.'}</p></div></div></div>
          <div className="settings-button-row"><Button variant="secondary" onClick={exportBackup}><ArrowDownToLine size={15} /> Export data inventory</Button>{mode === 'demo' && <Button variant="danger" onClick={() => setShowReset(true)}><RotateCcw size={15} /> Reset demo data</Button>}</div>
        </Panel>

        {mode === 'production' && role === 'super_admin' && client && churchId && currentUserId && <UserManagement client={client} churchId={churchId} currentUserId={currentUserId} onRefresh={onRefresh} />}

        <Panel title="Role access overview" subtitle="Suggested access boundaries from the analysis brief" className="role-matrix-panel">
          <div className="role-matrix-scroll"><table className="role-matrix"><thead><tr><th>Role</th>{modules.map((module) => <th key={module.key}>{module.label}</th>)}</tr></thead><tbody>{roles.map((item) => <tr key={item}><th>{ROLE_LABELS[item]}</th>{modules.map((module) => <td key={module.key}><span className={`role-cell ${canAccess(item, module.key) ? (canWrite(item, module.key) ? 'write' : 'read') : 'none'}`}>{canAccess(item, module.key) ? canWrite(item, module.key) ? 'Edit' : 'View' : '—'}</span></td>)}</tr>)}</tbody></table></div>
          <div className="role-matrix-legend"><span><i className="write-dot" /> Edit / manage</span><span><i className="read-dot" /> Read-only</span><span><i className="none-dot" /> No access</span></div>
          <p className="matrix-note">{mode === 'demo' ? "Ministry leaders should only see their assigned ministry's activities once group-level access is implemented. Usher service assignment is not enforced in this demo." : 'Database row-level security enforces church membership, finance privacy, pastoral-note access and assigned usher services.'}</p>
        </Panel>

        <Panel title="Audit & security log" subtitle={mode === 'demo' ? 'Fictional activity is stored locally in this demo.' : 'Recent church activity, security events and sensitive record changes.'} className="audit-panel" action={<div className="audit-panel-actions"><span className="upcoming-count">{auditRows.length} entries</span><Button variant="secondary" size="sm" onClick={exportAudit} disabled={!auditRows.length}><Download size={14} /> Export CSV</Button></div>}>
          <div className="audit-toolbar"><label className="audit-search"><Search size={15} /><input value={auditSearch} onChange={(event) => setAuditSearch(event.target.value)} placeholder="Search activity, person or record" aria-label="Search audit log" /></label><span>Showing the latest {state.auditLogs.length} events available to your role</span></div>
          <div className="audit-table-scroll"><table className="data-table audit-data-table"><thead><tr><th>Time</th><th>Actor</th><th>Event</th><th>Record</th><th>Summary</th></tr></thead><tbody>
            {auditRows.map((entry) => <tr key={entry.id}><td title={formatDate(entry.occurredAt.slice(0, 10))}>{timeAgo(entry.occurredAt)}</td><td>{entry.actorName}<small>{ROLE_LABELS[entry.actorRole]}</small></td><td><span className="audit-action-chip">{entry.action}</span></td><td>{entry.entity}</td><td>{entry.summary}</td></tr>)}
          </tbody></table>{!auditRows.length && <div className="user-management-empty">{state.auditLogs.length ? 'No audit entries match this search.' : 'No activity has been recorded yet.'}</div>}</div>
          <p className="audit-privacy-note"><ShieldCheck size={14} /> Audit entries contain action summaries only; passwords and authentication tokens are never stored.</p>
        </Panel>
      </div>
      <div className="settings-bottom-note"><UsersRound size={15} /><span>Before rollout: confirm who owns member records, define a retention policy and train users on role boundaries.</span></div>

      {mode === 'demo' && <Modal open={showReset} title="Reset demo workspace?" description="This restores the sample records and clears any changes saved in this browser." onClose={() => setShowReset(false)} size="sm" footer={<><Button variant="secondary" onClick={() => setShowReset(false)}>Keep my data</Button><Button variant="danger" onClick={() => { onReset(); setShowReset(false); }}>Reset demo data</Button></>}>
        <p className="confirm-copy">Your local edits will be replaced by the original fictional demo data. This does not affect any server or database.</p>
      </Modal>}
    </div>
  );
}
