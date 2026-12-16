import type { DemoState, OrderLifecycleStatus, PunctualityStatus } from '../types/domain';
import { formatISTDateTime, formatWindowIST } from '../utils/format';
import { computePunctuality } from './dispatchService';

export interface PublicTimelineStep {
  label: string;
  completed: boolean;
  current: boolean;
  timestampLabel?: string;
}

export interface PublicTrackingProjection {
  tokenState: 'valid' | 'completed' | 'expired' | 'revoked' | 'invalid';
  businessName: string;
  supportPhone: string;
  orderRef?: string;
  statusLabel?: string;
  punctuality?: PunctualityStatus;
  etaWindowLabel?: string;
  promisedWindowLabel?: string;
  lastUpdatedLabel?: string;
  timeline?: PublicTimelineStep[];
  statusMessage: string;
}

const PUBLIC_STATUS_LABELS: Record<OrderLifecycleStatus, string> = {
  Draft: 'Preparing Request',
  Confirmed: 'Request Confirmed',
  Assigned: 'Delivery Executive Assigned',
  'Pickup in progress': 'Collecting Items from Shops',
  'Items collected': 'All Items Collected',
  'Out for delivery': 'Out for Delivery',
  Delivered: 'Delivered',
  Closed: 'Delivered & Completed',
  Hold: 'Temporarily On Hold',
  Cancelled: 'Order Cancelled',
  'Delivery failed': 'Delivery Attempt Unsuccessful',
};

export function getPublicTrackingView(
  state: DemoState,
  token: string
): PublicTrackingProjection {
  const base = {
    businessName: state.settings.businessName,
    supportPhone: state.settings.supportPhone,
  };

  if (!token || !token.trim()) {
    return {
      ...base,
      tokenState: 'invalid',
      statusMessage: 'Invalid or missing tracking link.',
    };
  }

  const tokenRecord = state.trackingTokens.find((t) => t.token === token);
  if (!tokenRecord) {
    return {
      ...base,
      tokenState: 'invalid',
      statusMessage: 'This tracking reference was not found or is invalid.',
    };
  }

  if (tokenRecord.state === 'revoked') {
    return {
      ...base,
      tokenState: 'revoked',
      statusMessage: 'This tracking link has been revoked by the dispatch office.',
    };
  }

  const isExpiredByTime =
    new Date(state.virtualNowISO).getTime() > new Date(tokenRecord.expiresAt).getTime();
  if (tokenRecord.state === 'expired' || isExpiredByTime) {
    return {
      ...base,
      tokenState: 'expired',
      statusMessage: 'This tracking link has expired.',
    };
  }

  const order = state.orders.find((o) => o.id === tokenRecord.orderId);
  if (!order) {
    return {
      ...base,
      tokenState: 'invalid',
      statusMessage: 'Order record unavailable for this tracking link.',
    };
  }

  const isCompleted = order.status === 'Delivered' || order.status === 'Closed';
  const punctuality = computePunctuality(order, state.virtualNowISO);

  const stageOrder: OrderLifecycleStatus[] = [
    'Confirmed',
    'Assigned',
    'Pickup in progress',
    'Items collected',
    'Out for delivery',
    'Delivered',
  ];

  const effectiveIdx =
    order.status === 'Closed'
      ? stageOrder.length - 1
      : stageOrder.indexOf(order.status);

  const orderEvents = state.statusEvents.filter(
    (e) => e.entityType === 'order' && e.entityId === order.id
  );

  const timeline: PublicTimelineStep[] = stageOrder.map((st, idx) => {
    const matched = orderEvents.find((ev) => ev.toStatus === st);
    return {
      label: PUBLIC_STATUS_LABELS[st],
      completed: effectiveIdx >= idx && effectiveIdx !== -1,
      current:
        (order.status === 'Closed' && st === 'Delivered') || order.status === st,
      timestampLabel: matched ? formatISTDateTime(matched.changedAt) : undefined,
    };
  });

  return {
    ...base,
    tokenState: isCompleted ? 'completed' : 'valid',
    orderRef: order.orderRef,
    statusLabel: PUBLIC_STATUS_LABELS[order.status],
    punctuality,
    etaWindowLabel: formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO),
    promisedWindowLabel: formatWindowIST(order.promisedWindowStartISO, order.promisedWindowEndISO),
    lastUpdatedLabel: formatISTDateTime(order.updatedAt),
    timeline,
    statusMessage: isCompleted
      ? 'This order has been delivered.'
      : order.status === 'Hold'
        ? 'Your order is temporarily on hold. Our office will contact you shortly.'
        : order.status === 'Cancelled'
          ? 'This order has been cancelled.'
          : 'Your order is being coordinated by the Easy Way dispatch desk.',
  };
}
