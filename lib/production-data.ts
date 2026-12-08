import type { User } from '@supabase/supabase-js';
import type { IhtcmsSupabaseClient } from '@/lib/supabase';
import { ROLE_LABELS, type Announcement, type AnnouncementStatus, type AttendanceCheckIn, type AttendanceSession, type AvailableUsher, type ChurchProfile, type ChurchStaffSummary, type ChurchState, type FinancialCategory, type FinancialTransaction, type InventoryCondition, type InventoryItem, type InventoryStatus, type Member, type MemberStatus, type MemberStatusChange, type Ministry, type ProgrammeItem, type ProgrammeStatus, type Role, type Sermon, type Service, type ServiceUserAssignment, type Visitor, type VisitorStatus } from '@/lib/types';

const rolePriority: Role[] = ['super_admin', 'pastor', 'admin', 'treasurer', 'usher', 'ministry_leader', 'viewer'];
const recognizedRoles = new Set<string>(Object.keys(ROLE_LABELS));

type RawRow = Record<string, any>;
type IhtcmsClient = IhtcmsSupabaseClient;

export class NoIhtcmsMembershipError extends Error {
  constructor() {
    super('Your sign-in is valid, but this account has not been assigned to an IHTCMS church yet. Ask the church administrator to grant access.');
    this.name = 'NoIhtcmsMembershipError';
  }
}

export interface ProductionContext {
  userId: string;
  userEmail: string;
  username: string;
  firstName: string;
  lastName: string;
  actorName: string;
  churchId: string;
  churchName: string;
  role: Role;
  roles: Role[];
}

export function memberStatusToDatabase(status: MemberStatus): string {
  const values: Record<MemberStatus, string> = {
    Active: 'active',
    Inactive: 'inactive',
    Transferred: 'transferred',
    Deceased: 'deceased',
    Left: 'left',
    Dead: 'dead',
    'No more with us': 'no_more_with_us',
    Travelled: 'travelled',
  };
  return values[status];
}

function memberStatusFromDatabase(value: string): MemberStatus {
  const values: Record<string, MemberStatus> = {
    active: 'Active',
    inactive: 'Inactive',
    transferred: 'Transferred',
    deceased: 'Deceased',
    left: 'Left',
    dead: 'Dead',
    no_more_with_us: 'No more with us',
    travelled: 'Travelled',
  };
  return values[value] ?? 'Inactive';
}

function titleCase(value: string): string {
  return value.slice(0, 1).toUpperCase() + value.slice(1);
}

function currencyFromDatabase(value: string): ChurchProfile['currency'] {
  const currency = value.trim().toUpperCase();
  return (['GHS', 'USD', 'GBP', 'NGN'] as string[]).includes(currency) ? currency as ChurchProfile['currency'] : 'GHS';
}

function actorNameFromUser(user: User, profile?: RawRow | null): string {
  const profileFirst = typeof profile?.first_name === 'string' ? profile.first_name.trim() : '';
  const metadataFirst = typeof user.user_metadata?.first_name === 'string' ? user.user_metadata.first_name.trim() : '';
  const profileUsername = typeof profile?.username === 'string' ? profile.username.trim() : '';
  const metadataUsername = typeof user.user_metadata?.username === 'string' ? user.user_metadata.username.trim() : '';
  return profileFirst || metadataFirst || profileUsername || metadataUsername || user.email?.split('@')[0] || 'Signed-in user';
}

async function rows(query: PromiseLike<{ data: RawRow[] | null; error: { message: string } | null }>): Promise<RawRow[]> {
  const result = await query;
  if (result.error) throw new Error(result.error.message);
  return result.data ?? [];
}

async function one(query: PromiseLike<{ data: RawRow | null; error: { message: string } | null }>): Promise<RawRow | null> {
  const result = await query;
  if (result.error) throw new Error(result.error.message);
  return result.data ?? null;
}

export async function loadProductionContext(client: IhtcmsClient, user: User): Promise<ProductionContext> {
  const db = client as any;
  const email = user.email ?? '';
  const { data: profile, error: profileError } = await db.from('profiles').select('id, username, first_name, last_name, email').eq('id', user.id).maybeSingle();
  if (profileError) throw new Error(profileError.message);

  let profileRow = profile as RawRow | null;
  if (!profileRow) {
    const firstName = typeof user.user_metadata?.first_name === 'string' ? user.user_metadata.first_name.trim() : '';
    const lastName = typeof user.user_metadata?.last_name === 'string' ? user.user_metadata.last_name.trim() : '';
    const username = typeof user.user_metadata?.username === 'string' ? user.user_metadata.username.trim() : null;
    const { data: createdProfile, error: createProfileError } = await db.from('profiles')
      .insert({ id: user.id, username, first_name: firstName, last_name: lastName, email })
      .select('id, username, first_name, last_name, email')
      .single();
    if (createProfileError) throw new Error(createProfileError.message);
    profileRow = createdProfile as RawRow;
  }

  const roleRows = await rows(db.from('user_church_roles')
    .select('church_id, role, is_active')
    .eq('user_id', user.id)
    .eq('is_active', true));
  const eligibleRows = roleRows.filter((item) => recognizedRoles.has(String(item.role)));
  if (!eligibleRows.length) throw new NoIhtcmsMembershipError();

  const churchId = String(eligibleRows[0].church_id);
  const roles = [...new Set(eligibleRows.filter((item) => String(item.church_id) === churchId).map((item) => String(item.role) as Role))];
  const role = rolePriority.find((candidate) => roles.includes(candidate)) ?? 'viewer';
  const church = await one(db.from('churches').select('id, name').eq('id', churchId).single());
  if (!church) throw new Error('The assigned church record could not be found. Ask the system administrator to review the IHTCMS membership setup.');

  return {
    userId: user.id,
    userEmail: email,
    username: typeof profileRow?.username === 'string' && profileRow.username.trim() ? profileRow.username.trim() : typeof user.user_metadata?.username === 'string' ? user.user_metadata.username.trim() : '',
    firstName: typeof profileRow?.first_name === 'string' && profileRow.first_name.trim() ? profileRow.first_name.trim() : typeof user.user_metadata?.first_name === 'string' ? user.user_metadata.first_name.trim() : '',
    lastName: typeof profileRow?.last_name === 'string' && profileRow.last_name.trim() ? profileRow.last_name.trim() : typeof user.user_metadata?.last_name === 'string' ? user.user_metadata.last_name.trim() : '',
    actorName: actorNameFromUser(user, profileRow),
    churchId,
    churchName: String(church.name),
    role,
    roles,
  };
}

function mapMember(row: RawRow, note?: string): Member {
  const gender = row.gender === 'female' ? 'Female' : row.gender === 'male' ? 'Male' : 'Prefer not to say';
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    fullName: String(row.full_name ?? ''),
    gender,
    dateOfBirth: row.date_of_birth ?? undefined,
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    address: row.address ?? undefined,
    memberSince: row.member_since ?? '',
    status: memberStatusFromDatabase(String(row.status)),
    householdId: row.household_id ?? undefined,
    notes: note,
    createdBy: row.created_by ?? undefined,
    updatedBy: row.updated_by ?? undefined,
    createdAt: row.created_at ?? '',
    updatedAt: row.updated_at ?? undefined,
    archivedAt: row.archived_at ?? undefined,
  };
}

function mapCategory(row: RawRow): FinancialCategory {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    name: String(row.name ?? ''),
    type: row.transaction_type === 'expense' ? 'Expense' : 'Income',
    color: String(row.color ?? '#1d7658'),
    isActive: Boolean(row.is_active),
    createdAt: row.created_at ?? undefined,
  };
}

function mapTransaction(row: RawRow, actorName: string): FinancialTransaction {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    date: String(row.transaction_date ?? ''),
    type: row.transaction_type === 'expense' ? 'Expense' : 'Income',
    categoryId: String(row.category_id),
    amount: Number(row.amount ?? 0),
    description: String(row.description ?? ''),
    memberId: row.member_id ?? undefined,
    serviceId: row.service_id ?? undefined,
    recordedBy: row.recorded_by ? actorName : 'Church team',
    createdAt: row.created_at ?? '',
    voidedAt: row.voided_at ?? undefined,
    voidedBy: row.voided_by ?? undefined,
  };
}

function mapAttendance(row: RawRow, memberIds: string[], actorName: string, userId: string, staffNames: Map<string, string>): AttendanceSession {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    serviceId: row.service_id ?? undefined,
    date: String(row.service_date ?? ''),
    title: String(row.title ?? ''),
    serviceType: String(row.service_type ?? 'Sunday Service'),
    startTime: String(row.start_time ?? '').slice(0, 5),
    venue: String(row.venue ?? ''),
    responsiblePerson: row.responsible_person ?? undefined,
    mode: row.mode === 'individual' ? 'individual' : 'headcount',
    totalAdults: Number(row.adults_count ?? 0),
    totalChildren: Number(row.children_count ?? 0),
    visitorsCount: Number(row.visitors_count ?? 0),
    memberIds,
    capturedBy: row.captured_by === userId ? actorName : staffNames.get(String(row.captured_by ?? '')) ?? 'Church team',
    createdAt: row.created_at ?? '',
  };
}

function mapProgramme(row: RawRow): ProgrammeItem {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    title: String(row.title ?? ''),
    startDate: String(row.start_date ?? ''),
    endDate: row.end_date ?? undefined,
    startTime: String(row.start_time ?? '').slice(0, 5),
    venue: row.venue ?? undefined,
    description: String(row.description ?? ''),
    ministry: row.ministry_label ?? undefined,
    ministryId: row.ministry_id ?? undefined,
    responsiblePerson: row.responsible_person ?? undefined,
    responsibleMemberId: row.responsible_member_id ?? undefined,
    responsibleUserId: row.responsible_user_id ?? undefined,
    status: titleCase(String(row.status ?? 'planned')) as ProgrammeStatus,
    notificationRoles: Array.isArray(row.notification_roles) ? row.notification_roles.map((role: string) => role as Role) : undefined,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapSermon(row: RawRow): Sermon {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    date: String(row.sermon_date ?? ''),
    startTime: String(row.start_time ?? '').slice(0, 5),
    serviceId: row.service_id ?? undefined,
    preacher: String(row.preacher_name ?? ''),
    preacherMemberId: row.preacher_member_id ?? undefined,
    title: String(row.title ?? ''),
    scriptureReferences: Array.isArray(row.scripture_references) ? row.scripture_references : [],
    summary: String(row.summary ?? ''),
    tags: Array.isArray(row.tags) ? row.tags : [],
    mediaUrl: row.media_url ?? undefined,
    createdBy: row.created_by ?? undefined,
    updatedBy: row.updated_by ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapVisitor(row: RawRow): Visitor {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    fullName: String(row.full_name ?? ''),
    visitDate: String(row.first_visit_date ?? ''),
    phone: row.phone ?? undefined,
    email: row.email ?? undefined,
    invitedBy: row.invited_by ?? undefined,
    followUpStatus: titleCase(String(row.follow_up_status ?? 'new')) as VisitorStatus,
    preferredContactMethod: row.preferred_contact_method ?? undefined,
    contactConsent: Boolean(row.contact_consent),
    notes: row.notes ?? undefined,
    convertedMemberId: row.converted_member_id ?? undefined,
    createdBy: row.created_by ?? undefined,
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapAnnouncement(row: RawRow): Announcement {
  return {
    id: String(row.id),
    churchId: String(row.church_id),
    title: String(row.title ?? ''),
    body: String(row.body ?? ''),
    audience: String(row.audience ?? 'Everyone'),
    notificationRoles: Array.isArray(row.audience_roles) ? row.audience_roles.map((role: string) => role as Role) : undefined,
    status: titleCase(String(row.status ?? 'draft')) as AnnouncementStatus,
    publishedAt: row.published_at ?? undefined,
    expiresAt: row.visible_until ?? undefined,
    createdBy: row.created_by ?? '',
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapInventory(row: RawRow): InventoryItem {
  return {
    id: String(row.id), churchId: String(row.church_id), itemName: String(row.item_name ?? ''), category: String(row.category ?? 'Other'),
    description: row.description ?? undefined, quantity: Number(row.quantity ?? 0),
    condition: String(row.item_condition ?? 'good') as InventoryCondition, status: String(row.item_status ?? 'available') as InventoryStatus,
    location: row.location ?? undefined, serialNumber: row.serial_number ?? undefined, purchaseDate: row.purchase_date ?? undefined,
    estimatedUnitValue: row.estimated_unit_value == null ? undefined : Number(row.estimated_unit_value), notes: row.notes ?? undefined,
    createdBy: row.created_by ?? undefined, updatedBy: row.updated_by ?? undefined,
    createdAt: String(row.created_at ?? ''), updatedAt: row.updated_at ?? undefined,
  };
}

function mapMemberStatusChange(row: RawRow): MemberStatusChange {
  return {
    id: String(row.id), churchId: String(row.church_id), memberId: String(row.member_id),
    previousStatus: row.previous_status ? memberStatusFromDatabase(String(row.previous_status)) : undefined,
    newStatus: memberStatusFromDatabase(String(row.new_status)), changedAt: String(row.changed_at ?? ''), isBaseline: Boolean(row.is_baseline),
  };
}

function mapStaffSummary(row: RawRow): ChurchStaffSummary {
  return {
    userId: String(row.user_id), firstName: String(row.first_name ?? ''), lastName: String(row.last_name ?? ''),
    username: String(row.username ?? ''), roles: Array.isArray(row.roles) ? row.roles.map(String) : [],
  };
}

export async function loadProductionState(client: IhtcmsClient, context: ProductionContext): Promise<ChurchState> {
  const db = client as any;
  const church = await one(db.from('churches')
    .select('id, name, location, currency, timezone, created_at, updated_at')
    .eq('id', context.churchId)
    .single());
  if (!church) throw new Error('The assigned church could not be loaded.');

  const roles = context.roles;
  const canReadMembers = roles.some((item) => ['super_admin', 'pastor', 'admin'].includes(item));
  const canReadNotes = roles.some((item) => item === 'super_admin' || item === 'pastor');
  const canReadFinance = roles.some((item) => item === 'super_admin' || item === 'treasurer');
  const canSeeFinanceSummary = roles.some((item) => ['super_admin', 'pastor', 'treasurer'].includes(item));
  const canManageServiceAssignments = roles.some((item) => item === 'super_admin' || item === 'admin');
  const canReadInventory = roles.some((item) => ['super_admin', 'admin', 'pastor', 'treasurer'].includes(item));
  const canReadStaffDirectory = roles.some((item) => ['super_admin', 'admin', 'pastor'].includes(item));

  const [householdRows, ministryRows, memberRows, attendanceRows, programmeRows, categoryRows, transactionRows, sermonRows, visitorRows, announcementRows, auditRows, pastoralRows, financeRows, serviceRows, serviceAssignmentRows, usherRows, inventoryRows, memberStatusRows, staffRows] = await Promise.all([
    rows(db.from('households').select('*').eq('church_id', context.churchId).order('name')),
    rows(db.from('ministries').select('*').eq('church_id', context.churchId).order('name')),
    canReadMembers ? rows(db.from('members').select('*').eq('church_id', context.churchId).order('full_name')) : Promise.resolve([]),
    rows(db.from('attendance_sessions').select('*').eq('church_id', context.churchId).order('service_date', { ascending: false })),
    rows(db.from('programme_items').select('*').eq('church_id', context.churchId).order('start_date')),
    rows(db.from('financial_categories').select('*').eq('church_id', context.churchId).order('name')),
    canReadFinance ? rows(db.from('financial_transactions').select('*').eq('church_id', context.churchId).is('voided_at', null).order('transaction_date', { ascending: false })) : Promise.resolve([]),
    rows(db.from('sermons').select('*').eq('church_id', context.churchId).order('sermon_date', { ascending: false })),
    rows(db.from('visitors').select('*').eq('church_id', context.churchId).order('first_visit_date', { ascending: false })),
    rows(db.from('announcements').select('*').eq('church_id', context.churchId).order('created_at', { ascending: false })),
    rows(db.from('audit_logs').select('*').eq('church_id', context.churchId).order('occurred_at', { ascending: false }).limit(100)),
    canReadNotes ? rows(db.from('pastoral_notes').select('id, member_id, note, created_at').eq('church_id', context.churchId).order('created_at', { ascending: false })) : Promise.resolve([]),
    canSeeFinanceSummary ? rows(db.rpc('finance_summary', { _church_id: context.churchId })) : Promise.resolve([]),
    rows(db.from('services').select('*').eq('church_id', context.churchId).eq('is_active', true).order('title')),
    rows(db.from('service_user_assignments').select('*').eq('church_id', context.churchId).eq('is_active', true)),
    canManageServiceAssignments ? rows(db.rpc('church_usher_lookup', { _church_id: context.churchId })) : Promise.resolve([]),
    canReadInventory ? rows(db.from('inventory_items').select('*').eq('church_id', context.churchId).order('item_name')) : Promise.resolve([]),
    canReadMembers ? rows(db.from('member_status_history').select('*').eq('church_id', context.churchId).order('changed_at')) : Promise.resolve([]),
    canReadStaffDirectory ? rows(db.rpc('church_staff_lookup', { _church_id: context.churchId })) : Promise.resolve([]),
  ]);
  const { data: activeMemberCountResult, error: activeMemberCountError } = await db.rpc('active_member_count', { _church_id: context.churchId });
  if (activeMemberCountError) throw new Error(activeMemberCountError.message);
  const assignedServiceIds = new Set(serviceAssignmentRows.filter((row) => row.user_id === context.userId).map((row) => String(row.service_id)));
  const editableAttendanceSessionIds = canManageServiceAssignments
    ? undefined
    : attendanceRows.filter((row) => row.service_id && assignedServiceIds.has(String(row.service_id))).map((row) => String(row.id));

  const noteByMember = new Map<string, string>();
  for (const note of pastoralRows) {
    const memberId = String(note.member_id);
    if (!noteByMember.has(memberId)) noteByMember.set(memberId, String(note.note ?? ''));
  }
  const attendanceIds = await rows(db.from('attendance_records')
    .select('session_id, member_id, checked_in_at')
    .eq('church_id', context.churchId));
  const attendanceBySession = new Map<string, string[]>();
  for (const record of attendanceIds) {
    const sessionId = String(record.session_id);
    const existing = attendanceBySession.get(sessionId) ?? [];
    existing.push(String(record.member_id));
    attendanceBySession.set(sessionId, existing);
  }

  let memberRowsForUi = memberRows;
  if (!canReadMembers && roles.includes('treasurer')) {
    memberRowsForUi = await rows(db.rpc('finance_member_lookup', { _church_id: context.churchId }));
    memberRowsForUi = memberRowsForUi.map((row) => ({ ...row, id: row.member_id, church_id: context.churchId, full_name: row.full_name, gender: 'prefer_not_to_say', member_since: '', status: 'active', created_at: '' }));
  } else if (!canReadMembers && roles.includes('usher')) {
    const serviceIds = [...new Set(attendanceRows.map((row) => row.service_id).filter(Boolean).map(String))];
    const lookupResults = await Promise.all(serviceIds.map((serviceId) => rows(db.rpc('attendance_member_lookup', { _church_id: context.churchId, _service_id: serviceId }))));
    const uniqueMembers = new Map<string, RawRow>();
    for (const result of lookupResults.flat()) {
      const memberId = String(result.member_id);
      uniqueMembers.set(memberId, { ...result, id: memberId, church_id: context.churchId, full_name: result.full_name, gender: 'prefer_not_to_say', member_since: '', status: 'active', created_at: '' });
    }
    memberRowsForUi = [...uniqueMembers.values()];
  }

  const staffDirectory = staffRows.map(mapStaffSummary);
  const staffNames = new Map(staffDirectory.map((staff) => [staff.userId, staff.firstName || staff.username || 'Church team']));
  const financeSummary = financeRows.map((row) => ({
    monthStart: String(row.month_start),
    incomeTotal: Number(row.income_total ?? 0),
    expenseTotal: Number(row.expense_total ?? 0),
  }));

  const profile: ChurchProfile = {
    name: String(church.name ?? context.churchName),
    location: String(church.location ?? ''),
    currency: currencyFromDatabase(String(church.currency ?? 'GHS')),
    timezone: String(church.timezone ?? 'Africa/Accra'),
  };
  const visibleMinistries = roles.some((item) => ['super_admin', 'admin', 'pastor'].includes(item))
    ? ministryRows
    : ministryRows.filter((row) => row.leader_user_id === context.userId);

  return {
    profile,
    financeSummary,
    activeMemberCount: Number(activeMemberCountResult ?? 0),
    ministries: visibleMinistries.map((row): Ministry => ({
      id: String(row.id), churchId: String(row.church_id), name: String(row.name ?? ''), description: row.description ?? undefined,
      leaderUserId: row.leader_user_id ?? undefined, isActive: Boolean(row.is_active), createdAt: String(row.created_at ?? ''), updatedAt: String(row.updated_at ?? ''),
    })),
    services: serviceRows.map((row): Service => ({
      id: String(row.id), churchId: String(row.church_id), title: String(row.title ?? ''), serviceType: String(row.service_type ?? 'Other'),
      startTime: row.start_time ? String(row.start_time).slice(0, 5) : undefined, venue: row.venue ?? undefined,
      isActive: Boolean(row.is_active), createdBy: row.created_by ?? undefined, createdAt: String(row.created_at ?? ''), updatedAt: String(row.updated_at ?? ''),
    })),
    serviceUserAssignments: serviceAssignmentRows.map((row): ServiceUserAssignment => ({
      id: String(row.id), churchId: String(row.church_id), serviceId: String(row.service_id), userId: String(row.user_id),
      isActive: Boolean(row.is_active), createdAt: String(row.created_at ?? ''),
    })),
    availableUshers: usherRows.map((row): AvailableUsher => ({
      userId: String(row.user_id), firstName: String(row.first_name ?? ''), username: String(row.username ?? ''),
    })),
    staffDirectory,
    memberStatusHistory: memberStatusRows.map(mapMemberStatusChange),
    attendanceCheckIns: attendanceIds.map((row): AttendanceCheckIn => ({
      sessionId: String(row.session_id), memberId: String(row.member_id), checkedInAt: String(row.checked_in_at ?? ''),
    })),
    inventoryItems: inventoryRows.map(mapInventory),
    editableAttendanceSessionIds,

    households: householdRows.map((row) => ({
      id: String(row.id), churchId: String(row.church_id), name: String(row.name ?? ''), address: row.address ?? undefined,
      primaryContactMemberId: row.primary_contact_member_id ?? undefined, createdAt: row.created_at ?? undefined, updatedAt: row.updated_at ?? undefined,
    })),
    members: memberRowsForUi.map((row) => mapMember(row, noteByMember.get(String(row.id)))),
    attendanceSessions: attendanceRows.map((row) => mapAttendance(row, attendanceBySession.get(String(row.id)) ?? [], context.actorName, context.userId, staffNames)),
    programmeItems: programmeRows.map(mapProgramme),
    categories: categoryRows.map(mapCategory),
    transactions: transactionRows.map((row) => mapTransaction(row, context.actorName)),
    sermons: sermonRows.map(mapSermon),
    visitors: visitorRows.map(mapVisitor),
    announcements: announcementRows.map(mapAnnouncement),
    auditLogs: auditRows.map((row) => ({
      id: String(row.id), churchId: String(row.church_id), actorUserId: row.actor_user_id ?? undefined,
      actorName: row.actor_user_id === context.userId ? context.actorName : 'Church team',
      actorRole: recognizedRoles.has(String(row.actor_role)) ? String(row.actor_role) as Role : 'viewer',
      action: String(row.action ?? ''), entity: String(row.entity_type ?? ''), entityId: String(row.entity_id ?? row.id),
      summary: String(row.summary ?? ''), metadata: row.metadata ?? undefined, occurredAt: String(row.occurred_at ?? ''),
    })),
  };
}

export function toMemberRow(member: Member, churchId: string, userId: string): RawRow {
  const genders: Record<Member['gender'], string> = { Female: 'female', Male: 'male', 'Prefer not to say': 'prefer_not_to_say' };
  return {
    id: member.id,
    church_id: churchId,
    household_id: member.householdId || null,
    full_name: member.fullName.trim(),
    gender: genders[member.gender],
    date_of_birth: member.dateOfBirth || null,
    phone: member.phone || null,
    email: member.email || null,
    address: member.address || null,
    member_since: member.memberSince,
    status: memberStatusToDatabase(member.status),
    created_by: member.createdBy || userId,
    updated_by: userId,
    archived_at: member.archivedAt || null,
  };
}

export function toProgrammeRow(item: ProgrammeItem, churchId: string, userId: string): RawRow {
  return {
    id: item.id,
    church_id: churchId,
    title: item.title.trim(),
    start_date: item.startDate,
    end_date: item.endDate || null,
    start_time: item.startTime || null,
    venue: item.venue || null,
    description: item.description || null,
    ministry_id: item.ministryId || null,
    ministry_label: item.ministry || null,
    responsible_member_id: item.responsibleMemberId || null,
    responsible_user_id: item.responsibleUserId || null,
    responsible_person: item.responsiblePerson || null,
    status: item.status.toLowerCase(),
    notification_roles: item.notificationRoles ?? rolePriority,
    created_by: item.createdBy || userId,
  };
}

export function toSermonRow(sermon: Sermon, churchId: string, userId: string): RawRow {
  return {
    id: sermon.id,
    church_id: churchId,
    sermon_date: sermon.date,
    start_time: sermon.startTime || null,
    service_id: sermon.serviceId || null,
    preacher_member_id: sermon.preacherMemberId || null,
    preacher_name: sermon.preacher.trim(),
    title: sermon.title.trim(),
    scripture_references: sermon.scriptureReferences,
    summary: sermon.summary || null,
    tags: sermon.tags,
    media_url: sermon.mediaUrl || null,
    created_by: sermon.createdBy || userId,
    updated_by: userId,
  };
}

export function toVisitorRow(visitor: Visitor, churchId: string, userId: string): RawRow {
  return {
    id: visitor.id,
    church_id: churchId,
    full_name: visitor.fullName.trim(),
    first_visit_date: visitor.visitDate,
    phone: visitor.phone || null,
    email: visitor.email || null,
    invited_by_member_id: null,
    invited_by: visitor.invitedBy || null,
    follow_up_status: visitor.followUpStatus.toLowerCase(),
    preferred_contact_method: visitor.preferredContactMethod || null,
    contact_consent: Boolean(visitor.contactConsent),
    notes: visitor.notes || null,
    converted_member_id: visitor.convertedMemberId || null,
    created_by: visitor.createdBy || userId,
  };
}

export function toAnnouncementRow(announcement: Announcement, churchId: string, userId: string): RawRow {
  const creatorId = typeof announcement.createdBy === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(announcement.createdBy)
    ? announcement.createdBy
    : userId;
  return {
    id: announcement.id,
    church_id: churchId,
    title: announcement.title.trim(),
    body: announcement.body.trim(),
    audience: announcement.audience || 'Everyone',
    audience_roles: announcement.notificationRoles ?? rolePriority,
    status: announcement.status.toLowerCase(),
    published_at: announcement.publishedAt || null,
    visible_until: announcement.expiresAt || null,
    created_by: creatorId,
  };
}

export function toFinancialRow(transaction: FinancialTransaction, churchId: string, userId: string): RawRow {
  return {
    id: transaction.id,
    church_id: churchId,
    transaction_date: transaction.date,
    transaction_type: transaction.type.toLowerCase(),
    category_id: transaction.categoryId,
    amount: transaction.amount,
    description: transaction.description.trim(),
    member_id: transaction.memberId || null,
    service_id: transaction.serviceId || null,
    recorded_by: userId,
  };
}

export function toAnnouncementStatus(status: AnnouncementStatus): string { return status.toLowerCase(); }
export function toProgrammeStatus(status: ProgrammeStatus): string { return status.toLowerCase(); }
export function toVisitorStatus(status: VisitorStatus): string { return status.toLowerCase(); }
export function toCategoryRow(category: FinancialCategory, churchId: string): RawRow {
  return { id: category.id, church_id: churchId, name: category.name.trim(), transaction_type: category.type.toLowerCase(), color: category.color, is_active: category.isActive ?? true };
}
export function toAttendanceRow(session: AttendanceSession, churchId: string, userId: string): RawRow {
  return {
    id: session.id,
    church_id: churchId,
    service_id: session.serviceId || null,
    title: session.title.trim(),
    service_type: session.serviceType || 'Sunday Service',
    service_date: session.date,
    start_time: session.startTime || null,
    venue: session.venue || null,
    responsible_person: session.responsiblePerson?.trim() || null,
    mode: session.mode,
    adults_count: session.mode === 'headcount' ? session.totalAdults : 0,
    children_count: session.mode === 'headcount' ? session.totalChildren : 0,
    visitors_count: session.visitorsCount,
    captured_by: userId,
  };
}

export function toInventoryRow(item: InventoryItem, churchId: string, userId: string): RawRow {
  return {
    id: item.id,
    church_id: churchId,
    item_name: item.itemName.trim(),
    category: item.category.trim() || 'Other',
    description: item.description?.trim() || null,
    quantity: Math.max(0, Math.floor(item.quantity)),
    item_condition: item.condition,
    item_status: item.status,
    location: item.location?.trim() || null,
    serial_number: item.serialNumber?.trim() || null,
    purchase_date: item.purchaseDate || null,
    estimated_unit_value: item.estimatedUnitValue ?? null,
    notes: item.notes?.trim() || null,
    created_by: item.createdBy || userId,
    updated_by: userId,
  };
}
