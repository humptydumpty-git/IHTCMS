export const ROLE_LABELS = {
  super_admin: 'Super Admin',
  pastor: 'Pastor / Leadership',
  admin: 'Church Admin / Secretary',
  treasurer: 'Treasurer',
  usher: 'Usher / Attendance',
  ministry_leader: 'Ministry Leader',
  viewer: 'Viewer',
} as const;

export type Role = keyof typeof ROLE_LABELS;
export const MEMBER_STATUSES = ['Active', 'Inactive', 'Transferred', 'Deceased', 'Left', 'Dead', 'No more with us', 'Travelled'] as const;
export type MemberStatus = (typeof MEMBER_STATUSES)[number];
export type Gender = 'Female' | 'Male' | 'Prefer not to say';
export type AttendanceMode = 'individual' | 'headcount';
export type ProgrammeStatus = 'Planned' | 'Completed' | 'Cancelled';
export type TransactionType = 'Income' | 'Expense';
export type VisitorStatus = 'New' | 'Contacted' | 'Connected' | 'Converted';
export type AnnouncementStatus = 'Draft' | 'Published' | 'Archived';
export type RegistrationStatus = 'Registered' | 'Waitlisted' | 'Cancelled' | 'Attended';
export type InventoryStatus = 'available' | 'maintenance' | 'missing' | 'disposed';
export type InventoryCondition = 'excellent' | 'good' | 'fair' | 'needs_repair';
export type ModuleKey =
  | 'dashboard'
  | 'members'
  | 'attendance'
  | 'programme'
  | 'finance'
  | 'sermons'
  | 'visitors'
  | 'announcements'
  | 'inventory'
  | 'reports'
  | 'governance'
  | 'settings'
  | 'users';

export interface Church {
  id: string;
  name: string;
  location?: string;
  currency: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
}

/** Lightweight editable profile used by the local prototype shell. */
export interface ChurchProfile {
  name: string;
  location: string;
  currency: 'GHS' | 'USD' | 'GBP' | 'NGN';
  timezone: string;
}

export interface UserProfile {
  id: string;
  username?: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserChurchRole {
  id: string;
  churchId: string;
  userId: string;
  role: Role;
  isActive: boolean;
  createdAt: string;
}

export interface Household {
  id: string;
  churchId?: string;
  name: string;
  address?: string;
  primaryContactMemberId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Member {
  id: string;
  churchId?: string;
  fullName: string;
  gender: Gender;
  dateOfBirth?: string;
  phone?: string;
  email?: string;
  address?: string;
  memberSince: string;
  status: MemberStatus;
  householdId?: string;
  /** Demo convenience only. Production pastoral notes live in PastoralNote rows with narrower RLS. */
  notes?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt?: string;
  archivedAt?: string;
}

export interface InventoryItem {
  id: string;
  churchId?: string;
  itemName: string;
  category: string;
  description?: string;
  quantity: number;
  condition: InventoryCondition;
  status: InventoryStatus;
  location?: string;
  serialNumber?: string;
  purchaseDate?: string;
  estimatedUnitValue?: number;
  notes?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface MemberStatusChange {
  id: string;
  churchId: string;
  memberId: string;
  previousStatus?: MemberStatus;
  newStatus: MemberStatus;
  changedAt: string;
  isBaseline: boolean;
}

export interface AttendanceCheckIn {
  sessionId: string;
  memberId: string;
  checkedInAt: string;
}

export interface ChurchStaffSummary {
  userId: string;
  firstName: string;
  lastName: string;
  username: string;
  roles: string[];
}

export interface PastoralNote {
  id: string;
  churchId: string;
  memberId: string;
  note: string;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Ministry {
  id: string;
  churchId: string;
  name: string;
  description?: string;
  leaderUserId?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MinistryMembership {
  id: string;
  churchId: string;
  ministryId: string;
  memberId: string;
  joinedAt: string;
  endedAt?: string;
  roleLabel?: string;
  createdAt: string;
}

/** Reusable service template (SQL table: services). */
export interface Service {
  id: string;
  churchId: string;
  title: string;
  serviceType: string;
  startTime?: string;
  venue?: string;
  isActive: boolean;
  createdBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ServiceUserAssignment {
  id: string;
  churchId: string;
  serviceId: string;
  userId: string;
  isActive: boolean;
  createdAt: string;
}

export interface AvailableUsher {
  userId: string;
  firstName: string;
  username: string;
}

export interface AttendanceSession {
  id: string;
  churchId?: string;
  serviceId?: string;
  date: string;
  title: string;
  serviceType: string;
  startTime: string;
  venue: string;
  responsiblePerson?: string;
  mode: AttendanceMode;
  totalAdults: number;
  totalChildren: number;
  visitorsCount: number;
  /** Demo representation. Production individual check-ins are AttendanceRecord rows. */
  memberIds: string[];
  capturedBy: string;
  createdAt: string;
}

export interface AttendanceRecord {
  id: string;
  churchId: string;
  sessionId: string;
  memberId: string;
  checkedInAt: string;
  checkedInBy?: string;
}

export interface ProgrammeItem {
  id: string;
  churchId?: string;
  title: string;
  startDate: string;
  endDate?: string;
  startTime?: string;
  venue?: string;
  description: string;
  ministry?: string;
  ministryId?: string;
  responsiblePerson?: string;
  responsibleMemberId?: string;
  responsibleUserId?: string;
  notificationRoles?: Role[];
  status: ProgrammeStatus;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface FinancialCategory {
  id: string;
  churchId?: string;
  name: string;
  type: TransactionType;
  color: string;
  isActive?: boolean;
  createdAt?: string;
}

export interface FinancialTransaction {
  id: string;
  churchId?: string;
  date: string;
  type: TransactionType;
  categoryId: string;
  amount: number;
  description: string;
  memberId?: string;
  serviceId?: string;
  recordedBy: string;
  createdAt: string;
  voidedAt?: string;
  voidedBy?: string;
}

export interface Sermon {
  id: string;
  churchId?: string;
  date: string;
  startTime: string;
  serviceId?: string;
  preacher: string;
  preacherMemberId?: string;
  title: string;
  scriptureReferences: string[];
  summary: string;
  tags: string[];
  mediaUrl?: string;
  createdBy?: string;
  updatedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SermonMedia {
  id: string;
  churchId: string;
  sermonId: string;
  mediaType: 'audio' | 'video' | 'document' | 'external_link';
  storagePath?: string;
  externalUrl?: string;
  label?: string;
  createdBy?: string;
  createdAt: string;
}

export interface Visitor {
  id: string;
  churchId?: string;
  fullName: string;
  visitDate: string;
  phone?: string;
  email?: string;
  invitedBy?: string;
  followUpStatus: VisitorStatus;
  preferredContactMethod?: string;
  contactConsent?: boolean;
  notes?: string;
  convertedMemberId?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface Announcement {
  id: string;
  churchId?: string;
  title: string;
  body: string;
  audience: string;
  notificationRoles?: Role[];
  status: AnnouncementStatus;
  publishedAt?: string;
  expiresAt?: string;
  createdBy: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface EventRegistration {
  id: string;
  churchId: string;
  programmeItemId: string;
  memberId: string;
  status: RegistrationStatus;
  registeredAt: string;
  notes?: string;
}

export interface VolunteerAssignment {
  id: string;
  churchId: string;
  memberId: string;
  programmeItemId?: string;
  serviceId?: string;
  servingRole: string;
  status: 'scheduled' | 'confirmed' | 'declined' | 'completed';
  createdAt: string;
}

export interface AuditLog {
  id: string;
  churchId?: string;
  actorUserId?: string;
  actorName: string;
  actorRole: Role;
  action: string;
  entity: string;
  entityId: string;
  summary: string;
  metadata?: Record<string, unknown>;
  occurredAt: string;
}

/** Local demo state; production persistence is represented by the SQL model above. */
export interface FinanceMonthSummary {
  monthStart: string;
  incomeTotal: number;
  expenseTotal: number;
}

export interface ChurchState {
  profile: ChurchProfile;
  /** Aggregate-only finance data returned to pastoral leadership by the secure summary function. */
  financeSummary?: FinanceMonthSummary[];
  /** A church-wide aggregate, safe for the overview without exposing member rows. */
  activeMemberCount?: number;
  ministries?: Ministry[];
  services?: Service[];
  serviceUserAssignments?: ServiceUserAssignment[];
  availableUshers?: AvailableUsher[];
  staffDirectory?: ChurchStaffSummary[];
  memberStatusHistory?: MemberStatusChange[];
  attendanceCheckIns?: AttendanceCheckIn[];
  inventoryItems: InventoryItem[];
  /** Session IDs an usher is assigned to; omitted for administrators who can manage all sessions. */
  editableAttendanceSessionIds?: string[];
  households: Household[];
  members: Member[];
  attendanceSessions: AttendanceSession[];
  programmeItems: ProgrammeItem[];
  categories: FinancialCategory[];
  transactions: FinancialTransaction[];
  sermons: Sermon[];
  visitors: Visitor[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
}
