import { describe, expect, it } from 'vitest';
import { createFreshWorkspaceState } from '../seed/freshWorkspace';
import {
  ACCOUNT_IDS,
  closeOrderFinancially,
  createOrPostVoucher,
  getAccountBalance,
  getBalanceSheet,
  getMerchantPayableBalance,
  getOrderClearingBalance,
  getProfitAndLoss,
  getStaffCustodyBalance,
  getTrialBalance,
  issueStaffAdvance,
  reconcileStaffCustody,
  recordCustomerReceipt,
  recordMerchantBillAndPost,
  reverseVoucher,
  settleMerchantPayable,
  verifyCustomerReceipt,
} from '../services/accountingService';
import { generateMerchantPurchaseMessage } from '../services/communicationsService';
import {
  assignOrdersToStaff,
  computePunctuality,
  evaluateBatchEligibility,
  getEtaRemainingMinutes,
  reorderTripStops,
  reviseOrderEta,
  staffAcceptTrip,
  staffBeginDeliveryPhase,
  staffCompleteStopAndAdvanceOrder,
  staffStartTrip,
} from '../services/dispatchService';
import {
  calculateOrderEstimate,
  createOrder,
  reviseOrderEstimate,
  transitionOrderStatus,
} from '../services/orderService';
import { getPublicTrackingView } from '../services/trackingService';
import { useAppStore } from '../store/useAppStore';
import type { DemoState, ZoneId } from '../types/domain';
import { addMinutesISO } from '../utils/format';

const TEST_NOW_ISO = '2026-12-16T10:30:00.000+05:30';

function buildTestState(): DemoState {
  const fresh = createFreshWorkspaceState();
  return {
    ...fresh,
    virtualNowISO: TEST_NOW_ISO,
    activeStaffId: 'stf_1',
    merchants: [
      {
        id: 'mer_1',
        name: 'Shop 1 Provisions',
        category: 'groceries',
        phone: '+91 90000 00001',
        address: 'Zone A Road',
        zone: 'A',
        openingHours: '07:00-21:00',
        active: true,
        terms: { creditAllowed: false, dueDays: 0, commissionRateBps: 0, preferredPaymentMode: 'cash', notes: '' },
        offerNotes: [],
      },
      {
        id: 'mer_2',
        name: 'Shop 2 Fish',
        category: 'fish',
        phone: '+91 90000 00002',
        address: 'Zone B Road',
        zone: 'B',
        openingHours: '06:30-14:00',
        active: true,
        terms: { creditAllowed: true, dueDays: 7, commissionRateBps: 0, preferredPaymentMode: 'credit', notes: '' },
        offerNotes: [],
      },
      {
        id: 'mer_3',
        name: 'Shop 3 Kitchen',
        category: 'restaurant',
        phone: '+91 90000 00003',
        address: 'Zone C Road',
        zone: 'C',
        openingHours: '10:00-22:00',
        active: true,
        terms: { creditAllowed: false, dueDays: 0, commissionRateBps: 0, preferredPaymentMode: 'cash', notes: '' },
        offerNotes: [],
      },
      {
        id: 'mer_4',
        name: 'Shop 4 Needs',
        category: 'other',
        phone: '+91 90000 00004',
        address: 'Zone D Road',
        zone: 'D',
        openingHours: '09:00-20:00',
        active: true,
        terms: { creditAllowed: false, dueDays: 0, commissionRateBps: 0, preferredPaymentMode: 'cash', notes: '' },
        offerNotes: [],
      },
      {
        id: 'mer_5',
        name: 'Shop 5 Dairy',
        category: 'groceries',
        phone: '+91 90000 00005',
        address: 'Zone E Road',
        zone: 'E',
        openingHours: '06:00-20:00',
        active: true,
        terms: { creditAllowed: true, dueDays: 7, commissionRateBps: 0, preferredPaymentMode: 'credit', notes: '' },
        offerNotes: [],
      },
    ],
    customers: (['A', 'B', 'C', 'D', 'E'] as ZoneId[]).map((z, idx) => ({
      id: `cus_${z}`,
      name: `Customer ${z}`,
      phone: `+91 90000 1000${idx + 1}`,
      internalNotes: '',
      createdAt: TEST_NOW_ISO,
      addresses: [
        {
          id: `adr_${z}`,
          label: 'Home',
          line1: `House ${idx + 1}, Street ${z}`,
          landmark: `Landmark ${z}`,
          zone: z,
          fictionalPin: `PIN-${z}01`,
        },
      ],
    })),
    staff: [
      {
        id: 'stf_1',
        name: 'Driver 1',
        phone: '+91 90000 20001',
        vehicleType: 'Two-wheeler',
        vehicleNumber: 'KL-07-AA-0001',
        zone: 'A',
        available: true,
        maxActiveOrders: 4,
        openingCustodyPaise: 0,
        joinedAt: '2026-01-01',
      },
    ],
  };
}

describe('Easy Way — Fresh Workspace, Reset & Domain Tests', () => {
  it('1. Fresh workspace boots with ZERO test data and balanced empty ledger', () => {
    const fresh = createFreshWorkspaceState();
    expect(fresh.orders).toHaveLength(0);
    expect(fresh.customers).toHaveLength(0);
    expect(fresh.merchants).toHaveLength(0);
    expect(fresh.staff).toHaveLength(0);
    expect(fresh.vouchers).toHaveLength(0);
    expect(fresh.receipts).toHaveLength(0);
    expect(fresh.trips).toHaveLength(0);
    expect(fresh.auditEvents).toHaveLength(0);
    expect(fresh.accounts.length).toBeGreaterThan(10);

    const tb = getTrialBalance(fresh);
    expect(tb.isBalanced).toBe(true);
    expect(getBalanceSheet(fresh).isBalanced).toBe(true);
  });

  it('2. Store reset actions: clearTransactionsAction keeps directory, resetAllDataAction wipes everything', async () => {
    const store = useAppStore.getState();
    await store.resetAllDataAction();

    store.upsertMerchantAction({
      name: 'Real Shop',
      category: 'groceries',
      phone: '+91 98765 43210',
      address: 'Main Road',
      zone: 'A',
      openingHours: '08:00-20:00',
      active: true,
      terms: {
        creditAllowed: false,
        dueDays: 0,
        commissionRateBps: 0,
        preferredPaymentMode: 'cash',
        notes: '',
      },
    });
    store.upsertCustomerAction({
      name: 'Real Customer',
      phone: '+91 98765 00001',
      internalNotes: '',
      addresses: [
        {
          id: 'adr_real_1',
          label: 'Home',
          line1: '12 Main St',
          landmark: 'Near Bus Stop',
          zone: 'A',
          fictionalPin: 'PIN-A1',
        },
      ],
    });
    store.upsertStaffAction({
      name: 'Real Driver',
      phone: '+91 98765 00002',
      vehicleType: 'Two-wheeler',
      vehicleNumber: 'KL-07-0001',
      zone: 'A',
      available: true,
      maxActiveOrders: 3,
      openingCustodyPaise: 0,
    });

    const s1 = useAppStore.getState().state;
    store.createOrderAction({
      customerId: s1.customers[0].id,
      addressId: s1.customers[0].addresses[0].id,
      source: 'whatsapp',
      sourceMessageText: 'Rice 5kg',
      specialInstructions: '',
      items: [
        {
          merchantId: s1.merchants[0].id,
          name: 'Rice 5kg',
          quantity: 1,
          unit: 'pack',
          estimatedUnitRatePaise: 30000,
          substitutionPreference: 'ask_customer',
        },
      ],
      charges: {
        deliveryRule: 'zone',
        deliveryChargePaise: 6000,
        serviceChargePaise: 1000,
        markupPaise: 0,
        discountPaise: 0,
      },
      promisedWindowStartISO: addMinutesISO(s1.virtualNowISO, 20),
      promisedWindowEndISO: addMinutesISO(s1.virtualNowISO, 60),
      confirmImmediately: true,
    });

    expect(useAppStore.getState().state.orders).toHaveLength(1);

    // Clear transactions only -> keeps merchants/customers/staff
    await store.clearTransactionsAction();
    const afterTxClear = useAppStore.getState().state;
    expect(afterTxClear.orders).toHaveLength(0);
    expect(afterTxClear.merchants).toHaveLength(1);
    expect(afterTxClear.customers).toHaveLength(1);
    expect(afterTxClear.staff).toHaveLength(1);

    // Full reset -> wipes directory too
    await store.resetAllDataAction();
    const afterFullReset = useAppStore.getState().state;
    expect(afterFullReset.orders).toHaveLength(0);
    expect(afterFullReset.merchants).toHaveLength(0);
    expect(afterFullReset.customers).toHaveLength(0);
    expect(afterFullReset.staff).toHaveLength(0);
  });

  it('3. Order estimation, Unicode Malayalam items, and separate shop WhatsApp messages', () => {
    const state = buildTestState();
    const res = createOrder(state, {
      customerId: 'cus_A',
      addressId: 'adr_A',
      source: 'whatsapp',
      sourceMessageText: 'മത്തി 1kg, Rice 5kg',
      specialInstructions: 'Pack separately',
      items: [
        {
          merchantId: 'mer_1',
          name: 'Matta Rice 5kg',
          quantity: 1,
          unit: 'pack',
          estimatedUnitRatePaise: 45000,
          substitutionPreference: 'ask_customer',
        },
        {
          merchantId: 'mer_2',
          name: 'മത്തി (Fresh Sardine)',
          quantity: 1,
          unit: 'kg',
          estimatedUnitRatePaise: 30000,
          substitutionPreference: 'no_substitution',
        },
      ],
      charges: {
        deliveryRule: 'zone',
        deliveryChargePaise: 6000,
        serviceChargePaise: 1000,
        markupPaise: 0,
        discountPaise: 2000,
      },
      promisedWindowStartISO: addMinutesISO(TEST_NOW_ISO, 30),
      promisedWindowEndISO: addMinutesISO(TEST_NOW_ISO, 75),
      confirmImmediately: true,
    });

    const summary = calculateOrderEstimate(res.order.items, res.order.charges);
    expect(summary.totalPaise).toBe(80000);
    expect(res.state.vouchers.length).toBe(0);

    const msg1 = generateMerchantPurchaseMessage(res.state, res.order.id, 'mer_1');
    expect(msg1).toContain('Matta Rice 5kg');
    expect(msg1).not.toContain('Sardine');

    const msg2 = generateMerchantPurchaseMessage(res.state, res.order.id, 'mer_2');
    expect(msg2).toContain('മത്തി');
    expect(msg2).not.toContain('Matta Rice');
  });

  it('4. Batch eligibility matrix: A-B-C eligible, A-D blocked, A-E conditional, nearby-but-late blocked, unknown blocked', () => {
    let state = buildTestState();
    const makeConfirmedOrder = (zone: ZoneId, deadlineOffsetMin: number) => {
      const merId =
        zone === 'A' ? 'mer_1' : zone === 'B' ? 'mer_2' : zone === 'C' ? 'mer_3' : zone === 'D' ? 'mer_4' : 'mer_5';
      const created = createOrder(state, {
        customerId: `cus_${zone}`,
        addressId: `adr_${zone}`,
        source: 'whatsapp',
        sourceMessageText: 'Item',
        specialInstructions: '',
        items: [
          {
            merchantId: merId,
            name: 'Item',
            quantity: 1,
            unit: 'pack',
            estimatedUnitRatePaise: 10000,
            substitutionPreference: 'allow_similar',
          },
        ],
        charges: {
          deliveryRule: 'zone',
          deliveryChargePaise: 6000,
          serviceChargePaise: 1000,
          markupPaise: 0,
          discountPaise: 0,
        },
        promisedWindowStartISO: addMinutesISO(TEST_NOW_ISO, Math.min(30, deadlineOffsetMin - 5)),
        promisedWindowEndISO: addMinutesISO(TEST_NOW_ISO, deadlineOffsetMin),
        confirmImmediately: true,
      });
      state = created.state;
      return created.order.id;
    };

    const ordA = makeConfirmedOrder('A', 120);
    const ordB = makeConfirmedOrder('B', 120);
    const ordC = makeConfirmedOrder('C', 120);
    const ordD = makeConfirmedOrder('D', 120);
    const ordE = makeConfirmedOrder('E', 120);
    const ordBNearLate = makeConfirmedOrder('B', 10);

    expect(evaluateBatchEligibility(state, 'stf_1', [ordA, ordB, ordC]).eligible).toBe(true);

    const adEval = evaluateBatchEligibility(state, 'stf_1', [ordA, ordD]);
    expect(adEval.eligible).toBe(false);
    expect(adEval.blockReasons.some((r) => r.includes('4.2 km'))).toBe(true);

    expect(evaluateBatchEligibility(state, 'stf_1', [ordA, ordE]).eligible).toBe(false);
    expect(
      evaluateBatchEligibility(state, 'stf_1', [ordA, ordE], {
        routeOverrideReason: 'Same arterial corridor',
      }).eligible
    ).toBe(true);

    const lateEval = evaluateBatchEligibility(state, 'stf_1', [ordA, ordBNearLate]);
    expect(lateEval.eligible).toBe(false);
    expect(lateEval.blockReasons.some((r) => r.includes('Deadline infeasible'))).toBe(true);

    const deUnknown = evaluateBatchEligibility(state, 'stf_1', [ordD, ordE]);
    expect(deUnknown.eligible).toBe(false);
    expect(deUnknown.requiresManualDistanceEvidence).toBe(true);

    const assigned = assignOrdersToStaff(state, 'stf_1', [ordA]);
    state = assigned.state;
    expect(evaluateBatchEligibility(state, 'stf_1', [ordA]).eligible).toBe(false);

    const dropFirstIds = [...assigned.trip.stops].reverse().map((s) => s.id);
    expect(() => reorderTripStops(state, assigned.trip.id, dropFirstIds)).toThrow();
  });

  it('5. State transitions, ETA preservation, and strict Public Tracking redaction', () => {
    let state = buildTestState();
    const draftOrd = createOrder(state, {
      customerId: 'cus_A',
      addressId: 'adr_A',
      source: 'whatsapp',
      sourceMessageText: 'Test',
      specialInstructions: '',
      items: [
        {
          merchantId: 'mer_1',
          name: 'Rice',
          quantity: 1,
          unit: 'kg',
          estimatedUnitRatePaise: 10000,
          substitutionPreference: 'ask_customer',
        },
      ],
      charges: {
        deliveryRule: 'zone',
        deliveryChargePaise: 6000,
        serviceChargePaise: 1000,
        markupPaise: 0,
        discountPaise: 0,
      },
      promisedWindowStartISO: addMinutesISO(TEST_NOW_ISO, 15),
      promisedWindowEndISO: addMinutesISO(TEST_NOW_ISO, 45),
      confirmImmediately: false,
    });
    state = draftOrd.state;

    expect(() => transitionOrderStatus(state, draftOrd.order.id, 'Delivered')).toThrow();

    const origDeadline = draftOrd.order.promisedDeadlineISO;
    state = reviseOrderEta(
      state,
      draftOrd.order.id,
      addMinutesISO(draftOrd.order.currentEtaStartISO, 20),
      addMinutesISO(draftOrd.order.currentEtaEndISO, 20),
      'Traffic delay'
    );
    const updated = state.orders.find((o) => o.id === draftOrd.order.id)!;
    expect(updated.promisedDeadlineISO).toBe(origDeadline);
    expect(computePunctuality(updated, state.virtualNowISO)).toBe('At risk');
    expect(getEtaRemainingMinutes(updated, addMinutesISO(updated.currentEtaEndISO, 30))).toBe(0);

    const pub = getPublicTrackingView(state, updated.trackingToken);
    expect(pub.tokenState).toBe('valid');
    expect(JSON.stringify(pub)).not.toContain('Customer A');
    expect(JSON.stringify(pub)).not.toContain('90000 10001');
    expect(getPublicTrackingView(state, 'missing').tokenState).toBe('invalid');
  });

  it('6. Double-entry accounting lifecycle: advances, bills, split payment, pending UPI block, custody & partial settlement', () => {
    let state = buildTestState();

    state = createOrPostVoucher(state, {
      type: 'opening',
      date: '2026-12-16',
      postingDate: '2026-12-16',
      narration: 'Opening Cash Capital',
      idempotencyKey: 'open_5000',
      lines: [
        { accountId: ACCOUNT_IDS.OFFICE_CASH, debitPaise: 500000, creditPaise: 0 },
        { accountId: ACCOUNT_IDS.OWNER_CAPITAL, debitPaise: 0, creditPaise: 500000 },
      ],
    }).state;

    state = issueStaffAdvance(state, 'stf_1', 100000, 'office_cash', 'Advance');

    const ordRes = createOrder(state, {
      customerId: 'cus_A',
      addressId: 'adr_A',
      source: 'whatsapp',
      sourceMessageText: 'Grocery + Fish',
      specialInstructions: '',
      items: [
        {
          merchantId: 'mer_1',
          name: 'Groceries',
          quantity: 1,
          unit: 'pack',
          estimatedUnitRatePaise: 45000,
          substitutionPreference: 'ask_customer',
        },
        {
          merchantId: 'mer_2',
          name: 'Fish',
          quantity: 1,
          unit: 'kg',
          estimatedUnitRatePaise: 30000,
          substitutionPreference: 'no_substitution',
        },
      ],
      charges: {
        deliveryRule: 'zone',
        deliveryChargePaise: 6000,
        serviceChargePaise: 1000,
        markupPaise: 0,
        discountPaise: 2000,
      },
      promisedWindowStartISO: addMinutesISO(TEST_NOW_ISO, 30),
      promisedWindowEndISO: addMinutesISO(TEST_NOW_ISO, 90),
      confirmImmediately: true,
    });
    state = ordRes.state;
    const order = ordRes.order;

    state = reviseOrderEstimate(
      state,
      order.id,
      order.items.map((it) => ({
        id: it.id,
        merchantId: it.merchantId,
        name: it.name,
        quantity: it.quantity,
        unit: it.unit,
        estimatedUnitRatePaise: it.estimatedUnitRatePaise,
        substitutionPreference: it.substitutionPreference,
      })),
      order.charges,
      'Confirmed estimate'
    );

    const trpRes = assignOrdersToStaff(state, 'stf_1', [order.id]);
    state = trpRes.state;
    state = staffAcceptTrip(state, trpRes.trip.id);
    state = staffStartTrip(state, trpRes.trip.id);

    state = recordMerchantBillAndPost(state, {
      orderId: order.id,
      merchantRequestId: order.merchantRequests[0].id,
      billNumber: 'B1',
      amountPaise: 47000,
      fundingSource: 'staff_custody',
    });
    state = recordMerchantBillAndPost(state, {
      orderId: order.id,
      merchantRequestId: order.merchantRequests[1].id,
      billNumber: 'B2',
      amountPaise: 28000,
      fundingSource: 'merchant_credit',
    });

    const tripNow = state.trips.find((t) => t.id === trpRes.trip.id)!;
    for (const p of tripNow.stops.filter((s) => s.type === 'pickup')) {
      state = staffCompleteStopAndAdvanceOrder(state, tripNow.id, p.id);
    }
    state = staffBeginDeliveryPhase(state, order.id);
    const dropStop = state.trips
      .find((t) => t.id === tripNow.id)!
      .stops.find((s) => s.type === 'drop')!;
    state = staffCompleteStopAndAdvanceOrder(state, tripNow.id, dropStop.id, {
      method: 'remarks',
      remarks: 'Delivered',
    });

    state = recordCustomerReceipt(state, {
      orderId: order.id,
      method: 'cash',
      amountPaise: 65000,
      collectedByStaffId: 'stf_1',
    }).state;

    const upiRes = recordCustomerReceipt(state, {
      orderId: order.id,
      method: 'upi',
      amountPaise: 15000,
      externalReference: 'UPI-150',
    });
    state = upiRes.state;

    expect(() => closeOrderFinancially(state, order.id)).toThrow(/awaiting verification/);

    state = verifyCustomerReceipt(state, upiRes.receipt.id);
    state = closeOrderFinancially(state, order.id);

    expect(getOrderClearingBalance(state, order.id)).toBe(0);
    expect(getStaffCustodyBalance(state, 'stf_1')).toBe(118000);
    state = reconcileStaffCustody(state, 'stf_1', 0, 118000, 'Full remittance');
    expect(getStaffCustodyBalance(state, 'stf_1')).toBe(0);

    state = settleMerchantPayable(state, 'mer_2', 12000, 'office_cash', 'MSET-01');
    expect(getMerchantPayableBalance(state, 'mer_2')).toBe(16000);

    expect(getAccountBalance(state, ACCOUNT_IDS.OFFICE_CASH)).toBe(506000);
    expect(getAccountBalance(state, ACCOUNT_IDS.BANK_UPI_CLEARING)).toBe(15000);

    const pnl = getProfitAndLoss(state);
    expect(pnl.totalIncomePaise).toBe(7000);
    expect(pnl.totalExpensePaise).toBe(2000);
    expect(pnl.netProfitPaise).toBe(5000);

    const bs = getBalanceSheet(state);
    expect(bs.totalAssetsPaise).toBe(521000);
    expect(bs.totalLiabilitiesPaise).toBe(16000);
    expect(bs.totalEquityPaise).toBe(505000);
    expect(bs.isBalanced).toBe(true);
    expect(getTrialBalance(state).isBalanced).toBe(true);

    // Also test voucher reversal & unbalanced rejection
    const v = createOrPostVoucher(state, {
      type: 'journal',
      narration: 'Fuel test',
      idempotencyKey: 'fuel_1',
      lines: [
        { accountId: ACCOUNT_IDS.FUEL_EXPENSE, debitPaise: 5000, creditPaise: 0 },
        { accountId: ACCOUNT_IDS.OFFICE_CASH, debitPaise: 0, creditPaise: 5000 },
      ],
    });
    state = reverseVoucher(v.state, v.voucher.id, 'Correction').state;
    expect(getAccountBalance(state, ACCOUNT_IDS.FUEL_EXPENSE)).toBe(0);
    expect(() =>
      createOrPostVoucher(state, {
        type: 'journal',
        narration: 'Unbalanced',
        idempotencyKey: 'bad_1',
        lines: [
          { accountId: ACCOUNT_IDS.FUEL_EXPENSE, debitPaise: 5000, creditPaise: 0 },
          { accountId: ACCOUNT_IDS.OFFICE_CASH, debitPaise: 0, creditPaise: 4000 },
        ],
      })
    ).toThrow(/Unbalanced/);
  });
});
