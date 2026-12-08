'use client';

import { Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Banknote, CalendarDays, Clock3, HandCoins, HeartHandshake, UsersRound } from 'lucide-react';
import { canAccess } from '@/lib/permissions';
import { dateOnly, formatDate, formatMoney, formatNumber, formatShortDate, monthKey } from '@/lib/format';
import { sessionAttendance } from '@/lib/seed';
import type { ChurchState, ModuleKey, Role } from '@/lib/types';
import { Avatar, Button, Panel, StatCard, StatusBadge } from '@/components/ui';

export function Dashboard({ state, role, onNavigate, actorName, demo = true }: { state: ChurchState; role: Role; onNavigate: (module: ModuleKey) => void; actorName?: string; demo?: boolean }) {
  const today = dateOnly();
  const activeMembers = state.activeMemberCount ?? state.members.filter((member) => member.status === 'Active').length;
  const latestSession = [...state.attendanceSessions].sort((a, b) => b.date.localeCompare(a.date))[0];
  const month = monthKey(today);
  const financeMonth = state.financeSummary?.find((summary) => summary.monthStart.startsWith(month));
  const income = financeMonth?.incomeTotal ?? state.transactions.filter((item) => item.type === 'Income' && item.date.startsWith(month)).reduce((total, item) => total + item.amount, 0);
  const expenses = financeMonth?.expenseTotal ?? state.transactions.filter((item) => item.type === 'Expense' && item.date.startsWith(month)).reduce((total, item) => total + item.amount, 0);
  const upcoming = state.programmeItems.filter((item) => item.startDate >= today && item.status === 'Planned').sort((a, b) => a.startDate.localeCompare(b.startDate)).slice(0, 4);
  const latestSermons = [...state.sermons].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 3);
  const chartSessions = [...state.attendanceSessions].sort((a, b) => a.date.localeCompare(b.date)).slice(-7);
  const maxAttendance = Math.max(1, ...chartSessions.map(sessionAttendance));
  const publishedAnnouncements = state.announcements.filter((item) => item.status === 'Published').slice(0, 2);
  const canViewFinanceSummary = role === 'super_admin' || role === 'pastor' || role === 'treasurer';
  const greetingName = actorName?.trim() || (demo ? (role === 'pastor' ? 'Pastor' : role === 'treasurer' ? 'Akosua' : role === 'usher' ? 'Kojo' : 'Nana') : '');

  return (
    <div className="module-page dashboard-page">
      <div className="welcome-card">
        <div className="welcome-copy">
          <span className="welcome-overline"><span className="live-dot" /> YOUR CHURCH, IN RHYTHM</span>
          <h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 17 ? 'afternoon' : 'evening'}{greetingName ? `, ${greetingName}` : ''}</h1>
          <p>Here is the latest from your church community. Small moments of care make a lasting difference.</p>
          {(canAccess(role, 'attendance') || canAccess(role, 'programme')) && <div className="welcome-actions">
            {canAccess(role, 'attendance') && <Button onClick={() => onNavigate('attendance')}><Activity size={16} /> Record attendance</Button>}
            {canAccess(role, 'programme') && <button className="welcome-link" onClick={() => onNavigate('programme')}>View programme <ArrowRight size={15} /></button>}
          </div>}
        </div>
        <div className="welcome-art" aria-hidden="true">
          <div className="art-sun" />
          <div className="art-hill hill-back" />
          <div className="art-hill hill-front" />
          <div className="art-cross"><span /><i /></div>
          <div className="art-spark spark-one">✦</div><div className="art-spark spark-two">✦</div>
        </div>
        <div className="welcome-date"><CalendarDays size={15} /> {formatDate(today, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
      </div>

      <div className={`stats-grid ${canViewFinanceSummary ? '' : 'stats-grid-three'}`}>
        <StatCard label="Active members" value={formatNumber(activeMembers)} detail={<span className="positive-detail"><ArrowUpRight size={13} /> Growing community</span>} icon={UsersRound} color="green" />
        <StatCard label="Last service attendance" value={latestSession ? formatNumber(sessionAttendance(latestSession)) : '—'} detail={latestSession ? `Sunday · ${formatShortDate(latestSession.date)}` : 'No service recorded yet'} icon={Activity} color="blue" />
        {canViewFinanceSummary && <StatCard label="Income this month" value={formatMoney(income, state.profile.currency, true)} detail={<span>Expenses {formatMoney(expenses, state.profile.currency, true)}</span>} icon={HandCoins} color="amber" />}
        <StatCard label="Upcoming programmes" value={formatNumber(upcoming.length)} detail={upcoming[0] ? `Next · ${formatShortDate(upcoming[0].startDate)}` : 'Nothing scheduled'} icon={CalendarDays} color="violet" />
      </div>

      <div className="dashboard-grid">
        <Panel title="Attendance at a glance" subtitle="Sunday service headcount over the last 7 weeks" action={<button className="panel-link" onClick={() => onNavigate('attendance')}>Full report <ArrowRight size={14} /></button>} className="attendance-chart-panel">
          {chartSessions.length ? (
            <div className="attendance-chart" role="img" aria-label="Attendance for recent services">
              <div className="chart-y-labels"><span>{formatNumber(maxAttendance)}</span><span>{formatNumber(Math.round(maxAttendance / 2))}</span><span>0</span></div>
              <div className="chart-bars">
                {chartSessions.map((session) => {
                  const total = sessionAttendance(session);
                  return (
                    <div className="chart-bar-column" key={session.id} title={`${formatDate(session.date)} · ${formatNumber(total)} people`}>
                      <span className="chart-bar-value">{formatNumber(total)}</span>
                      <div className="chart-bar-track"><span className="chart-bar" style={{ height: `${Math.max(12, (total / maxAttendance) * 100)}%` }} /></div>
                      <small>{new Intl.DateTimeFormat('en-GH', { day: 'numeric', month: 'short' }).format(new Date(`${session.date}T12:00:00`))}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : <div className="chart-empty">Attendance records will appear here once a service is captured.</div>}
          <div className="chart-legend"><span className="legend-dot" /> Total attendance <span className="chart-footnote">Includes members, children &amp; visitors</span></div>
        </Panel>

        <Panel title="Coming up" subtitle="A little look at what is ahead" action={<button className="panel-link" onClick={() => onNavigate('programme')}>All events <ArrowRight size={14} /></button>}>
          <div className="upcoming-list">
            {upcoming.length ? upcoming.map((item) => (
              <div className="upcoming-item" key={item.id}>
                <div className="date-tile"><strong>{new Date(`${item.startDate}T12:00:00`).getDate()}</strong><small>{new Intl.DateTimeFormat('en-GH', { month: 'short' }).format(new Date(`${item.startDate}T12:00:00`))}</small></div>
                <div className="upcoming-copy"><strong>{item.title}</strong><span><Clock3 size={12} /> {item.startTime || 'Time to be confirmed'} · {item.venue || 'Venue to be confirmed'}</span></div>
              </div>
            )) : <div className="chart-empty">No upcoming programme items have been added.</div>}
          </div>
        </Panel>

        <Panel title="Recent sermons" subtitle="Messages that continue to encourage" action={<button className="panel-link" onClick={() => onNavigate('sermons')}>Sermon archive <ArrowRight size={14} /></button>}>
          <div className="sermon-preview-list">
            {latestSermons.length ? latestSermons.map((sermon) => (
              <div className="sermon-preview" key={sermon.id}>
                <div className="sermon-mark"><span>✦</span></div>
                <div><strong>{sermon.title}</strong><span>{sermon.preacher} · {formatShortDate(sermon.date)}</span></div>
              </div>
            )) : <div className="chart-empty">Your sermon archive is ready for its first message.</div>}
          </div>
        </Panel>

        <Panel title="Church notices" subtitle="A few things worth knowing" action={<button className="panel-link" onClick={() => onNavigate('announcements')}>View notices <ArrowRight size={14} /></button>}>
          <div className="notice-list">
            {publishedAnnouncements.length ? publishedAnnouncements.map((notice, index) => (
              <div className={`notice-item notice-${index}`} key={notice.id}>
                <span className="notice-icon"><HeartHandshake size={16} /></span>
                <div><strong>{notice.title}</strong><p>{notice.body}</p><small>{notice.audience} · {notice.publishedAt ? formatShortDate(notice.publishedAt.slice(0, 10)) : 'Recently'}</small></div>
              </div>
            )) : <div className="chart-empty">No published notices just yet.</div>}
          </div>
        </Panel>
      </div>

      {canViewFinanceSummary && (
        <Panel title="Stewardship snapshot" subtitle="A simple month-to-date overview — not a full accounting statement" action={<button className="panel-link" onClick={() => onNavigate(canAccess(role, 'finance') ? 'finance' : 'reports')}>{canAccess(role, 'finance') ? 'Open ledger' : 'View report'} <ArrowRight size={14} /></button>} className="stewardship-panel">
          <div className="stewardship-row">
            <div className="stewardship-amount income"><span><ArrowUpRight size={15} /> Income</span><strong>{formatMoney(income, state.profile.currency)}</strong><small>Received this month</small></div>
            <div className="stewardship-amount expense"><span><ArrowDownRight size={15} /> Expenses</span><strong>{formatMoney(expenses, state.profile.currency)}</strong><small>Recorded this month</small></div>
            <div className="stewardship-note"><span className="stat-icon amber"><Banknote size={18} /></span><p>Clear records build trust. Review entries with a second finance team member before sharing a report.</p></div>
          </div>
        </Panel>
      )}

      <div className="dashboard-footer-note"><Avatar name={state.profile.name} size="sm" /> A welcoming space to care for one another, faithfully. <StatusBadge tone={demo ? 'published' : 'connected'}>{demo ? 'Demo data' : 'Live records'}</StatusBadge></div>
    </div>
  );
}
