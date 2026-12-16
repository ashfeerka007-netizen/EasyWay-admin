import { create } from 'zustand';
import { indexedDbPersistence } from '../persistence/indexedDbStorage';
import { createFreshWorkspaceState } from '../seed/freshWorkspace';
import {
  closeOrderFinancially,
  createOrPostVoucher,
  issueStaffAdvance,
  postDraftVoucher,
  reconcileStaffCustody,
  recordCustomerReceipt,
  recordMerchantBillAndPost,
  recordStaffRemittance,
  refundCustomerReceipt,
  rejectCustomerReceipt,
  reverseVoucher,
  settleMerchantPayable,
  verifyCustomerReceipt,
  type CreateVoucherInput,
} from '../services/accountingService';
import { createAuditEvent } from '../services/auditService';
import { initiateMessagePreview, markMessageAsSent } from '../services/communicationsService';
import {
  assignOrdersToStaff,
  reassignTripStaff,
  reorderTripStops,
  reviseOrderEta,
  staffAcceptTrip,
  staffBeginDeliveryPhase,
  staffCompleteStopAndAdvanceOrder,
  staffStartTrip,
} from '../services/dispatchService';
import {
  confirmDraftOrder,
  createOrder,
  recordOrderApproval,
  reviseOrderEstimate,
  transitionOrderStatus,
  updateMerchantRequestStatus,
  updateOrderItemChecklist,
  type CreateOrderInput,
  type DraftOrderItemInput,
} from '../services/orderService';
import type {
  AppSettings,
  Approval,
  Attachment,
  Charge,
  Customer,
  DemoState,
  FundingSource,
  Merchant,
  MerchantRequestStatus,
  MessageType,
  OrderItem,
  OrderLifecycleStatus,
  Paise,
  PaymentMethod,
  Role,
  Staff,
} from '../types/domain';
import { addMinutesISO, makeId } from '../utils/format';

interface AppStore {
  state: DemoState;
  hydrated: boolean;
  lastError: string | null;
  clearError: () => void;
  init: () => Promise<void>;

  // Role & Clock Controls
  switchRole: (role: Role) => void;
  switchStaff: (staffId: string) => void;
  advanceClockMinutes: (minutes: number) => void;
  syncClockToNow: () => void;

  // Data Reset Options
  resetAllDataAction: () => Promise<void>;
  clearTransactionsAction: () => Promise<void>;

  // Orders
  createOrderAction: (input: CreateOrderInput) => string;
  confirmDraftOrderAction: (orderId: string) => void;
  reviseOrderEstimateAction: (
    orderId: string,
    items: DraftOrderItemInput[],
    charges: Charge,
    reason: string,
    contactedBy?: string
  ) => void;
  recordOrderApprovalAction: (
    orderId: string,
    approval: Omit<Approval, 'id' | 'orderId' | 'timestamp'>
  ) => void;
  transitionOrderStatusAction: (
    orderId: string,
    toStatus: OrderLifecycleStatus,
    reason?: string
  ) => void;
  updateMerchantRequestStatusAction: (
    orderId: string,
    merchantRequestId: string,
    toStatus: MerchantRequestStatus,
    availabilityNote?: string,
    readyBy?: string
  ) => void;
  updateOrderItemChecklistAction: (
    orderId: string,
    itemId: string,
    patch: Partial<
      Pick<OrderItem, 'checklistStatus' | 'actualQuantity' | 'actualUnitRatePaise' | 'substitutionNote'>
    >
  ) => void;
  revokeOrRestoreTrackingToken: (orderId: string, action: 'revoke' | 'expire' | 'restore') => void;

  // Communications
  initiateMessagePreviewAction: (params: {
    orderId?: string;
    merchantId?: string;
    type: MessageType;
    recipientLabel: string;
    recipientContact: string;
    bodyText: string;
  }) => string;
  markMessageSentAction: (messageId: string, editedBodyText?: string) => void;

  // Dispatch & Staff
  assignOrdersToStaffAction: (
    staffId: string,
    orderIds: string[],
    options?: { routeOverrideReason?: string; manualDistanceEvidence?: string }
  ) => string;
  reassignTripStaffAction: (tripId: string, newStaffId: string, reason: string) => void;
  reorderTripStopsAction: (tripId: string, orderedStopIds: string[]) => void;
  reviseOrderEtaAction: (
    orderId: string,
    newStartISO: string,
    newEndISO: string,
    reason: string
  ) => void;
  staffAcceptTripAction: (tripId: string) => void;
  staffStartTripAction: (tripId: string) => void;
  staffCompleteStopAction: (
    tripId: string,
    stopId: string,
    deliveryAck?: { method: 'remarks' | 'demo_otp'; remarks: string; demoOtp?: string }
  ) => void;
  staffBeginDeliveryAction: (orderId: string) => void;

  // Accounting & Finance
  createOrPostVoucherAction: (input: CreateVoucherInput) => string;
  postDraftVoucherAction: (voucherId: string) => void;
  reverseVoucherAction: (voucherId: string, reason: string) => void;
  issueStaffAdvanceAction: (
    staffId: string,
    amountPaise: Paise,
    source: 'office_cash' | 'office_bank',
    notes: string
  ) => void;
  recordMerchantBillAction: (input: {
    orderId: string;
    merchantRequestId: string;
    billNumber: string;
    amountPaise: Paise;
    fundingSource: FundingSource;
    attachmentId?: string;
    notes?: string;
  }) => void;
  recordCustomerReceiptAction: (input: {
    orderId: string;
    method: PaymentMethod;
    amountPaise: Paise;
    externalReference?: string;
    collectedByStaffId?: string;
    attachmentId?: string;
    notes?: string;
  }) => string;
  verifyCustomerReceiptAction: (receiptId: string) => void;
  rejectCustomerReceiptAction: (receiptId: string, reason: string) => void;
  refundCustomerReceiptAction: (
    receiptId: string,
    amountPaise: Paise,
    mode: 'office_cash' | 'office_bank',
    reason: string
  ) => void;
  recordStaffRemittanceAction: (staffId: string, amountPaise: Paise, notes: string) => void;
  reconcileStaffCustodyAction: (
    staffId: string,
    countedCashPaise: Paise,
    remittedPaise: Paise,
    notes: string
  ) => void;
  settleMerchantPayableAction: (
    merchantId: string,
    amountPaise: Paise,
    paymentMode: 'office_cash' | 'bank_upi',
    referenceNo: string,
    notes?: string
  ) => void;
  closeOrderFinanciallyAction: (orderId: string) => void;

  // Directory & Settings & Attachments
  upsertMerchantAction: (merchant: Omit<Merchant, 'id' | 'offerNotes'> & { id?: string }) => void;
  addMerchantOfferNoteAction: (merchantId: string, title: string, details: string) => void;
  upsertCustomerAction: (customer: Omit<Customer, 'id' | 'createdAt'> & { id?: string }) => void;
  upsertStaffAction: (staff: Omit<Staff, 'id' | 'joinedAt'> & { id?: string }) => void;
  toggleStaffAvailabilityAction: (staffId: string) => void;
  updateSettingsAction: (patch: Partial<AppSettings>) => void;
  togglePeriodLockAction: (periodId: string) => void;
  saveAttachmentAction: (att: Omit<Attachment, 'id' | 'uploadedBy' | 'uploadedAt'>) => string;
}

const initialFresh = createFreshWorkspaceState();
let unsubChannel: (() => void) | null = null;

export const useAppStore = create<AppStore>((set, get) => {
  const commit = (updater: (prev: DemoState) => DemoState) => {
    try {
      const next = updater(get().state);
      set({ state: next, lastError: null });
      void indexedDbPersistence.saveState(next);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      set({ lastError: msg });
      throw err;
    }
  };

  return {
    state: initialFresh,
    hydrated: false,
    lastError: null,
    clearError: () => set({ lastError: null }),

    init: async () => {
      const loaded = await indexedDbPersistence.loadState();
      if (loaded && Array.isArray(loaded.orders) && Array.isArray(loaded.accounts)) {
        set({ state: loaded, hydrated: true });
      } else {
        const fresh = createFreshWorkspaceState();
        set({ state: fresh, hydrated: true });
        await indexedDbPersistence.saveState(fresh);
      }
      if (!unsubChannel) {
        unsubChannel = indexedDbPersistence.subscribeExternalChanges((externalState) => {
          set({ state: externalState });
        });
      }
    },

    switchRole: (role) =>
      commit((s) => {
        const audit = createAuditEvent(s, {
          entityType: 'session',
          entityId: 'role',
          entityRef: role,
          eventType: 'role_switched',
          previousValue: s.activeRole,
          newValue: role,
        });
        return { ...s, activeRole: role, auditEvents: [audit, ...s.auditEvents] };
      }),

    switchStaff: (staffId) =>
      commit((s) => {
        const staff = s.staff.find((x) => x.id === staffId);
        if (!staff) throw new Error('Staff member not found.');
        return { ...s, activeStaffId: staffId };
      }),

    advanceClockMinutes: (minutes) =>
      commit((s) => ({
        ...s,
        virtualNowISO: addMinutesISO(s.virtualNowISO, minutes),
      })),

    syncClockToNow: () =>
      commit((s) => ({
        ...s,
        virtualNowISO: new Date().toISOString(),
      })),

    resetAllDataAction: async () => {
      await indexedDbPersistence.clearState();
      const fresh = createFreshWorkspaceState();
      const audit = createAuditEvent(fresh, {
        entityType: 'workspace',
        entityId: 'reset_all',
        entityRef: 'WORKSPACE',
        eventType: 'workspace_reset_fresh',
        newValue: 'Cleared all records and restored fresh empty workspace',
      });
      const nextState: DemoState = {
        ...fresh,
        auditEvents: [audit],
      };
      set({ state: nextState, lastError: null });
      await indexedDbPersistence.saveState(nextState);
    },

    clearTransactionsAction: async () => {
      const curr = get().state;
      const fresh = createFreshWorkspaceState();
      const keptState: DemoState = {
        ...fresh,
        virtualNowISO: new Date().toISOString(),
        activeRole: curr.activeRole,
        activeStaffId: curr.staff[0]?.id ?? '',
        settings: curr.settings,
        users: curr.users,
        customers: curr.customers,
        merchants: curr.merchants,
        staff: curr.staff,
        accounts: curr.accounts,
        periods: curr.periods,
      };
      const audit = createAuditEvent(keptState, {
        entityType: 'workspace',
        entityId: 'clear_tx',
        entityRef: 'WORKSPACE',
        eventType: 'transactions_cleared',
        newValue: 'Cleared orders, trips, vouchers, receipts; kept directory & settings',
      });
      const nextState: DemoState = {
        ...keptState,
        auditEvents: [audit],
      };
      set({ state: nextState, lastError: null });
      await indexedDbPersistence.saveState(nextState);
    },

    createOrderAction: (input) => {
      let createdId = '';
      commit((s) => {
        const res = createOrder(s, input);
        createdId = res.order.id;
        return res.state;
      });
      return createdId;
    },

    confirmDraftOrderAction: (orderId) =>
      commit((s) => confirmDraftOrder(s, orderId)),

    reviseOrderEstimateAction: (orderId, items, charges, reason, contactedBy) =>
      commit((s) => reviseOrderEstimate(s, orderId, items, charges, reason, contactedBy)),

    recordOrderApprovalAction: (orderId, approval) =>
      commit((s) => recordOrderApproval(s, orderId, approval)),

    transitionOrderStatusAction: (orderId, toStatus, reason) =>
      commit((s) => transitionOrderStatus(s, orderId, toStatus, reason)),

    updateMerchantRequestStatusAction: (orderId, merchantRequestId, toStatus, note, readyBy) =>
      commit((s) => updateMerchantRequestStatus(s, orderId, merchantRequestId, toStatus, note, readyBy)),

    updateOrderItemChecklistAction: (orderId, itemId, patch) =>
      commit((s) => updateOrderItemChecklist(s, orderId, itemId, patch)),

    revokeOrRestoreTrackingToken: (orderId, action) =>
      commit((s) => {
        const order = s.orders.find((o) => o.id === orderId);
        if (!order) throw new Error('Order not found.');
        const now = s.virtualNowISO;
        const trackingTokens = s.trackingTokens.map((t) => {
          if (t.orderId !== orderId) return t;
          if (action === 'revoke') return { ...t, state: 'revoked' as const, revokedAt: now };
          if (action === 'expire') return { ...t, state: 'expired' as const };
          return {
            ...t,
            state: 'active' as const,
            revokedAt: undefined,
            expiresAt: addMinutesISO(now, 60 * 48),
          };
        });
        const audit = createAuditEvent(s, {
          entityType: 'tracking_token',
          entityId: order.trackingToken,
          entityRef: order.orderRef,
          eventType: `tracking_token_${action}`,
          newValue: action,
        });
        return { ...s, trackingTokens, auditEvents: [audit, ...s.auditEvents] };
      }),

    initiateMessagePreviewAction: (params) => {
      let msgId = '';
      commit((s) => {
        const res = initiateMessagePreview(s, params);
        msgId = res.message.id;
        return res.state;
      });
      return msgId;
    },

    markMessageSentAction: (messageId, editedBodyText) =>
      commit((s) => markMessageAsSent(s, messageId, editedBodyText)),

    assignOrdersToStaffAction: (staffId, orderIds, options) => {
      let tripId = '';
      commit((s) => {
        const res = assignOrdersToStaff(s, staffId, orderIds, options);
        tripId = res.trip.id;
        return res.state;
      });
      return tripId;
    },

    reassignTripStaffAction: (tripId, newStaffId, reason) =>
      commit((s) => reassignTripStaff(s, tripId, newStaffId, reason)),

    reorderTripStopsAction: (tripId, orderedStopIds) =>
      commit((s) => reorderTripStops(s, tripId, orderedStopIds)),

    reviseOrderEtaAction: (orderId, newStartISO, newEndISO, reason) =>
      commit((s) => reviseOrderEta(s, orderId, newStartISO, newEndISO, reason)),

    staffAcceptTripAction: (tripId) => commit((s) => staffAcceptTrip(s, tripId)),
    staffStartTripAction: (tripId) => commit((s) => staffStartTrip(s, tripId)),
    staffCompleteStopAction: (tripId, stopId, deliveryAck) =>
      commit((s) => staffCompleteStopAndAdvanceOrder(s, tripId, stopId, deliveryAck)),
    staffBeginDeliveryAction: (orderId) => commit((s) => staffBeginDeliveryPhase(s, orderId)),

    createOrPostVoucherAction: (input) => {
      let vId = '';
      commit((s) => {
        const res = createOrPostVoucher(s, input);
        vId = res.voucher.id;
        return res.state;
      });
      return vId;
    },

    postDraftVoucherAction: (voucherId) => commit((s) => postDraftVoucher(s, voucherId)),
    reverseVoucherAction: (voucherId, reason) =>
      commit((s) => reverseVoucher(s, voucherId, reason).state),

    issueStaffAdvanceAction: (staffId, amountPaise, source, notes) =>
      commit((s) => issueStaffAdvance(s, staffId, amountPaise, source, notes)),

    recordMerchantBillAction: (input) => commit((s) => recordMerchantBillAndPost(s, input)),

    recordCustomerReceiptAction: (input) => {
      let rId = '';
      commit((s) => {
        const res = recordCustomerReceipt(s, input);
        rId = res.receipt.id;
        return res.state;
      });
      return rId;
    },

    verifyCustomerReceiptAction: (receiptId) =>
      commit((s) => verifyCustomerReceipt(s, receiptId)),

    rejectCustomerReceiptAction: (receiptId, reason) =>
      commit((s) => rejectCustomerReceipt(s, receiptId, reason)),

    refundCustomerReceiptAction: (receiptId, amountPaise, mode, reason) =>
      commit((s) => refundCustomerReceipt(s, receiptId, amountPaise, mode, reason)),

    recordStaffRemittanceAction: (staffId, amountPaise, notes) =>
      commit((s) => recordStaffRemittance(s, staffId, amountPaise, notes)),

    reconcileStaffCustodyAction: (staffId, countedCashPaise, remittedPaise, notes) =>
      commit((s) => reconcileStaffCustody(s, staffId, countedCashPaise, remittedPaise, notes)),

    settleMerchantPayableAction: (merchantId, amountPaise, paymentMode, referenceNo, notes) =>
      commit((s) =>
        settleMerchantPayable(s, merchantId, amountPaise, paymentMode, referenceNo, notes)
      ),

    closeOrderFinanciallyAction: (orderId) =>
      commit((s) => closeOrderFinancially(s, orderId)),

    upsertMerchantAction: (merchantInput) =>
      commit((s) => {
        if (!merchantInput.name.trim()) throw new Error('Merchant name is required.');
        if (!merchantInput.phone.trim()) throw new Error('Merchant contact phone is required.');
        if (merchantInput.id) {
          const updated = s.merchants.map((m) =>
            m.id === merchantInput.id ? { ...m, ...merchantInput, id: m.id } : m
          );
          const audit = createAuditEvent(s, {
            entityType: 'merchant',
            entityId: merchantInput.id,
            entityRef: merchantInput.name,
            eventType: 'merchant_updated',
          });
          return { ...s, merchants: updated, auditEvents: [audit, ...s.auditEvents] };
        }
        const newM: Merchant = {
          ...merchantInput,
          id: makeId('mer'),
          offerNotes: [],
        };
        const audit = createAuditEvent(s, {
          entityType: 'merchant',
          entityId: newM.id,
          entityRef: newM.name,
          eventType: 'merchant_created',
        });
        return { ...s, merchants: [newM, ...s.merchants], auditEvents: [audit, ...s.auditEvents] };
      }),

    addMerchantOfferNoteAction: (merchantId, title, details) =>
      commit((s) => {
        if (!title.trim() || !details.trim()) {
          throw new Error('Offer title and details are required.');
        }
        const m = s.merchants.find((x) => x.id === merchantId);
        if (!m) throw new Error('Merchant not found.');
        const note = {
          id: makeId('ofn'),
          merchantId,
          title,
          details,
          createdAt: s.virtualNowISO,
          createdBy: s.activeRole,
        };
        const merchants = s.merchants.map((x) =>
          x.id === merchantId
            ? { ...x, lastOfferNote: details, offerNotes: [note, ...x.offerNotes] }
            : x
        );
        const audit = createAuditEvent(s, {
          entityType: 'merchant_offer',
          entityId: note.id,
          entityRef: m.name,
          eventType: 'merchant_offer_note_added',
          newValue: `${title}: ${details}`,
        });
        return { ...s, merchants, auditEvents: [audit, ...s.auditEvents] };
      }),

    upsertCustomerAction: (custInput) =>
      commit((s) => {
        if (!custInput.name.trim()) throw new Error('Customer name is required.');
        if (!custInput.phone.trim()) throw new Error('Customer phone is required.');
        if (custInput.addresses.length === 0) {
          throw new Error('At least one address is required.');
        }
        if (custInput.id) {
          const updated = s.customers.map((c) =>
            c.id === custInput.id ? { ...c, ...custInput, id: c.id } : c
          );
          const audit = createAuditEvent(s, {
            entityType: 'customer',
            entityId: custInput.id,
            entityRef: custInput.name,
            eventType: 'customer_updated',
          });
          return { ...s, customers: updated, auditEvents: [audit, ...s.auditEvents] };
        }
        const newC: Customer = {
          ...custInput,
          id: makeId('cus'),
          createdAt: s.virtualNowISO,
        };
        const audit = createAuditEvent(s, {
          entityType: 'customer',
          entityId: newC.id,
          entityRef: newC.name,
          eventType: 'customer_created',
        });
        return { ...s, customers: [newC, ...s.customers], auditEvents: [audit, ...s.auditEvents] };
      }),

    upsertStaffAction: (staffInput) =>
      commit((s) => {
        if (!staffInput.name.trim()) throw new Error('Staff name is required.');
        if (!staffInput.phone.trim()) throw new Error('Staff phone is required.');
        if (staffInput.id) {
          const updated = s.staff.map((st) =>
            st.id === staffInput.id ? { ...st, ...staffInput, id: st.id } : st
          );
          const audit = createAuditEvent(s, {
            entityType: 'staff',
            entityId: staffInput.id,
            entityRef: staffInput.name,
            eventType: 'staff_updated',
          });
          return { ...s, staff: updated, auditEvents: [audit, ...s.auditEvents] };
        }
        const newS: Staff = {
          ...staffInput,
          id: makeId('stf'),
          joinedAt: s.virtualNowISO.slice(0, 10),
        };
        const audit = createAuditEvent(s, {
          entityType: 'staff',
          entityId: newS.id,
          entityRef: newS.name,
          eventType: 'staff_created',
        });
        return {
          ...s,
          staff: [...s.staff, newS],
          activeStaffId: s.activeStaffId || newS.id,
          auditEvents: [audit, ...s.auditEvents],
        };
      }),

    toggleStaffAvailabilityAction: (staffId) =>
      commit((s) => {
        const target = s.staff.find((st) => st.id === staffId);
        if (!target) throw new Error('Staff not found.');
        const nextAvail = !target.available;
        const staff = s.staff.map((st) =>
          st.id === staffId ? { ...st, available: nextAvail } : st
        );
        const audit = createAuditEvent(s, {
          entityType: 'staff',
          entityId: staffId,
          entityRef: target.name,
          eventType: 'staff_availability_toggled',
          previousValue: String(target.available),
          newValue: String(nextAvail),
        });
        return { ...s, staff, auditEvents: [audit, ...s.auditEvents] };
      }),

    updateSettingsAction: (patch) =>
      commit((s) => {
        const nextSettings = { ...s.settings, ...patch };
        const audit = createAuditEvent(s, {
          entityType: 'settings',
          entityId: 'app_settings',
          entityRef: 'Settings',
          eventType: 'settings_updated',
          newValue: Object.keys(patch).join(', '),
        });
        return { ...s, settings: nextSettings, auditEvents: [audit, ...s.auditEvents] };
      }),

    togglePeriodLockAction: (periodId) =>
      commit((s) => {
        const p = s.periods.find((x) => x.id === periodId);
        if (!p) throw new Error('Fiscal period not found.');
        const periods = s.periods.map((x) =>
          x.id === periodId ? { ...x, locked: !x.locked } : x
        );
        const audit = createAuditEvent(s, {
          entityType: 'fiscal_period',
          entityId: periodId,
          entityRef: p.name,
          eventType: p.locked ? 'period_unlocked' : 'period_locked',
          previousValue: String(p.locked),
          newValue: String(!p.locked),
        });
        return { ...s, periods, auditEvents: [audit, ...s.auditEvents] };
      }),

    saveAttachmentAction: (attInput) => {
      const id = makeId('att');
      commit((s) => {
        const att: Attachment = {
          ...attInput,
          id,
          uploadedBy: s.activeRole,
          uploadedAt: s.virtualNowISO,
        };
        return { ...s, attachments: [att, ...s.attachments] };
      });
      return id;
    },
  };
});
