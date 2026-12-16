import type {
  Account,
  ActualBill,
  DemoState,
  FundingSource,
  MerchantSettlement,
  Order,
  Paise,
  PaymentMethod,
  Receipt,
  Reconciliation,
  StaffCustody,
  Voucher,
  VoucherLine,
  VoucherStatus,
  VoucherType,
} from '../types/domain';
import { formatDocRef, formatINR, makeId, toISTDateKey } from '../utils/format';
import { createAuditEvent, getActiveActorName } from './auditService';
import { computeFinalCustomerTotal } from './orderService';

export const ACCOUNT_IDS = {
  OFFICE_CASH: 'acc_1010',
  BANK_UPI_CLEARING: 'acc_1020',
  STAFF_CASH_CUSTODY: 'acc_1030',
  ORDER_CLEARING: 'acc_1040',
  COMMISSION_RECEIVABLE: 'acc_1050',
  MERCHANT_PAYABLE: 'acc_2010',
  STAFF_REIMBURSEMENT_PAYABLE: 'acc_2020',
  CUSTOMER_ADVANCE_PAYABLE: 'acc_2030',
  OWNER_CAPITAL: 'acc_3010',
  OWNER_DRAWINGS: 'acc_3020',
  RETAINED_EARNINGS: 'acc_3030',
  DELIVERY_INCOME: 'acc_4010',
  SERVICE_INCOME: 'acc_4020',
  COMMISSION_INCOME: 'acc_4030',
  ILLUSTRATIVE_GOODS_SALES: 'acc_4040',
  DISCOUNTS_ALLOWANCES: 'acc_5010',
  ILLUSTRATIVE_COGS: 'acc_5020',
  FUEL_EXPENSE: 'acc_5030',
  SALARY_EXPENSE: 'acc_5040',
  RENT_EXPENSE: 'acc_5050',
  OFFICE_EXPENSE: 'acc_5060',
} as const;

export const DEFAULT_CHART_OF_ACCOUNTS: Account[] = [
  {
    id: ACCOUNT_IDS.OFFICE_CASH,
    code: '1010',
    name: 'Office Cash',
    type: 'asset',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Physical cash held at Easy Way dispatch office.',
  },
  {
    id: ACCOUNT_IDS.BANK_UPI_CLEARING,
    code: '1020',
    name: 'Bank / UPI Clearing',
    type: 'asset',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Verified external UPI and bank transfers.',
  },
  {
    id: ACCOUNT_IDS.STAFF_CASH_CUSTODY,
    code: '1030',
    name: 'Staff Cash Custody',
    type: 'asset',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Cash advances and COD collections held by delivery staff.',
  },
  {
    id: ACCOUNT_IDS.ORDER_CLEARING,
    code: '1040',
    name: 'Order Settlement Clearing',
    type: 'asset',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Agency pass-through clearing for customer order purchases, fees, and collections.',
  },
  {
    id: ACCOUNT_IDS.COMMISSION_RECEIVABLE,
    code: '1050',
    name: 'Merchant Commission Receivable',
    type: 'asset',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Agreed merchant commissions receivable separately from customer totals.',
  },
  {
    id: ACCOUNT_IDS.MERCHANT_PAYABLE,
    code: '2010',
    name: 'Merchant Payable',
    type: 'liability',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Amounts owed to partner merchants for credit purchases.',
  },
  {
    id: ACCOUNT_IDS.STAFF_REIMBURSEMENT_PAYABLE,
    code: '2020',
    name: 'Staff Reimbursement Payable',
    type: 'liability',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Approved out-of-pocket merchant bills paid by delivery staff.',
  },
  {
    id: ACCOUNT_IDS.CUSTOMER_ADVANCE_PAYABLE,
    code: '2030',
    name: 'Customer Advance / Refund Payable',
    type: 'liability',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Verified customer prepayments and pending refunds.',
  },
  {
    id: ACCOUNT_IDS.OWNER_CAPITAL,
    code: '3010',
    name: 'Owner Capital',
    type: 'equity',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Proprietor/startup capital introduced into operations.',
  },
  {
    id: ACCOUNT_IDS.OWNER_DRAWINGS,
    code: '3020',
    name: 'Owner Drawings',
    type: 'equity',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Drawings by proprietors.',
  },
  {
    id: ACCOUNT_IDS.RETAINED_EARNINGS,
    code: '3030',
    name: 'Retained Earnings',
    type: 'equity',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Accumulated operating surplus/deficit.',
  },
  {
    id: ACCOUNT_IDS.DELIVERY_INCOME,
    code: '4010',
    name: 'Delivery Income',
    type: 'income',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Delivery fees recognised upon order fulfilment.',
  },
  {
    id: ACCOUNT_IDS.SERVICE_INCOME,
    code: '4020',
    name: 'Service Income',
    type: 'income',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Handling/service charges and approved markup recognised on fulfilment.',
  },
  {
    id: ACCOUNT_IDS.COMMISSION_INCOME,
    code: '4030',
    name: 'Commission Income',
    type: 'income',
    normalBalance: 'credit',
    isSystem: true,
    description: 'Merchant commission earned separately.',
  },
  {
    id: ACCOUNT_IDS.ILLUSTRATIVE_GOODS_SALES,
    code: '4040',
    name: 'Goods Sales (Illustrative Principal Model Only)',
    type: 'income',
    normalBalance: 'credit',
    isSystem: false,
    description: 'Inactive under agency policy; reserved for illustrative principal-model preview.',
  },
  {
    id: ACCOUNT_IDS.DISCOUNTS_ALLOWANCES,
    code: '5010',
    name: 'Discounts & Allowances',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: true,
    description: 'Approved customer discounts/allowances under illustrative agency policy.',
  },
  {
    id: ACCOUNT_IDS.ILLUSTRATIVE_COGS,
    code: '5020',
    name: 'Cost of Goods Sold (Illustrative Principal Model Only)',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Inactive under agency policy; reserved for illustrative principal-model preview.',
  },
  {
    id: ACCOUNT_IDS.FUEL_EXPENSE,
    code: '5030',
    name: 'Fuel & Conveyance Expense',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Delivery vehicle fuel reimbursements.',
  },
  {
    id: ACCOUNT_IDS.SALARY_EXPENSE,
    code: '5040',
    name: 'Staff Salary & Stipend',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Staff remuneration.',
  },
  {
    id: ACCOUNT_IDS.RENT_EXPENSE,
    code: '5050',
    name: 'Office Rent',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Dispatch office rent.',
  },
  {
    id: ACCOUNT_IDS.OFFICE_EXPENSE,
    code: '5060',
    name: 'Office & Misc Expense',
    type: 'expense',
    normalBalance: 'debit',
    isSystem: false,
    description: 'Packaging, phone, and general dispatch costs.',
  },
];

export interface CreateVoucherInput {
  type: VoucherType;
  status?: Extract<VoucherStatus, 'draft' | 'posted'>;
  date?: string;
  postingDate?: string;
  narration: string;
  idempotencyKey: string;
  orderId?: string;
  merchantId?: string;
  staffId?: string;
  paymentReference?: string;
  lines: Array<{
    accountId: string;
    debitPaise: Paise;
    creditPaise: Paise;
    narration?: string;
    orderId?: string;
    merchantId?: string;
    staffId?: string;
  }>;
}

export function validateVoucherLines(
  state: DemoState,
  lines: CreateVoucherInput['lines']
): { debitSum: Paise; creditSum: Paise } {
  if (!lines || lines.length < 2) {
    throw new Error('A double-entry voucher requires at least 2 lines.');
  }

  let debitSum = 0;
  let creditSum = 0;

  for (const line of lines) {
    if (!state.accounts.some((a) => a.id === line.accountId)) {
      throw new Error(`Invalid account reference: ${line.accountId}`);
    }
    if (!Number.isInteger(line.debitPaise) || !Number.isInteger(line.creditPaise)) {
      throw new Error('Voucher amounts must be integer paise.');
    }
    if (line.debitPaise < 0 || line.creditPaise < 0) {
      throw new Error('Voucher debit/credit amounts cannot be negative.');
    }
    if (line.debitPaise > 0 && line.creditPaise > 0) {
      throw new Error('A single voucher line cannot have both debit and credit values.');
    }
    if (line.debitPaise === 0 && line.creditPaise === 0) {
      throw new Error('A voucher line cannot have zero debit and zero credit.');
    }
    debitSum += line.debitPaise;
    creditSum += line.creditPaise;
  }

  if (debitSum <= 0 || debitSum !== creditSum) {
    throw new Error(
      `Unbalanced voucher rejected: Debits (${formatINR(debitSum)}) != Credits (${formatINR(creditSum)}).`
    );
  }

  return { debitSum, creditSum };
}

export function createOrPostVoucher(
  state: DemoState,
  input: CreateVoucherInput
): { state: DemoState; voucher: Voucher } {
  if (!input.narration.trim()) {
    throw new Error('Voucher narration is required.');
  }
  if (!input.idempotencyKey.trim()) {
    throw new Error('Idempotency key is required.');
  }

  // Idempotency guard: reject duplicate economic events
  const existing = state.vouchers.find((v) => v.idempotencyKey === input.idempotencyKey);
  if (existing) {
    throw new Error(`Duplicate posting blocked (idempotency key "${input.idempotencyKey}" already used by ${existing.voucherRef}).`);
  }

  const dateKey = input.date ?? toISTDateKey(state.virtualNowISO);
  const postingDate = input.postingDate ?? dateKey;
  const period = state.periods.find(
    (p) => postingDate >= p.startDate && postingDate <= p.endDate
  );
  if (!period) {
    throw new Error(`No fiscal period configured for posting date ${postingDate}.`);
  }
  if (period.locked) {
    throw new Error(`Fiscal period "${period.name}" is locked. Cannot post voucher.`);
  }

  const { debitSum } = validateVoucherLines(state, input.lines);

  const status: VoucherStatus = input.status ?? 'posted';
  const seq = state.nextVoucherSeq;
  const voucherRef = formatDocRef('VCH', seq, 4);
  const now = state.virtualNowISO;
  const actor = getActiveActorName(state);

  const lines: VoucherLine[] = input.lines.map((l) => ({
    id: makeId('vln'),
    accountId: l.accountId,
    debitPaise: l.debitPaise,
    creditPaise: l.creditPaise,
    narration: l.narration,
    orderId: l.orderId ?? input.orderId,
    merchantId: l.merchantId ?? input.merchantId,
    staffId: l.staffId ?? input.staffId,
  }));

  const voucher: Voucher = {
    id: makeId('vch'),
    voucherRef,
    type: input.type,
    status,
    date: dateKey,
    postingDate,
    periodId: period.id,
    narration: input.narration.trim(),
    idempotencyKey: input.idempotencyKey,
    orderId: input.orderId,
    merchantId: input.merchantId,
    staffId: input.staffId,
    paymentReference: input.paymentReference,
    createdBy: actor,
    approvedBy: status === 'posted' ? actor : undefined,
    createdAt: now,
    postedAt: status === 'posted' ? now : undefined,
    lines,
  };

  const audit = createAuditEvent(state, {
    entityType: 'voucher',
    entityId: voucher.id,
    entityRef: voucherRef,
    eventType: status === 'posted' ? 'voucher_posted' : 'voucher_draft_saved',
    newValue: `${input.type} ${formatINR(debitSum)} — ${voucher.narration}`,
  });

  return {
    state: {
      ...state,
      nextVoucherSeq: seq + 1,
      vouchers: [voucher, ...state.vouchers],
      auditEvents: [audit, ...state.auditEvents],
    },
    voucher,
  };
}

export function postDraftVoucher(state: DemoState, voucherId: string): DemoState {
  const voucher = state.vouchers.find((v) => v.id === voucherId);
  if (!voucher) throw new Error('Voucher not found.');
  if (voucher.status !== 'draft') {
    throw new Error(`Only draft vouchers can be posted (current status: ${voucher.status}).`);
  }
  const period = state.periods.find((p) => p.id === voucher.periodId);
  if (period?.locked) {
    throw new Error(`Fiscal period "${period.name}" is locked.`);
  }
  validateVoucherLines(state, voucher.lines);
  const now = state.virtualNowISO;
  const actor = getActiveActorName(state);

  const updated: Voucher = {
    ...voucher,
    status: 'posted',
    approvedBy: actor,
    postedAt: now,
  };

  const audit = createAuditEvent(state, {
    entityType: 'voucher',
    entityId: voucher.id,
    entityRef: voucher.voucherRef,
    eventType: 'voucher_posted',
    previousValue: 'draft',
    newValue: 'posted',
  });

  return {
    ...state,
    vouchers: state.vouchers.map((v) => (v.id === voucherId ? updated : v)),
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function reverseVoucher(
  state: DemoState,
  voucherId: string,
  reason: string
): { state: DemoState; reversalVoucher: Voucher } {
  const original = state.vouchers.find((v) => v.id === voucherId);
  if (!original) throw new Error('Voucher not found.');
  if (original.status !== 'posted') {
    throw new Error('Only posted vouchers can be reversed.');
  }
  if (original.reversedByVoucherId) {
    throw new Error('Voucher has already been reversed.');
  }
  if (!reason.trim()) {
    throw new Error('A reversal reason is required.');
  }

  const period = state.periods.find((p) => p.id === original.periodId);
  if (period?.locked) {
    throw new Error(`Fiscal period "${period.name}" is locked.`);
  }

  const reversedLines = original.lines.map((l) => ({
    accountId: l.accountId,
    debitPaise: l.creditPaise,
    creditPaise: l.debitPaise,
    narration: `Reversal of ${original.voucherRef}: ${l.narration ?? original.narration}`,
    orderId: l.orderId,
    merchantId: l.merchantId,
    staffId: l.staffId,
  }));

  const { state: withReversal, voucher: reversalVoucher } = createOrPostVoucher(state, {
    type: 'reversal',
    status: 'posted',
    narration: `Reversal of ${original.voucherRef} (${reason})`,
    idempotencyKey: `rev_${original.id}`,
    orderId: original.orderId,
    merchantId: original.merchantId,
    staffId: original.staffId,
    lines: reversedLines,
  });

  const finalReversal: Voucher = {
    ...reversalVoucher,
    reversesVoucherId: original.id,
    reversalReason: reason,
  };

  const updatedVouchers = withReversal.vouchers.map((v) => {
    if (v.id === original.id) {
      return { ...v, status: 'reversed' as const, reversedByVoucherId: finalReversal.id, reversalReason: reason };
    }
    if (v.id === finalReversal.id) {
      return finalReversal;
    }
    return v;
  });

  const audit = createAuditEvent(withReversal, {
    entityType: 'voucher',
    entityId: original.id,
    entityRef: original.voucherRef,
    eventType: 'voucher_reversed',
    previousValue: 'posted',
    newValue: `reversed by ${finalReversal.voucherRef}`,
    reason,
  });

  return {
    state: {
      ...withReversal,
      vouchers: updatedVouchers,
      auditEvents: [audit, ...withReversal.auditEvents],
    },
    reversalVoucher: finalReversal,
  };
}

// Operational accounting helpers

export function issueStaffAdvance(
  state: DemoState,
  staffId: string,
  amountPaise: Paise,
  source: 'office_cash' | 'office_bank',
  notes: string
): DemoState {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('Advance amount must be a positive integer in paise.');
  }
  const staff = state.staff.find((s) => s.id === staffId);
  if (!staff) throw new Error('Staff member not found.');

  const creditAcc = source === 'office_bank' ? ACCOUNT_IDS.BANK_UPI_CLEARING : ACCOUNT_IDS.OFFICE_CASH;
  const { state: next, voucher } = createOrPostVoucher(state, {
    type: 'contra',
    narration: `Cash advance issued to ${staff.name}${notes ? ` — ${notes}` : ''}`,
    idempotencyKey: `adv_${staffId}_${state.nextVoucherSeq}_${amountPaise}`,
    staffId,
    lines: [
      { accountId: ACCOUNT_IDS.STAFF_CASH_CUSTODY, debitPaise: amountPaise, creditPaise: 0, staffId },
      { accountId: creditAcc, debitPaise: 0, creditPaise: amountPaise },
    ],
  });

  const custodyEvent: StaffCustody = {
    id: makeId('cust'),
    staffId,
    type: 'advance',
    amountPaise,
    voucherId: voucher.id,
    notes: notes || 'Cash advance issued',
    recordedBy: getActiveActorName(state),
    recordedAt: state.virtualNowISO,
  };

  return {
    ...next,
    staffCustodyEvents: [custodyEvent, ...next.staffCustodyEvents],
  };
}

export function recordMerchantBillAndPost(
  state: DemoState,
  input: {
    orderId: string;
    merchantRequestId: string;
    billNumber: string;
    amountPaise: Paise;
    fundingSource: FundingSource;
    attachmentId?: string;
    notes?: string;
  }
): DemoState {
  if (!Number.isInteger(input.amountPaise) || input.amountPaise < 0) {
    throw new Error('Bill amount must be non-negative.');
  }
  const order = state.orders.find((o) => o.id === input.orderId);
  if (!order) throw new Error('Order not found.');
  const mreq = order.merchantRequests.find((r) => r.id === input.merchantRequestId);
  if (!mreq) throw new Error('Merchant request not found.');
  const merchant = state.merchants.find((m) => m.id === mreq.merchantId);
  if (!merchant) throw new Error('Merchant not found.');

  // Prevent duplicate bill for the same merchant request
  if (mreq.actualBillId) {
    throw new Error(`A bill is already recorded for ${merchant.name} on ${order.orderRef}.`);
  }

  const billId = makeId('bill');
  const now = state.virtualNowISO;
  const actor = getActiveActorName(state);

  let nextState = state;
  let postedVoucherId: string | undefined;

  if (input.amountPaise > 0) {
    let creditAccountId: string = ACCOUNT_IDS.OFFICE_CASH;
    let creditStaffId: string | undefined;
    let creditMerchantId: string | undefined;

    switch (input.fundingSource) {
      case 'staff_custody':
        creditAccountId = ACCOUNT_IDS.STAFF_CASH_CUSTODY;
        creditStaffId = order.assignedStaffId;
        break;
      case 'office_cash':
        creditAccountId = ACCOUNT_IDS.OFFICE_CASH;
        break;
      case 'office_bank':
        creditAccountId = ACCOUNT_IDS.BANK_UPI_CLEARING;
        break;
      case 'merchant_credit':
        creditAccountId = ACCOUNT_IDS.MERCHANT_PAYABLE;
        creditMerchantId = merchant.id;
        break;
      case 'staff_out_of_pocket':
        creditAccountId = ACCOUNT_IDS.STAFF_REIMBURSEMENT_PAYABLE;
        creditStaffId = order.assignedStaffId;
        break;
    }

    const { state: posted, voucher } = createOrPostVoucher(nextState, {
      type: 'purchase_settlement',
      narration: `Purchase bill ${input.billNumber || 'N/A'} at ${merchant.name} for ${order.orderRef} (${input.fundingSource.replace(/_/g, ' ')})`,
      idempotencyKey: `bill_${order.id}_${mreq.id}`,
      orderId: order.id,
      merchantId: merchant.id,
      staffId: order.assignedStaffId,
      paymentReference: input.billNumber,
      lines: [
        {
          accountId: ACCOUNT_IDS.ORDER_CLEARING,
          debitPaise: input.amountPaise,
          creditPaise: 0,
          orderId: order.id,
          merchantId: merchant.id,
        },
        {
          accountId: creditAccountId,
          debitPaise: 0,
          creditPaise: input.amountPaise,
          orderId: order.id,
          merchantId: creditMerchantId,
          staffId: creditStaffId,
        },
      ],
    });
    nextState = posted;
    postedVoucherId = voucher.id;
  }

  const bill: ActualBill = {
    id: billId,
    orderId: order.id,
    merchantRequestId: mreq.id,
    merchantId: merchant.id,
    billNumber: input.billNumber || `B-${order.orderRef}-${merchant.zone}`,
    amountPaise: input.amountPaise,
    fundingSource: input.fundingSource,
    attachmentId: input.attachmentId,
    notes: input.notes,
    recordedBy: actor,
    recordedAt: now,
    postedVoucherId,
  };

  const updatedBills = [...order.actualBills, bill];
  const actualMerchantTotal = updatedBills.reduce((s, b) => s + b.amountPaise, 0);
  const finalCustomerTotal = Math.max(
    0,
    actualMerchantTotal +
      order.charges.deliveryChargePaise +
      order.charges.serviceChargePaise +
      order.charges.markupPaise -
      order.charges.discountPaise
  );

  const updatedOrder: Order = {
    ...order,
    actualBills: updatedBills,
    finalMerchantTotalPaise: actualMerchantTotal,
    finalCustomerTotalPaise: finalCustomerTotal,
    merchantRequests: order.merchantRequests.map((r) =>
      r.id === mreq.id
        ? {
            ...r,
            actualBillId: bill.id,
            status: r.status === 'Pending confirmation' || r.status === 'Ready/Collecting' ? 'Collected' : r.status,
            collectedAt: r.collectedAt ?? now,
          }
        : r
    ),
    updatedAt: now,
  };

  const audit = createAuditEvent(nextState, {
    entityType: 'actual_bill',
    entityId: bill.id,
    entityRef: order.orderRef,
    eventType: 'merchant_bill_recorded',
    newValue: `${merchant.name}: ${formatINR(input.amountPaise)} via ${input.fundingSource}`,
  });

  return {
    ...nextState,
    orders: nextState.orders.map((o) => (o.id === order.id ? updatedOrder : o)),
    auditEvents: [audit, ...nextState.auditEvents],
  };
}

export function recogniseFulfilmentFeesAndDiscount(state: DemoState, orderId: string): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (order.status !== 'Delivered' && order.status !== 'Closed') {
    throw new Error('Delivery/service income can only be recognised once order is Delivered.');
  }

  let nextState = state;
  let revenueVoucherId = order.revenueRecognisedVoucherId;
  let discountVoucherId = order.discountRecognisedVoucherId;

  const totalFees =
    order.charges.deliveryChargePaise +
    order.charges.serviceChargePaise +
    order.charges.markupPaise;

  if (!revenueVoucherId && totalFees > 0) {
    const lines: CreateVoucherInput['lines'] = [
      {
        accountId: ACCOUNT_IDS.ORDER_CLEARING,
        debitPaise: totalFees,
        creditPaise: 0,
        orderId: order.id,
      },
    ];
    if (order.charges.deliveryChargePaise > 0) {
      lines.push({
        accountId: ACCOUNT_IDS.DELIVERY_INCOME,
        debitPaise: 0,
        creditPaise: order.charges.deliveryChargePaise,
        orderId: order.id,
      });
    }
    const serviceAndMarkup = order.charges.serviceChargePaise + order.charges.markupPaise;
    if (serviceAndMarkup > 0) {
      lines.push({
        accountId: ACCOUNT_IDS.SERVICE_INCOME,
        debitPaise: 0,
        creditPaise: serviceAndMarkup,
        orderId: order.id,
      });
    }

    const res = createOrPostVoucher(nextState, {
      type: 'journal',
      narration: `Recognise delivery & service income on fulfilment of ${order.orderRef}`,
      idempotencyKey: `fulfil_rev_${order.id}`,
      orderId: order.id,
      lines,
    });
    nextState = res.state;
    revenueVoucherId = res.voucher.id;
  }

  if (!discountVoucherId && order.charges.discountPaise > 0) {
    const res = createOrPostVoucher(nextState, {
      type: 'adjustment',
      narration: `Approved customer discount/allowance for ${order.orderRef}`,
      idempotencyKey: `fulfil_disc_${order.id}`,
      orderId: order.id,
      lines: [
        {
          accountId: ACCOUNT_IDS.DISCOUNTS_ALLOWANCES,
          debitPaise: order.charges.discountPaise,
          creditPaise: 0,
          orderId: order.id,
        },
        {
          accountId: ACCOUNT_IDS.ORDER_CLEARING,
          debitPaise: 0,
          creditPaise: order.charges.discountPaise,
          orderId: order.id,
        },
      ],
    });
    nextState = res.state;
    discountVoucherId = res.voucher.id;
  }

  return {
    ...nextState,
    orders: nextState.orders.map((o) =>
      o.id === order.id
        ? {
            ...o,
            revenueRecognisedVoucherId: revenueVoucherId,
            discountRecognisedVoucherId: discountVoucherId,
          }
        : o
    ),
  };
}

export function recomputeOrderPaymentStatus(
  order: Order,
  receipts: Receipt[]
): Order['paymentStatus'] {
  const orderReceipts = receipts.filter((r) => r.orderId === order.id);
  const verifiedTotal = orderReceipts
    .filter((r) => r.status === 'verified')
    .reduce((s, r) => s + r.amountPaise, 0);
  const pendingTotal = orderReceipts
    .filter((r) => r.status === 'pending_verification')
    .reduce((s, r) => s + r.amountPaise, 0);
  const hasRejected = orderReceipts.some((r) => r.status === 'rejected');
  const hasRefundPending = orderReceipts.some((r) => r.status === 'refunded');
  const targetTotal = computeFinalCustomerTotal(order);

  if (hasRejected) return 'Discrepancy';
  if (verifiedTotal >= targetTotal && targetTotal > 0 && pendingTotal === 0) {
    return 'Verified/Settled';
  }
  if (pendingTotal > 0) return 'Reported';
  if (hasRefundPending && verifiedTotal < targetTotal) return 'Refund pending';
  if (order.status === 'Delivered' || order.status === 'Out for delivery') return 'Due';
  return 'Estimated/Not due';
}

export function recordCustomerReceipt(
  state: DemoState,
  input: {
    orderId: string;
    method: PaymentMethod;
    amountPaise: Paise;
    externalReference?: string;
    collectedByStaffId?: string;
    attachmentId?: string;
    notes?: string;
  }
): { state: DemoState; receipt: Receipt } {
  if (!Number.isInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new Error('Receipt amount must be positive.');
  }
  const order = state.orders.find((o) => o.id === input.orderId);
  if (!order) throw new Error('Order not found.');

  const seq = state.nextReceiptSeq;
  const receiptRef = formatDocRef('RCP', seq, 4);
  const receiptId = makeId('rcp');
  const now = state.virtualNowISO;
  const actor = getActiveActorName(state);

  // Cash collected by staff or prepayment applied verifies directly; external UPI/bank stays pending_verification!
  const isImmediateVerified = input.method === 'cash' || input.method === 'prepayment_applied';

  let nextState = state;
  let postedVoucherId: string | undefined;

  if (isImmediateVerified) {
    const debitAccount =
      input.method === 'prepayment_applied'
        ? ACCOUNT_IDS.CUSTOMER_ADVANCE_PAYABLE
        : input.collectedByStaffId
          ? ACCOUNT_IDS.STAFF_CASH_CUSTODY
          : ACCOUNT_IDS.OFFICE_CASH;

    const { state: posted, voucher } = createOrPostVoucher(nextState, {
      type: 'receipt',
      narration: `Customer ${input.method === 'cash' ? 'cash' : 'prepayment'} receipt ${receiptRef} for ${order.orderRef}`,
      idempotencyKey: `rcp_${receiptId}`,
      orderId: order.id,
      staffId: input.collectedByStaffId,
      paymentReference: input.externalReference,
      lines: [
        {
          accountId: debitAccount,
          debitPaise: input.amountPaise,
          creditPaise: 0,
          orderId: order.id,
          staffId: input.collectedByStaffId,
        },
        {
          accountId: ACCOUNT_IDS.ORDER_CLEARING,
          debitPaise: 0,
          creditPaise: input.amountPaise,
          orderId: order.id,
        },
      ],
    });
    nextState = posted;
    postedVoucherId = voucher.id;
  }

  const receipt: Receipt = {
    id: receiptId,
    receiptRef,
    orderId: order.id,
    customerId: order.customerId,
    method: input.method,
    amountPaise: input.amountPaise,
    status: isImmediateVerified ? 'verified' : 'pending_verification',
    externalReference: input.externalReference,
    collectedByStaffId: input.collectedByStaffId,
    attachmentId: input.attachmentId,
    notes: input.notes,
    recordedBy: actor,
    recordedAt: now,
    verifiedBy: isImmediateVerified ? actor : undefined,
    verifiedAt: isImmediateVerified ? now : undefined,
    postedVoucherId,
    allocations: [
      {
        id: makeId('rall'),
        receiptId,
        orderId: order.id,
        amountPaise: input.amountPaise,
      },
    ],
  };

  const updatedReceipts = [receipt, ...nextState.receipts];
  const updatedOrders = nextState.orders.map((o) =>
    o.id === order.id
      ? { ...o, paymentStatus: recomputeOrderPaymentStatus(o, updatedReceipts), updatedAt: now }
      : o
  );

  const audit = createAuditEvent(nextState, {
    entityType: 'receipt',
    entityId: receipt.id,
    entityRef: order.orderRef,
    eventType: isImmediateVerified ? 'customer_cash_receipt_recorded' : 'external_upi_reported_pending',
    newValue: `${receiptRef} ${formatINR(input.amountPaise)} (${input.method})`,
  });

  return {
    state: {
      ...nextState,
      nextReceiptSeq: seq + 1,
      receipts: updatedReceipts,
      orders: updatedOrders,
      auditEvents: [audit, ...nextState.auditEvents],
    },
    receipt,
  };
}

export function verifyCustomerReceipt(state: DemoState, receiptId: string): DemoState {
  const receipt = state.receipts.find((r) => r.id === receiptId);
  if (!receipt) throw new Error('Receipt not found.');
  if (receipt.status !== 'pending_verification') {
    throw new Error(`Receipt ${receipt.receiptRef} is already ${receipt.status}.`);
  }
  const order = state.orders.find((o) => o.id === receipt.orderId);
  if (!order) throw new Error('Order not found.');

  const { state: posted, voucher } = createOrPostVoucher(state, {
    type: 'receipt',
    narration: `Verified external ${receipt.method.toUpperCase()} receipt ${receipt.receiptRef} (${receipt.externalReference ?? 'N/A'}) for ${order.orderRef}`,
    idempotencyKey: `verify_rcp_${receipt.id}`,
    orderId: order.id,
    paymentReference: receipt.externalReference,
    lines: [
      {
        accountId: ACCOUNT_IDS.BANK_UPI_CLEARING,
        debitPaise: receipt.amountPaise,
        creditPaise: 0,
        orderId: order.id,
      },
      {
        accountId: ACCOUNT_IDS.ORDER_CLEARING,
        debitPaise: 0,
        creditPaise: receipt.amountPaise,
        orderId: order.id,
      },
    ],
  });

  const now = state.virtualNowISO;
  const actor = getActiveActorName(state);
  const updatedReceipts = posted.receipts.map((r) =>
    r.id === receiptId
      ? {
          ...r,
          status: 'verified' as const,
          verifiedBy: actor,
          verifiedAt: now,
          postedVoucherId: voucher.id,
        }
      : r
  );

  const updatedOrders = posted.orders.map((o) =>
    o.id === order.id
      ? { ...o, paymentStatus: recomputeOrderPaymentStatus(o, updatedReceipts), updatedAt: now }
      : o
  );

  const audit = createAuditEvent(posted, {
    entityType: 'receipt',
    entityId: receipt.id,
    entityRef: order.orderRef,
    eventType: 'external_payment_verified',
    previousValue: 'pending_verification',
    newValue: `verified (${receipt.receiptRef} ${formatINR(receipt.amountPaise)})`,
  });

  return {
    ...posted,
    receipts: updatedReceipts,
    orders: updatedOrders,
    auditEvents: [audit, ...posted.auditEvents],
  };
}

export function rejectCustomerReceipt(
  state: DemoState,
  receiptId: string,
  reason: string
): DemoState {
  const receipt = state.receipts.find((r) => r.id === receiptId);
  if (!receipt) throw new Error('Receipt not found.');
  if (receipt.status !== 'pending_verification') {
    throw new Error('Only pending receipts can be rejected.');
  }
  if (!reason.trim()) throw new Error('Rejection reason is required.');

  const now = state.virtualNowISO;
  const updatedReceipts = state.receipts.map((r) =>
    r.id === receiptId ? { ...r, status: 'rejected' as const, notes: reason } : r
  );
  const updatedOrders = state.orders.map((o) =>
    o.id === receipt.orderId
      ? { ...o, paymentStatus: recomputeOrderPaymentStatus(o, updatedReceipts), updatedAt: now }
      : o
  );
  const order = state.orders.find((o) => o.id === receipt.orderId);
  const audit = createAuditEvent(state, {
    entityType: 'receipt',
    entityId: receipt.id,
    entityRef: order?.orderRef ?? receipt.receiptRef,
    eventType: 'external_payment_rejected',
    previousValue: 'pending_verification',
    newValue: 'rejected',
    reason,
  });

  return {
    ...state,
    receipts: updatedReceipts,
    orders: updatedOrders,
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function refundCustomerReceipt(
  state: DemoState,
  receiptId: string,
  amountPaise: Paise,
  mode: 'office_cash' | 'office_bank',
  reason: string
): DemoState {
  const receipt = state.receipts.find((r) => r.id === receiptId);
  if (!receipt) throw new Error('Receipt not found.');
  if (receipt.status !== 'verified') {
    throw new Error('Only verified receipts can be refunded.');
  }
  if (!Number.isInteger(amountPaise) || amountPaise <= 0 || amountPaise > receipt.amountPaise) {
    throw new Error('Invalid refund amount.');
  }
  if (!reason.trim()) throw new Error('Refund reason is required.');

  const order = state.orders.find((o) => o.id === receipt.orderId);
  const creditAcc = mode === 'office_bank' ? ACCOUNT_IDS.BANK_UPI_CLEARING : ACCOUNT_IDS.OFFICE_CASH;

  const { state: posted } = createOrPostVoucher(state, {
    type: 'refund',
    narration: `Customer refund linked to ${receipt.receiptRef} (${order?.orderRef ?? ''}): ${reason}`,
    idempotencyKey: `refund_${receipt.id}_${state.nextVoucherSeq}`,
    orderId: receipt.orderId,
    lines: [
      { accountId: ACCOUNT_IDS.ORDER_CLEARING, debitPaise: amountPaise, creditPaise: 0, orderId: receipt.orderId },
      { accountId: creditAcc, debitPaise: 0, creditPaise: amountPaise, orderId: receipt.orderId },
    ],
  });

  const updatedReceipts = posted.receipts.map((r) =>
    r.id === receiptId ? { ...r, status: 'refunded' as const, notes: reason } : r
  );

  const updatedOrders = posted.orders.map((o) =>
    o.id === receipt.orderId
      ? { ...o, paymentStatus: recomputeOrderPaymentStatus(o, updatedReceipts), updatedAt: posted.virtualNowISO }
      : o
  );

  const audit = createAuditEvent(posted, {
    entityType: 'receipt',
    entityId: receipt.id,
    entityRef: order?.orderRef ?? receipt.receiptRef,
    eventType: 'customer_refund_posted',
    newValue: `${formatINR(amountPaise)} refunded via ${mode}`,
    reason,
  });

  return {
    ...posted,
    receipts: updatedReceipts,
    orders: updatedOrders,
    auditEvents: [audit, ...posted.auditEvents],
  };
}

export function recordStaffRemittance(
  state: DemoState,
  staffId: string,
  amountPaise: Paise,
  notes: string
): DemoState {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('Remittance amount must be positive.');
  }
  const staff = state.staff.find((s) => s.id === staffId);
  if (!staff) throw new Error('Staff not found.');

  const { state: posted, voucher } = createOrPostVoucher(state, {
    type: 'contra',
    narration: `Cash remittance from ${staff.name} to Office Cash${notes ? ` — ${notes}` : ''}`,
    idempotencyKey: `remit_${staffId}_${state.nextVoucherSeq}_${amountPaise}`,
    staffId,
    lines: [
      { accountId: ACCOUNT_IDS.OFFICE_CASH, debitPaise: amountPaise, creditPaise: 0 },
      { accountId: ACCOUNT_IDS.STAFF_CASH_CUSTODY, debitPaise: 0, creditPaise: amountPaise, staffId },
    ],
  });

  const custodyEvent: StaffCustody = {
    id: makeId('cust'),
    staffId,
    type: 'remittance',
    amountPaise,
    voucherId: voucher.id,
    notes: notes || 'Cash remitted to office',
    recordedBy: getActiveActorName(state),
    recordedAt: state.virtualNowISO,
  };

  return {
    ...posted,
    staffCustodyEvents: [custodyEvent, ...posted.staffCustodyEvents],
  };
}

export function reconcileStaffCustody(
  state: DemoState,
  staffId: string,
  countedCashPaise: Paise,
  remittedPaise: Paise,
  notes: string
): DemoState {
  if (countedCashPaise < 0 || remittedPaise < 0) {
    throw new Error('Counted and remitted amounts cannot be negative.');
  }
  const staff = state.staff.find((s) => s.id === staffId);
  if (!staff) throw new Error('Staff not found.');

  const expectedBeforeRemit = getStaffCustodyBalance(state, staffId);
  let nextState = state;

  if (remittedPaise > 0) {
    nextState = recordStaffRemittance(nextState, staffId, remittedPaise, notes || 'Custody reconciliation remittance');
  }

  const remainingExpected = expectedBeforeRemit - remittedPaise;
  const variancePaise = countedCashPaise - remainingExpected;
  const status: Reconciliation['status'] =
    variancePaise === 0 ? 'balanced' : 'exception_unresolved';

  const recon: Reconciliation = {
    id: makeId('rec'),
    type: 'staff_custody',
    staffId,
    date: toISTDateKey(nextState.virtualNowISO),
    expectedCashPaise: expectedBeforeRemit,
    countedCashPaise,
    variancePaise,
    remittedPaise,
    carryForwardPaise: countedCashPaise,
    status,
    notes,
    approvedBy: getActiveActorName(nextState),
    createdAt: nextState.virtualNowISO,
  };

  const audit = createAuditEvent(nextState, {
    entityType: 'reconciliation',
    entityId: recon.id,
    entityRef: staff.name,
    eventType: variancePaise === 0 ? 'staff_custody_reconciled' : 'staff_custody_variance_logged',
    newValue: `Expected ${formatINR(expectedBeforeRemit)}, Remitted ${formatINR(remittedPaise)}, Counted ${formatINR(countedCashPaise)}, Variance ${formatINR(variancePaise)}`,
    reason: notes,
  });

  return {
    ...nextState,
    reconciliations: [recon, ...nextState.reconciliations],
    auditEvents: [audit, ...nextState.auditEvents],
  };
}

export function settleMerchantPayable(
  state: DemoState,
  merchantId: string,
  amountPaise: Paise,
  paymentMode: 'office_cash' | 'bank_upi',
  referenceNo: string,
  notes?: string
): DemoState {
  if (!Number.isInteger(amountPaise) || amountPaise <= 0) {
    throw new Error('Settlement amount must be positive.');
  }
  const merchant = state.merchants.find((m) => m.id === merchantId);
  if (!merchant) throw new Error('Merchant not found.');

  const outstanding = getMerchantPayableBalance(state, merchantId);
  if (amountPaise > outstanding) {
    throw new Error(
      `Settlement amount (${formatINR(amountPaise)}) exceeds outstanding payable (${formatINR(outstanding)}).`
    );
  }

  const creditAccount =
    paymentMode === 'bank_upi' ? ACCOUNT_IDS.BANK_UPI_CLEARING : ACCOUNT_IDS.OFFICE_CASH;
  const seq = state.nextSettlementSeq;
  const settlementRef = formatDocRef('MSET', seq, 4);

  const { state: posted, voucher } = createOrPostVoucher(state, {
    type: 'payment',
    narration: `Merchant payable settlement ${settlementRef} to ${merchant.name}${notes ? ` — ${notes}` : ''}`,
    idempotencyKey: `mset_${merchantId}_${seq}_${amountPaise}`,
    merchantId,
    paymentReference: referenceNo,
    lines: [
      { accountId: ACCOUNT_IDS.MERCHANT_PAYABLE, debitPaise: amountPaise, creditPaise: 0, merchantId },
      { accountId: creditAccount, debitPaise: 0, creditPaise: amountPaise },
    ],
  });

  const settlement: MerchantSettlement = {
    id: makeId('mset'),
    settlementRef,
    merchantId,
    amountPaise,
    paymentMode,
    referenceNo,
    voucherId: voucher.id,
    notes,
    settledBy: getActiveActorName(state),
    settledAt: state.virtualNowISO,
  };

  return {
    ...posted,
    nextSettlementSeq: seq + 1,
    merchantSettlements: [settlement, ...posted.merchantSettlements],
  };
}

export function closeOrderFinancially(state: DemoState, orderId: string): DemoState {
  let nextState = state;
  const initialOrder = nextState.orders.find((o) => o.id === orderId);
  if (!initialOrder) throw new Error('Order not found.');
  if (initialOrder.status !== 'Delivered') {
    throw new Error(`Order must be Delivered before financial closure (current: ${initialOrder.status}).`);
  }

  // Ensure every non-cancelled merchant request has a recorded actual bill
  const missingBills = initialOrder.merchantRequests.filter(
    (mr) => mr.status !== 'Cancelled' && mr.status !== 'Unavailable' && !mr.actualBillId
  );
  if (missingBills.length > 0) {
    throw new Error('Record actual merchant bills for all active shops before closing financially.');
  }

  // Ensure fulfilment income & discount are recognised idempotently
  nextState = recogniseFulfilmentFeesAndDiscount(nextState, orderId);

  const order = nextState.orders.find((o) => o.id === orderId)!;
  const orderReceipts = nextState.receipts.filter((r) => r.orderId === orderId);
  const pendingReceipts = orderReceipts.filter((r) => r.status === 'pending_verification');
  if (pendingReceipts.length > 0) {
    throw new Error(
      `Closure blocked: ${pendingReceipts.length} customer payment(s) still awaiting verification.`
    );
  }
  const rejectedReceipts = orderReceipts.filter((r) => r.status === 'rejected');
  if (rejectedReceipts.length > 0) {
    throw new Error('Closure blocked: unresolved rejected/discrepancy payment exists.');
  }

  const targetTotal = computeFinalCustomerTotal(order);
  const verifiedSum = orderReceipts
    .filter((r) => r.status === 'verified')
    .reduce((s, r) => s + r.amountPaise, 0);

  if (verifiedSum !== targetTotal) {
    throw new Error(
      `Closure blocked: verified customer collections (${formatINR(verifiedSum)}) do not match final customer total (${formatINR(targetTotal)}).`
    );
  }

  const clearingBalance = getOrderClearingBalance(nextState, orderId);
  if (clearingBalance !== 0) {
    throw new Error(
      `Closure blocked: Order Settlement Clearing has non-zero balance (${formatINR(clearingBalance)}).`
    );
  }

  const now = nextState.virtualNowISO;
  const updatedOrder: Order = {
    ...order,
    status: 'Closed',
    paymentStatus: 'Verified/Settled',
    finalCustomerTotalPaise: targetTotal,
    updatedAt: now,
  };

  const statusEvent = {
    id: makeId('stev'),
    entityType: 'order' as const,
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'Closed',
    changedBy: getActiveActorName(nextState),
    changedAt: now,
    reason: 'All merchant bills, fees, and customer receipts verified and settled',
  };

  const audit = createAuditEvent(nextState, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'order_financially_closed',
    previousValue: order.status,
    newValue: 'Closed',
  });

  return {
    ...nextState,
    orders: nextState.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    statusEvents: [statusEvent, ...nextState.statusEvents],
    auditEvents: [audit, ...nextState.auditEvents],
  };
}

// =========================================================================
// Ledger Query & Financial Reporting Functions (100% derived from journal)
// =========================================================================

export function getActivePostedLines(state: DemoState, dateRange?: { from?: string; to?: string }) {
  const activeVouchers = state.vouchers.filter((v) => {
    if (v.status === 'draft') return false;
    // Note: both 'posted' and 'reversed' vouchers remain in the ledger, with the linked reversal voucher offsetting the reversed one!
    if (dateRange?.from && v.postingDate < dateRange.from) return false;
    if (dateRange?.to && v.postingDate > dateRange.to) return false;
    return true;
  });

  const rows: Array<{
    voucher: Voucher;
    line: VoucherLine;
  }> = [];

  for (const v of activeVouchers) {
    for (const l of v.lines) {
      rows.push({ voucher: v, line: l });
    }
  }
  return rows;
}

export function getAccountRawTotals(
  state: DemoState,
  accountId: string,
  dateRange?: { from?: string; to?: string }
): { debitPaise: Paise; creditPaise: Paise; netDebitMinusCreditPaise: Paise } {
  const rows = getActivePostedLines(state, dateRange);
  let debitPaise = 0;
  let creditPaise = 0;
  for (const { line } of rows) {
    if (line.accountId === accountId) {
      debitPaise += line.debitPaise;
      creditPaise += line.creditPaise;
    }
  }
  return {
    debitPaise,
    creditPaise,
    netDebitMinusCreditPaise: debitPaise - creditPaise,
  };
}

export function getAccountBalance(state: DemoState, accountId: string): Paise {
  const acc = state.accounts.find((a) => a.id === accountId);
  if (!acc) return 0;
  const { netDebitMinusCreditPaise } = getAccountRawTotals(state, accountId);
  return acc.normalBalance === 'debit'
    ? netDebitMinusCreditPaise
    : -netDebitMinusCreditPaise;
}

export function getStaffCustodyBalance(state: DemoState, staffId: string): Paise {
  const rows = getActivePostedLines(state);
  let balance = 0;
  for (const { line } of rows) {
    if (line.accountId === ACCOUNT_IDS.STAFF_CASH_CUSTODY && line.staffId === staffId) {
      balance += line.debitPaise - line.creditPaise;
    }
  }
  return balance;
}

export function getMerchantPayableBalance(state: DemoState, merchantId: string): Paise {
  const rows = getActivePostedLines(state);
  let balance = 0;
  for (const { line } of rows) {
    if (line.accountId === ACCOUNT_IDS.MERCHANT_PAYABLE && line.merchantId === merchantId) {
      balance += line.creditPaise - line.debitPaise;
    }
  }
  return balance;
}

export function getOrderClearingBalance(state: DemoState, orderId: string): Paise {
  const rows = getActivePostedLines(state);
  let balance = 0;
  for (const { line } of rows) {
    if (line.accountId === ACCOUNT_IDS.ORDER_CLEARING && line.orderId === orderId) {
      balance += line.debitPaise - line.creditPaise;
    }
  }
  return balance;
}

export interface TrialBalanceRow {
  account: Account;
  debitPaise: Paise;
  creditPaise: Paise;
  closingDebitPaise: Paise;
  closingCreditPaise: Paise;
}

export function getTrialBalance(
  state: DemoState,
  dateRange?: { from?: string; to?: string }
): {
  rows: TrialBalanceRow[];
  totalDebitMovement: Paise;
  totalCreditMovement: Paise;
  totalClosingDebit: Paise;
  totalClosingCredit: Paise;
  isBalanced: boolean;
} {
  const rows: TrialBalanceRow[] = [];
  let totalDebitMovement = 0;
  let totalCreditMovement = 0;
  let totalClosingDebit = 0;
  let totalClosingCredit = 0;

  for (const account of state.accounts) {
    const { debitPaise, creditPaise, netDebitMinusCreditPaise } = getAccountRawTotals(
      state,
      account.id,
      dateRange
    );
    if (debitPaise === 0 && creditPaise === 0) continue;

    const closingDebitPaise = netDebitMinusCreditPaise > 0 ? netDebitMinusCreditPaise : 0;
    const closingCreditPaise = netDebitMinusCreditPaise < 0 ? -netDebitMinusCreditPaise : 0;

    totalDebitMovement += debitPaise;
    totalCreditMovement += creditPaise;
    totalClosingDebit += closingDebitPaise;
    totalClosingCredit += closingCreditPaise;

    rows.push({
      account,
      debitPaise,
      creditPaise,
      closingDebitPaise,
      closingCreditPaise,
    });
  }

  return {
    rows,
    totalDebitMovement,
    totalCreditMovement,
    totalClosingDebit,
    totalClosingCredit,
    isBalanced: totalClosingDebit === totalClosingCredit && totalDebitMovement === totalCreditMovement,
  };
}

export function getProfitAndLoss(
  state: DemoState,
  dateRange?: { from?: string; to?: string }
) {
  const incomeRows: Array<{ account: Account; amountPaise: Paise }> = [];
  const expenseRows: Array<{ account: Account; amountPaise: Paise }> = [];
  let totalIncomePaise = 0;
  let totalExpensePaise = 0;

  for (const acc of state.accounts) {
    const { netDebitMinusCreditPaise } = getAccountRawTotals(state, acc.id, dateRange);
    if (acc.type === 'income') {
      const amt = -netDebitMinusCreditPaise;
      if (amt !== 0) {
        incomeRows.push({ account: acc, amountPaise: amt });
        totalIncomePaise += amt;
      }
    } else if (acc.type === 'expense') {
      const amt = netDebitMinusCreditPaise;
      if (amt !== 0) {
        expenseRows.push({ account: acc, amountPaise: amt });
        totalExpensePaise += amt;
      }
    }
  }

  return {
    incomeRows,
    expenseRows,
    totalIncomePaise,
    totalExpensePaise,
    netProfitPaise: totalIncomePaise - totalExpensePaise,
  };
}

export function getBalanceSheet(state: DemoState, asOfDate?: string) {
  const range = asOfDate ? { to: asOfDate } : undefined;
  const pnl = getProfitAndLoss(state, range);

  const assetRows: Array<{ account: Account; amountPaise: Paise }> = [];
  const liabilityRows: Array<{ account: Account; amountPaise: Paise }> = [];
  const equityRows: Array<{ account: Account; amountPaise: Paise }> = [];

  let totalAssetsPaise = 0;
  let totalLiabilitiesPaise = 0;
  let totalBaseEquityPaise = 0;

  for (const acc of state.accounts) {
    const { netDebitMinusCreditPaise } = getAccountRawTotals(state, acc.id, range);
    if (acc.type === 'asset') {
      if (netDebitMinusCreditPaise !== 0) {
        assetRows.push({ account: acc, amountPaise: netDebitMinusCreditPaise });
        totalAssetsPaise += netDebitMinusCreditPaise;
      }
    } else if (acc.type === 'liability') {
      const amt = -netDebitMinusCreditPaise;
      if (amt !== 0) {
        liabilityRows.push({ account: acc, amountPaise: amt });
        totalLiabilitiesPaise += amt;
      }
    } else if (acc.type === 'equity') {
      const amt = -netDebitMinusCreditPaise;
      if (amt !== 0) {
        equityRows.push({ account: acc, amountPaise: amt });
        totalBaseEquityPaise += amt;
      }
    }
  }

  const totalEquityPaise = totalBaseEquityPaise + pnl.netProfitPaise;
  const isBalanced = totalAssetsPaise === totalLiabilitiesPaise + totalEquityPaise;

  return {
    assetRows,
    liabilityRows,
    equityRows,
    currentPeriodProfitPaise: pnl.netProfitPaise,
    totalAssetsPaise,
    totalLiabilitiesPaise,
    totalEquityPaise,
    isBalanced,
  };
}
