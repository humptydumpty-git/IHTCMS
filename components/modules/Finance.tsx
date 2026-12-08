'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, ArrowDownRight, ArrowUpRight, Banknote, ChevronDown, Download, HandCoins, Plus, Search, TrendingDown, TrendingUp, Wallet } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { dateOnly, formatDate, formatMoney, formatNumber, formatShortDate } from '@/lib/format';
import type { ChurchState, FinancialTransaction, TransactionType } from '@/lib/types';
import { Button, EmptyState, Field, Modal, PageHeading, Panel, StatCard, StatusBadge } from '@/components/ui';

interface TransactionDraft { date: string; type: TransactionType; categoryId: string; amount: string; description: string; memberId: string }
const blankTransaction = (): TransactionDraft => ({ date: dateOnly(), type: 'Income', categoryId: '', amount: '', description: '', memberId: '' });

export function Finance({ state, canEdit, actorName, onAdd, mode = 'demo' }: { state: ChurchState; canEdit: boolean; actorName: string; onAdd: (transaction: FinancialTransaction) => void; mode?: 'demo' | 'production' }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [draft, setDraft] = useState<TransactionDraft>(blankTransaction());
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState('All');
  const [period, setPeriod] = useState<'month' | 'year' | 'all'>('month');
  const today = dateOnly();
  const currentMonth = today.slice(0, 7);
  const thisYear = today.slice(0, 4);
  const totals = useMemo(() => {
    const selected = state.transactions.filter((item) => period === 'all' || (period === 'month' ? item.date.startsWith(currentMonth) : item.date.startsWith(thisYear)));
    const income = selected.filter((item) => item.type === 'Income').reduce((sum, item) => sum + item.amount, 0);
    const expense = selected.filter((item) => item.type === 'Expense').reduce((sum, item) => sum + item.amount, 0);
    return { income, expense, net: income - expense, selected };
  }, [state.transactions, period, currentMonth, thisYear]);
  const visibleTransactions = [...totals.selected].filter((transaction) => {
    const category = state.categories.find((item) => item.id === transaction.categoryId)?.name ?? '';
    const text = `${transaction.description} ${category} ${transaction.recordedBy}`.toLowerCase();
    return text.includes(query.toLowerCase()) && (typeFilter === 'All' || transaction.type === typeFilter);
  }).sort((a, b) => b.date.localeCompare(a.date));
  const categoryTotals = state.categories.filter((category) => typeFilter === 'All' || category.type === typeFilter).map((category) => ({ category, total: visibleTransactions.filter((item) => item.categoryId === category.id).reduce((sum, item) => sum + item.amount, 0) })).filter((item) => item.total > 0).sort((a, b) => b.total - a.total);
  const maxCategory = Math.max(1, ...categoryTotals.map((item) => item.total));
  const categoriesForType = state.categories.filter((category) => category.type === draft.type);

  const changeType = (type: TransactionType) => {
    const nextCategory = state.categories.find((category) => category.type === type)?.id ?? '';
    setDraft((current) => ({ ...current, type, categoryId: nextCategory }));
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const transaction: FinancialTransaction = {
      id: crypto.randomUUID(),
      date: draft.date,
      type: draft.type,
      categoryId: draft.categoryId,
      amount: Number(draft.amount),
      description: draft.description.trim(),
      memberId: draft.memberId || undefined,
      recordedBy: actorName,
      createdAt: new Date().toISOString(),
    };
    onAdd(transaction);
    setModalOpen(false);
    setDraft(blankTransaction());
  };
  const exportRows = [['Date', 'Type', 'Category', 'Description', 'Amount', 'Member', 'Recorded by'], ...visibleTransactions.map((item) => [item.date, item.type, state.categories.find((category) => category.id === item.categoryId)?.name ?? '', item.description, item.amount, state.members.find((member) => member.id === item.memberId)?.fullName ?? '', item.recordedBy])];

  return (
    <div className="module-page">
      <PageHeading eyebrow="TRANSPARENCY & STEWARDSHIP" title="Finance" description="A simple income and expense ledger for clear reporting. This is not a replacement for full accounting software." action={canEdit ? <Button onClick={() => { setDraft({ ...blankTransaction(), categoryId: state.categories.find((category) => category.type === 'Income')?.id ?? '' }); setModalOpen(true); }}><Plus size={16} /> Add transaction</Button> : undefined} />
      <div className="finance-toolbar"><div className="finance-period-toggle"><span>Viewing</span><button className={period === 'month' ? 'active' : ''} onClick={() => setPeriod('month')}>This month</button><button className={period === 'year' ? 'active' : ''} onClick={() => setPeriod('year')}>Year to date</button><button className={period === 'all' ? 'active' : ''} onClick={() => setPeriod('all')}>All time</button></div><span className="finance-privacy"><Banknote size={14} /> Finance access is restricted to authorized roles</span></div>
      <div className="stats-grid finance-stats">
        <StatCard label="Income" value={formatMoney(totals.income, state.profile.currency, true)} detail={`${period === 'month' ? 'This month' : period === 'year' ? 'Year to date' : 'All time'} · ${formatNumber(totals.selected.filter((item) => item.type === 'Income').length)} entries`} icon={TrendingUp} color="green" />
        <StatCard label="Expenses" value={formatMoney(totals.expense, state.profile.currency, true)} detail={`${period === 'month' ? 'This month' : period === 'year' ? 'Year to date' : 'All time'} · ${formatNumber(totals.selected.filter((item) => item.type === 'Expense').length)} entries`} icon={TrendingDown} color="rose" />
        <StatCard label="Net balance" value={formatMoney(totals.net, state.profile.currency, true)} detail="Income less recorded expenses" icon={Wallet} color="blue" />
      </div>

      <div className="finance-layout">
        <Panel title="Transaction ledger" subtitle="Filter records and export a report for review" className="ledger-panel">
          <div className="toolbar finance-table-toolbar"><label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search transactions" /></label><label className="compact-filter"><select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} aria-label="Filter transaction type"><option>All</option><option>Income</option><option>Expense</option></select><ChevronDown size={13} /></label><Button variant="secondary" size="sm" onClick={() => downloadCsv('ihtcms-finance.csv', exportRows)}><ArrowDownToLine size={14} /> Export CSV</Button></div>
          {visibleTransactions.length ? <div className="table-scroll"><table className="data-table finance-table"><thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th>Amount</th><th>Recorded by</th></tr></thead><tbody>{visibleTransactions.map((item) => {
            const category = state.categories.find((entry) => entry.id === item.categoryId);
            const linkedMember = state.members.find((member) => member.id === item.memberId);
            return <tr key={item.id}><td>{formatDate(item.date, { day: 'numeric', month: 'short', year: 'numeric' })}</td><td><strong className="ledger-description">{item.description}</strong>{linkedMember && <small className="ledger-member">Linked to {linkedMember.fullName}</small>}</td><td><span className="category-chip"><i style={{ background: category?.color }} />{category?.name ?? 'Uncategorised'}</span></td><td><StatusBadge>{item.type}</StatusBadge></td><td className={`amount ${item.type === 'Income' ? 'income-text' : 'expense-text'}`}>{item.type === 'Income' ? '+' : '−'}{formatMoney(item.amount, state.profile.currency)}</td><td>{item.recordedBy}</td></tr>;
          })}</tbody></table></div> : <EmptyState title="No transactions found" description="Try another filter, or record the first transaction for this period." icon={HandCoins} />}
          <div className="table-footer"><span>{visibleTransactions.length} transactions shown</span><span>{mode === 'demo' ? 'Entries are saved in this browser demo. Export regularly for safekeeping.' : 'Entries are saved securely to Supabase. Export regularly for your records.'}</span></div>
        </Panel>

        <Panel title="By category" subtitle="Transaction mix in the selected period" className="category-breakdown-panel">
          {categoryTotals.length ? <div className="category-breakdown">{categoryTotals.map(({ category, total }) => <div className="category-breakdown-item" key={category.id}><div className="category-breakdown-label"><span><i style={{ background: category.color }} />{category.name}</span><strong>{formatMoney(total, state.profile.currency, true)}</strong></div><div className="category-track"><i style={{ width: `${Math.max(4, total / maxCategory * 100)}%`, background: category.color }} /></div><small>{category.type}</small></div>)}</div> : <EmptyState title="No category totals" description="Add transactions to see a useful category breakdown." icon={Banknote} />}
          <div className="finance-note"><span><Banknote size={15} /></span><p>For accountability, consider a second-person review of monthly reports and transaction exports.</p></div>
        </Panel>
      </div>

      <Modal open={modalOpen} title="Record a transaction" description="Record the date, type, category and amount. Use a short description for clear reporting." onClose={() => setModalOpen(false)} size="md" footer={<><Button variant="secondary" onClick={() => setModalOpen(false)}>Cancel</Button><Button type="submit" form="transaction-form">Save transaction</Button></>}>
        <form id="transaction-form" className="form-grid" onSubmit={submit}>
          <Field label="Transaction type" className="span-2"><div className="transaction-type-toggle"><button type="button" className={draft.type === 'Income' ? 'selected income' : ''} onClick={() => changeType('Income')}><ArrowUpRight size={16} /> Income</button><button type="button" className={draft.type === 'Expense' ? 'selected expense' : ''} onClick={() => changeType('Expense')}><ArrowDownRight size={16} /> Expense</button></div></Field>
          <Field label="Date" required><input type="date" value={draft.date} onChange={(event) => setDraft((current) => ({ ...current, date: event.target.value }))} required /></Field>
          <Field label="Amount" required><div className="amount-input"><span>{state.profile.currency}</span><input type="number" min="0.01" step="0.01" value={draft.amount} onChange={(event) => setDraft((current) => ({ ...current, amount: event.target.value }))} placeholder="0.00" required /></div></Field>
          <Field label="Category" required><select value={draft.categoryId} onChange={(event) => setDraft((current) => ({ ...current, categoryId: event.target.value }))} required><option value="">Choose category</option>{categoriesForType.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></Field>
          <Field label="Related member (optional)"><select value={draft.memberId} onChange={(event) => setDraft((current) => ({ ...current, memberId: event.target.value }))}><option value="">No member linked</option>{state.members.filter((member) => member.status === 'Active').map((member) => <option value={member.id} key={member.id}>{member.fullName}</option>)}</select></Field>
          <Field label="Description" required className="span-2"><input value={draft.description} onChange={(event) => setDraft((current) => ({ ...current, description: event.target.value }))} placeholder="e.g. Sunday service offering" required /></Field>
          <p className="form-hint span-2">This ledger supports basic income and expense tracking only. It is not double-entry bookkeeping.</p>
        </form>
      </Modal>
    </div>
  );
}
