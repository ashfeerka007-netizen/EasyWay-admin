import type {
  Approval,
  Charge,
  DeliveryPricingRule,
  DemoState,
  EstimateVersion,
  ItemUnit,
  MerchantRequest,
  MerchantRequestStatus,
  Order,
  OrderItem,
  OrderLifecycleStatus,
  Paise,
  SubstitutionPreference,
  ZoneId,
} from '../types/domain';
import { addMinutesISO, formatDocRef, makeId, rupeesToPaise } from '../utils/format';
import { createAuditEvent, getActiveActorName } from './auditService';

export const ORDER_TRANSITIONS: Record<OrderLifecycleStatus, OrderLifecycleStatus[]> = {
  Draft: ['Confirmed', 'Hold', 'Cancelled'],
  Confirmed: ['Assigned', 'Hold', 'Cancelled'],
  Assigned: ['Pickup in progress', 'Confirmed', 'Hold', 'Cancelled'],
  'Pickup in progress': ['Items collected', 'Hold', 'Cancelled', 'Delivery failed'],
  'Items collected': ['Out for delivery', 'Hold', 'Delivery failed'],
  'Out for delivery': ['Delivered', 'Delivery failed', 'Hold'],
  Delivered: ['Closed', 'Hold'],
  Closed: [],
  Hold: ['Confirmed', 'Assigned', 'Pickup in progress', 'Out for delivery', 'Cancelled'],
  Cancelled: [],
  'Delivery failed': ['Confirmed', 'Out for delivery', 'Cancelled'],
};

export const MERCHANT_REQUEST_TRANSITIONS: Record<MerchantRequestStatus, MerchantRequestStatus[]> = {
  'Pending confirmation': ['Ready/Collecting', 'Collected', 'Partial', 'Unavailable', 'Cancelled'],
  'Ready/Collecting': ['Collected', 'Partial', 'Unavailable', 'Cancelled'],
  Collected: ['Partial'],
  Partial: ['Collected', 'Cancelled'],
  Unavailable: ['Pending confirmation', 'Cancelled'],
  Cancelled: [],
};

export function canTransitionOrder(from: OrderLifecycleStatus, to: OrderLifecycleStatus): boolean {
  return ORDER_TRANSITIONS[from]?.includes(to) ?? false;
}

export function canTransitionMerchantRequest(
  from: MerchantRequestStatus,
  to: MerchantRequestStatus
): boolean {
  return MERCHANT_REQUEST_TRANSITIONS[from]?.includes(to) ?? false;
}

export interface DraftOrderItemInput {
  id?: string;
  merchantId: string;
  name: string;
  quantity: number;
  unit: ItemUnit;
  customUnit?: string;
  estimatedUnitRatePaise: Paise;
  notes?: string;
  substitutionPreference: SubstitutionPreference;
}

export interface OrderEstimateSummary {
  itemsSubtotalPaise: Paise;
  merchantSubtotals: Record<string, Paise>;
  deliveryChargePaise: Paise;
  serviceChargePaise: Paise;
  markupPaise: Paise;
  discountPaise: Paise;
  totalPaise: Paise;
}

export function computeDeliveryChargePaise(
  state: DemoState,
  zone: ZoneId,
  rule: DeliveryPricingRule,
  manualChargePaise?: Paise,
  distanceKmOverride?: number
): Paise {
  if (rule === 'fixed') return state.settings.fixedDeliveryChargePaise;
  if (rule === 'manual') return Math.max(0, manualChargePaise ?? 0);
  if (rule === 'distance') {
    const km = Math.max(1, distanceKmOverride ?? 2);
    return Math.round(km * state.settings.perKmRatePaise);
  }
  const zoneObj = state.settings.zones.find((z) => z.id === zone);
  return zoneObj ? zoneObj.defaultDeliveryChargePaise : state.settings.fixedDeliveryChargePaise;
}

export function calculateOrderEstimate(
  items: DraftOrderItemInput[],
  charges: Charge
): OrderEstimateSummary {
  const merchantSubtotals: Record<string, Paise> = {};
  let itemsSubtotalPaise = 0;

  for (const item of items) {
    const lineTotal = Math.round(item.quantity * item.estimatedUnitRatePaise);
    itemsSubtotalPaise += lineTotal;
    merchantSubtotals[item.merchantId] = (merchantSubtotals[item.merchantId] ?? 0) + lineTotal;
  }

  const totalPaise = Math.max(
    0,
    itemsSubtotalPaise +
      charges.deliveryChargePaise +
      charges.serviceChargePaise +
      charges.markupPaise -
      charges.discountPaise
  );

  return {
    itemsSubtotalPaise,
    merchantSubtotals,
    deliveryChargePaise: charges.deliveryChargePaise,
    serviceChargePaise: charges.serviceChargePaise,
    markupPaise: charges.markupPaise,
    discountPaise: charges.discountPaise,
    totalPaise,
  };
}

export interface ParsedWhatsAppLine {
  name: string;
  quantity: number;
  unit: ItemUnit;
  estimatedUnitRatePaise: Paise;
  suggestedCategory: 'groceries' | 'fish' | 'meat' | 'vegetables' | 'bakery' | 'other';
}

export function parseWhatsAppShoppingList(rawText: string): ParsedWhatsAppLine[] {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim().replace(/^[-•*\d.)]+\s*/, ''))
    .filter(Boolean);

  return lines.map((line) => {
    const lower = line.toLowerCase();
    let suggestedCategory: ParsedWhatsAppLine['suggestedCategory'] = 'groceries';
    if (/fish|sardine|mathi|മത്തി|അയല|mackerel|prawns|seer|tuna/.test(lower)) {
      suggestedCategory = 'fish';
    } else if (/chicken|beef|mutton|meat|ഇറച്ചി/.test(lower)) {
      suggestedCategory = 'meat';
    } else if (/tomato|onion|carrot|banana|veg|പച്ചക്കറി|chilli|potato/.test(lower)) {
      suggestedCategory = 'vegetables';
    } else if (/bread|cake|bun|puffs|bakery/.test(lower)) {
      suggestedCategory = 'bakery';
    }

    const qtyMatch = line.match(/(\d+(?:\.\d+)?)\s*(kg|g|pcs|pack|l|litre|liter)/i);
    const priceMatch = line.match(/(?:₹|rs\.?|inr)\s*(\d+(?:\.\d+)?)/i);
    const quantity = qtyMatch ? Number.parseFloat(qtyMatch[1]) : 1;
    let unit: ItemUnit = 'pcs';
    if (qtyMatch) {
      const u = qtyMatch[2].toLowerCase();
      if (u === 'kg') unit = 'kg';
      else if (u === 'g') unit = 'g';
      else if (u === 'pack') unit = 'pack';
      else if (u === 'l' || u === 'litre' || u === 'liter') unit = 'L';
      else unit = 'pcs';
    }
    const cleanName = line
      .replace(/(?:₹|rs\.?|inr)\s*\d+(?:\.\d+)?/gi, '')
      .replace(/\s{2,}/g, ' ')
      .trim();

    return {
      name: cleanName || line,
      quantity: quantity > 0 ? quantity : 1,
      unit,
      estimatedUnitRatePaise: priceMatch ? rupeesToPaise(priceMatch[1]) : 0,
      suggestedCategory,
    };
  });
}

export interface CreateOrderInput {
  customerId: string;
  addressId: string;
  source: 'whatsapp' | 'telephone';
  sourceMessageText: string;
  sourceAttachmentId?: string;
  specialInstructions: string;
  handlingNeeds?: string[];
  items: DraftOrderItemInput[];
  charges: Charge;
  promisedWindowStartISO: string;
  promisedWindowEndISO: string;
  confirmImmediately: boolean;
  estimateReason?: string;
}

export function validateOrderInput(state: DemoState, input: CreateOrderInput): string | null {
  const customer = state.customers.find((c) => c.id === input.customerId);
  if (!customer) return 'Select a valid customer.';
  const address = customer.addresses.find((a) => a.id === input.addressId);
  if (!address) return 'Select a valid customer delivery address.';
  if (!input.items || input.items.length === 0) return 'Add at least one item line.';

  for (const item of input.items) {
    if (!item.name.trim()) return 'Every item line must have an item description.';
    if (!item.merchantId || !state.merchants.some((m) => m.id === item.merchantId)) {
      return `Item "${item.name}" must be assigned to one valid merchant.`;
    }
    if (!Number.isFinite(item.quantity) || item.quantity <= 0) {
      return `Item "${item.name}" must have a positive quantity.`;
    }
    if (!Number.isFinite(item.estimatedUnitRatePaise) || item.estimatedUnitRatePaise < 0) {
      return `Item "${item.name}" cannot have a negative estimated rate.`;
    }
  }

  if (
    input.charges.deliveryChargePaise < 0 ||
    input.charges.serviceChargePaise < 0 ||
    input.charges.markupPaise < 0 ||
    input.charges.discountPaise < 0
  ) {
    return 'Charges and discounts cannot be negative.';
  }

  const startMs = new Date(input.promisedWindowStartISO).getTime();
  const endMs = new Date(input.promisedWindowEndISO).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs) || endMs <= startMs) {
    return 'Promised delivery window end must be after start.';
  }

  return null;
}

export function createOrder(
  state: DemoState,
  input: CreateOrderInput
): { state: DemoState; order: Order } {
  const error = validateOrderInput(state, input);
  if (error) throw new Error(error);

  const customer = state.customers.find((c) => c.id === input.customerId)!;
  const address = customer.addresses.find((a) => a.id === input.addressId)!;
  const orderId = makeId('ord');
  const seq = state.nextOrderSeq;
  const orderRef = formatDocRef('EW', seq, 4);
  const trackingToken = `ewtrk_${seq}_${makeId('').slice(-6)}`;
  const now = state.virtualNowISO;

  const builtItems: OrderItem[] = input.items.map((it) => ({
    id: it.id ?? makeId('itm'),
    orderId,
    merchantId: it.merchantId,
    name: it.name.trim(),
    quantity: it.quantity,
    unit: it.unit,
    customUnit: it.customUnit,
    estimatedUnitRatePaise: Math.round(it.estimatedUnitRatePaise),
    estimatedLineTotalPaise: Math.round(it.quantity * it.estimatedUnitRatePaise),
    notes: it.notes,
    substitutionPreference: it.substitutionPreference,
    checklistStatus: 'pending',
  }));

  const summary = calculateOrderEstimate(input.items, input.charges);

  const merchantIds = Array.from(new Set(builtItems.map((i) => i.merchantId)));
  const merchantRequests: MerchantRequest[] = merchantIds.map((mId) => ({
    id: makeId('mreq'),
    orderId,
    merchantId: mId,
    status: 'Pending confirmation',
    estimatedSubtotalPaise: summary.merchantSubtotals[mId] ?? 0,
  }));

  const estimateVersion: EstimateVersion = {
    version: 1,
    createdAt: now,
    createdBy: getActiveActorName(state),
    itemsSubtotalPaise: summary.itemsSubtotalPaise,
    charges: { ...input.charges },
    totalPaise: summary.totalPaise,
    reason: input.estimateReason ?? 'Initial customer request estimate',
    itemSnapshots: builtItems.map((it) => ({
      itemId: it.id,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit === 'custom' && it.customUnit ? it.customUnit : it.unit,
      merchantId: it.merchantId,
      estimatedLineTotalPaise: it.estimatedLineTotalPaise,
    })),
  };

  const status: OrderLifecycleStatus = input.confirmImmediately ? 'Confirmed' : 'Draft';

  const order: Order = {
    id: orderId,
    orderRef,
    customerId: customer.id,
    addressId: address.id,
    zone: address.zone,
    source: input.source,
    sourceMessageText: input.sourceMessageText,
    sourceAttachmentId: input.sourceAttachmentId,
    status,
    paymentStatus: 'Estimated/Not due',
    specialInstructions: input.specialInstructions,
    handlingNeeds: input.handlingNeeds ?? [],
    items: builtItems,
    merchantRequests,
    estimateVersions: [estimateVersion],
    currentEstimateVersion: 1,
    charges: { ...input.charges },
    actualBills: [],
    approvals: [],
    promisedWindowStartISO: input.promisedWindowStartISO,
    promisedWindowEndISO: input.promisedWindowEndISO,
    promisedDeadlineISO: input.promisedWindowEndISO,
    currentEtaStartISO: input.promisedWindowStartISO,
    currentEtaEndISO: input.promisedWindowEndISO,
    trackingToken,
    createdBy: getActiveActorName(state),
    createdAt: now,
    updatedAt: now,
  };

  const tokenRecord = {
    token: trackingToken,
    orderId,
    state: 'active' as const,
    createdAt: now,
    expiresAt: addMinutesISO(now, 60 * 48),
  };

  const statusEvent = {
    id: makeId('stev'),
    entityType: 'order' as const,
    entityId: orderId,
    fromStatus: 'New',
    toStatus: status,
    changedBy: getActiveActorName(state),
    changedAt: now,
    reason: input.confirmImmediately ? 'Order entered and confirmed' : 'Saved as draft',
  };

  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: orderId,
    entityRef: orderRef,
    eventType: input.confirmImmediately ? 'order_created_confirmed' : 'order_draft_created',
    newValue: `Estimate ₹${(summary.totalPaise / 100).toFixed(2)} (${merchantIds.length} merchant${merchantIds.length > 1 ? 's' : ''})`,
  });

  const nextState: DemoState = {
    ...state,
    nextOrderSeq: seq + 1,
    orders: [order, ...state.orders],
    trackingTokens: [tokenRecord, ...state.trackingTokens],
    statusEvents: [statusEvent, ...state.statusEvents],
    auditEvents: [audit, ...state.auditEvents],
  };

  return { state: nextState, order };
}

export function confirmDraftOrder(state: DemoState, orderId: string): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!canTransitionOrder(order.status, 'Confirmed')) {
    throw new Error(`Cannot confirm order from status "${order.status}".`);
  }
  const now = state.virtualNowISO;
  const updated: Order = {
    ...order,
    status: 'Confirmed',
    updatedAt: now,
  };
  const statusEvent = {
    id: makeId('stev'),
    entityType: 'order' as const,
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'Confirmed',
    changedBy: getActiveActorName(state),
    changedAt: now,
    reason: 'Confirmed by office',
  };
  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'order_confirmed',
    previousValue: order.status,
    newValue: 'Confirmed',
  });
  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updated : o)),
    statusEvents: [statusEvent, ...state.statusEvents],
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function reviseOrderEstimate(
  state: DemoState,
  orderId: string,
  items: DraftOrderItemInput[],
  charges: Charge,
  reason: string,
  customerContactedBy?: string
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (order.status === 'Closed' || order.status === 'Cancelled') {
    throw new Error(`Cannot revise estimate on a ${order.status} order.`);
  }
  if (!reason.trim()) throw new Error('A revision reason is required.');

  const builtItems: OrderItem[] = items.map((it) => {
    const existing = order.items.find((old) => old.id === it.id);
    return {
      id: it.id ?? makeId('itm'),
      orderId: order.id,
      merchantId: it.merchantId,
      name: it.name.trim(),
      quantity: it.quantity,
      unit: it.unit,
      customUnit: it.customUnit,
      estimatedUnitRatePaise: Math.round(it.estimatedUnitRatePaise),
      estimatedLineTotalPaise: Math.round(it.quantity * it.estimatedUnitRatePaise),
      actualQuantity: existing?.actualQuantity,
      actualUnitRatePaise: existing?.actualUnitRatePaise,
      actualLineTotalPaise: existing?.actualLineTotalPaise,
      notes: it.notes,
      substitutionPreference: it.substitutionPreference,
      checklistStatus: existing?.checklistStatus ?? 'pending',
      substitutionNote: existing?.substitutionNote,
    };
  });

  const summary = calculateOrderEstimate(items, charges);
  const newVersionNum = order.currentEstimateVersion + 1;
  const now = state.virtualNowISO;

  const newVersion: EstimateVersion = {
    version: newVersionNum,
    createdAt: now,
    createdBy: getActiveActorName(state),
    itemsSubtotalPaise: summary.itemsSubtotalPaise,
    charges: { ...charges },
    totalPaise: summary.totalPaise,
    reason,
    itemSnapshots: builtItems.map((it) => ({
      itemId: it.id,
      name: it.name,
      quantity: it.quantity,
      unit: it.unit === 'custom' && it.customUnit ? it.customUnit : it.unit,
      merchantId: it.merchantId,
      estimatedLineTotalPaise: it.estimatedLineTotalPaise,
    })),
  };

  // Sync merchant requests preserving existing statuses
  const merchantIds = Array.from(new Set(builtItems.map((i) => i.merchantId)));
  const updatedRequests: MerchantRequest[] = merchantIds.map((mId) => {
    const existing = order.merchantRequests.find((r) => r.merchantId === mId);
    if (existing) {
      return {
        ...existing,
        estimatedSubtotalPaise: summary.merchantSubtotals[mId] ?? 0,
      };
    }
    return {
      id: makeId('mreq'),
      orderId: order.id,
      merchantId: mId,
      status: 'Pending confirmation',
      estimatedSubtotalPaise: summary.merchantSubtotals[mId] ?? 0,
    };
  });

  const prevVersion = order.estimateVersions[order.estimateVersions.length - 1];
  const approval: Approval = {
    id: makeId('appr'),
    orderId: order.id,
    type: 'price_change',
    description: `Estimate revised from v${order.currentEstimateVersion} to v${newVersionNum}`,
    previousAmountPaise: prevVersion?.totalPaise,
    newAmountPaise: summary.totalPaise,
    contactedCustomerBy: customerContactedBy ?? getActiveActorName(state),
    approved: true,
    reason,
    timestamp: now,
  };

  const updatedOrder: Order = {
    ...order,
    items: builtItems,
    merchantRequests: updatedRequests,
    charges: { ...charges },
    estimateVersions: [...order.estimateVersions, newVersion],
    currentEstimateVersion: newVersionNum,
    approvals: [approval, ...order.approvals],
    updatedAt: now,
  };

  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'estimate_revised',
    previousValue: prevVersion ? `v${prevVersion.version}: ₹${(prevVersion.totalPaise / 100).toFixed(2)}` : undefined,
    newValue: `v${newVersionNum}: ₹${(summary.totalPaise / 100).toFixed(2)}`,
    reason,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function recordOrderApproval(
  state: DemoState,
  orderId: string,
  approvalInput: Omit<Approval, 'id' | 'orderId' | 'timestamp'>
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!approvalInput.reason.trim()) throw new Error('Approval reason is required.');

  const now = state.virtualNowISO;
  const approval: Approval = {
    ...approvalInput,
    id: makeId('appr'),
    orderId,
    timestamp: now,
  };

  const updatedOrder: Order = {
    ...order,
    approvals: [approval, ...order.approvals],
    updatedAt: now,
  };

  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: approval.approved ? 'customer_approval_recorded' : 'customer_approval_rejected',
    newValue: `${approval.type}: ${approval.description}`,
    reason: approval.reason,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function transitionOrderStatus(
  state: DemoState,
  orderId: string,
  toStatus: OrderLifecycleStatus,
  reason?: string
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!canTransitionOrder(order.status, toStatus)) {
    throw new Error(`Invalid order status transition from "${order.status}" to "${toStatus}".`);
  }
  if ((toStatus === 'Hold' || toStatus === 'Cancelled' || toStatus === 'Delivery failed') && !reason?.trim()) {
    throw new Error(`A reason is required to mark order as ${toStatus}.`);
  }

  const now = state.virtualNowISO;
  const updatedOrder: Order = {
    ...order,
    status: toStatus,
    holdReason: toStatus === 'Hold' ? reason : order.holdReason,
    cancelReason: toStatus === 'Cancelled' ? reason : order.cancelReason,
    completedAt: toStatus === 'Delivered' ? order.completedAt ?? now : order.completedAt,
    updatedAt: now,
  };

  const statusEvent = {
    id: makeId('stev'),
    entityType: 'order' as const,
    entityId: order.id,
    fromStatus: order.status,
    toStatus,
    changedBy: getActiveActorName(state),
    changedAt: now,
    reason,
  };

  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'order_status_changed',
    previousValue: order.status,
    newValue: toStatus,
    reason,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    statusEvents: [statusEvent, ...state.statusEvents],
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function updateMerchantRequestStatus(
  state: DemoState,
  orderId: string,
  merchantRequestId: string,
  toStatus: MerchantRequestStatus,
  availabilityNote?: string,
  readyBy?: string
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  const req = order.merchantRequests.find((r) => r.id === merchantRequestId);
  if (!req) throw new Error('Merchant request not found.');
  if (!canTransitionMerchantRequest(req.status, toStatus)) {
    throw new Error(`Invalid merchant request transition from "${req.status}" to "${toStatus}".`);
  }

  const now = state.virtualNowISO;
  const updatedReq: MerchantRequest = {
    ...req,
    status: toStatus,
    availabilityNote: availabilityNote ?? req.availabilityNote,
    readyBy: readyBy ?? req.readyBy,
    collectedAt: toStatus === 'Collected' ? now : req.collectedAt,
  };

  const updatedOrder: Order = {
    ...order,
    merchantRequests: order.merchantRequests.map((r) => (r.id === merchantRequestId ? updatedReq : r)),
    updatedAt: now,
  };

  const statusEvent = {
    id: makeId('stev'),
    entityType: 'merchant_request' as const,
    entityId: req.id,
    fromStatus: req.status,
    toStatus,
    changedBy: getActiveActorName(state),
    changedAt: now,
    reason: availabilityNote,
  };

  const audit = createAuditEvent(state, {
    entityType: 'merchant_request',
    entityId: req.id,
    entityRef: order.orderRef,
    eventType: 'merchant_request_updated',
    previousValue: req.status,
    newValue: toStatus,
    reason: availabilityNote,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    statusEvents: [statusEvent, ...state.statusEvents],
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function updateOrderItemChecklist(
  state: DemoState,
  orderId: string,
  itemId: string,
  patch: Partial<Pick<OrderItem, 'checklistStatus' | 'actualQuantity' | 'actualUnitRatePaise' | 'substitutionNote'>>
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  const item = order.items.find((i) => i.id === itemId);
  if (!item) throw new Error('Order item not found.');

  if ((patch.checklistStatus === 'partial' || patch.checklistStatus === 'unavailable') && !patch.substitutionNote?.trim() && !item.substitutionNote) {
    // Allowed to save note, we also log audit
  }

  const actualQty = patch.actualQuantity ?? item.actualQuantity ?? item.quantity;
  const actualRate = patch.actualUnitRatePaise ?? item.actualUnitRatePaise ?? item.estimatedUnitRatePaise;
  const actualLineTotalPaise = Math.round(actualQty * actualRate);

  const updatedItem: OrderItem = {
    ...item,
    ...patch,
    actualQuantity: actualQty,
    actualUnitRatePaise: actualRate,
    actualLineTotalPaise,
  };

  const updatedOrder: Order = {
    ...order,
    items: order.items.map((i) => (i.id === itemId ? updatedItem : i)),
    updatedAt: state.virtualNowISO,
  };

  const audit = createAuditEvent(state, {
    entityType: 'order_item',
    entityId: item.id,
    entityRef: order.orderRef,
    eventType: 'item_checklist_updated',
    previousValue: item.checklistStatus,
    newValue: `${updatedItem.checklistStatus}${updatedItem.substitutionNote ? ` (${updatedItem.substitutionNote})` : ''}`,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function getLatestEstimate(order: Order): EstimateVersion {
  return order.estimateVersions[order.estimateVersions.length - 1];
}

export function computeFinalCustomerTotal(order: Order): Paise {
  if (typeof order.finalCustomerTotalPaise === 'number') {
    return order.finalCustomerTotalPaise;
  }
  const actualMerchantSum = order.actualBills.reduce((acc, b) => acc + b.amountPaise, 0);
  if (order.actualBills.length > 0) {
    return Math.max(
      0,
      actualMerchantSum +
        order.charges.deliveryChargePaise +
        order.charges.serviceChargePaise +
        order.charges.markupPaise -
        order.charges.discountPaise
    );
  }
  return getLatestEstimate(order).totalPaise;
}
