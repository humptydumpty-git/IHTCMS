export function dateOnly(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function dateOffset(days: number, base: Date = new Date()): string {
  const date = new Date(base);
  date.setDate(date.getDate() + days);
  return dateOnly(date);
}

function parseDate(value: string): Date {
  return new Date(`${value.slice(0, 10)}T12:00:00`);
}

export function formatDate(value?: string, options?: Intl.DateTimeFormatOptions): string {
  if (!value) return '—';
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-GH', options ?? { day: 'numeric', month: 'short', year: 'numeric' }).format(date);
}

export function formatShortDate(value?: string): string {
  if (!value) return '—';
  return formatDate(value, { day: 'numeric', month: 'short' });
}

export function formatMoney(value: number, currency: string = 'GHS', compact = false): string {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency,
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
    notation: compact && Math.abs(value) >= 1000 ? 'compact' : 'standard',
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-GH').format(value);
}

export function monthKey(value: string): string {
  return value.slice(0, 7);
}

export function monthLabel(value: string): string {
  const [year, month] = value.split('-').map(Number);
  return new Intl.DateTimeFormat('en-GH', { month: 'long', year: 'numeric' }).format(new Date(year, month - 1, 1));
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase() ?? '').join('');
}

export function timeAgo(value: string): string {
  const minutes = Math.max(1, Math.floor((Date.now() - new Date(value).getTime()) / 60_000));
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? '' : 's'} ago`;
  const days = Math.floor(hours / 24);
  return `${days} day${days === 1 ? '' : 's'} ago`;
}
