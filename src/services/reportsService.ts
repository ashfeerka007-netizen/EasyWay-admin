import type { DemoState, Order, Paise } from '../types/domain';
import { diffMinutes, formatINR, toISTDateKey } from '../utils/format';
import {
  ACCOUNT_IDS,
  getAccountBalance,
  getMerchantPayableBalance,
  getProfitAndLoss,
  getStaffCustodyBalance,
} from './accountingService';
import { computePunctuality } from './dispatchService';
import { getLatestEstimate } from './orderService';

export interface OverviewMetrics {
  ordersTodayCount: number;
  toConfirmCount: number;
  unassignedCount: number;
  activeDeliveriesCount: number;
  delayedOrAtRiskCount: number;
  completedCount: number;
  onTimeRatePercent: number;
  verifiedCollectionsPaise: Paise;
  actualMerchantPurchasesPaise: Paise;
  realisedRevenuePaise: Paise;
  outstandingMerchantPayablePaise: Paise;
  totalStaffCashCustodyPaise: Paise;
  paymentExceptionsCount: number;
  estimatedPipelinePaise: Paise;
}

export function computeOverviewMetrics(state: DemoState, dateKey?: string): OverviewMetrics {
  const targetDate = dateKey ?? toISTDateKey(state.virtualNowISO);
  const todaysOrders = state.orders.filter((o) => toISTDateKey(o.createdAt) === targetDate);

  const toConfirmCount = state.orders.filter((o) => o.status === 'Draft').length;
  const unassignedCount = state.orders.filter((o) => o.status === 'Confirmed').length;
  const activeDeliveriesCount = state.orders.filter((o) =>
    ['Assigned', 'Pickup in progress', 'Items collected', 'Out for delivery'].includes(o.status)
  ).length;

  const delayedOrAtRiskCount = state.orders.filter((o) => {
    if (['Closed', 'Delivered', 'Cancelled'].includes(o.status)) return false;
    const p = computePunctuality(o, state.virtualNowISO);
    return p === 'Delayed' || p === 'At risk';
  }).length;

  const completedOrders = state.orders.filter(
    (o) => o.status === 'Delivered' || o.status === 'Closed'
  );
  const onTimeCompleted = completedOrders.filter(
    (o) => computePunctuality(o, state.virtualNowISO) === 'On track'
  );
  const onTimeRatePercent =
    completedOrders.length > 0
      ? Math.round((onTimeCompleted.length / completedOrders.length) * 100)
      : 100;

  const verifiedCollectionsPaise = state.receipts
    .filter((r) => r.status === 'verified')
    .reduce((s, r) => s + r.amountPaise, 0);

  const actualMerchantPurchasesPaise = state.orders.reduce(
    (sum, o) => sum + o.actualBills.reduce((bSum, b) => bSum + b.amountPaise, 0),
    0
  );

  const pnl = getProfitAndLoss(state);
  const outstandingMerchantPayablePaise = getAccountBalance(state, ACCOUNT_IDS.MERCHANT_PAYABLE);
  const totalStaffCashCustodyPaise = getAccountBalance(state, ACCOUNT_IDS.STAFF_CASH_CUSTODY);

  const paymentExceptionsCount =
    state.receipts.filter((r) => r.status === 'pending_verification' || r.status === 'rejected')
      .length +
    state.reconciliations.filter((rec) => rec.status === 'exception_unresolved').length;

  const estimatedPipelinePaise = state.orders
    .filter((o) => !['Closed', 'Delivered', 'Cancelled'].includes(o.status))
    .reduce((sum, o) => sum + getLatestEstimate(o).totalPaise, 0);

  return {
    ordersTodayCount: todaysOrders.length,
    toConfirmCount,
    unassignedCount,
    activeDeliveriesCount,
    delayedOrAtRiskCount,
    completedCount: completedOrders.length,
    onTimeRatePercent,
    verifiedCollectionsPaise,
    actualMerchantPurchasesPaise,
    realisedRevenuePaise: pnl.totalIncomePaise,
    outstandingMerchantPayablePaise,
    totalStaffCashCustodyPaise,
    paymentExceptionsCount,
    estimatedPipelinePaise,
  };
}

export function computeOperationalReports(state: DemoState) {
  const byStatus: Record<string, number> = {};
  for (const o of state.orders) {
    byStatus[o.status] = (byStatus[o.status] ?? 0) + 1;
  }

  const byCategory: Record<string, { orders: number; actualSpendPaise: Paise }> = {};
  for (const o of state.orders) {
    const seenCat = new Set<string>();
    for (const mr of o.merchantRequests) {
      const m = state.merchants.find((x) => x.id === mr.merchantId);
      const cat = m?.category ?? 'other';
      if (!byCategory[cat]) byCategory[cat] = { orders: 0, actualSpendPaise: 0 };
      if (!seenCat.has(cat)) {
        byCategory[cat].orders += 1;
        seenCat.add(cat);
      }
      const bill = o.actualBills.find((b) => b.merchantRequestId === mr.id);
      if (bill) {
        byCategory[cat].actualSpendPaise += bill.amountPaise;
      }
    }
  }

  const staffStats = state.staff.map((s) => {
    const assignedOrders = state.orders.filter((o) => o.assignedStaffId === s.id);
    const completed = assignedOrders.filter(
      (o) => o.status === 'Delivered' || o.status === 'Closed'
    );
    const onTime = completed.filter(
      (o) => computePunctuality(o, state.virtualNowISO) === 'On track'
    );
    const custodyBalancePaise = getStaffCustodyBalance(state, s.id);
    const latestRec = state.reconciliations.find((r) => r.staffId === s.id);

    return {
      staff: s,
      totalOrders: assignedOrders.length,
      completedOrders: completed.length,
      onTimePercent:
        completed.length > 0 ? Math.round((onTime.length / completed.length) * 100) : 100,
      custodyBalancePaise,
      latestVariancePaise: latestRec?.variancePaise ?? 0,
    };
  });

  const durations = state.orders
    .filter((o) => o.completedAt)
    .map((o) => diffMinutes(o.createdAt, o.completedAt!))
    .filter((m) => m >= 0);

  const avgFulfilmentMinutes =
    durations.length > 0
      ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
      : 0;

  const collectionsByMethod: Record<string, { verifiedPaise: Paise; pendingPaise: Paise }> = {};
  for (const r of state.receipts) {
    if (!collectionsByMethod[r.method]) {
      collectionsByMethod[r.method] = { verifiedPaise: 0, pendingPaise: 0 };
    }
    if (r.status === 'verified') {
      collectionsByMethod[r.method].verifiedPaise += r.amountPaise;
    } else if (r.status === 'pending_verification') {
      collectionsByMethod[r.method].pendingPaise += r.amountPaise;
    }
  }

  const merchantPayables = state.merchants
    .map((m) => ({
      merchant: m,
      payablePaise: getMerchantPayableBalance(state, m.id),
      totalActualVolumePaise: state.orders.reduce(
        (sum, o) =>
          sum +
          o.actualBills
            .filter((b) => b.merchantId === m.id)
            .reduce((bs, b) => bs + b.amountPaise, 0),
        0
      ),
    }))
    .sort((a, b) => b.payablePaise - a.payablePaise);

  return {
    byStatus,
    byCategory,
    staffStats,
    avgFulfilmentMinutes,
    collectionsByMethod,
    merchantPayables,
  };
}

export function getUrgentDispatchQueue(state: DemoState): Array<{
  order: Order;
  punctuality: string;
  issue: string;
}> {
  return state.orders
    .filter((o) => !['Closed', 'Delivered', 'Cancelled'].includes(o.status))
    .map((o) => {
      const p = computePunctuality(o, state.virtualNowISO);
      let issue = '';
      if (o.status === 'Draft') issue = 'Awaiting office confirmation';
      else if (o.status === 'Confirmed') issue = 'Unassigned — needs dispatch';
      else if (p === 'Delayed') issue = 'Promised deadline exceeded';
      else if (p === 'At risk') issue = 'Predicted ETA exceeds deadline';
      else if (o.status === 'Hold') issue = o.holdReason ?? 'Order on hold';
      else if (o.status === 'Delivery failed') issue = 'Delivery failed — requires retry';
      else if (o.paymentStatus === 'Reported') issue = 'External UPI awaiting verification';
      else issue = 'Active in progress';

      return { order: o, punctuality: p, issue };
    })
    .sort((a, b) => {
      const score = (x: typeof a) =>
        x.punctuality === 'Delayed'
          ? 0
          : x.punctuality === 'At risk'
            ? 1
            : x.order.status === 'Confirmed'
              ? 2
              : 3;
      return score(a) - score(b);
    });
}

export function exportCsvDownload(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (val: string | number) => {
    const s = String(val ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  if (typeof document === 'undefined') return csv;

  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return csv;
}

export function formatMoneyCsv(paise: Paise): string {
  return formatINR(paise, { showDecimals: true });
}
