'use client';

import { useMemo, useState } from 'react';
import { ArrowDownToLine, BarChart3, Download, FileSpreadsheet, HandCoins, Printer, Search, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatMoney, formatNumber } from '@/lib/format';
import { sessionAttendance } from '@/lib/seed';
import type { ChurchState, MemberStatus, Role } from '@/lib/types';
import { Button, EmptyState, Field, PageHeading, Panel, StatCard } from '@/components/ui';

type TrendGranularity = 'weekly' | 'monthly' | 'yearly';
type TrendBucket = { key: string; start: string; end: string; label: string; joined: number; reactivated: number; departed: number };
type MemberPunctuality = { memberId: string; fullName: string; total: number; onTime: number; late: number };
type PersonServiceCount = { person: string; roles: string; servicesLed: number; sermons: number; sessionsRecorded: number };

function dateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function safeTimeZone(timeZone: string): string {
  try {
    new Intl.DateTimeFormat('en', { timeZone }).format(new Date());
    return timeZone;
  } catch {
    return 'Africa/Accra';
  }
}

function dateKeyInTimeZone(value: string, timeZone: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone: safeTimeZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function churchLocalEpoch(date: string, time: string, timeZone: string): number | null {
  const dateMatch = date.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = time.match(/^(\d{2}):(\d{2})/);
  if (!dateMatch || !timeMatch) return null;
  const [year, month, day] = dateMatch.slice(1).map(Number);
  const [hour, minute] = timeMatch.slice(1).map(Number);
  if (hour > 23 || minute > 59) return null;
  const target = Date.UTC(year, month - 1, day, hour, minute);
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTimeZone(timeZone), year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  let candidate = target;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const parts = formatter.formatToParts(new Date(candidate));
    const value = (type: string) => Number(parts.find((part) => part.type === type)?.value ?? 0);
    const represented = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
    candidate += target - represented;
  }
  return candidate;
}

function makeTrendBuckets(granularity: TrendGranularity, now = new Date()): TrendBucket[] {
  const buckets: TrendBucket[] = [];
  if (granularity === 'weekly') {
    const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
    currentMonday.setDate(currentMonday.getDate() - ((currentMonday.getDay() + 6) % 7));
    for (let index = 7; index >= 0; index -= 1) {
      const startDate = new Date(currentMonday);
      startDate.setDate(startDate.getDate() - index * 7);
      const endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 7);
      buckets.push({
        key: dateKey(startDate), start: dateKey(startDate), end: dateKey(endDate),
        label: new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(startDate),
        joined: 0, reactivated: 0, departed: 0,
      });
    }
    return buckets;
  }
  if (granularity === 'monthly') {
    for (let index = 11; index >= 0; index -= 1) {
      const startDate = new Date(now.getFullYear(), now.getMonth() - index, 1, 12);
      const endDate = new Date(now.getFullYear(), now.getMonth() - index + 1, 1, 12);
      buckets.push({
        key: `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}`,
        start: dateKey(startDate), end: dateKey(endDate),
        label: new Intl.DateTimeFormat('en-GH', { month: 'short' }).format(startDate),
        joined: 0, reactivated: 0, departed: 0,
      });
    }
    return buckets;
  }
  for (let index = 4; index >= 0; index -= 1) {
    const startDate = new Date(now.getFullYear() - index, 0, 1, 12);
    const endDate = new Date(now.getFullYear() - index + 1, 0, 1, 12);
    buckets.push({ key: String(startDate.getFullYear()), start: dateKey(startDate), end: dateKey(endDate), label: String(startDate.getFullYear()), joined: 0, reactivated: 0, departed: 0 });
  }
  return buckets;
}

function isBetween(value: string, start: string, end: string): boolean {
  return Boolean(value) && value >= start && value < end;
}

function activeStatus(status?: MemberStatus): boolean {
  return status === 'Active';
}

export function Reports({ state, role }: { state: ChurchState; role: Role }) {
  const canReadMemberRegister = ['super_admin', 'admin', 'pastor'].includes(role);
  const canReadFinanceEntries = role === 'super_admin' || role === 'treasurer';
  const canSeeFinance = role === 'super_admin' || role === 'treasurer' || role === 'pastor';
  const canSeePunctuality = canReadMemberRegister;
  const active = canReadMemberRegister ? state.members.filter((item) => item.status === 'Active').length : state.activeMemberCount ?? 0;
  const inactive = canReadMemberRegister ? state.members.filter((item) => item.status !== 'Active').length : 0;
  const memberTotal = canReadMemberRegister ? state.members.length : state.activeMemberCount ?? 0;
  const today = dateOnly();
  const currentMonth = today.slice(0, 7);
  const [granularity, setGranularity] = useState<TrendGranularity>('monthly');
  const [selectedMonth, setSelectedMonth] = useState(currentMonth);
  const [memberQuery, setMemberQuery] = useState('');

  const trendBuckets = useMemo(() => {
    const buckets = makeTrendBuckets(granularity);
    if (!canReadMemberRegister) return buckets;
    for (const change of state.memberStatusHistory ?? []) {
      if (change.isBaseline) continue;
      const changedDate = dateKeyInTimeZone(change.changedAt, state.profile.timezone);
      const bucket = buckets.find((item) => isBetween(changedDate, item.start, item.end));
      if (!bucket) continue;
      if (!change.previousStatus && activeStatus(change.newStatus)) bucket.joined += 1;
      else if (activeStatus(change.previousStatus) && !activeStatus(change.newStatus)) bucket.departed += 1;
      else if (change.previousStatus && !activeStatus(change.previousStatus) && activeStatus(change.newStatus)) bucket.reactivated += 1;
    }
    return buckets;
  }, [canReadMemberRegister, granularity, state.members, state.memberStatusHistory, state.profile.timezone]);

  const trendMax = Math.max(1, ...trendBuckets.map((item) => Math.abs(item.joined + item.reactivated - item.departed)));
  const attendance = [...state.attendanceSessions].sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  const maxAttendance = Math.max(1, ...attendance.map(sessionAttendance));
  const monthAttendanceSessions = (selectedMonth ? state.attendanceSessions.filter((session) => session.date.startsWith(selectedMonth)) : []).sort((a, b) => a.date.localeCompare(b.date));
  const monthAttendanceTotal = monthAttendanceSessions.reduce((sum, session) => sum + sessionAttendance(session), 0);
  const monthVisitors = monthAttendanceSessions.reduce((sum, session) => sum + session.visitorsCount, 0);
  const financeAggregate = selectedMonth ? state.financeSummary?.find((summary) => summary.monthStart.startsWith(selectedMonth)) : undefined;
  const monthIncome = canReadFinanceEntries && selectedMonth
    ? state.transactions.filter((item) => item.type === 'Income' && item.date.startsWith(selectedMonth)).reduce((sum, item) => sum + item.amount, 0)
    : financeAggregate?.incomeTotal ?? 0;
  const monthExpense = canReadFinanceEntries && selectedMonth
    ? state.transactions.filter((item) => item.type === 'Expense' && item.date.startsWith(selectedMonth)).reduce((sum, item) => sum + item.amount, 0)
    : financeAggregate?.expenseTotal ?? 0;

  const punctuality = useMemo(() => {
    const sessions = new Map(state.attendanceSessions.map((session) => [session.id, session]));
    const people = new Map<string, MemberPunctuality>();
    for (const checkIn of state.attendanceCheckIns ?? []) {
      const session = sessions.get(checkIn.sessionId);
      const member = state.members.find((item) => item.id === checkIn.memberId);
      if (!session || !member || session.mode !== 'individual') continue;
      const scheduled = churchLocalEpoch(session.date, session.startTime, state.profile.timezone);
      const checkedInAt = new Date(checkIn.checkedInAt).getTime();
      if (scheduled === null || Number.isNaN(checkedInAt)) continue;
      const row = people.get(member.id) ?? { memberId: member.id, fullName: member.fullName, total: 0, onTime: 0, late: 0 };
      row.total += 1;
      if (checkedInAt <= scheduled) row.onTime += 1;
      else row.late += 1;
      people.set(member.id, row);
    }
    return [...people.values()].sort((a, b) => b.total - a.total || a.fullName.localeCompare(b.fullName));
  }, [state.attendanceCheckIns, state.attendanceSessions, state.members, state.profile.timezone]);
  const filteredPunctuality = punctuality.filter((item) => item.fullName.toLowerCase().includes(memberQuery.trim().toLowerCase()));
  const measuredCheckIns = punctuality.reduce((sum, item) => sum + item.total, 0);
  const onTimeCheckIns = punctuality.reduce((sum, item) => sum + item.onTime, 0);
  const onTimeRate = measuredCheckIns ? Math.round(onTimeCheckIns / measuredCheckIns * 100) : 0;

  const personCounts = useMemo(() => {
    const people = new Map<string, PersonServiceCount>();
    const ensure = (name: string) => {
      const key = name.trim().toLowerCase() || 'unknown';
      const current = people.get(key) ?? { person: name.trim() || 'Unspecified', roles: '', servicesLed: 0, sermons: 0, sessionsRecorded: 0 };
      people.set(key, current);
      return current;
    };
    for (const sermon of state.sermons) if (sermon.preacher.trim()) ensure(sermon.preacher).sermons += 1;
    for (const session of state.attendanceSessions) {
      if (session.responsiblePerson?.trim()) ensure(session.responsiblePerson).servicesLed += 1;
      if (session.capturedBy.trim()) ensure(session.capturedBy).sessionsRecorded += 1;
    }
    const roleLabels: Record<string, string> = {
      super_admin: 'Super Admin', pastor: 'Pastor / Leadership', admin: 'Church Admin', treasurer: 'Treasurer',
      usher: 'Usher / Attendance', ministry_leader: 'Ministry Leader', viewer: 'Viewer',
    };
    for (const person of people.values()) {
      const identifier = person.person.trim().toLowerCase();
      const tokens = new Set(identifier.split(/\s+/).filter(Boolean));
      const staff = state.staffDirectory?.find((entry) => {
        const firstName = String(entry.firstName ?? '').trim().toLowerCase();
        const lastName = String(entry.lastName ?? '').trim().toLowerCase();
        const username = String(entry.username ?? '').trim().toLowerCase();
        return username === identifier || firstName === identifier || lastName === identifier
          || Boolean(firstName && lastName && tokens.has(firstName) && tokens.has(lastName));
      });
      person.roles = staff?.roles.map((item) => roleLabels[item] ?? item.replaceAll('_', ' ')).join(', ') ?? (person.person === 'Church team' || person.person === 'Unspecified' ? 'Not identified' : 'Service leader / preacher');
    }
    return [...people.values()].sort((a, b) => (b.servicesLed + b.sermons + b.sessionsRecorded) - (a.servicesLed + a.sermons + a.sessionsRecorded) || a.person.localeCompare(b.person));
  }, [state.attendanceSessions, state.sermons, state.staffDirectory]);

  const canSeeMemberDetails = canReadMemberRegister;
  const recentSessions = monthAttendanceSessions;
  const monthlyCsv = () => downloadCsv(`ihtcms-monthly-report-${selectedMonth}.csv`, [
    ['Month', selectedMonth], ['Total attendance', monthAttendanceTotal], ['Service records', monthAttendanceSessions.length], ['Visitors', monthVisitors],
    ...(canSeeFinance ? [['Income', monthIncome] as (string | number)[], ['Expenses', monthExpense] as (string | number)[]] : []),
    [], ['Service date', 'Service', 'Service type', 'Attendance', 'Visitors', 'Captured by'],
    ...recentSessions.map((session) => [session.date, session.title, session.serviceType, sessionAttendance(session), session.visitorsCount, session.capturedBy]),
  ]);
  const memberCsv = () => downloadCsv('ihtcms-member-attendance-punctuality.csv', [
    ['Member', 'Check-ins measured', 'On time', 'Late', 'On time rate'],
    ...punctuality.map((item) => [item.fullName, item.total, item.onTime, item.late, `${Math.round(item.onTime / item.total * 100)}%`]),
  ]);
  const personCsv = () => downloadCsv('ihtcms-service-activity-by-person.csv', [
    ['Person', 'Church role / activity', 'Services led', 'Sermons preached', 'Attendance records entered'],
    ...personCounts.map((item) => [item.person, item.roles, item.servicesLed, item.sermons, item.sessionsRecorded]),
  ]);
  const selectedMonthDate = selectedMonth ? new Date(`${selectedMonth}-01T12:00:00`) : new Date();
  const monthLabel = selectedMonth ? new Intl.DateTimeFormat('en-GH', { month: 'long', year: 'numeric' }).format(selectedMonthDate) : 'No month selected';
  const allowedMonthMax = currentMonth;

  return (
    <div className="module-page">
      <PageHeading eyebrow="INSIGHT & ACCOUNTABILITY" title="Reports" description="Explore member growth, attendance, punctuality, service activity and monthly stewardship in one place." action={<><Button variant="secondary" onClick={() => window.print()}><Printer size={15} /> Print</Button>{canSeeMemberDetails && <Button onClick={() => downloadCsv('ihtcms-members.csv', [['Name', 'Gender', 'Phone', 'Email', 'Member since', 'Status'], ...state.members.map((item) => [item.fullName, item.gender, item.phone, item.email, item.memberSince, item.status])])}><ArrowDownToLine size={15} /> Export members</Button>}</>} />
      <div className="report-date"><span><BarChart3 size={14} /> Report snapshot</span><strong>{formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong></div>
      <div className="stats-grid report-stats"><StatCard label="Active membership" value={formatNumber(active)} detail={canReadMemberRegister ? `${inactive} inactive, transferred or deceased` : 'Private member statuses are hidden'} icon={UsersRound} color="green" /><StatCard label="Average service attendance" value={formatNumber(attendance.length ? Math.round(attendance.reduce((sum, item) => sum + sessionAttendance(item), 0) / attendance.length) : 0)} detail={`Based on ${attendance.length} recent services`} icon={BarChart3} color="blue" /><StatCard label="Sermon archive" value={formatNumber(state.sermons.length)} detail={`${state.sermons.length ? new Set(state.sermons.map((sermon) => sermon.preacher)).size : 0} speaker${new Set(state.sermons.map((sermon) => sermon.preacher)).size === 1 ? '' : 's'} represented`} icon={FileSpreadsheet} color="violet" /></div>

      {canReadMemberRegister && <Panel title="Member growth and change" subtitle="New member records, reactivations and departures recorded since baseline. Older status changes are not reconstructed.">
        <div className="report-controls"><label><span>Trend interval</span><select value={granularity} onChange={(event) => setGranularity(event.target.value as TrendGranularity)}><option value="weekly">Weekly · last 8 weeks</option><option value="monthly">Monthly · last 12 months</option><option value="yearly">Yearly · last 5 years</option></select></label><span className="report-context-chip">{active} active members now</span></div>
        <div className="member-trend-chart" role="img" aria-label={`Net membership change by ${granularity.slice(0, -2)} period`}>
          <div className="member-trend-axis"><span>Growth</span><span>0</span><span>Decline</span></div>
          <div className="member-trend-periods">{trendBuckets.map((item) => {
            const net = item.joined + item.reactivated - item.departed;
            const height = Math.max(net === 0 ? 0 : 5, Math.abs(net) / trendMax * 47);
            return <div className="member-trend-period" key={item.key} title={`${item.label}: ${item.joined} joined, ${item.reactivated} returned, ${item.departed} left; net ${net}`}>
              <div className="member-trend-bar-area"><i className={net < 0 ? 'trend-negative' : net > 0 ? 'trend-positive' : 'trend-zero'} style={{ height: `${height}%` }} /></div>
              <strong className={net < 0 ? 'negative-change' : ''}>{net > 0 ? `+${net}` : net}</strong>
              <small>{item.label}</small>
            </div>;
          })}</div>
        </div>
        <div className="report-chart-foot"><span><i className="trend-positive-key" /> Joined / returned</span><span><i className="trend-negative-key" /> Departed</span><small>Net = new members + reactivated − departures. Baseline history starts with this release.</small></div>
        <div className="trend-summary-row">{trendBuckets.slice(-3).map((item) => <span key={item.key}><strong>{item.label}</strong><small>{item.joined} joined · {item.departed} departed · {item.reactivated} returned</small></span>)}</div>
      </Panel>}

      <Panel title="Monthly attendance and income" subtitle={`${monthLabel} service totals${canSeeFinance ? ' and income summary' : ''}`} action={<div className="monthly-report-actions"><Field label="Report month"><input type="month" value={selectedMonth} max={allowedMonthMax} onChange={(event) => setSelectedMonth(event.target.value)} /></Field><Button variant="secondary" size="sm" onClick={monthlyCsv}><Download size={14} /> Export month</Button></div>} className="monthly-report-panel">
        <div className={`monthly-summary-grid ${canSeeFinance ? '' : 'monthly-summary-no-finance'}`}>
          <div><span>Total people recorded</span><strong>{formatNumber(monthAttendanceTotal)}</strong><small>{formatNumber(monthVisitors)} visitor check-ins / headcounts</small></div>
          <div><span>Services recorded</span><strong>{formatNumber(monthAttendanceSessions.length)}</strong><small>Average {formatNumber(monthAttendanceSessions.length ? Math.round(monthAttendanceTotal / monthAttendanceSessions.length) : 0)} people per service</small></div>
          {canSeeFinance && <div><span>Income for month</span><strong>{formatMoney(monthIncome, state.profile.currency)}</strong><small>Expenses {formatMoney(monthExpense, state.profile.currency)}</small></div>}
        </div>
        {monthAttendanceSessions.length ? <div className="table-scroll report-month-table-scroll"><table className="data-table report-month-table"><thead><tr><th>Date</th><th>Service / event</th><th>Type</th><th>People</th><th>Visitors</th><th>Recorded by</th></tr></thead><tbody>{monthAttendanceSessions.map((session) => <tr key={session.id}><td>{formatDate(session.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td>{session.title}</td><td>{session.serviceType}</td><td>{formatNumber(sessionAttendance(session))}</td><td>{formatNumber(session.visitorsCount)}</td><td>{session.capturedBy}</td></tr>)}</tbody></table></div> : <div className="chart-empty">{selectedMonth ? `No attendance has been recorded for ${monthLabel}.` : 'Select a report month to view attendance and income totals.'}</div>}
        {canSeeFinance && <p className="monthly-report-note"><HandCoins size={14} /> Finance is a summary of non-voided ledger entries. Verify and approve figures with the church finance team before formal reporting.</p>}
      </Panel>

      {canReadMemberRegister && <div className="reports-grid">
        <Panel title="Member punctuality" subtitle="Individual check-ins compared with each service's scheduled start time">
          <div className="punctuality-overview"><div><strong>{measuredCheckIns ? `${onTimeRate}%` : '—'}</strong><span>arrived on time</span></div><small>On time means checked in at or before the recorded start time. Headcount-only services are excluded; there is no grace period.</small></div>
          <div className="toolbar punctuality-toolbar"><label className="search-box"><Search size={15} /><input value={memberQuery} onChange={(event) => setMemberQuery(event.target.value)} placeholder="Search members by name" aria-label="Search punctuality by member" /></label><Button variant="secondary" size="sm" onClick={memberCsv} disabled={!punctuality.length}><Download size={14} /> Export</Button></div>
          {filteredPunctuality.length ? <div className="table-scroll punctuality-table-scroll"><table className="data-table punctuality-table"><thead><tr><th>Member</th><th>Measured check-ins</th><th>On time</th><th>Late</th><th>Rate</th></tr></thead><tbody>{filteredPunctuality.slice(0, 100).map((item) => <tr key={item.memberId}><td>{item.fullName}</td><td>{item.total}</td><td>{item.onTime}</td><td>{item.late}</td><td><strong>{Math.round(item.onTime / item.total * 100)}%</strong></td></tr>)}</tbody></table></div> : <EmptyState title="No individual check-ins available" description="Punctuality is calculated only when check-ins have timestamps and the service start time is recorded. Headcounts do not identify people." icon={UsersRound} />}
        </Panel>

        <Panel title="Services and messages by person" subtitle="Service counts use the responsible person recorded for each session; sermons use the speaker, and attendance capture is shown separately." action={<Button variant="secondary" size="sm" onClick={personCsv} disabled={!personCounts.length}><Download size={14} /> Export</Button>}>
          {personCounts.length ? <div className="table-scroll service-person-table-scroll"><table className="data-table service-person-table"><thead><tr><th>Person</th><th>Church role / activity</th><th>Services led</th><th>Sermons preached</th><th>Attendance records entered</th></tr></thead><tbody>{personCounts.map((item) => <tr key={item.person}><td><strong>{item.person}</strong></td><td>{item.roles}</td><td>{formatNumber(item.servicesLed)}</td><td>{formatNumber(item.sermons)}</td><td>{formatNumber(item.sessionsRecorded)}</td></tr>)}</tbody></table></div> : <EmptyState title="No service activity yet" description="Service leaders, preachers and attendance-record activity will appear after the first entries are saved." icon={FileSpreadsheet} />}
          <p className="service-count-note">Service leaders are optional. Older sessions without a named leader remain unassigned; sermon speakers and attendance recorders are never assumed to be the same person.</p>
        </Panel>
      </div>}

      <div className="reports-grid">
        {canReadMemberRegister ? <Panel title="Membership mix" subtitle="Current status in the member register">
          <div className="member-report-summary"><div className="member-donut" style={{ background: `conic-gradient(#238768 0 ${(active / Math.max(1, memberTotal)) * 100}%, #d6e6df ${(active / Math.max(1, memberTotal)) * 100}% 100%)` }}><span><strong>{formatNumber(memberTotal)}</strong><small>records</small></span></div><div className="membership-legend"><span><i className="member-active" />Active <strong>{active}</strong></span><span><i className="member-other" />Other status <strong>{inactive}</strong></span><small>Review contact details as part of regular pastoral care.</small></div></div>
        </Panel> : <Panel title="Active membership" subtitle="A privacy-safe aggregate supplied by the database"><div className="member-report-summary"><div className="member-donut" style={{ background: 'conic-gradient(#238768 0 100%, #d6e6df 100% 100%)' }}><span><strong>{formatNumber(active)}</strong><small>active</small></span></div><div className="membership-legend"><span><i className="member-active" />Active members <strong>{active}</strong></span><small>Individual member records are limited to pastoral roles.</small></div></div></Panel>}
        <Panel title="Attendance trend" subtitle="Recorded people per service — latest 8 services">
          <div className="report-attendance-chart">{attendance.map((session) => <div key={session.id} className="report-attendance-column" title={`${formatDate(session.date)} · ${sessionAttendance(session)} attendees`}><strong>{formatNumber(sessionAttendance(session))}</strong><div><i style={{ height: `${Math.max(6, sessionAttendance(session) / maxAttendance * 100)}%` }} /></div><small>{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(`${session.date}T12:00:00`))}</small></div>)}</div>
          <div className="report-chart-foot"><span><i /> Attendance total</span><small>Headcount sessions are totals; check-in sessions identify members.</small></div>
        </Panel>

        <Panel title="Sermon archive" subtitle="Recent messages, ready to revisit" action={<span className="upcoming-count">{state.sermons.length} records</span>}>
          <div className="report-sermon-list">{[...state.sermons].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((sermon) => <div className="report-sermon-row" key={sermon.id}><span className="report-sermon-date">{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(`${sermon.date}T12:00:00`))}</span><div><strong>{sermon.title}</strong><small>{sermon.preacher} · {sermon.scriptureReferences[0] ?? 'No scripture listed'}</small></div></div>)}</div>
        </Panel>
      </div>
      <div className="report-note"><HandCoins size={15} /><span>Financial figures are summary snapshots; confirm entries and approvals with your finance team before formal accounting or statutory reporting.</span></div>
    </div>
  );
}
