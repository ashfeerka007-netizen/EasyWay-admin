import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Clock,
  Navigation,
  PackageCheck,
  Receipt as ReceiptIcon,
  ShieldCheck,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { OrderStatusChip, PunctualityChip, TripStatusChip } from '../../components/ui/StatusChip';
import { getStaffCustodyBalance } from '../../services/accountingService';
import { computePunctuality } from '../../services/dispatchService';
import { computeFinalCustomerTotal } from '../../services/orderService';
import { useAppStore } from '../../store/useAppStore';
import type { FundingSource, ItemChecklistStatus, PaymentMethod } from '../../types/domain';
import {
  addMinutesISO,
  formatINR,
  formatISTDateTime,
  formatISTTime,
  formatWindowIST,
  paiseToRupeesInput,
  rupeesToPaise,
} from '../../utils/format';

export function StaffTodayPage() {
  const {
    state,
    staffAcceptTripAction,
    staffStartTripAction,
    staffCompleteStopAction,
    staffBeginDeliveryAction,
    updateOrderItemChecklistAction,
    recordMerchantBillAction,
    recordCustomerReceiptAction,
    reviseOrderEtaAction,
    saveAttachmentAction,
  } = useAppStore();

  const staff = state.staff.find((s) => s.id === state.activeStaffId) ?? state.staff[0];
  const myActiveTrips = useMemo(
    () => state.trips.filter((t) => t.staffId === staff?.id && t.status !== 'Completed'),
    [state.trips, staff?.id]
  );

  // Modals for Pickup Bill & Drop Delivery
  const [billModal, setBillModal] = useState<{
    open: boolean;
    orderId: string;
    merchantRequestId: string;
    merchantName: string;
    billNumber: string;
    amountRupees: string;
    fundingSource: FundingSource;
    attachmentId?: string;
    attachmentName?: string;
  }>({
    open: false,
    orderId: '',
    merchantRequestId: '',
    merchantName: '',
    billNumber: '',
    amountRupees: '',
    fundingSource: 'staff_custody',
  });

  const [dropModal, setDropModal] = useState<{
    open: boolean;
    tripId: string;
    stopId: string;
    orderId: string;
    ackMethod: 'remarks' | 'demo_otp';
    remarks: string;
    demoOtp: string;
    collectNow: boolean;
    payMethod: PaymentMethod;
    payAmountRupees: string;
    splitSecondMethod: PaymentMethod | 'none';
    splitSecondAmountRupees: string;
    externalRef: string;
  }>({
    open: false,
    tripId: '',
    stopId: '',
    orderId: '',
    ackMethod: 'remarks',
    remarks: 'Delivered at doorstep',
    demoOtp: '',
    collectNow: true,
    payMethod: 'cash',
    payAmountRupees: '',
    splitSecondMethod: 'none',
    splitSecondAmountRupees: '',
    externalRef: '',
  });

  const [delayModal, setDelayModal] = useState<{
    open: boolean;
    orderId: string;
    minutes: number;
    reason: string;
  }>({ open: false, orderId: '', minutes: 15, reason: '' });

  const handleBillFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const id = saveAttachmentAction({
        name: file.name,
        mimeType: file.type || 'image/png',
        sizeBytes: file.size,
        dataUrl: String(reader.result ?? ''),
        category: 'merchant_bill',
      });
      setBillModal((prev) => ({ ...prev, attachmentId: id, attachmentName: file.name }));
    };
    reader.readAsDataURL(file);
  };

  if (!staff) {
    return (
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-6 text-center space-y-2">
        <Truck className="mx-auto h-8 w-8 text-[#60716D]" />
        <div className="text-sm font-semibold text-[#172C28]">No delivery staff added yet</div>
        <p className="text-xs text-[#60716D]">
          Switch to Admin &gt; Staff to register your delivery executives first.
        </p>
      </div>
    );
  }

  if (myActiveTrips.length === 0) {
    return (
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-6 text-center space-y-2">
        <Truck className="mx-auto h-8 w-8 text-[#60716D]" />
        <div className="text-sm font-semibold text-[#172C28]">No active trips assigned</div>
        <p className="text-xs text-[#60716D]">
          Assign an order to {staff.name} from Admin &gt; Dispatch to execute pickups and drops here.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {myActiveTrips.map((trip) => {
        const nextStop = trip.stops.find((s) => !s.completedAt);

        return (
          <div key={trip.id} className="space-y-3">
            {/* Active Trip Summary Banner */}
            <div className="rounded-xl border border-[#087A58] bg-white p-4 space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-[#60716D]">Active Trip</div>
                  <div className="text-base font-bold text-[#172C28]">{trip.tripRef}</div>
                </div>
                <TripStatusChip status={trip.status} />
              </div>

              {nextStop && (
                <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs">
                  <div className="font-semibold text-[#15352D]">Next Task:</div>
                  <div className="mt-0.5 font-medium text-[#172C28]">{nextStop.label}</div>
                  <div className="mt-0.5 text-[#60716D]">
                    Planned: {formatISTTime(nextStop.plannedArrivalISO)}
                  </div>
                </div>
              )}

              {/* Primary Contextual Action */}
              {trip.status === 'Assigned' && (
                <button
                  type="button"
                  onClick={() => staffAcceptTripAction(trip.id)}
                  className="w-full min-h-11 rounded-xl bg-[#087A58] text-sm font-semibold text-white hover:bg-[#066247]"
                >
                  Accept Trip Assignment
                </button>
              )}
              {trip.status === 'Accepted' && (
                <button
                  type="button"
                  onClick={() => staffStartTripAction(trip.id)}
                  className="w-full min-h-11 rounded-xl bg-[#087A58] text-sm font-semibold text-white hover:bg-[#066247]"
                >
                  Start Trip &amp; Begin Pickups
                </button>
              )}
            </div>

            {/* Ordered Stops */}
            <div className="space-y-3">
              {trip.stops.map((stop) => {
                const order = state.orders.find((o) => o.id === stop.orderId);
                if (!order) return null;
                const customer = state.customers.find((c) => c.id === order.customerId);
                const address = customer?.addresses.find((a) => a.id === order.addressId);
                const merchant = stop.merchantId
                  ? state.merchants.find((m) => m.id === stop.merchantId)
                  : undefined;
                const mreq = stop.merchantId
                  ? order.merchantRequests.find((r) => r.merchantId === stop.merchantId)
                  : undefined;
                const bill = mreq?.actualBillId
                  ? order.actualBills.find((b) => b.id === mreq.actualBillId)
                  : undefined;
                const shopItems = stop.merchantId
                  ? order.items.filter((i) => i.merchantId === stop.merchantId)
                  : [];
                const punctuality = computePunctuality(order, state.virtualNowISO);
                const allPickupsDone = trip.stops
                  .filter((s) => s.orderId === order.id && s.type === 'pickup')
                  .every((s) => Boolean(s.completedAt));

                return (
                  <div
                    key={stop.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      stop.completedAt
                        ? 'border-[#DBE5E0] bg-white/70 opacity-80'
                        : 'border-[#DBE5E0] bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-bold text-[#087A58]">
                          {stop.type === 'pickup' ? (
                            <Store className="h-4 w-4" />
                          ) : (
                            <Navigation className="h-4 w-4" />
                          )}
                          <span>
                            Stop {stop.sequence} • {stop.type === 'pickup' ? 'Merchant Pickup' : 'Customer Drop'}
                          </span>
                        </div>
                        <div className="text-sm font-semibold text-[#172C28]">
                          {stop.type === 'pickup' ? merchant?.name : customer?.name}
                        </div>
                        <div className="text-xs text-[#60716D]">
                          {stop.type === 'pickup'
                            ? merchant?.address
                            : `${address?.line1}, ${address?.landmark} (Zone ${order.zone})`}
                        </div>
                      </div>

                      <div className="text-right space-y-1">
                        <OrderStatusChip status={order.status} />
                        <div>
                          <PunctualityChip status={punctuality} />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-lg bg-[#F7F9F8] px-3 py-2 text-xs">
                      <span className="text-[#60716D]">
                        {order.orderRef} • ETA {formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO)}
                      </span>
                      {!stop.completedAt && (
                        <button
                          type="button"
                          onClick={() =>
                            setDelayModal({ open: true, orderId: order.id, minutes: 15, reason: '' })
                          }
                          className="font-semibold text-[#B45309] underline"
                        >
                          Report Delay
                        </button>
                      )}
                    </div>

                    {/* Pickup Checklist & Bill Entry */}
                    {stop.type === 'pickup' && !stop.completedAt && trip.status === 'In progress' && (
                      <div className="space-y-2.5 border-t border-[#DBE5E0] pt-3">
                        <div className="text-xs font-semibold text-[#172C28]">Item Checklist</div>
                        {shopItems.map((it) => (
                          <div
                            key={it.id}
                            className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-2.5 text-xs space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-medium text-[#172C28]">
                                {it.name} ({it.quantity} {it.unit})
                              </span>
                              <select
                                value={it.checklistStatus}
                                onChange={(e) =>
                                  updateOrderItemChecklistAction(order.id, it.id, {
                                    checklistStatus: e.target.value as ItemChecklistStatus,
                                  })
                                }
                                className="rounded border border-[#DBE5E0] bg-white px-2 py-1 text-[11px]"
                              >
                                <option value="pending">Pending</option>
                                <option value="collected">Collected</option>
                                <option value="partial">Partial</option>
                                <option value="unavailable">Unavailable</option>
                              </select>
                            </div>
                          </div>
                        ))}

                        {mreq && !bill ? (
                          <button
                            type="button"
                            onClick={() =>
                              setBillModal({
                                open: true,
                                orderId: order.id,
                                merchantRequestId: mreq.id,
                                merchantName: merchant?.name ?? 'Merchant',
                                billNumber: `B-${order.orderRef}-${merchant?.zone ?? 'A'}`,
                                amountRupees: paiseToRupeesInput(mreq.estimatedSubtotalPaise),
                                fundingSource: merchant?.terms.creditAllowed
                                  ? 'merchant_credit'
                                  : 'staff_custody',
                              })
                            }
                            className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#087A58] bg-[#087A58]/5 text-xs font-semibold text-[#087A58]"
                          >
                            <ReceiptIcon className="h-4 w-4" /> Record Merchant Bill &amp; Funding
                          </button>
                        ) : bill ? (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
                            Bill recorded: <strong>{formatINR(bill.amountPaise)}</strong> ({bill.fundingSource.replace(/_/g, ' ')})
                          </div>
                        ) : null}

                        <button
                          type="button"
                          onClick={() => staffCompleteStopAction(trip.id, stop.id)}
                          className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#087A58] text-xs font-semibold text-white hover:bg-[#066247]"
                        >
                          <PackageCheck className="h-4 w-4" /> Mark Shop Collected
                        </button>
                      </div>
                    )}

                    {/* Drop Controls */}
                    {stop.type === 'drop' && !stop.completedAt && trip.status === 'In progress' && (
                      <div className="space-y-2 border-t border-[#DBE5E0] pt-3">
                        <div className="text-xs text-[#60716D]">
                          Final Collectable Total:{' '}
                          <strong className="text-sm text-[#172C28]">
                            {formatINR(computeFinalCustomerTotal(order))}
                          </strong>
                        </div>

                        {allPickupsDone && order.status === 'Items collected' && (
                          <button
                            type="button"
                            onClick={() => staffBeginDeliveryAction(order.id)}
                            className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] text-xs font-semibold text-white"
                          >
                            <Truck className="h-4 w-4" /> Begin Delivery (Out for Delivery)
                          </button>
                        )}

                        {allPickupsDone && order.status === 'Out for delivery' && (
                          <button
                            type="button"
                            onClick={() => {
                              const total = computeFinalCustomerTotal(order);
                              setDropModal({
                                open: true,
                                tripId: trip.id,
                                stopId: stop.id,
                                orderId: order.id,
                                ackMethod: 'remarks',
                                remarks: 'Handed over to customer at doorstep',
                                demoOtp: '',
                                collectNow: true,
                                payMethod: 'cash',
                                payAmountRupees: paiseToRupeesInput(total),
                                splitSecondMethod: 'none',
                                splitSecondAmountRupees: '',
                                externalRef: '',
                              });
                            }}
                            className="flex w-full min-h-11 items-center justify-center gap-1.5 rounded-xl bg-[#087A58] text-xs font-semibold text-white"
                          >
                            <CheckCircle2 className="h-4 w-4" /> Complete Delivery &amp; Record Payment
                          </button>
                        )}

                        {!allPickupsDone && (
                          <div className="text-[11px] text-[#60716D]">
                            Complete all merchant pickups first before starting customer drop.
                          </div>
                        )}
                      </div>
                    )}

                    {stop.completedAt && (
                      <div className="flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                        <CheckCircle2 className="h-4 w-4" /> Completed at {formatISTTime(stop.completedAt)}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Merchant Bill Modal */}
      <Modal
        open={billModal.open}
        onClose={() => setBillModal((b) => ({ ...b, open: false }))}
        title={`Record Bill — ${billModal.merchantName}`}
        subtitle="Select actual bill amount and payment source"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Bill Number</label>
            <input
              type="text"
              value={billModal.billNumber}
              onChange={(e) => setBillModal((b) => ({ ...b, billNumber: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Actual Bill Amount (₹) *</label>
            <input
              type="number"
              value={billModal.amountRupees}
              onChange={(e) => setBillModal((b) => ({ ...b, amountRupees: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Funding Source *</label>
            <select
              value={billModal.fundingSource}
              onChange={(e) =>
                setBillModal((b) => ({ ...b, fundingSource: e.target.value as FundingSource }))
              }
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            >
              <option value="staff_custody">Staff Cash Custody</option>
              <option value="merchant_credit">Merchant Credit (Payable later)</option>
              <option value="office_cash">Office Cash</option>
              <option value="office_bank">Office Bank / UPI</option>
              <option value="staff_out_of_pocket">Staff Out-of-Pocket</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Demo Bill Photo (Optional)</label>
            <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-[#DBE5E0] bg-[#F7F9F8] p-2.5 text-xs text-[#60716D]">
              <Camera className="h-4 w-4 text-[#087A58]" />
              <span className="truncate">{billModal.attachmentName ?? 'Attach bill photo'}</span>
              <input type="file" accept="image/*" onChange={handleBillFile} className="hidden" />
            </label>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setBillModal((b) => ({ ...b, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                recordMerchantBillAction({
                  orderId: billModal.orderId,
                  merchantRequestId: billModal.merchantRequestId,
                  billNumber: billModal.billNumber,
                  amountPaise: rupeesToPaise(billModal.amountRupees),
                  fundingSource: billModal.fundingSource,
                  attachmentId: billModal.attachmentId,
                });
                setBillModal((b) => ({ ...b, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Bill
            </button>
          </div>
        </div>
      </Modal>

      {/* Complete Delivery & Split Payment Modal */}
      <Modal
        open={dropModal.open}
        onClose={() => setDropModal((d) => ({ ...d, open: false }))}
        title="Delivery Acknowledgement & Payment"
        subtitle="No customer credit facility — record cash, external UPI, or split payment"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium">Acknowledgement</label>
              <select
                value={dropModal.ackMethod}
                onChange={(e) =>
                  setDropModal((d) => ({
                    ...d,
                    ackMethod: e.target.value as 'remarks' | 'demo_otp',
                  }))
                }
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="remarks">Customer Remarks</option>
                <option value="demo_otp">Demo OTP Confirmation</option>
              </select>
            </div>
            {dropModal.ackMethod === 'demo_otp' && (
              <div>
                <label className="mb-1 block text-xs font-medium">Demo OTP</label>
                <input
                  type="text"
                  value={dropModal.demoOtp}
                  onChange={(e) => setDropModal((d) => ({ ...d, demoOtp: e.target.value }))}
                  placeholder="e.g., 4821"
                  className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
                />
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium">Delivery Remarks *</label>
            <input
              type="text"
              value={dropModal.remarks}
              onChange={(e) => setDropModal((d) => ({ ...d, remarks: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>

          <div className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-3 space-y-2.5">
            <div className="text-xs font-semibold text-[#172C28]">Payment Collection</div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px]">Primary Method</label>
                <select
                  value={dropModal.payMethod}
                  onChange={(e) =>
                    setDropModal((d) => ({ ...d, payMethod: e.target.value as PaymentMethod }))
                  }
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="cash">Cash Collected</option>
                  <option value="upi">External UPI (Pending Office Verify)</option>
                  <option value="bank_transfer">Bank Transfer (Pending Verify)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px]">Amount (₹)</label>
                <input
                  type="number"
                  value={dropModal.payAmountRupees}
                  onChange={(e) => setDropModal((d) => ({ ...d, payAmountRupees: e.target.value }))}
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2 py-1.5 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px]">Split 2nd Method (Optional)</label>
                <select
                  value={dropModal.splitSecondMethod}
                  onChange={(e) =>
                    setDropModal((d) => ({
                      ...d,
                      splitSecondMethod: e.target.value as PaymentMethod | 'none',
                    }))
                  }
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2 py-1.5 text-xs"
                >
                  <option value="none">None (Single payment)</option>
                  <option value="upi">External UPI (Split)</option>
                  <option value="cash">Cash (Split)</option>
                </select>
              </div>
              {dropModal.splitSecondMethod !== 'none' && (
                <div>
                  <label className="mb-1 block text-[11px]">2nd Amount (₹)</label>
                  <input
                    type="number"
                    value={dropModal.splitSecondAmountRupees}
                    onChange={(e) =>
                      setDropModal((d) => ({ ...d, splitSecondAmountRupees: e.target.value }))
                    }
                    className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2 py-1.5 text-xs"
                  />
                </div>
              )}
            </div>

            {(dropModal.payMethod === 'upi' ||
              dropModal.payMethod === 'bank_transfer' ||
              dropModal.splitSecondMethod === 'upi') && (
              <div>
                <label className="mb-1 block text-[11px]">External UPI / Transfer Ref</label>
                <input
                  type="text"
                  value={dropModal.externalRef}
                  onChange={(e) => setDropModal((d) => ({ ...d, externalRef: e.target.value }))}
                  placeholder="e.g., UPI-DEMO-4421"
                  className="w-full rounded-lg border border-[#DBE5E0] bg-white px-2 py-1.5 text-xs"
                />
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDropModal((d) => ({ ...d, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!dropModal.remarks.trim()}
              onClick={() => {
                staffCompleteStopAction(dropModal.tripId, dropModal.stopId, {
                  method: dropModal.ackMethod,
                  remarks: dropModal.remarks,
                  demoOtp: dropModal.demoOtp || undefined,
                });
                const p1 = rupeesToPaise(dropModal.payAmountRupees);
                if (p1 > 0) {
                  recordCustomerReceiptAction({
                    orderId: dropModal.orderId,
                    method: dropModal.payMethod,
                    amountPaise: p1,
                    collectedByStaffId: dropModal.payMethod === 'cash' ? staff.id : undefined,
                    externalReference: dropModal.externalRef || undefined,
                    notes: 'Recorded by delivery staff on drop',
                  });
                }
                if (dropModal.splitSecondMethod !== 'none') {
                  const p2 = rupeesToPaise(dropModal.splitSecondAmountRupees);
                  if (p2 > 0) {
                    recordCustomerReceiptAction({
                      orderId: dropModal.orderId,
                      method: dropModal.splitSecondMethod,
                      amountPaise: p2,
                      collectedByStaffId:
                        dropModal.splitSecondMethod === 'cash' ? staff.id : undefined,
                      externalReference: dropModal.externalRef || undefined,
                      notes: 'Split payment recorded by delivery staff',
                    });
                  }
                }
                setDropModal((d) => ({ ...d, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Submit Delivery &amp; Payment
            </button>
          </div>
        </div>
      </Modal>

      {/* Delay Report Modal */}
      <Modal
        open={delayModal.open}
        onClose={() => setDelayModal((d) => ({ ...d, open: false }))}
        title="Report Delay & Revise ETA"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Original promised deadline remains preserved; customer tracking updates immediately.</span>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Delay Minutes</label>
            <input
              type="number"
              min="5"
              value={delayModal.minutes}
              onChange={(e) =>
                setDelayModal((d) => ({ ...d, minutes: Number(e.target.value) || 10 }))
              }
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Reason *</label>
            <input
              type="text"
              value={delayModal.reason}
              onChange={(e) => setDelayModal((d) => ({ ...d, reason: e.target.value }))}
              placeholder="e.g., Fish cleaning queue at market"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDelayModal((d) => ({ ...d, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!delayModal.reason.trim()}
              onClick={() => {
                const ord = state.orders.find((o) => o.id === delayModal.orderId);
                if (ord) {
                  reviseOrderEtaAction(
                    ord.id,
                    addMinutesISO(ord.currentEtaStartISO, delayModal.minutes),
                    addMinutesISO(ord.currentEtaEndISO, delayModal.minutes),
                    delayModal.reason
                  );
                }
                setDelayModal((d) => ({ ...d, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Update ETA
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export function StaffTripsPage() {
  const { state } = useAppStore();
  const staff = state.staff.find((s) => s.id === state.activeStaffId) ?? state.staff[0];
  const myTrips = state.trips.filter((t) => t.staffId === staff?.id);

  return (
    <div className="space-y-3">
      <h2 className="text-sm font-semibold text-[#172C28]">My Trips History ({myTrips.length})</h2>
      {myTrips.map((t) => (
        <div key={t.id} className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-[#172C28]">{t.tripRef}</span>
            <TripStatusChip status={t.status} />
          </div>
          <div className="text-xs text-[#60716D]">
            {t.orderIds.length} order(s) • {t.stops.length} stop(s)
          </div>
          <div className="text-[11px] text-[#60716D]">
            Created {formatISTDateTime(t.createdAt)}
          </div>
        </div>
      ))}
    </div>
  );
}

export function StaffCashPage() {
  const { state, recordStaffRemittanceAction } = useAppStore();
  const staff = state.staff.find((s) => s.id === state.activeStaffId) ?? state.staff[0];
  const custodyBalance = staff ? getStaffCustodyBalance(state, staff.id) : 0;

  const [remitRupees, setRemitRupees] = useState(paiseToRupeesInput(custodyBalance));
  const [remitNotes, setRemitNotes] = useState('End-of-trip cash remittance to office');
  const [remitMsg, setRemitMsg] = useState<string | null>(null);

  const myCustodyEvents = state.staffCustodyEvents.filter((e) => e.staffId === staff?.id);
  const myCashBills = state.orders
    .filter((o) => o.assignedStaffId === staff?.id)
    .flatMap((o) => o.actualBills.filter((b) => b.fundingSource === 'staff_custody'));
  const myCashCollections = state.receipts.filter(
    (r) => r.collectedByStaffId === staff?.id && r.method === 'cash' && r.status === 'verified'
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-[#60716D]">My Expected Cash Custody</span>
          <Wallet className="h-4 w-4 text-[#087A58]" />
        </div>
        <div className="text-2xl font-bold tabular-nums text-[#172C28]">
          {formatINR(custodyBalance)}
        </div>
        <p className="text-[11px] text-[#60716D]">
          Advances + cash collected − cash merchant purchases − remittances. Broad accounts hidden in Staff role.
        </p>
      </div>

      {remitMsg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs text-emerald-900">
          {remitMsg}
        </div>
      )}

      {custodyBalance > 0 && (
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
          <div className="text-xs font-semibold text-[#172C28]">Submit Cash Remittance to Office</div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              value={remitRupees}
              onChange={(e) => setRemitRupees(e.target.value)}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => {
                if (!staff) return;
                recordStaffRemittanceAction(staff.id, rupeesToPaise(remitRupees), remitNotes);
                setRemitMsg('Remittance recorded and posted to Office Cash.');
              }}
              className="rounded-lg bg-[#087A58] px-3 py-2 text-xs font-semibold text-white"
            >
              Remit Cash
            </button>
          </div>
          <input
            type="text"
            value={remitNotes}
            onChange={(e) => setRemitNotes(e.target.value)}
            className="w-full rounded-lg border border-[#DBE5E0] px-3 py-1.5 text-xs"
          />
        </div>
      )}

      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2 text-xs">
        <div className="font-semibold text-[#172C28]">My Cash Activity</div>
        {myCustodyEvents.map((ev) => (
          <div key={ev.id} className="flex justify-between border-t border-[#DBE5E0] pt-2">
            <span>
              <strong className="capitalize">{ev.type}</strong> — {ev.notes}
            </span>
            <span className="font-semibold tabular-nums">
              {ev.type === 'remittance' ? '-' : '+'}
              {formatINR(ev.amountPaise)}
            </span>
          </div>
        ))}
        {myCashBills.map((b) => (
          <div key={b.id} className="flex justify-between border-t border-[#DBE5E0] pt-2 text-[#B45309]">
            <span>Merchant purchase ({b.billNumber})</span>
            <span className="font-semibold tabular-nums">-{formatINR(b.amountPaise)}</span>
          </div>
        ))}
        {myCashCollections.map((c) => (
          <div key={c.id} className="flex justify-between border-t border-[#DBE5E0] pt-2 text-[#15803D]">
            <span>Customer cash ({c.receiptRef})</span>
            <span className="font-semibold tabular-nums">+{formatINR(c.amountPaise)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StaffProfilePage() {
  const { state } = useAppStore();
  const staff = state.staff.find((s) => s.id === state.activeStaffId) ?? state.staff[0];

  if (!staff) {
    return (
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-6 text-center text-xs text-[#60716D]">
        No delivery staff profile selected. Add staff in Admin &gt; Staff.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
        <div className="flex items-center gap-2 text-sm font-bold text-[#172C28]">
          <ShieldCheck className="h-5 w-5 text-[#087A58]" />
          {staff.name}
        </div>
        <div className="text-xs text-[#60716D] space-y-1">
          <div>Vehicle: {staff.vehicleType} ({staff.vehicleNumber})</div>
          <div>Home Zone: Zone {staff.zone}</div>
          <div>Max Concurrent Orders: {staff.maxActiveOrders}</div>
        </div>
      </div>

      <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 space-y-1">
        <div className="flex items-center gap-1.5 font-semibold">
          <Clock className="h-4 w-4" /> Role Scope Notice
        </div>
        <p>
          In Delivery Staff view, you can access only your assigned trips, order checklists, and personal cash custody. Broad accounts and other staff details are restricted.
        </p>
      </div>
    </div>
  );
}
