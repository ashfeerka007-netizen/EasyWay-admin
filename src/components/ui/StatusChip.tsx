import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileEdit,
  HelpCircle,
  Lock,
  PackageCheck,
  PauseCircle,
  ShoppingBag,
  Truck,
  XCircle,
} from 'lucide-react';
import type {
  MerchantRequestStatus,
  OrderLifecycleStatus,
  PaymentStatus,
  PunctualityStatus,
  TripStatus,
} from '../../types/domain';

interface BadgeSpec {
  bg: string;
  text: string;
  border: string;
  Icon: React.ComponentType<{ className?: string }>;
}

const ORDER_SPECS: Record<OrderLifecycleStatus, BadgeSpec> = {
  Draft: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', Icon: FileEdit },
  Confirmed: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', Icon: CheckCircle2 },
  Assigned: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', Icon: Truck },
  'Pickup in progress': { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', Icon: ShoppingBag },
  'Items collected': { bg: 'bg-teal-50', text: 'text-teal-800', border: 'border-teal-200', Icon: PackageCheck },
  'Out for delivery': { bg: 'bg-sky-50', text: 'text-sky-800', border: 'border-sky-200', Icon: Truck },
  Delivered: { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', Icon: CheckCircle2 },
  Closed: { bg: 'bg-emerald-900/10', text: 'text-[#15352D]', border: 'border-emerald-300', Icon: Lock },
  Hold: { bg: 'bg-amber-100', text: 'text-amber-900', border: 'border-amber-300', Icon: PauseCircle },
  Cancelled: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', Icon: XCircle },
  'Delivery failed': { bg: 'bg-red-100', text: 'text-red-800', border: 'border-red-300', Icon: AlertTriangle },
};

export function OrderStatusChip({ status }: { status: OrderLifecycleStatus }) {
  const spec = ORDER_SPECS[status] ?? {
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    Icon: HelpCircle,
  };
  const Icon = spec.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${spec.bg} ${spec.text} ${spec.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

const PAYMENT_SPECS: Record<PaymentStatus, BadgeSpec> = {
  'Estimated/Not due': { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-200', Icon: Clock },
  Due: { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', Icon: Clock },
  Reported: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', Icon: AlertTriangle },
  'Verified/Settled': { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', Icon: CheckCircle2 },
  Discrepancy: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', Icon: XCircle },
  'Refund pending': { bg: 'bg-amber-100', text: 'text-amber-900', border: 'border-amber-300', Icon: AlertTriangle },
};

export function PaymentStatusChip({ status }: { status: PaymentStatus }) {
  const spec = PAYMENT_SPECS[status];
  const Icon = spec.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${spec.bg} ${spec.text} ${spec.border}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function PunctualityChip({ status }: { status: PunctualityStatus }) {
  const map: Record<PunctualityStatus, BadgeSpec> = {
    'On track': { bg: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-200', Icon: CheckCircle2 },
    'At risk': { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-300', Icon: AlertTriangle },
    Delayed: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-300', Icon: Clock },
    'Completed late': { bg: 'bg-amber-100', text: 'text-amber-900', border: 'border-amber-300', Icon: Clock },
  };
  const spec = map[status];
  const Icon = spec.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${spec.bg} ${spec.text} ${spec.border}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function MerchantReqChip({ status }: { status: MerchantRequestStatus }) {
  const map: Record<MerchantRequestStatus, BadgeSpec> = {
    'Pending confirmation': { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', Icon: Clock },
    'Ready/Collecting': { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', Icon: ShoppingBag },
    Collected: { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', Icon: CheckCircle2 },
    Partial: { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-300', Icon: AlertTriangle },
    Unavailable: { bg: 'bg-red-50', text: 'text-red-700', border: 'border-red-200', Icon: XCircle },
    Cancelled: { bg: 'bg-slate-100', text: 'text-slate-500', border: 'border-slate-200', Icon: XCircle },
  };
  const spec = map[status];
  const Icon = spec.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${spec.bg} ${spec.text} ${spec.border}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{status}</span>
    </span>
  );
}

export function TripStatusChip({ status }: { status: TripStatus }) {
  const map: Record<TripStatus, BadgeSpec> = {
    Planned: { bg: 'bg-slate-100', text: 'text-slate-700', border: 'border-slate-300', Icon: Clock },
    Assigned: { bg: 'bg-indigo-50', text: 'text-indigo-700', border: 'border-indigo-200', Icon: Truck },
    Accepted: { bg: 'bg-blue-50', text: 'text-blue-700', border: 'border-blue-200', Icon: CheckCircle2 },
    'In progress': { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', Icon: ShoppingBag },
    Completed: { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', Icon: PackageCheck },
  };
  const spec = map[status];
  const Icon = spec.Icon;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${spec.bg} ${spec.text} ${spec.border}`}
    >
      <Icon className="h-3 w-3 shrink-0" />
      <span>{status}</span>
    </span>
  );
}
