'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { ArrowDownToLine, Box, ClipboardList, MapPin, Plus, Search, Wrench } from 'lucide-react';
import { downloadCsv } from '@/lib/csv';
import { formatMoney, formatNumber } from '@/lib/format';
import type { ChurchState, InventoryCondition, InventoryItem, InventoryStatus } from '@/lib/types';
import { Button, EmptyState, Field, Modal, PageHeading, Panel, StatCard, StatusBadge } from '@/components/ui';

interface InventoryDraft {
  itemName: string;
  category: string;
  description: string;
  quantity: number;
  condition: InventoryCondition;
  status: InventoryStatus;
  location: string;
  serialNumber: string;
  purchaseDate: string;
  estimatedUnitValue: string;
  notes: string;
}

const emptyDraft = (): InventoryDraft => ({
  itemName: '', category: 'Furniture', description: '', quantity: 1, condition: 'good', status: 'available',
  location: '', serialNumber: '', purchaseDate: '', estimatedUnitValue: '', notes: '',
});

const conditionLabel: Record<InventoryCondition, string> = {
  excellent: 'Excellent', good: 'Good', fair: 'Fair', needs_repair: 'Needs repair',
};
const statusLabel: Record<InventoryStatus, string> = {
  available: 'Available', maintenance: 'Maintenance', missing: 'Missing', disposed: 'Disposed',
};

export function Inventory({ state, canEdit, onSave }: {
  state: ChurchState;
  canEdit: boolean;
  onSave: (item: InventoryItem) => void;
}) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [draft, setDraft] = useState<InventoryDraft>(emptyDraft());

  const items = state.inventoryItems ?? [];
  const filteredItems = useMemo(() => items.filter((item) => {
    const searchText = `${item.itemName} ${item.category} ${item.location ?? ''} ${item.serialNumber ?? ''}`.toLowerCase();
    return searchText.includes(query.trim().toLowerCase()) && (statusFilter === 'All' || item.status === statusFilter);
  }).sort((a, b) => a.itemName.localeCompare(b.itemName)), [items, query, statusFilter]);
  const activeItems = items.filter((item) => item.status !== 'disposed');
  const totalUnits = activeItems.reduce((sum, item) => sum + item.quantity, 0);
  const attentionCount = activeItems.filter((item) => item.status === 'maintenance' || item.status === 'missing' || item.condition === 'needs_repair').length;
  const recordedValue = activeItems.reduce((sum, item) => sum + item.quantity * (item.estimatedUnitValue ?? 0), 0);

  const startCreate = () => { setEditing(null); setDraft(emptyDraft()); setFormOpen(true); };
  const startEdit = (item: InventoryItem) => {
    setEditing(item);
    setDraft({
      itemName: item.itemName, category: item.category, description: item.description ?? '', quantity: item.quantity,
      condition: item.condition, status: item.status, location: item.location ?? '', serialNumber: item.serialNumber ?? '',
      purchaseDate: item.purchaseDate ?? '', estimatedUnitValue: item.estimatedUnitValue == null ? '' : String(item.estimatedUnitValue), notes: item.notes ?? '',
    });
    setFormOpen(true);
  };
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const item: InventoryItem = {
      id: editing?.id ?? crypto.randomUUID(),
      itemName: draft.itemName.trim(), category: draft.category.trim() || 'Other',
      description: draft.description.trim() || undefined, quantity: Math.max(0, Math.floor(Number(draft.quantity) || 0)),
      condition: draft.condition, status: draft.status, location: draft.location.trim() || undefined,
      serialNumber: draft.serialNumber.trim() || undefined, purchaseDate: draft.purchaseDate || undefined,
      estimatedUnitValue: draft.estimatedUnitValue === '' ? undefined : Math.max(0, Number(draft.estimatedUnitValue)),
      notes: draft.notes.trim() || undefined, createdAt: editing?.createdAt ?? new Date().toISOString(),
      createdBy: editing?.createdBy, updatedAt: new Date().toISOString(),
    };
    onSave(item);
    setFormOpen(false);
  };
  const set = <K extends keyof InventoryDraft>(key: K, value: InventoryDraft[K]) => setDraft((current) => ({ ...current, [key]: value }));
  const exportItems = () => downloadCsv('ihtcms-inventory.csv', [
    ['Item', 'Category', 'Quantity', 'Condition', 'Status', 'Location', 'Serial number', 'Purchase date', 'Estimated unit value', 'Notes'],
    ...filteredItems.map((item) => [item.itemName, item.category, item.quantity, conditionLabel[item.condition], statusLabel[item.status], item.location, item.serialNumber, item.purchaseDate, item.estimatedUnitValue, item.notes]),
  ]);

  return (
    <div className="module-page">
      <PageHeading eyebrow="STEWARDSHIP & FACILITIES" title="Physical inventory" description="Count and care for church property—from chairs and instruments to sound equipment, vehicles and supplies." action={canEdit ? <Button onClick={startCreate}><Plus size={16} /> Record item</Button> : undefined} />
      <div className="stats-grid inventory-stats">
        <StatCard label="Inventory records" value={formatNumber(activeItems.length)} detail="Items not marked disposed" icon={Box} color="green" />
        <StatCard label="Units counted" value={formatNumber(totalUnits)} detail="Current recorded quantities" icon={ClipboardList} color="blue" />
        <StatCard label="Needs attention" value={formatNumber(attentionCount)} detail="Maintenance, missing or repair" icon={Wrench} color="amber" />
        <StatCard label="Recorded value" value={formatMoney(recordedValue, state.profile.currency, true)} detail="Only where a value was entered" icon={MapPin} color="violet" />
      </div>
      <Panel title="Church property register" subtitle="Keep quantities, condition and storage location current. Mark an item as missing, under maintenance or disposed instead of deleting its history." action={<Button variant="secondary" size="sm" onClick={exportItems}><ArrowDownToLine size={14} /> Export CSV</Button>} className="inventory-panel">
        <div className="toolbar inventory-toolbar">
          <label className="search-box"><Search size={15} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search item, category, location or serial" aria-label="Search inventory" /></label>
          <label className="compact-filter"><select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} aria-label="Filter inventory by status"><option>All</option>{Object.entries(statusLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></label>
        </div>
        {filteredItems.length ? <div className="table-scroll inventory-table-scroll"><table className="data-table inventory-table"><thead><tr><th>Item</th><th>Quantity</th><th>Condition</th><th>Status</th><th>Location</th><th>Est. unit value</th><th>Action</th></tr></thead><tbody>
          {filteredItems.map((item) => <tr key={item.id}>
            <td><strong>{item.itemName}</strong><small>{item.category}{item.serialNumber ? ` · ${item.serialNumber}` : ''}</small></td>
            <td>{formatNumber(item.quantity)}</td>
            <td><StatusBadge tone={item.condition}>{conditionLabel[item.condition]}</StatusBadge></td>
            <td><StatusBadge tone={item.status}>{statusLabel[item.status]}</StatusBadge></td>
            <td>{item.location || <span className="muted">Not recorded</span>}</td>
            <td>{item.estimatedUnitValue == null ? '—' : formatMoney(item.estimatedUnitValue, state.profile.currency)}</td>
            <td>{canEdit ? <button className="small-text-button" onClick={() => startEdit(item)}>Edit</button> : <span className="muted">View only</span>}</td>
          </tr>)}
        </tbody></table></div> : <EmptyState title={items.length ? 'No inventory items match' : 'No inventory recorded yet'} description={items.length ? 'Try another search or status filter.' : 'Start with the main items your church owns and where they are stored.'} icon={Box} />}
        <div className="table-footer"><span>Showing {filteredItems.length} of {items.length} records</span><span>Inventory access is limited to church leadership and finance roles.</span></div>
      </Panel>
      <div className="inventory-privacy-note"><MapPin size={15} /><span>Use approximate internal locations. Do not publish serial numbers, security-sensitive storage details or asset values outside the authorized church team.</span></div>

      <Modal open={formOpen} title={editing ? 'Update inventory item' : 'Record inventory item'} description="Use one row for a countable item type or an identifiable asset. Update the count after each stocktake." onClose={() => setFormOpen(false)} size="lg" footer={<><Button variant="secondary" onClick={() => setFormOpen(false)}>Cancel</Button><Button type="submit" form="inventory-form">{editing ? 'Save changes' : 'Save item'}</Button></>}>
        <form id="inventory-form" className="form-grid" onSubmit={submit}>
          <Field label="Item name" required className="span-2"><input value={draft.itemName} onChange={(event) => set('itemName', event.target.value)} maxLength={160} required placeholder="e.g. Stackable chairs or powered speaker" autoFocus /></Field>
          <Field label="Category" required><input value={draft.category} onChange={(event) => set('category', event.target.value)} maxLength={80} required placeholder="Furniture, audio / visual, vehicle…" /></Field>
          <Field label="Quantity" required hint="Use zero only when none remain in service."><input type="number" min="0" step="1" value={draft.quantity} onChange={(event) => set('quantity', Number(event.target.value))} required /></Field>
          <Field label="Condition"><select value={draft.condition} onChange={(event) => set('condition', event.target.value as InventoryCondition)}>{Object.entries(conditionLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></Field>
          <Field label="Status"><select value={draft.status} onChange={(event) => set('status', event.target.value as InventoryStatus)}>{Object.entries(statusLabel).map(([value, label]) => <option value={value} key={value}>{label}</option>)}</select></Field>
          <Field label="Storage location"><input value={draft.location} onChange={(event) => set('location', event.target.value)} maxLength={160} placeholder="e.g. Main hall cupboard" /></Field>
          <Field label="Serial / asset number"><input value={draft.serialNumber} onChange={(event) => set('serialNumber', event.target.value)} maxLength={120} /></Field>
          <Field label="Purchase date"><input type="date" value={draft.purchaseDate} onChange={(event) => set('purchaseDate', event.target.value)} /></Field>
          <Field label="Estimated value per unit" hint={`Optional · ${state.profile.currency}`}><input type="number" min="0" step="0.01" value={draft.estimatedUnitValue} onChange={(event) => set('estimatedUnitValue', event.target.value)} /></Field>
          <Field label="Description" className="span-2"><textarea rows={3} value={draft.description} onChange={(event) => set('description', event.target.value)} placeholder="Brand, size or identifying features" /></Field>
          <Field label="Internal notes" className="span-2"><textarea rows={3} value={draft.notes} onChange={(event) => set('notes', event.target.value)} placeholder="Condition notes, stocktake comments or repair follow-up" /></Field>
        </form>
      </Modal>
    </div>
  );
}
