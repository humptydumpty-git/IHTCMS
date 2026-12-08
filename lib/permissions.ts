import type { ModuleKey, Role } from './types';

const readableModules: Record<Role, ModuleKey[]> = {
  super_admin: ['dashboard', 'members', 'attendance', 'programme', 'finance', 'sermons', 'visitors', 'announcements', 'inventory', 'reports', 'governance', 'settings', 'users'],
  pastor: ['dashboard', 'members', 'attendance', 'programme', 'sermons', 'visitors', 'announcements', 'inventory', 'reports', 'governance'],
  admin: ['dashboard', 'members', 'attendance', 'programme', 'visitors', 'announcements', 'inventory', 'reports', 'governance', 'users'],
  treasurer: ['dashboard', 'finance', 'inventory', 'reports', 'governance'],
  usher: ['dashboard', 'attendance', 'governance'],
  ministry_leader: ['dashboard', 'programme', 'announcements', 'governance'],
  viewer: ['dashboard', 'programme', 'sermons', 'announcements', 'reports', 'governance'],
};

const writableRoles: Record<ModuleKey, Role[]> = {
  dashboard: [],
  members: ['super_admin', 'admin'],
  attendance: ['super_admin', 'admin', 'usher'],
  programme: ['super_admin', 'admin', 'pastor', 'ministry_leader'],
  finance: ['super_admin', 'treasurer'],
  sermons: ['super_admin', 'pastor', 'admin'],
  visitors: ['super_admin', 'admin', 'pastor'],
  announcements: ['super_admin', 'admin', 'pastor'],
  inventory: ['super_admin', 'admin', 'treasurer'],
  reports: [],
  governance: [],
  settings: ['super_admin'],
  users: ['super_admin', 'admin'],
};

export function canAccess(role: Role, module: ModuleKey): boolean {
  return readableModules[role].includes(module);
}

export function canWrite(role: Role, module: ModuleKey): boolean {
  return writableRoles[module].includes(role);
}

export function visibleModules(role: Role): ModuleKey[] {
  return readableModules[role];
}
