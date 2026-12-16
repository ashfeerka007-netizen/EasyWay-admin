import type { Paise } from '../types/domain';

export function formatINR(paise: Paise, options?: { showDecimals?: boolean }): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  const negative = safe < 0;
  const absPaise = Math.abs(safe);
  const rupees = absPaise / 100;
  const showDecimals = options?.showDecimals ?? absPaise % 100 !== 0;

  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(rupees);

  return `${negative ? '-' : ''}₹${formatted}`;
}

export function rupeesToPaise(rupeesInput: string | number): Paise {
  const num = typeof rupeesInput === 'number' ? rupeesInput : Number.parseFloat(rupeesInput);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

export function paiseToRupeesInput(paise: Paise): string {
  const safe = Number.isFinite(paise) ? Math.round(paise) : 0;
  return (safe / 100).toFixed(safe % 100 === 0 ? 0 : 2);
}

export function formatISTTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

export function formatISTDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function formatISTDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return `${formatISTDate(iso)}, ${formatISTTime(iso)}`;
}

export function toISTDateKey(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
  return parts;
}

export function addMinutesISO(iso: string, minutes: number): string {
  const ms = new Date(iso).getTime() + minutes * 60_000;
  return new Date(ms).toISOString();
}

export function diffMinutes(fromISO: string, toISO: string): number {
  return Math.round((new Date(toISO).getTime() - new Date(fromISO).getTime()) / 60_000);
}

export function formatWindowIST(startISO: string, endISO: string): string {
  return `${formatISTTime(startISO)} – ${formatISTTime(endISO)}`;
}

export function maskPhone(phone: string): string {
  if (!phone) return '—';
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return phone;
  return `${digits.slice(0, 2)}••••${digits.slice(-4)}`;
}

export function makeId(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function formatDocRef(prefix: string, seq: number, pad = 4): string {
  return `${prefix}-${String(seq).padStart(pad, '0')}`;
}
