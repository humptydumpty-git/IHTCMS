'use client';

import { Check, UsersRound } from 'lucide-react';
import { ROLE_LABELS, type Role } from '@/lib/types';

const roles = Object.keys(ROLE_LABELS) as Role[];

export function RoleRecipientPicker({ value, onChange, idPrefix = 'recipient-role' }: {
  value: Role[];
  onChange: (roles: Role[]) => void;
  idPrefix?: string;
}) {
  const allSelected = roles.every((role) => value.includes(role));
  const toggleRole = (role: Role) => onChange(value.includes(role) ? value.filter((item) => item !== role) : [...value, role]);

  return (
    <div className="role-recipient-picker">
      <div className="role-recipient-actions">
        <span><UsersRound size={15} /> Choose who should be notified</span>
        <button type="button" onClick={() => onChange(allSelected ? [] : roles)}>{allSelected ? 'Clear all' : 'Select all'}</button>
      </div>
      <div className="role-recipient-options">
        {roles.map((role) => {
          const id = `${idPrefix}-${role}`;
          return (
            <label className={`role-recipient-option ${value.includes(role) ? 'selected' : ''}`} key={role} htmlFor={id}>
              <input id={id} type="checkbox" checked={value.includes(role)} onChange={() => toggleRole(role)} />
              <span className="role-recipient-check"><Check size={13} /></span>
              <span>{ROLE_LABELS[role]}</span>
            </label>
          );
        })}
      </div>
      <p className="role-recipient-hint">Only people with an active matching church role who have opted in on this device receive a push notification.</p>
    </div>
  );
}
