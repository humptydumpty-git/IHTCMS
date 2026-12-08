import { dateOffset, dateOnly } from './format';
import type { AttendanceSession, ChurchState, FinancialCategory, InventoryItem, Member, MemberStatusChange, ProgrammeItem } from './types';

const stampAt = (days: number, hour = 9) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(hour, 15, 0, 0);
  return date.toISOString();
};

const sundayOffsets = () => {
  const weekday = new Date().getDay();
  return Array.from({ length: 8 }, (_, index) => -weekday - index * 7);
};

export function createDemoState(): ChurchState {
  const createdAt = stampAt(-1, 10);
  const households = [
    { id: 'household-1', name: 'The Mensah household', address: 'East Legon, Accra' },
    { id: 'household-2', name: 'The Owusu household', address: 'Madina, Accra' },
    { id: 'household-3', name: 'The Boateng household', address: 'Adenta, Accra' },
    { id: 'household-4', name: 'The Asante household', address: 'Dansoman, Accra' },
  ];

  const members: Member[] = [
    { id: 'member-1', fullName: 'Rev. Michael Mensah', gender: 'Male', dateOfBirth: '1978-03-14', phone: '+233 00 000 0001', email: 'm.mensah@example.org', address: 'East Legon, Accra', memberSince: dateOffset(-2750), status: 'Active', householdId: 'household-1', notes: 'Senior pastor. Follow up after the December outreach.', createdAt },
    { id: 'member-2', fullName: 'Nana Ama Owusu', gender: 'Female', dateOfBirth: '1987-06-22', phone: '+233 00 000 0002', email: 'n.owusu@example.org', address: 'Madina, Accra', memberSince: dateOffset(-1600), status: 'Active', householdId: 'household-2', createdAt },
    { id: 'member-3', fullName: 'Kojo Asante', gender: 'Male', dateOfBirth: '1991-09-03', phone: '+233 00 000 0003', email: 'k.asante@example.org', address: 'Dansoman, Accra', memberSince: dateOffset(-1330), status: 'Active', householdId: 'household-4', createdAt },
    { id: 'member-4', fullName: 'Akosua Boateng', gender: 'Female', dateOfBirth: '1984-12-12', phone: '+233 00 000 0004', email: 'a.boateng@example.org', address: 'Adenta, Accra', memberSince: dateOffset(-2100), status: 'Active', householdId: 'household-3', createdAt },
    { id: 'member-5', fullName: 'Kwame Ofori', gender: 'Male', phone: '+233 00 000 0005', email: 'k.ofori@example.org', address: 'Spintex, Accra', memberSince: dateOffset(-690), status: 'Active', createdAt },
    { id: 'member-6', fullName: 'Abigail Ofori', gender: 'Female', phone: '+233 00 000 0006', email: 'a.ofori@example.org', address: 'Spintex, Accra', memberSince: dateOffset(-640), status: 'Active', createdAt },
    { id: 'member-7', fullName: 'Yaw Agyeman', gender: 'Male', phone: '+233 00 000 0007', email: 'y.agyeman@example.org', address: 'Osu, Accra', memberSince: dateOffset(-920), status: 'Active', createdAt },
    { id: 'member-8', fullName: 'Esi Nyarko', gender: 'Female', phone: '+233 00 000 0008', email: 'e.nyarko@example.org', address: 'Achimota, Accra', memberSince: dateOffset(-430), status: 'Active', createdAt },
    { id: 'member-9', fullName: 'Daniel Kusi', gender: 'Male', phone: '+233 00 000 0009', email: 'd.kusi@example.org', address: 'Teshie, Accra', memberSince: dateOffset(-365), status: 'Active', createdAt },
    { id: 'member-10', fullName: 'Priscilla Appiah', gender: 'Female', phone: '+233 00 000 0010', email: 'p.appiah@example.org', address: 'Adabraka, Accra', memberSince: dateOffset(-740), status: 'Active', createdAt },
    { id: 'member-11', fullName: 'Samuel Tetteh', gender: 'Male', phone: '+233 00 000 0011', email: 's.tetteh@example.org', address: 'Tema Community 11', memberSince: dateOffset(-1180), status: 'Active', createdAt },
    { id: 'member-12', fullName: 'Martha Addo', gender: 'Female', phone: '+233 00 000 0012', email: 'm.addo@example.org', address: 'Nungua, Accra', memberSince: dateOffset(-530), status: 'Active', createdAt },
    { id: 'member-13', fullName: 'Josephine Kwarteng', gender: 'Female', phone: '+233 00 000 0013', email: 'j.kwarteng@example.org', address: 'Legon, Accra', memberSince: dateOffset(-150), status: 'Active', createdAt },
    { id: 'member-14', fullName: 'Peter Lartey', gender: 'Male', phone: '+233 00 000 0014', email: 'p.lartey@example.org', address: 'Kaneshie, Accra', memberSince: dateOffset(-2700), status: 'Inactive', createdAt },
    { id: 'member-15', fullName: 'Linda Quaye', gender: 'Female', phone: '+233 00 000 0015', email: 'l.quaye@example.org', address: 'Labadi, Accra', memberSince: dateOffset(-950), status: 'Transferred', createdAt },
  ];

  const attendanceSessions: AttendanceSession[] = sundayOffsets().map((offset, index) => {
    const date = dateOffset(offset);
    const isMostRecent = index === 0;
    const memberIds = members.filter((member) => member.status === 'Active').slice(0, Math.max(7, 13 - index)).map((member) => member.id);
    return {
      id: `service-${index + 1}`,
      date,
      title: index % 2 === 0 ? 'Sunday Worship Service' : 'Sunday Celebration Service',
      serviceType: 'Sunday Service',
      startTime: '09:00',
      venue: 'Main Sanctuary',
      responsiblePerson: index === 3 ? 'Guest Minister Daniel Kusi' : 'Rev. Michael Mensah',
      mode: isMostRecent ? 'headcount' : index % 3 === 0 ? 'headcount' : 'individual',
      totalAdults: 124 + (7 - index) * 8,
      totalChildren: 22 + (7 - index) * 2,
      visitorsCount: 5 + (index % 3),
      memberIds,
      capturedBy: 'Kojo Asante',
      createdAt: stampAt(offset, 11),
    };
  });

  const programmeItems: ProgrammeItem[] = [
    { id: 'programme-1', title: 'Midweek Prayer & Bible Study', startDate: dateOffset(2), startTime: '18:30', venue: 'Fellowship Hall', description: 'An evening of worship, prayer and a guided study in the Gospel of Luke.', ministry: 'Prayer Ministry', responsiblePerson: 'Rev. Michael Mensah', status: 'Planned' },
    { id: 'programme-2', title: 'Sunday Worship Service', startDate: dateOffset(5), startTime: '09:00', venue: 'Main Sanctuary', description: 'Weekly worship, communion and fellowship after service.', ministry: 'Church-wide', responsiblePerson: 'Church Admin', status: 'Planned' },
    { id: 'programme-3', title: 'Youth Connect', startDate: dateOffset(8), startTime: '16:00', venue: 'Youth Centre', description: 'A relaxed afternoon of conversation, music and encouragement for young adults.', ministry: 'Youth Ministry', responsiblePerson: 'Abigail Ofori', status: 'Planned' },
    { id: 'programme-4', title: 'Community Care Visit', startDate: dateOffset(11), startTime: '10:00', venue: 'Meeting at the church office', description: 'Small teams visit members and neighbours who have requested pastoral support.', ministry: 'Care Ministry', responsiblePerson: 'Nana Ama Owusu', status: 'Planned' },
    { id: 'programme-5', title: 'Christmas Carol & Thanksgiving', startDate: dateOffset(17), startTime: '17:00', venue: 'Main Sanctuary', description: 'A candlelight celebration with carols, thanksgiving and refreshments.', ministry: 'Church-wide', responsiblePerson: 'Akosua Boateng', status: 'Planned' },
    { id: 'programme-6', title: 'New Year Prayer Gathering', startDate: dateOffset(24), startTime: '21:00', venue: 'Main Sanctuary', description: 'Gather together in prayer and gratitude as we welcome a new year.', ministry: 'Prayer Ministry', responsiblePerson: 'Rev. Michael Mensah', status: 'Planned' },
    { id: 'programme-7', title: 'Sunday Worship Service', startDate: dateOffset(-2), startTime: '09:00', venue: 'Main Sanctuary', description: 'Weekly worship and fellowship.', ministry: 'Church-wide', responsiblePerson: 'Church Admin', status: 'Completed' },
    { id: 'programme-8', title: 'Leadership Planning Morning', startDate: dateOffset(-5), startTime: '08:30', venue: 'Fellowship Hall', description: 'Prayer and planning for the coming ministry season.', ministry: 'Leadership', responsiblePerson: 'Rev. Michael Mensah', status: 'Completed' },
  ];

  const inventoryItems: InventoryItem[] = [
    { id: 'asset-1', itemName: 'Stacking chairs', category: 'Furniture', quantity: 120, condition: 'good', status: 'available', location: 'Main Sanctuary', createdAt },
    { id: 'asset-2', itemName: 'PA loudspeakers', category: 'Audio / Visual', quantity: 2, condition: 'good', status: 'available', location: 'Worship platform', createdAt },
    { id: 'asset-3', itemName: 'Digital projector', category: 'Audio / Visual', quantity: 1, condition: 'needs_repair', status: 'maintenance', location: 'Media booth', createdAt },
    { id: 'asset-4', itemName: 'Communion trays', category: 'Worship supplies', quantity: 4, condition: 'excellent', status: 'available', location: 'Vestry cupboard', createdAt },
  ];

  const categories: FinancialCategory[] = [
    { id: 'cat-tithe', name: 'Tithes', type: 'Income', color: '#238768' },
    { id: 'cat-offering', name: 'Offerings', type: 'Income', color: '#65b895' },
    { id: 'cat-donation', name: 'Donations', type: 'Income', color: '#9bceb4' },
    { id: 'cat-other-income', name: 'Other income', type: 'Income', color: '#b9d9cd' },
    { id: 'cat-utilities', name: 'Utilities', type: 'Expense', color: '#d59d54' },
    { id: 'cat-ministry', name: 'Ministry expenses', type: 'Expense', color: '#ca795f' },
    { id: 'cat-salaries', name: 'Salaries & honoraria', type: 'Expense', color: '#bd6680' },
    { id: 'cat-maintenance', name: 'Maintenance', type: 'Expense', color: '#8a7db6' },
  ];

  const transactions = [
    { id: 'txn-1', date: dateOffset(-1), type: 'Income' as const, categoryId: 'cat-offering', amount: 3850, description: 'Sunday service offering', recordedBy: 'Akosua Boateng', serviceId: 'service-1' },
    { id: 'txn-2', date: dateOffset(-1), type: 'Income' as const, categoryId: 'cat-tithe', amount: 7240, description: 'Sunday tithes', recordedBy: 'Akosua Boateng', serviceId: 'service-1' },
    { id: 'txn-3', date: dateOffset(-2), type: 'Expense' as const, categoryId: 'cat-utilities', amount: 1360, description: 'Electricity and water', recordedBy: 'Akosua Boateng' },
    { id: 'txn-4', date: dateOffset(-4), type: 'Income' as const, categoryId: 'cat-donation', amount: 2500, description: 'Community outreach support', recordedBy: 'Akosua Boateng' },
    { id: 'txn-5', date: dateOffset(-6), type: 'Expense' as const, categoryId: 'cat-ministry', amount: 920, description: 'Youth ministry materials', recordedBy: 'Akosua Boateng' },
    { id: 'txn-6', date: dateOffset(-8), type: 'Income' as const, categoryId: 'cat-tithe', amount: 6520, description: 'Weekly tithes', recordedBy: 'Akosua Boateng' },
    { id: 'txn-7', date: dateOffset(-8), type: 'Income' as const, categoryId: 'cat-offering', amount: 3290, description: 'Sunday service offering', recordedBy: 'Akosua Boateng' },
    { id: 'txn-8', date: dateOffset(-10), type: 'Expense' as const, categoryId: 'cat-maintenance', amount: 1760, description: 'Sanctuary repairs', recordedBy: 'Akosua Boateng' },
    { id: 'txn-9', date: dateOffset(-13), type: 'Income' as const, categoryId: 'cat-donation', amount: 1800, description: 'Thanksgiving gift', recordedBy: 'Akosua Boateng', memberId: 'member-4' },
    { id: 'txn-10', date: dateOffset(-15), type: 'Expense' as const, categoryId: 'cat-salaries', amount: 4200, description: 'Guest minister honorarium', recordedBy: 'Akosua Boateng' },
    { id: 'txn-11', date: dateOffset(-19), type: 'Income' as const, categoryId: 'cat-tithe', amount: 5980, description: 'Weekly tithes', recordedBy: 'Akosua Boateng' },
    { id: 'txn-12', date: dateOffset(-22), type: 'Expense' as const, categoryId: 'cat-utilities', amount: 980, description: 'Internet and phone', recordedBy: 'Akosua Boateng' },
  ].map((transaction) => ({ ...transaction, createdAt: stampAt(-1, 14) }));

  const sermons = [
    { id: 'sermon-1', date: dateOffset(-2), startTime: '09:00', preacher: 'Rev. Michael Mensah', preacherMemberId: 'member-1', title: 'A Faith That Makes Room', scriptureReferences: ['Mark 2:1–12', 'Hebrews 11:1'], summary: 'Four friends made a way for someone who could not reach Jesus alone. Faith is active, generous and willing to carry one another.', tags: ['Faith', 'Community'] },
    { id: 'sermon-2', date: dateOffset(-9), startTime: '09:00', preacher: 'Rev. Michael Mensah', preacherMemberId: 'member-1', title: 'The Quiet Work of Hope', scriptureReferences: ['Romans 5:1–5'], summary: 'Hope is formed in patient faithfulness, even when the outcome is not yet visible.', tags: ['Hope', 'Discipleship'] },
    { id: 'sermon-3', date: dateOffset(-16), startTime: '09:00', preacher: 'Rev. Michael Mensah', preacherMemberId: 'member-1', title: 'A Table With Room', scriptureReferences: ['Luke 14:15–24'], summary: 'The invitation of God is wider than we expect. The church is called to make room for every neighbour.', tags: ['Welcome', 'Mission'] },
    { id: 'sermon-4', date: dateOffset(-23), startTime: '09:00', preacher: 'Guest Minister Daniel Kusi', preacherMemberId: 'member-9', title: 'Practising Gratitude', scriptureReferences: ['1 Thessalonians 5:16–18'], summary: 'Gratitude is a daily practice that helps us recognise grace in ordinary moments.', tags: ['Gratitude'] },
    { id: 'sermon-5', date: dateOffset(-30), startTime: '09:00', preacher: 'Rev. Michael Mensah', preacherMemberId: 'member-1', title: 'Rooted by the River', scriptureReferences: ['Psalm 1:1–3'], summary: 'A life rooted in the word can remain fruitful through every season.', tags: ['Scripture', 'Growth'] },
  ];
  const attendanceCheckIns = attendanceSessions.flatMap((session) => session.mode === 'individual'
    ? session.memberIds.map((memberId, index) => ({
      sessionId: session.id,
      memberId,
      checkedInAt: new Date(`${session.date}T${index % 4 === 0 ? '09:05:00' : index % 4 === 1 ? '08:52:00' : '08:58:00'}Z`).toISOString(),
    }))
    : []);
  const memberStatusHistory: MemberStatusChange[] = [
    ...members.map((member) => ({
      id: `baseline-${member.id}`,
      churchId: 'demo-church',
      memberId: member.id,
      previousStatus: member.id === 'member-15' ? 'Active' as const : undefined,
      newStatus: member.id === 'member-15' ? 'Active' as const : member.status,
      changedAt: stampAt(-90),
      isBaseline: true,
    })),
    {
      id: 'status-change-15', churchId: 'demo-church', memberId: 'member-15', previousStatus: 'Active',
      newStatus: 'Transferred', changedAt: stampAt(-45), isBaseline: false,
    },
  ];
  const staffDirectory = [
    { userId: 'demo-pastor', firstName: 'Michael', lastName: 'Mensah', username: 'michael.mensah', roles: ['pastor'] },
    { userId: 'demo-guest-preacher', firstName: 'Daniel', lastName: 'Kusi', username: 'daniel.kusi', roles: ['pastor'] },
    { userId: 'demo-usher', firstName: 'Kojo', lastName: 'Asante', username: 'kojo.asante', roles: ['usher'] },
    { userId: 'demo-treasurer', firstName: 'Akosua', lastName: 'Boateng', username: 'akosua.boateng', roles: ['treasurer'] },
  ];

  return {
    profile: { name: 'Grace Community Chapel', location: 'Accra, Ghana', currency: 'GHS', timezone: 'Africa/Accra' },
    households,
    members,
    attendanceSessions,
    attendanceCheckIns,
    memberStatusHistory,
    staffDirectory,
    inventoryItems,
    programmeItems,
    categories,
    transactions,
    sermons,
    visitors: [
      { id: 'visitor-1', fullName: 'Esther Nartey', visitDate: dateOffset(-2), phone: '+233 00 000 0016', email: 'e.nartey@example.org', invitedBy: 'Nana Ama Owusu', followUpStatus: 'New', notes: 'Asked about the young adults group.' },
      { id: 'visitor-2', fullName: 'Kofi Adjei', visitDate: dateOffset(-2), phone: '+233 00 000 0017', invitedBy: 'Kojo Asante', followUpStatus: 'Contacted', notes: 'Prefers a WhatsApp follow-up.' },
      { id: 'visitor-3', fullName: 'Mabel Aidoo', visitDate: dateOffset(-9), phone: '+233 00 000 0018', email: 'm.aidoo@example.org', followUpStatus: 'Connected', notes: 'Joined the midweek Bible study.' },
      { id: 'visitor-4', fullName: 'Richard Badu', visitDate: dateOffset(-16), phone: '+233 00 000 0019', invitedBy: 'Akosua Boateng', followUpStatus: 'New' },
    ],
    announcements: [
      { id: 'announce-1', title: 'Christmas Carol & Thanksgiving', body: 'Join us for an evening of carols, gratitude and fellowship on the 25th. Bring a friend and stay for refreshments after the service.', audience: 'Everyone', status: 'Published', publishedAt: stampAt(-1, 12), expiresAt: dateOffset(17), createdBy: 'Church Office' },
      { id: 'announce-2', title: 'Community care team', body: 'The next care visit is coming up soon. Volunteers can meet at the church office before we head out together.', audience: 'Care Ministry', status: 'Published', publishedAt: stampAt(-2, 10), expiresAt: dateOffset(12), createdBy: 'Nana Ama Owusu' },
      { id: 'announce-3', title: 'Year-end giving report', body: 'A transparent year-to-date finance summary will be shared with members after the final Sunday service of the month.', audience: 'Members', status: 'Draft', createdBy: 'Akosua Boateng' },
    ],
    auditLogs: [
      { id: 'audit-1', actorName: 'Akosua Boateng', actorRole: 'treasurer', action: 'Recorded', entity: 'Finance', entityId: 'txn-1', summary: 'Recorded Sunday service offering (GHS 3,850)', occurredAt: stampAt(-1, 14) },
      { id: 'audit-2', actorName: 'Kojo Asante', actorRole: 'usher', action: 'Recorded', entity: 'Attendance', entityId: 'service-1', summary: 'Captured Sunday Worship Service attendance', occurredAt: stampAt(-2, 10) },
      { id: 'audit-3', actorName: 'Church Admin', actorRole: 'admin', action: 'Updated', entity: 'Member', entityId: 'member-13', summary: 'Updated member contact details', occurredAt: stampAt(-3, 9) },
    ],
  };
}

export function sessionAttendance(session: AttendanceSession): number {
  return session.mode === 'headcount'
    ? session.totalAdults + session.totalChildren + session.visitorsCount
    : session.memberIds.length + session.visitorsCount;
}

export function activeMemberCount(members: Member[]): number {
  return members.filter((member) => member.status === 'Active').length;
}

export function thisMonthTotal(items: Array<{ date: string; amount: number }>, month = dateOnly().slice(0, 7)): number {
  return items.filter((item) => item.date.startsWith(month)).reduce((sum, item) => sum + item.amount, 0);
}
