'use client';

import { ArrowDownToLine, ArrowUpRight, BarChart3, Download, FileSpreadsheet, HandCoins, Printer, UsersRound } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatMoney, formatNumber } from '@/lib/format';
import { sessionAttendance } from '@/lib/seed';
import type { ChurchState, Role } from '@/lib/types';
import { Button, PageHeading, Panel, StatCard } from '@/components/ui';

export function Reports({ state, role }: { state: ChurchState; role: Role }) {
  const canReadMemberRegister = ['super_admin', 'admin', 'pastor'].includes(role);
  const active = canReadMemberRegister ? state.members.filter((item) => item.status === 'Active').length : state.activeMemberCount ?? 0;
  const inactive = canReadMemberRegister ? state.members.filter((item) => item.status !== 'Active').length : 0;
  const memberTotal = canReadMemberRegister ? state.members.length : state.activeMemberCount ?? 0;
  const attendance = [...state.attendanceSessions].sort((a, b) => a.date.localeCompare(b.date)).slice(-8);
  const maxAttendance = Math.max(1, ...attendance.map(sessionAttendance));
  const monthKeys = Array.from({ length: 6 }, (_, index) => {
    const month = new Date();
    month.setDate(1);
    month.setMonth(month.getMonth() - (5 - index));
    return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
  });
  const canReadFinanceEntries = role === 'super_admin' || role === 'treasurer';
  const monthlyFinance = monthKeys.map((key) => {
    const entries = state.transactions.filter((item) => item.date.startsWith(key));
    const aggregate = state.financeSummary?.find((item) => item.monthStart.startsWith(key));
    const income = canReadFinanceEntries
      ? entries.filter((item) => item.type === 'Income').reduce((sum, item) => sum + item.amount, 0)
      : aggregate?.incomeTotal ?? 0;
    const expense = canReadFinanceEntries
      ? entries.filter((item) => item.type === 'Expense').reduce((sum, item) => sum + item.amount, 0)
      : aggregate?.expenseTotal ?? 0;
    const label = new Intl.DateTimeFormat('en-GH', { month: 'short' }).format(new Date(Number(key.slice(0, 4)), Number(key.slice(5, 7)) - 1, 1));
    return { key, label, income, expense };
  });
  const maxFinance = Math.max(1, ...monthlyFinance.flatMap((item) => [item.income, item.expense]));
  const preacherCounts = [...new Set(state.sermons.map((item) => item.preacher))].map((preacher) => ({ preacher, count: state.sermons.filter((item) => item.preacher === preacher).length })).sort((a, b) => b.count - a.count);
  const years = new Set(state.members.map((member) => member.memberSince.slice(0, 4))).size;
  const canSeeFinance = role === 'super_admin' || role === 'treasurer' || role === 'pastor';

  return (
    <div className="module-page">
      <PageHeading eyebrow="INSIGHT & ACCOUNTABILITY" title="Reports" description="A few clear snapshots to support planning, pastoral care and transparent stewardship." action={<><Button variant="secondary" onClick={() => window.print()}><Printer size={15} /> Print</Button>{canReadMemberRegister && <Button onClick={() => downloadCsv('ihtcms-members.csv', [['Name', 'Gender', 'Phone', 'Email', 'Member since', 'Status'], ...state.members.map((item) => [item.fullName, item.gender, item.phone, item.email, item.memberSince, item.status])])}><ArrowDownToLine size={15} /> Export members</Button>}</>} />
      <div className="report-date"><span><BarChart3 size={14} /> Report snapshot</span><strong>{formatDate(dateOnly(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</strong></div>
      <div className="stats-grid report-stats"><StatCard label="Active membership" value={formatNumber(active)} detail={canReadMemberRegister ? `${inactive} inactive, transferred or deceased` : 'Private member statuses are hidden'} icon={UsersRound} color="green" /><StatCard label="Average service attendance" value={formatNumber(attendance.length ? Math.round(attendance.reduce((sum, item) => sum + sessionAttendance(item), 0) / attendance.length) : 0)} detail={`Based on ${attendance.length} recent services`} icon={BarChart3} color="blue" /><StatCard label="Sermon archive" value={formatNumber(state.sermons.length)} detail={`${years} joining year${years === 1 ? '' : 's'} represented`} icon={FileSpreadsheet} color="violet" /></div>

      <div className="reports-grid">
        <Panel title="Attendance trend" subtitle="Recorded people per service — latest 8 services">
          <div className="report-attendance-chart">{attendance.map((session) => <div key={session.id} className="report-attendance-column" title={`${formatDate(session.date)} · ${sessionAttendance(session)} attendees`}><strong>{formatNumber(sessionAttendance(session))}</strong><div><i style={{ height: `${Math.max(6, sessionAttendance(session) / maxAttendance * 100)}%` }} /></div><small>{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(`${session.date}T12:00:00`))}</small></div>)}</div>
          <div className="report-chart-foot"><span><i /> Attendance total</span><small>Headcount sessions are totals; check-in sessions identify members.</small></div>
        </Panel>

        {canSeeFinance ? <Panel title="Income & expenses" subtitle="Monthly snapshot for the last 6 months" action={<button className="panel-link" onClick={() => downloadCsv('ihtcms-finance-summary.csv', [['Month', 'Income', 'Expenses', 'Net'], ...monthlyFinance.map((item) => [item.key, item.income, item.expense, item.income - item.expense])])}><Download size={14} /> Export</button>}>
          <div className="finance-report-chart">{monthlyFinance.map((item) => <div className="finance-report-month" key={item.key}><div className="finance-report-bars"><i className="income-bar" style={{ height: `${Math.max(4, item.income / maxFinance * 100)}%` }} title={`Income ${formatMoney(item.income, state.profile.currency)}`} /><i className="expense-bar" style={{ height: `${Math.max(4, item.expense / maxFinance * 100)}%` }} title={`Expenses ${formatMoney(item.expense, state.profile.currency)}`} /></div><small>{item.label}</small></div>)}</div>
          <div className="finance-chart-legend"><span><i className="income-bar" /> Income</span><span><i className="expense-bar" /> Expenses</span></div>
        </Panel> : <Panel title="Sermons by preacher" subtitle="A simple look at the archive"><div className="preacher-report-list">{preacherCounts.map((item) => <div className="preacher-report-row" key={item.preacher}><span>{item.preacher}</span><strong>{item.count}</strong><i style={{ width: `${item.count / Math.max(1, ...preacherCounts.map((entry) => entry.count)) * 100}%` }} /></div>)}</div></Panel>}

        {canReadMemberRegister ? <Panel title="Membership mix" subtitle="Current status in the member register">
          <div className="member-report-summary"><div className="member-donut" style={{ background: `conic-gradient(#238768 0 ${(active / Math.max(1, memberTotal)) * 100}%, #d6e6df ${(active / Math.max(1, memberTotal)) * 100}% 100%)` }}><span><strong>{formatNumber(memberTotal)}</strong><small>records</small></span></div><div className="membership-legend"><span><i className="member-active" />Active <strong>{active}</strong></span><span><i className="member-other" />Other status <strong>{inactive}</strong></span><small>Review contact details as part of regular pastoral care.</small></div></div>
        </Panel> : <Panel title="Active membership" subtitle="A privacy-safe aggregate supplied by the database"><div className="member-report-summary"><div className="member-donut" style={{ background: 'conic-gradient(#238768 0 100%, #d6e6df 100% 100%)' }}><span><strong>{formatNumber(active)}</strong><small>active</small></span></div><div className="membership-legend"><span><i className="member-active" />Active members <strong>{active}</strong></span><small>Individual member records are limited to pastoral roles.</small></div></div></Panel>}

        <Panel title="Sermon archive" subtitle="Recent messages, ready to revisit" action={<span className="upcoming-count">{state.sermons.length} records</span>}>
          <div className="report-sermon-list">{[...state.sermons].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4).map((sermon) => <div className="report-sermon-row" key={sermon.id}><span className="report-sermon-date">{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(`${sermon.date}T12:00:00`))}</span><div><strong>{sermon.title}</strong><small>{sermon.preacher} · {sermon.scriptureReferences[0] ?? 'No scripture listed'}</small></div><ArrowUpRight size={15} /></div>)}</div>
        </Panel>
      </div>
      <div className="report-note"><HandCoins size={15} /><span>Financial figures are simple ledger summaries only. Confirm entries and approvals with your finance team before using for formal reporting.</span></div>
    </div>
  );
}
