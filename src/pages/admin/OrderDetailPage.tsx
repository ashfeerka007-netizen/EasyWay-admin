import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Lock,
  MessageSquare,
  PauseCircle,
  Receipt as ReceiptIcon,
  RefreshCw,
  ShieldCheck,
  Store,
  Truck,
  XCircle,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  MerchantReqChip,
  OrderStatusChip,
  PaymentStatusChip,
  PunctualityChip,
} from '../../components/ui/StatusChip';
import { WhatsAppPreviewModal } from '../../components/ui/WhatsAppPreviewModal';
import { getOrderClearingBalance } from '../../services/accountingService';
import {
  buildPublicTrackingUrl,
  generateCustomerMessage,
  generateMerchantPurchaseMessage,
} from '../../services/communicationsService';
import { computePunctuality } from '../../services/dispatchService';
import { computeFinalCustomerTotal, getLatestEstimate } from '../../services/orderService';
import { useAppStore } from '../../store/useAppStore';
import type {
  FundingSource,
  MerchantRequestStatus,
  MessageType,
  PaymentMethod,
} from '../../types/domain';
import {
  formatINR,
  formatISTDateTime,
  formatWindowIST,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../../utils/format';

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const {
    state,
    confirmDraftOrderAction,
    reviseOrderEstimateAction,
    recordOrderApprovalAction,
    transitionOrderStatusAction,
    updateMerchantRequestStatusAction,
    revokeOrRestoreTrackingToken,
    initiateMessagePreviewAction,
    recordMerchantBillAction,
    recordCustomerReceiptAction,
    verifyCustomerReceiptAction,
    rejectCustomerReceiptAction,
    refundCustomerReceiptAction,
    closeOrderFinanciallyAction,
  } = useAppStore();

  const order = state.orders.find((o) => o.id === id);
  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;

  // WhatsApp Preview State
  const [waModal, setWaModal] = useState<{
    open: boolean;
    messageId: string | null;
    text: string;
    recipientLabel: string;
    recipientMaskedContact: string;
    type: MessageType;
    trackingUrl?: string;
  }>({
    open: false,
    messageId: null,
    text: '',
    recipientLabel: '',
    recipientMaskedContact: '',
    type: 'customer_ack',
  });

  // Modals
  const [reviseModalOpen, setReviseModalOpen] = useState(false);
  const [reviseReason, setReviseReason] = useState('');
  const [reviseDiscountRupees, setReviseDiscountRupees] = useState('');
  const [reviseDeliveryRupees, setReviseDeliveryRupees] = useState('');

  const [approvalModalOpen, setApprovalModalOpen] = useState(false);
  const [approvalDesc, setApprovalDesc] = useState('');
  const [approvalReason, setApprovalReason] = useState('');
  const [approvalContactedBy, setApprovalContactedBy] = useState('Ananya Menon (Admin)');
  const [approvalApproved, setApprovalApproved] = useState(true);

  const [billModalReqId, setBillModalReqId] = useState<string | null>(null);
  const [billNum, setBillNum] = useState('');
  const [billAmountRupees, setBillAmountRupees] = useState('');
  const [billFunding, setBillFunding] = useState<FundingSource>('staff_custody');

  const [receiptModalOpen, setReceiptModalOpen] = useState(false);
  const [receiptMethod, setReceiptMethod] = useState<PaymentMethod>('cash');
  const [receiptAmountRupees, setReceiptAmountRupees] = useState('');
  const [receiptRefExt, setReceiptRefExt] = useState('');
  const [receiptNotes, setReceiptNotes] = useState('');

  const [statusReasonModal, setStatusReasonModal] = useState<{
    open: boolean;
    targetStatus: 'Hold' | 'Cancelled' | 'Delivery failed' | null;
    reason: string;
  }>({ open: false, targetStatus: null, reason: '' });

  const [actionMsg, setActionMsg] = useState<string | null>(null);

  const linkedVouchers = useMemo(() => {
    if (!order) return [];
    return state.vouchers.filter((v) => v.orderId === order.id);
  }, [state.vouchers, order]);

  const orderReceipts = useMemo(() => {
    if (!order) return [];
    return state.receipts.filter((r) => r.orderId === order.id);
  }, [state.receipts, order]);

  const orderAudits = useMemo(() => {
    if (!order) return [];
    return state.auditEvents.filter(
      (a) => a.entityId === order.id || a.entityRef === order.orderRef
    );
  }, [state.auditEvents, order]);

  if (!order) {
    return (
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-8 text-center">
        <p className="text-sm text-[#60716D]">Order not found.</p>
        <Link to="/admin/orders" className="mt-3 inline-block text-sm font-semibold text-[#087A58]">
          Back to Orders
        </Link>
      </div>
    );
  }

  const customer = state.customers.find((c) => c.id === order.customerId);
  const address = customer?.addresses.find((a) => a.id === order.addressId);
  const staff = state.staff.find((s) => s.id === order.assignedStaffId);
  const latestEst = getLatestEstimate(order);
  const finalCustomerTotal = computeFinalCustomerTotal(order);
  const punctuality = computePunctuality(order, state.virtualNowISO);
  const tokenRecord = state.trackingTokens.find((t) => t.token === order.trackingToken);
  const trackingUrl = buildPublicTrackingUrl(order.trackingToken);
  const clearingBalance = getOrderClearingBalance(state, order.id);

  const verifiedCollectedPaise = orderReceipts
    .filter((r) => r.status === 'verified')
    .reduce((s, r) => s + r.amountPaise, 0);
  const pendingCollectedPaise = orderReceipts
    .filter((r) => r.status === 'pending_verification')
    .reduce((s, r) => s + r.amountPaise, 0);

  const openCustomerWhatsApp = (
    type: 'customer_ack' | 'customer_approval' | 'customer_eta_delay' | 'customer_out_for_delivery' | 'customer_final_receipt'
  ) => {
    if (!customer) return;
    const text = generateCustomerMessage(state, order.id, type);
    const msgId = initiateMessagePreviewAction({
      orderId: order.id,
      type,
      recipientLabel: customer.name,
      recipientContact: customer.phone,
      bodyText: text,
    });
    setWaModal({
      open: true,
      messageId: msgId,
      text,
      recipientLabel: customer.name,
      recipientMaskedContact: customer.phone,
      type,
      trackingUrl,
    });
  };

  const openMerchantWhatsApp = (merchantId: string) => {
    const merchant = state.merchants.find((m) => m.id === merchantId);
    if (!merchant) return;
    const text = generateMerchantPurchaseMessage(state, order.id, merchantId);
    const msgId = initiateMessagePreviewAction({
      orderId: order.id,
      merchantId,
      type: 'merchant_purchase',
      recipientLabel: merchant.name,
      recipientContact: merchant.phone,
      bodyText: text,
    });
    setWaModal({
      open: true,
      messageId: msgId,
      text,
      recipientLabel: merchant.name,
      recipientMaskedContact: merchant.phone,
      type: 'merchant_purchase',
    });
  };

  const handleCloseFinancially = () => {
    setActionMsg(null);
    try {
      closeOrderFinanciallyAction(order.id);
      setActionMsg('Order closed financially! Order Settlement Clearing is ₹0 and all vouchers posted.');
    } catch (err) {
      setActionMsg(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2">
            <Link
              to="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#60716D] hover:text-[#172C28]"
            >
              <ArrowLeft className="h-3.5 w-3.5" /> All Orders
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-xl font-bold text-[#172C28]">{order.orderRef}</h2>
              <OrderStatusChip status={order.status} />
              <PaymentStatusChip status={order.paymentStatus} />
              <PunctualityChip status={punctuality} />
            </div>
            <p className="text-xs text-[#60716D]">
              Customer: <strong className="text-[#172C28]">{customer?.name}</strong> ({customer?.phone}) •{' '}
              Zone {order.zone} ({address?.line1}) • Source: <span className="capitalize">{order.source}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {order.status === 'Draft' && (
              <button
                type="button"
                onClick={() => confirmDraftOrderAction(order.id)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
              >
                <CheckCircle2 className="h-4 w-4" /> Confirm Order
              </button>
            )}
            {order.status === 'Confirmed' && (
              <Link
                to="/admin/dispatch"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
              >
                <Truck className="h-4 w-4" /> Dispatch Order
              </Link>
            )}
            <button
              type="button"
              onClick={() => openCustomerWhatsApp('customer_ack')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-xs font-medium text-[#172C28] hover:bg-[#F7F9F8]"
            >
              <MessageSquare className="h-4 w-4 text-[#087A58]" /> Customer Ack Preview
            </button>
            <a
              href={`#/track/${order.trackingToken}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-xs font-medium text-[#087A58] hover:bg-[#F7F9F8]"
            >
              <ExternalLink className="h-4 w-4" /> Public Tracking
            </a>
          </div>
        </div>

        {/* Tracking Token State & Exception Controls */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#DBE5E0] pt-3 text-xs">
          <div className="flex flex-wrap items-center gap-3 text-[#60716D]">
            <span>
              Promised: <strong className="text-[#172C28]">{formatWindowIST(order.promisedWindowStartISO, order.promisedWindowEndISO)}</strong>
            </span>
            <span>
              Current ETA: <strong className="text-[#172C28]">{formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO)}</strong>
            </span>
            <span>
              Staff: <strong className="text-[#172C28]">{staff?.name ?? 'Unassigned'}</strong>
            </span>
            <span>
              Token ({tokenRecord?.state ?? 'active'}): <code className="rounded bg-[#F7F9F8] px-1.5 py-0.5">{order.trackingToken}</code>
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {tokenRecord?.state === 'active' ? (
              <>
                <button
                  type="button"
                  onClick={() => revokeOrRestoreTrackingToken(order.id, 'revoke')}
                  className="rounded border border-[#DBE5E0] px-2 py-1 text-[11px] hover:bg-[#F7F9F8]"
                >
                  Revoke Token
                </button>
                <button
                  type="button"
                  onClick={() => revokeOrRestoreTrackingToken(order.id, 'expire')}
                  className="rounded border border-[#DBE5E0] px-2 py-1 text-[11px] hover:bg-[#F7F9F8]"
                >
                  Expire Token
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => revokeOrRestoreTrackingToken(order.id, 'restore')}
                className="rounded border border-[#087A58] px-2 py-1 text-[11px] text-[#087A58]"
              >
                Restore Token
              </button>
            )}

            {!['Closed', 'Cancelled', 'Delivered'].includes(order.status) && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setStatusReasonModal({ open: true, targetStatus: 'Hold', reason: '' })
                  }
                  className="inline-flex items-center gap-1 rounded border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] text-amber-900"
                >
                  <PauseCircle className="h-3 w-3" /> Hold
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setStatusReasonModal({ open: true, targetStatus: 'Cancelled', reason: '' })
                  }
                  className="inline-flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-[11px] text-red-700"
                >
                  <XCircle className="h-3 w-3" /> Cancel
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {actionMsg && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
          {actionMsg}
        </div>
      )}

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Left 2 cols: Merchant Requests & Items + Customer Templates */}
        <div className="space-y-6 xl:col-span-2">
          {/* Merchant-Grouped Shopping Lists */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE5E0] pb-3">
              <div>
                <h3 className="text-sm font-semibold text-[#172C28]">
                  Merchant Purchase Requests ({order.merchantRequests.length} shop{order.merchantRequests.length > 1 ? 's' : ''})
                </h3>
                <p className="text-xs text-[#60716D]">
                  Each shop receives only its own items via manual WhatsApp preview.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setReviseDeliveryRupees(paiseToRupeesInput(order.charges.deliveryChargePaise));
                    setReviseDiscountRupees(paiseToRupeesInput(order.charges.discountPaise));
                    setReviseReason('');
                    setReviseModalOpen(true);
                  }}
                  disabled={order.status === 'Closed' || order.status === 'Cancelled'}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] px-2.5 py-1.5 text-xs font-medium hover:bg-[#F7F9F8] disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> Revise Estimate
                </button>
                <button
                  type="button"
                  onClick={() => setApprovalModalOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] px-2.5 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
                >
                  <ShieldCheck className="h-3.5 w-3.5 text-[#087A58]" /> Log Customer Approval
                </button>
              </div>
            </div>

            <div className="space-y-4">
              {order.merchantRequests.map((mr) => {
                const merchant = state.merchants.find((m) => m.id === mr.merchantId);
                const shopItems = order.items.filter((i) => i.merchantId === mr.merchantId);
                const bill = order.actualBills.find((b) => b.merchantRequestId === mr.id);

                return (
                  <div key={mr.id} className="rounded-xl border border-[#DBE5E0] bg-[#F7F9F8]/50 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <Store className="h-4 w-4 text-[#087A58]" />
                          <span className="font-semibold text-[#172C28]">{merchant?.name}</span>
                          <span className="text-xs text-[#60716D]">Zone {merchant?.zone}</span>
                          <MerchantReqChip status={mr.status} />
                        </div>
                        <div className="mt-0.5 text-xs text-[#60716D]">
                          Est. Subtotal: <strong className="text-[#172C28]">{formatINR(mr.estimatedSubtotalPaise)}</strong>
                          {bill && (
                            <>
                              {' '}• Actual Bill: <strong className="text-[#087A58]">{formatINR(bill.amountPaise)}</strong> ({bill.fundingSource.replace(/_/g, ' ')})
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openMerchantWhatsApp(mr.merchantId)}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
                        >
                          <MessageSquare className="h-3.5 w-3.5 text-[#087A58]" /> Preview Shop WhatsApp
                        </button>
                        {!bill && order.status !== 'Draft' && order.status !== 'Cancelled' && (
                          <button
                            type="button"
                            onClick={() => {
                              setBillModalReqId(mr.id);
                              setBillNum(`B-${order.orderRef}-${merchant?.zone ?? 'A'}`);
                              setBillAmountRupees(paiseToRupeesInput(mr.estimatedSubtotalPaise));
                              setBillFunding(
                                merchant?.terms.creditAllowed ? 'merchant_credit' : 'staff_custody'
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg bg-[#087A58] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#066247]"
                          >
                            <ReceiptIcon className="h-3.5 w-3.5" /> Record Actual Bill
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Items */}
                    <div className="overflow-x-auto rounded-lg border border-[#DBE5E0] bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] text-[#60716D]">
                          <tr>
                            <th className="px-3 py-2">Item</th>
                            <th className="px-3 py-2">Qty</th>
                            <th className="px-3 py-2">Est. Rate</th>
                            <th className="px-3 py-2 text-right">Est. Line</th>
                            <th className="px-3 py-2">Checklist / Substitution</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#DBE5E0]">
                          {shopItems.map((it) => (
                            <tr key={it.id}>
                              <td className="px-3 py-2 font-medium text-[#172C28]">
                                {it.name}
                                {it.notes && <div className="text-[11px] font-normal text-[#60716D]">{it.notes}</div>}
                              </td>
                              <td className="px-3 py-2 tabular-nums">
                                {it.quantity} {it.unit}
                              </td>
                              <td className="px-3 py-2 tabular-nums">{formatINR(it.estimatedUnitRatePaise)}</td>
                              <td className="px-3 py-2 text-right tabular-nums font-medium">
                                {formatINR(it.estimatedLineTotalPaise)}
                              </td>
                              <td className="px-3 py-2">
                                <span className="capitalize font-medium">{it.checklistStatus}</span>
                                {it.substitutionNote && (
                                  <div className="text-[11px] text-amber-800">{it.substitutionNote}</div>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    {/* Merchant status quick actions */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="text-[#60716D]">Shop Status:</span>
                      {(['Ready/Collecting', 'Collected', 'Partial', 'Unavailable'] as MerchantRequestStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            disabled={mr.status === st}
                            onClick={() => {
                              try {
                                updateMerchantRequestStatusAction(order.id, mr.id, st);
                              } catch {
                                // ignore invalid transition click
                              }
                            }}
                            className={`rounded border px-2 py-1 text-[11px] font-medium ${
                              mr.status === st
                                ? 'border-[#087A58] bg-[#087A58]/10 text-[#087A58]'
                                : 'border-[#DBE5E0] bg-white text-[#60716D] hover:bg-[#F7F9F8]'
                            }`}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Customer Communication Templates */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#172C28]">
              Customer WhatsApp Templates (Manual Preview &amp; Send Confirmation)
            </h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => openCustomerWhatsApp('customer_ack')}
                className="rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
              >
                Acknowledgement + Tracking
              </button>
              <button
                type="button"
                onClick={() => openCustomerWhatsApp('customer_approval')}
                className="rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
              >
                Price / Substitution Approval
              </button>
              <button
                type="button"
                onClick={() => openCustomerWhatsApp('customer_eta_delay')}
                className="rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
              >
                Revised ETA / Delay Notice
              </button>
              <button
                type="button"
                onClick={() => openCustomerWhatsApp('customer_out_for_delivery')}
                className="rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
              >
                Out for Delivery
              </button>
              <button
                type="button"
                onClick={() => openCustomerWhatsApp('customer_final_receipt')}
                className="rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
              >
                Final Bill / Receipt Summary
              </button>
            </div>
          </div>

          {/* Linked Double-Entry Vouchers */}
          {canSeeFinance && (
            <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-[#172C28]">
                  Order-Linked Double-Entry Vouchers ({linkedVouchers.length})
                </h3>
                <span className="text-xs text-[#60716D]">
                  Clearing Balance: <strong className={clearingBalance === 0 ? 'text-[#15803D]' : 'text-[#B45309]'}>{formatINR(clearingBalance)}</strong>
                </span>
              </div>

              {linkedVouchers.length === 0 ? (
                <p className="text-xs text-[#60716D]">
                  No vouchers posted yet. Estimates and assignments never post to the ledger.
                </p>
              ) : (
                <div className="space-y-2">
                  {linkedVouchers.map((v) => (
                    <div key={v.id} className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 font-semibold text-[#172C28]">
                        <span>
                          {v.voucherRef} ({v.type}) — {v.narration}
                        </span>
                        <span className="uppercase text-[11px] text-[#087A58]">{v.status}</span>
                      </div>
                      <div className="mt-2 space-y-1">
                        {v.lines.map((l) => {
                          const acc = state.accounts.find((a) => a.id === l.accountId);
                          return (
                            <div key={l.id} className="flex justify-between text-[11px] text-[#60716D]">
                              <span>
                                {acc?.code} {acc?.name}
                              </span>
                              <span className="tabular-nums font-medium text-[#172C28]">
                                {l.debitPaise > 0 ? `Dr ${formatINR(l.debitPaise)}` : `Cr ${formatINR(l.creditPaise)}`}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Right Column: Estimate vs Actual Reconciliation & Collections */}
        <div className="space-y-6 xl:col-span-1">
          {/* Estimate vs Actual Card */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#172C28]">Estimate vs Actual Reconciliation</h3>
            <div className="space-y-2 text-xs border-b border-[#DBE5E0] pb-3">
              <div className="flex justify-between">
                <span className="text-[#60716D]">Latest Estimate (v{latestEst.version})</span>
                <span className="font-medium tabular-nums">{formatINR(latestEst.totalPaise)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#60716D]">Actual Merchant Bills ({order.actualBills.length})</span>
                <span className="font-medium tabular-nums">
                  {formatINR(order.actualBills.reduce((s, b) => s + b.amountPaise, 0))}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#60716D]">Delivery + Service</span>
                <span className="font-medium tabular-nums">
                  {formatINR(order.charges.deliveryChargePaise + order.charges.serviceChargePaise)}
                </span>
              </div>
              {order.charges.discountPaise > 0 && (
                <div className="flex justify-between text-[#15803D]">
                  <span>Approved Discount</span>
                  <span className="font-medium tabular-nums">-{formatINR(order.charges.discountPaise)}</span>
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-xs font-semibold text-[#172C28]">Final Customer Total</span>
              <span className="text-lg font-bold tabular-nums text-[#172C28]">
                {formatINR(finalCustomerTotal)}
              </span>
            </div>

            <div className="space-y-1 text-xs pt-2 border-t border-[#DBE5E0]">
              <div className="flex justify-between">
                <span className="text-[#60716D]">Verified Collections</span>
                <span className="font-semibold text-[#15803D] tabular-nums">
                  {formatINR(verifiedCollectedPaise)}
                </span>
              </div>
              {pendingCollectedPaise > 0 && (
                <div className="flex justify-between text-[#B45309]">
                  <span>Pending UPI Verification</span>
                  <span className="font-semibold tabular-nums">{formatINR(pendingCollectedPaise)}</span>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setReceiptAmountRupees(
                    paiseToRupeesInput(
                      Math.max(0, finalCustomerTotal - verifiedCollectedPaise - pendingCollectedPaise)
                    )
                  );
                  setReceiptModalOpen(true);
                }}
                disabled={order.status === 'Draft' || order.status === 'Cancelled' || order.status === 'Closed'}
                className="flex-1 rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-xs font-semibold text-[#172C28] hover:bg-[#F7F9F8] disabled:opacity-50"
              >
                + Record Receipt
              </button>

              {canSeeFinance && order.status === 'Delivered' && (
                <button
                  type="button"
                  onClick={handleCloseFinancially}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#087A58] px-3 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
                >
                  <Lock className="h-3.5 w-3.5" /> Close Financially
                </button>
              )}
            </div>
          </div>

          {/* Receipts & Verification List */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#172C28]">
              Customer Payment Receipts ({orderReceipts.length})
            </h3>
            {orderReceipts.length === 0 ? (
              <p className="text-xs text-[#60716D]">No receipts recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {orderReceipts.map((r) => (
                  <div key={r.id} className="rounded-lg border border-[#DBE5E0] p-3 text-xs space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-[#172C28]">
                        {r.receiptRef} • {r.method.toUpperCase()}
                      </span>
                      <span className="font-bold tabular-nums">{formatINR(r.amountPaise)}</span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#60716D]">
                      <span>
                        Status:{' '}
                        <strong
                          className={
                            r.status === 'verified'
                              ? 'text-[#15803D]'
                              : r.status === 'pending_verification'
                                ? 'text-[#B45309]'
                                : 'text-red-700'
                          }
                        >
                          {r.status.replace(/_/g, ' ')}
                        </strong>
                      </span>
                      {r.externalReference && <span>Ref: {r.externalReference}</span>}
                    </div>
                    {canSeeFinance && r.status === 'pending_verification' && (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => verifyCustomerReceiptAction(r.id)}
                          className="flex-1 rounded bg-[#087A58] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#066247]"
                        >
                          Verify External Payment
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            rejectCustomerReceiptAction(r.id, 'Reference mismatch during bank check')
                          }
                          className="rounded border border-red-200 px-2.5 py-1.5 text-[11px] font-medium text-red-700 hover:bg-red-50"
                        >
                          Reject
                        </button>
                      </div>
                    )}
                    {canSeeFinance && r.status === 'verified' && order.status !== 'Closed' && (
                      <button
                        type="button"
                        onClick={() =>
                          refundCustomerReceiptAction(
                            r.id,
                            r.amountPaise,
                            'office_cash',
                            'Customer refund approved by Admin'
                          )
                        }
                        className="rounded border border-[#DBE5E0] px-2 py-1 text-[11px] text-[#60716D] hover:bg-[#F7F9F8]"
                      >
                        Post Linked Refund
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Approvals & Estimate History */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#172C28]">
              Estimate Versions &amp; Approvals
            </h3>
            <div className="space-y-2 text-xs">
              {order.estimateVersions.map((ev) => (
                <div key={ev.version} className="rounded border border-[#DBE5E0] bg-[#F7F9F8] p-2">
                  <div className="flex justify-between font-semibold">
                    <span>Estimate v{ev.version}</span>
                    <span>{formatINR(ev.totalPaise)}</span>
                  </div>
                  <div className="text-[11px] text-[#60716D]">
                    {ev.reason} • {ev.createdBy}
                  </div>
                </div>
              ))}
              {order.approvals.map((ap) => (
                <div key={ap.id} className="rounded border border-emerald-200 bg-emerald-50/50 p-2">
                  <div className="flex items-center gap-1 font-semibold text-[#15352D]">
                    <FileCheck2 className="h-3.5 w-3.5" />
                    {ap.approved ? 'Approved' : 'Rejected'}: {ap.type.replace(/_/g, ' ')}
                  </div>
                  <div className="text-[11px] text-[#60716D]">
                    {ap.description} — {ap.reason} ({ap.contactedCustomerBy})
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Chronological Audit Trail */}
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-2">
            <h3 className="text-sm font-semibold text-[#172C28]">Order Audit Timeline</h3>
            <div className="max-h-60 overflow-y-auto space-y-2 text-xs">
              {orderAudits.map((a) => (
                <div key={a.id} className="border-l-2 border-[#087A58] pl-2.5 py-0.5">
                  <div className="font-medium text-[#172C28]">{a.eventType.replace(/_/g, ' ')}</div>
                  {a.newValue && <div className="text-[11px] text-[#60716D]">{a.newValue}</div>}
                  <div className="text-[10px] text-[#60716D]">
                    {a.actorName} • {formatISTDateTime(a.timestamp)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* WhatsApp Preview Modal */}
      <WhatsAppPreviewModal
        open={waModal.open}
        onClose={() => setWaModal((m) => ({ ...m, open: false }))}
        messageId={waModal.messageId}
        initialText={waModal.text}
        recipientLabel={waModal.recipientLabel}
        recipientMaskedContact={waModal.recipientMaskedContact}
        orderRef={order.orderRef}
        messageType={waModal.type}
        trackingUrl={waModal.trackingUrl}
      />

      {/* Revise Estimate Modal */}
      <Modal
        open={reviseModalOpen}
        onClose={() => setReviseModalOpen(false)}
        title="Revise Order Estimate"
        subtitle="Creates a new versioned estimate and logs customer approval"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Delivery Charge (₹)</label>
              <input
                type="number"
                value={reviseDeliveryRupees}
                onChange={(e) => setReviseDeliveryRupees(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Approved Discount (₹)</label>
              <input
                type="number"
                value={reviseDiscountRupees}
                onChange={(e) => setReviseDiscountRupees(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Revision Reason *</label>
            <input
              type="text"
              value={reviseReason}
              onChange={(e) => setReviseReason(e.target.value)}
              placeholder="e.g., Customer approved ₹20 promotional discount"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReviseModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!reviseReason.trim()}
              onClick={() => {
                reviseOrderEstimateAction(
                  order.id,
                  order.items.map((it) => ({
                    id: it.id,
                    merchantId: it.merchantId,
                    name: it.name,
                    quantity: it.quantity,
                    unit: it.unit,
                    customUnit: it.customUnit,
                    estimatedUnitRatePaise: it.estimatedUnitRatePaise,
                    notes: it.notes,
                    substitutionPreference: it.substitutionPreference,
                  })),
                  {
                    ...order.charges,
                    deliveryChargePaise: rupeesToPaise(reviseDeliveryRupees),
                    discountPaise: rupeesToPaise(reviseDiscountRupees),
                    overrideReason: reviseReason,
                  },
                  reviseReason
                );
                setReviseModalOpen(false);
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Save New Estimate Version
            </button>
          </div>
        </div>
      </Modal>

      {/* Customer Approval Modal */}
      <Modal
        open={approvalModalOpen}
        onClose={() => setApprovalModalOpen(false)}
        title="Log Customer Change Approval"
        subtitle="Record explicit confirmation for substitutions or rate/weight variations"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Change Description *</label>
            <input
              type="text"
              value={approvalDesc}
              onChange={(e) => setApprovalDesc(e.target.value)}
              placeholder="e.g., Grocery ₹470 (+₹20) and Fish ₹280 (-₹20); total remains ₹800"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Contacted Customer By</label>
              <input
                type="text"
                value={approvalContactedBy}
                onChange={(e) => setApprovalContactedBy(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Outcome</label>
              <select
                value={approvalApproved ? 'yes' : 'no'}
                onChange={(e) => setApprovalApproved(e.target.value === 'yes')}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              >
                <option value="yes">Approved by customer</option>
                <option value="no">Rejected by customer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Reason / Notes *</label>
            <input
              type="text"
              value={approvalReason}
              onChange={(e) => setApprovalReason(e.target.value)}
              placeholder="e.g., Customer confirmed via WhatsApp call"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setApprovalModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!approvalDesc.trim() || !approvalReason.trim()}
              onClick={() => {
                recordOrderApprovalAction(order.id, {
                  type: 'price_change',
                  description: approvalDesc,
                  contactedCustomerBy: approvalContactedBy,
                  approved: approvalApproved,
                  reason: approvalReason,
                });
                setApprovalModalOpen(false);
                setApprovalDesc('');
                setApprovalReason('');
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Save Approval Log
            </button>
          </div>
        </div>
      </Modal>

      {/* Record Actual Merchant Bill Modal */}
      <Modal
        open={Boolean(billModalReqId)}
        onClose={() => setBillModalReqId(null)}
        title="Record Actual Merchant Bill"
        subtitle="Posts Dr Order Settlement Clearing / Cr Selected Funding Source"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Bill / Slip Reference</label>
              <input
                type="text"
                value={billNum}
                onChange={(e) => setBillNum(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Actual Amount (₹) *</label>
              <input
                type="number"
                value={billAmountRupees}
                onChange={(e) => setBillAmountRupees(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Payment / Funding Source *</label>
            <select
              value={billFunding}
              onChange={(e) => setBillFunding(e.target.value as FundingSource)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            >
              <option value="staff_custody">Staff Cash Custody</option>
              <option value="merchant_credit">Merchant on Credit (Creates Merchant Payable)</option>
              <option value="office_cash">Office Cash</option>
              <option value="office_bank">Office Bank / UPI</option>
              <option value="staff_out_of_pocket">Staff Out-of-Pocket (Reimbursement Payable)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBillModalReqId(null)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                if (!billModalReqId) return;
                recordMerchantBillAction({
                  orderId: order.id,
                  merchantRequestId: billModalReqId,
                  billNumber: billNum,
                  amountPaise: rupeesToPaise(billAmountRupees),
                  fundingSource: billFunding,
                });
                setBillModalReqId(null);
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Bill &amp; Post Voucher
            </button>
          </div>
        </div>
      </Modal>

      {/* Record Customer Receipt Modal */}
      <Modal
        open={receiptModalOpen}
        onClose={() => setReceiptModalOpen(false)}
        title="Record Customer Payment Receipt"
        subtitle="External payment record only — UPI/bank requires verification before financial closure"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Method</label>
              <select
                value={receiptMethod}
                onChange={(e) => setReceiptMethod(e.target.value as PaymentMethod)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              >
                <option value="cash">Cash (Staff / Office)</option>
                <option value="upi">External UPI (Pending Verification)</option>
                <option value="bank_transfer">External Bank Transfer (Pending Verification)</option>
                <option value="prepayment_applied">Verified Prepayment Applied</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Amount (₹) *</label>
              <input
                type="number"
                value={receiptAmountRupees}
                onChange={(e) => setReceiptAmountRupees(e.target.value)}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">External UTR / Reference</label>
            <input
              type="text"
              value={receiptRefExt}
              onChange={(e) => setReceiptRefExt(e.target.value)}
              placeholder="e.g., UPI-DEMO-9012"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Notes</label>
            <input
              type="text"
              value={receiptNotes}
              onChange={(e) => setReceiptNotes(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReceiptModalOpen(false)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                recordCustomerReceiptAction({
                  orderId: order.id,
                  method: receiptMethod,
                  amountPaise: rupeesToPaise(receiptAmountRupees),
                  externalReference: receiptRefExt || undefined,
                  collectedByStaffId: receiptMethod === 'cash' ? order.assignedStaffId : undefined,
                  notes: receiptNotes || undefined,
                });
                setReceiptModalOpen(false);
                setReceiptRefExt('');
                setReceiptNotes('');
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Record Payment
            </button>
          </div>
        </div>
      </Modal>

      {/* Hold / Cancel Reason Modal */}
      <Modal
        open={statusReasonModal.open}
        onClose={() => setStatusReasonModal({ open: false, targetStatus: null, reason: '' })}
        title={`Mark Order as ${statusReasonModal.targetStatus ?? ''}`}
        subtitle="An explicit reason is required"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>This status change is logged to the immutable demo audit trail.</span>
          </div>
          <textarea
            rows={3}
            value={statusReasonModal.reason}
            onChange={(e) =>
              setStatusReasonModal((prev) => ({ ...prev, reason: e.target.value }))
            }
            placeholder="Enter reason..."
            className="w-full rounded-lg border border-[#DBE5E0] p-2.5 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setStatusReasonModal({ open: false, targetStatus: null, reason: '' })}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!statusReasonModal.reason.trim()}
              onClick={() => {
                if (statusReasonModal.targetStatus) {
                  transitionOrderStatusAction(
                    order.id,
                    statusReasonModal.targetStatus,
                    statusReasonModal.reason
                  );
                }
                setStatusReasonModal({ open: false, targetStatus: null, reason: '' });
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Confirm
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
