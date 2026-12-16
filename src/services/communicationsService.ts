import type { DemoState, MessageEvent, MessageType } from '../types/domain';
import { formatINR, formatWindowIST, makeId, maskPhone } from '../utils/format';
import { createAuditEvent, getActiveActorName } from './auditService';
import { computeFinalCustomerTotal, getLatestEstimate } from './orderService';

export function buildPublicTrackingUrl(token: string): string {
  if (typeof window !== 'undefined') {
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}#/track/${token}`;
  }
  return `#/track/${token}`;
}

export function generateMerchantPurchaseMessage(
  state: DemoState,
  orderId: string,
  merchantId: string
): string {
  const order = state.orders.find((o) => o.id === orderId);
  const merchant = state.merchants.find((m) => m.id === merchantId);
  if (!order || !merchant) return '';

  const shopItems = order.items.filter((i) => i.merchantId === merchantId);
  const lines = shopItems
    .map((it, idx) => {
      const unitLabel = it.unit === 'custom' && it.customUnit ? it.customUnit : it.unit;
      const note = it.notes ? ` (${it.notes})` : '';
      return `${idx + 1}. ${it.name} — ${it.quantity} ${unitLabel}${note}`;
    })
    .join('\n');

  const pickupWindow = formatWindowIST(order.promisedWindowStartISO, order.promisedWindowEndISO);

  return [
    `*${state.settings.businessName} Purchase Request*`,
    `Order Ref: ${order.orderRef}`,
    `Shop: ${merchant.name} (Zone ${merchant.zone})`,
    `Target Pickup Window: ${pickupWindow}`,
    '',
    'Items requested (shop-only list):',
    lines,
    '',
    `Please reply with availability & total. Support: ${state.settings.supportPhone}`,
  ].join('\n');
}

export function generateCustomerMessage(
  state: DemoState,
  orderId: string,
  type: Exclude<MessageType, 'merchant_purchase' | 'offer_note_share'>,
  extraNote?: string
): string {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) return '';
  const customer = state.customers.find((c) => c.id === order.customerId);
  const est = getLatestEstimate(order);
  const finalTotal = computeFinalCustomerTotal(order);
  const etaWindow = formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO);
  const trackUrl = buildPublicTrackingUrl(order.trackingToken);

  switch (type) {
    case 'customer_ack':
      return [
        `Hello ${customer?.name ?? 'Customer'}, your ${state.settings.businessName} request *${order.orderRef}* is confirmed.`,
        `Estimated Total: ${formatINR(est.totalPaise)} (Estimate only — final amount follows actual merchant bills).`,
        `Estimated Delivery Window: ${etaWindow}`,
        `Track status: ${trackUrl}`,
        `Support: ${state.settings.supportPhone}`,
      ].join('\n');

    case 'customer_approval':
      return [
        `Hello ${customer?.name ?? 'Customer'}, update on order *${order.orderRef}*:`,
        extraNote || 'A merchant item requires price/substitution confirmation.',
        `Current Revised Estimate: ${formatINR(est.totalPaise)}`,
        `Please confirm if we should proceed. Support: ${state.settings.supportPhone}`,
      ].join('\n');

    case 'customer_eta_delay':
      return [
        `Hello ${customer?.name ?? 'Customer'}, ETA update for order *${order.orderRef}*:`,
        `Revised Delivery Window: ${etaWindow}`,
        extraNote ? `Reason: ${extraNote}` : 'Reason: Merchant preparation / local traffic update.',
        `Track live status: ${trackUrl}`,
      ].join('\n');

    case 'customer_out_for_delivery':
      return [
        `Hello ${customer?.name ?? 'Customer'}, your order *${order.orderRef}* is now *Out for Delivery*!`,
        `Expected arrival: ${etaWindow}`,
        `Amount to settle on delivery: ${formatINR(finalTotal)}`,
        `Track status: ${trackUrl}`,
      ].join('\n');

    case 'customer_final_receipt':
      return [
        `Thank you for using ${state.settings.businessName}!`,
        `Order *${order.orderRef}* delivered.`,
        `Final Amount: ${formatINR(finalTotal)} (Delivery & Service included).`,
        extraNote ? extraNote : 'Payment recorded. Reply here for any questions.',
      ].join('\n');
  }
}

export function initiateMessagePreview(
  state: DemoState,
  params: {
    orderId?: string;
    merchantId?: string;
    type: MessageType;
    recipientLabel: string;
    recipientContact: string;
    bodyText: string;
  }
): { state: DemoState; message: MessageEvent } {
  const now = state.virtualNowISO;
  const msg: MessageEvent = {
    id: makeId('msg'),
    orderId: params.orderId,
    merchantId: params.merchantId,
    type: params.type,
    recipientLabel: params.recipientLabel,
    recipientMaskedContact: maskPhone(params.recipientContact),
    bodyText: params.bodyText,
    initiatedBy: getActiveActorName(state),
    initiatedAt: now,
    status: 'previewed',
  };

  const order = params.orderId ? state.orders.find((o) => o.id === params.orderId) : undefined;
  const audit = createAuditEvent(state, {
    entityType: 'message',
    entityId: msg.id,
    entityRef: order?.orderRef ?? params.recipientLabel,
    eventType: 'whatsapp_preview_opened',
    newValue: `${params.type} -> ${params.recipientLabel} (${msg.recipientMaskedContact})`,
  });

  return {
    state: {
      ...state,
      messageEvents: [msg, ...state.messageEvents],
      auditEvents: [audit, ...state.auditEvents],
    },
    message: msg,
  };
}

export function markMessageAsSent(
  state: DemoState,
  messageId: string,
  editedBodyText?: string
): DemoState {
  const msg = state.messageEvents.find((m) => m.id === messageId);
  if (!msg) throw new Error('Message preview record not found.');
  const now = state.virtualNowISO;
  const updated: MessageEvent = {
    ...msg,
    bodyText: editedBodyText ?? msg.bodyText,
    sentAt: now,
    status: 'sent',
  };

  let orders = state.orders;
  if (msg.orderId && msg.merchantId && msg.type === 'merchant_purchase') {
    orders = orders.map((o) => {
      if (o.id !== msg.orderId) return o;
      return {
        ...o,
        merchantRequests: o.merchantRequests.map((mr) =>
          mr.merchantId === msg.merchantId ? { ...mr, lastMessageSentAt: now } : mr
        ),
      };
    });
  }

  const order = msg.orderId ? state.orders.find((o) => o.id === msg.orderId) : undefined;
  const audit = createAuditEvent(state, {
    entityType: 'message',
    entityId: msg.id,
    entityRef: order?.orderRef ?? msg.recipientLabel,
    eventType: 'whatsapp_marked_sent',
    newValue: `${msg.type} sent manually to ${msg.recipientLabel}`,
  });

  return {
    ...state,
    orders,
    messageEvents: state.messageEvents.map((m) => (m.id === messageId ? updated : m)),
    auditEvents: [audit, ...state.auditEvents],
  };
}
