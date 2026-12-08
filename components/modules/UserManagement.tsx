'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, KeyRound, Plus, RefreshCw, ShieldAlert, UserPlus, UserRoundX, UserRoundCheck } from 'lucide-react';
import { Button, Field, Modal, Panel, StatusBadge } from '@/components/ui';
import { ROLE_LABELS, type Role } from '@/lib/types';
import type { IhtcmsSupabaseClient } from '@/lib/supabase';

type ManagedRole = { role: Role; isActive: boolean };
type ManagedUser = { id: string; email: string; username?: string; firstName?: string; lastName?: string; roles: ManagedRole[] };
type UserAdminResponse = {
  users?: ManagedUser[];
  user?: ManagedUser;
  initialPassword?: string | null;
  createdAuthUser?: boolean;
  message?: string;
  auditWarning?: boolean;
  provisioningWarning?: boolean;
};

async function responseError(error: unknown): Promise<string> {
  if (error && typeof error === 'object' && 'context' in error) {
    const context = (error as { context?: unknown }).context;
    if (context instanceof Response) {
      try {
        const body = await context.json() as { error?: string; message?: string };
        return body.error || body.message || 'The secure user-management service returned an error.';
      } catch {
        // Fall through to the SDK message when the response is not JSON.
      }
    }
  }
  return error instanceof Error ? error.message : 'The secure user-management service could not be reached.';
}

export function UserManagement({ client, churchId, currentUserId, role, onRefresh }: {
  client: IhtcmsSupabaseClient;
  churchId: string;
  currentUserId: string;
  role: Role;
  onRefresh?: () => void | Promise<void>;
}) {
  const isSuperAdmin = role === 'super_admin';
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [showCredential, setShowCredential] = useState(false);
  const [pendingRemoval, setPendingRemoval] = useState<ManagedUser | null>(null);
  const [email, setEmail] = useState('');
  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [newRole, setNewRole] = useState<Role>('viewer');
  const [temporaryPassword, setTemporaryPassword] = useState('');
  const [createdMessage, setCreatedMessage] = useState('');
  const [copied, setCopied] = useState(false);

  const invoke = useCallback(async (body: Record<string, unknown>) => {
    const { data, error: invokeError } = await (client as any).functions.invoke('ihtcms-user-admin', { body: { churchId, ...body } });
    if (invokeError) throw new Error(await responseError(invokeError));
    return data as UserAdminResponse;
  }, [client, churchId]);

  const refreshUsers = useCallback(async () => {
    setError('');
    try {
      const result = await invoke({ action: 'list_users' });
      setUsers(Array.isArray(result.users) ? result.users : []);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : 'The user list could not be loaded.');
    } finally {
      setLoading(false);
    }
  }, [invoke]);

  useEffect(() => { void refreshUsers(); }, [refreshUsers]);

  const finishChange = async () => {
    await refreshUsers();
    try {
      await onRefresh?.();
    } catch {
      setNotice('The access change was saved, but the workspace audit list could not be refreshed. Reopen this page to reload it.');
    }
  };

  const createUser = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setWorking(true);
    setError('');
    setNotice('');
    setCreatedMessage('');
    setTemporaryPassword('');
    setCopied(false);
    try {
      const result = await invoke({ action: 'create_user', email: email.trim(), username: username.trim(), firstName: firstName.trim(), lastName: lastName.trim(), role: newRole });
      setEmail('');
      setUsername('');
      setFirstName('');
      setLastName('');
      setShowCreate(false);
      setCreatedMessage(result.message || 'The IHTCMS user access was added.');
      if (typeof result.initialPassword === 'string' && result.initialPassword) {
        setTemporaryPassword(result.initialPassword);
        setShowCredential(true);
      }
      if (result.auditWarning) setNotice('The account was provisioned, but the audit record could not be confirmed. Please review the audit log.');
      if (result.provisioningWarning) setNotice(result.message || 'The Auth account exists, but its church role was not saved. Retry with the same email.');
      await finishChange();
    } catch (createError) {
      setError(createError instanceof Error ? createError.message : 'The user could not be added.');
    } finally {
      setWorking(false);
    }
  };

  const updateAccess = async (target: ManagedUser, action: 'remove_access' | 'restore_access') => {
    setWorking(true);
    setError('');
    setNotice('');
    try {
      const result = await invoke({ action, userId: target.id });
      setNotice(result.message || (action === 'remove_access' ? 'IHTCMS access was removed.' : 'IHTCMS access was restored.'));
      setPendingRemoval(null);
      await finishChange();
    } catch (accessError) {
      setError(accessError instanceof Error ? accessError.message : 'The access change could not be completed.');
    } finally {
      setWorking(false);
    }
  };

  const copyTemporaryPassword = async () => {
    try {
      await navigator.clipboard.writeText(temporaryPassword);
      setCopied(true);
    } catch {
      setNotice('Clipboard access was blocked. Select and copy the temporary password manually.');
    }
  };

  const sortedUsers = [...users].sort((a, b) =>
    (a.lastName ?? '').localeCompare(b.lastName ?? '')
    || (a.firstName ?? '').localeCompare(b.firstName ?? '')
    || (a.username ?? '').localeCompare(b.username ?? '')
    || a.email.localeCompare(b.email));

  return (
    <>
      <Panel title="Church user access" subtitle="Admins and Super Admins can add users and deactivate non-Super-Admin access. Only a Super Admin can grant or manage Super Admin access. Removing access preserves the shared Supabase Auth identity." className="user-management-panel" action={<Button size="sm" onClick={() => { setError(''); setShowCreate(true); }}><Plus size={15} /> Add user</Button>}>
        <div className="user-management-tools">
          <span className="upcoming-count">{users.filter((user) => user.roles.some((item) => item.isActive)).length} active accounts</span>
          <Button variant="ghost" size="sm" disabled={loading || working} onClick={() => void refreshUsers()}><RefreshCw size={14} /> Refresh</Button>
        </div>
        {error && <p className="auth-error user-management-message" role="alert">{error}</p>}
        {notice && <p className="user-management-notice" role="status"><ShieldAlert size={15} />{notice}</p>}
        {createdMessage && !showCredential && <p className="user-management-notice" role="status"><Check size={15} />{createdMessage}</p>}
        {loading ? <div className="user-management-empty">Loading church access…</div> : sortedUsers.length === 0 ? <div className="user-management-empty">No IHTCMS user roles are assigned yet.</div> : (
          <div className="managed-users-scroll">
            <table className="data-table managed-users-table">
              <thead><tr><th>First name</th><th>Last name</th><th>Username / email</th><th>Assigned role(s)</th><th>Access</th><th>Action</th></tr></thead>
              <tbody>{sortedUsers.map((user) => {
                const isActive = user.roles.some((item) => item.isActive);
                const hasActiveSuperAdminRole = user.roles.some((item) => item.role === 'super_admin' && item.isActive);
                const hasInactiveSuperAdminRole = user.roles.some((item) => item.role === 'super_admin' && !item.isActive);
                const mayChangeAccess = isSuperAdmin || !hasActiveSuperAdminRole;
                const mayRestoreAccess = isSuperAdmin || !hasInactiveSuperAdminRole;
                return <tr key={user.id}>
                  <td>{user.firstName || <span className="muted">Not set</span>}</td>
                  <td>{user.lastName || <span className="muted">Not set</span>}</td>
                  <td className="managed-user-account"><strong>{user.username || 'Username not set'}</strong><small>{user.email}</small></td>
                  <td><div className="managed-role-list">{user.roles.map((item) => <span className={`managed-role-chip ${item.isActive ? '' : 'is-inactive'}`} key={`${item.role}-${item.isActive}`}>{ROLE_LABELS[item.role]}</span>)}</div></td>
                  <td><StatusBadge tone={isActive ? 'connected' : 'inactive'}>{isActive ? 'Active' : 'Removed'}</StatusBadge></td>
                  <td className="managed-user-action-cell">{isActive
                    ? mayChangeAccess
                      ? <Button variant="danger" size="sm" disabled={working || user.id === currentUserId} title={user.id === currentUserId ? 'You cannot remove your own access here.' : `Remove ${user.username || user.email} from this church workspace`} onClick={() => setPendingRemoval(user)}><UserRoundX size={14} /> Remove</Button>
                      : <span className="managed-admin-marker">Super Admin access protected</span>
                    : mayRestoreAccess
                      ? <Button variant="soft" size="sm" disabled={working} onClick={() => void updateAccess(user, 'restore_access')}><UserRoundCheck size={14} /> Restore</Button>
                      : <span className="managed-admin-marker">Super Admin restore protected</span>}
                    {hasActiveSuperAdminRole && isSuperAdmin && <span className="managed-admin-marker">Super Admin</span>}
                  </td>
                </tr>;
              })}</tbody>
            </table>
          </div>
        )}
        <p className="user-management-footnote"><KeyRound size={14} /> New accounts receive a one-time temporary password and must change it at first sign-in. Existing Auth accounts are linked without changing their password or access to other applications.</p>
      </Panel>

      <Modal open={showCreate} title="Add a church user" description="Grant this person an IHTCMS account and a church role." onClose={() => { if (!working) setShowCreate(false); }} size="sm" footer={<><Button variant="secondary" disabled={working} onClick={() => setShowCreate(false)}>Cancel</Button><Button type="submit" form="add-church-user-form" disabled={working}><UserPlus size={15} />{working ? 'Adding user…' : 'Add user'}</Button></>}>
        <form id="add-church-user-form" className="user-create-form" onSubmit={createUser}>
          <Field label="Username" required hint="A display username; sign-in still uses the email address. Use 3–30 letters, numbers, dots, underscores or hyphens."><input autoComplete="username" value={username} onChange={(event) => setUsername(event.target.value)} pattern="[A-Za-z0-9][A-Za-z0-9._-]{2,29}" maxLength={30} required /></Field>
          <div className="user-name-fields"><Field label="First name" required><input autoComplete="given-name" value={firstName} onChange={(event) => setFirstName(event.target.value)} maxLength={80} required /></Field><Field label="Last name" required><input autoComplete="family-name" value={lastName} onChange={(event) => setLastName(event.target.value)} maxLength={80} required /></Field></div>
          <Field label="Email address" required hint="For an existing Supabase account, the password is not changed."><input type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} required /></Field>
          <Field label="Church role" required><select value={newRole} onChange={(event) => setNewRole(event.target.value as Role)}>{Object.entries(ROLE_LABELS).filter(([key]) => isSuperAdmin || key !== 'super_admin').map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></Field>
          {isSuperAdmin && newRole === 'super_admin' && <p className="admin-role-warning"><ShieldAlert size={14} /> Super Admin can access all church records and manage Super Admin access.</p>}
          {!isSuperAdmin && <p className="user-management-footnote"><ShieldAlert size={14} /> You can add users and manage non-Super-Admin access. Only a Super Admin can grant or change Super Admin access.</p>}
          {error && <p className="auth-error" role="alert">{error}</p>}
        </form>
      </Modal>

      <Modal open={showCredential} title="Share the first sign-in password" description="This temporary password is shown only once. Copy it and share it securely with the user." onClose={() => { setShowCredential(false); setTemporaryPassword(''); setCopied(false); }} size="sm" footer={<Button onClick={() => { setShowCredential(false); setTemporaryPassword(''); setCopied(false); }}>Done</Button>}>
        <div className="temporary-password-box"><span>Temporary password</span><code>{temporaryPassword}</code><Button variant="secondary" onClick={() => void copyTemporaryPassword()}><Copy size={15} />{copied ? 'Copied' : 'Copy password'}</Button></div>
        <p className="temporary-password-note"><KeyRound size={15} /> The new user must change this password before entering the workspace. IHTCMS never stores or logs this password.</p>
        {createdMessage && <p className="user-management-notice" role="status"><Check size={15} />{createdMessage}</p>}
        {notice && <p className="user-management-notice" role="status"><ShieldAlert size={15} />{notice}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}
      </Modal>

      <Modal open={Boolean(pendingRemoval)} title="Remove IHTCMS access?" description="The person's shared Supabase identity will remain; only access to this church's workspace is deactivated." onClose={() => { if (!working) setPendingRemoval(null); }} size="sm" footer={<><Button variant="secondary" disabled={working} onClick={() => setPendingRemoval(null)}>Keep access</Button><Button variant="danger" disabled={working || !pendingRemoval} onClick={() => pendingRemoval && void updateAccess(pendingRemoval, 'remove_access')}><UserRoundX size={15} />{working ? 'Removing…' : 'Remove access'}</Button></>}>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <p className="confirm-copy">{pendingRemoval ? `${pendingRemoval.username || pendingRemoval.email} will no longer be able to access IHTCMS. Their Supabase Auth account will not be deleted, and other apps using that identity are unaffected.` : ''}</p>
      </Modal>
    </>
  );
}
