import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Lock, Scale, Store, Wallet, XCircle } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  getMerchantPayableBalance,
  getStaffCustodyBalance,
} from '../../services/accountingService';
import { useAppStore } from '../../store/useAppStore';
import { formatINR, paiseToRupeesInput, rupeesToPaise } from '../../utils/format';

export function ReconciliationPage() {
  const {
    state,
    issueStaffAdvanceAction,
    reconcileStaffCustodyAction,
    settleMerchantPayableAction,
    verifyCustomerReceiptAction,
    rejectCustomerReceiptAction,
  } = useAppStore();

  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;

  // Modals
  const [advanceModal, setAdvanceModal] = useState<{
    open: boolean;
    staffId: string;
    amountRupees: string;
    source: 'office_cash' | 'office_bank';
    notes: string;
  }>({ open: false, staffId: '', amountRupees: '1000', source: 'office_cash', notes: '' });

  const [reconModal, setReconModal] = useState<{
    open: boolean;
    staffId: string;
    staffName: string;
    expectedPaise: number;
    remitRupees: string;
    countedRupees: string;
    notes: string;
  }>({
    open: false,
    staffId: '',
    staffName: '',
    expectedPaise: 0,
    remitRupees: '0',
    countedRupees: '0',
    notes: '',
  });

  const [settleModal, setSettleModal] = useState<{
    open: boolean;
    merchantId: string;
    merchantName: string;
    outstandingPaise: number;
    amountRupees: string;
    mode: 'office_cash' | 'bank_upi';
    referenceNo: string;
    notes: string;
  }>({
    open: false,
    merchantId: '',
    merchantName: '',
    outstandingPaise: 0,
    amountRupees: '',
    mode: 'office_cash',
    referenceNo: '',
    notes: '',
  });

  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingReceipts = useMemo(
    () => state.receipts.filter((r) => r.status === 'pending_verification'),
    [state.receipts]
  );

  if (!canSeeFinance) {
    return (
      <div className="rounded-xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4" /> Reconciliation Restricted
        </div>
        <p className="mt-1 text-xs">Finance permission is required to verify payments and reconcile cash custody.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {feedback && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-900">
          {feedback}
        </div>
      )}

      {/* 1. Pending External UPI / Bank Verification */}
      <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
        <div className="flex items-center justify-between border-b border-[#DBE5E0] pb-2.5">
          <div>
            <h2 className="text-sm font-semibold text-[#172C28]">
              External UPI / Bank Verification Queue ({pendingReceipts.length})
            </h2>
            <p className="text-xs text-[#60716D]">
              Reported digital payments do not enter Bank Clearing and block order closure until verified.
            </p>
          </div>
        </div>

        {pendingReceipts.length === 0 ? (
          <p className="text-xs text-[#60716D]">No external payments awaiting verification.</p>
        ) : (
          <div className="space-y-2.5">
            {pendingReceipts.map((r) => {
              const ord = state.orders.find((o) => o.id === r.orderId);
              const cust = state.customers.find((c) => c.id === r.customerId);
              return (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/40 p-3.5 text-xs"
                >
                  <div>
                    <div className="flex items-center gap-2 font-semibold text-[#172C28]">
                      <span>{r.receiptRef}</span>
                      {ord && (
                        <Link to={`/admin/orders/${ord.id}`} className="text-[#087A58] hover:underline">
                          ({ord.orderRef})
                        </Link>
                      )}
                      <span className="uppercase rounded bg-white border border-[#DBE5E0] px-1.5 py-0.5 text-[10px]">
                        {r.method}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[#60716D]">
                      {cust?.name} • Ref: <strong>{r.externalReference ?? 'None'}</strong> • {r.notes}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-base font-bold tabular-nums text-[#172C28]">
                      {formatINR(r.amountPaise)}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        verifyCustomerReceiptAction(r.id);
                        setFeedback(`Verified ${r.receiptRef} (${formatINR(r.amountPaise)}) into Bank/UPI Clearing.`);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-[#087A58] px-3 py-1.5 font-semibold text-white hover:bg-[#066247]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Verify
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        rejectCustomerReceiptAction(r.id, 'Not received in bank statement')
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 py-1.5 font-medium text-red-700 hover:bg-red-50"
                    >
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Staff Cash Custody & Advances */}
      <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DBE5E0] pb-2.5">
          <div>
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#172C28]">
              <Wallet className="h-4 w-4 text-[#087A58]" /> Staff Cash Custody Reconciliation
            </h2>
            <p className="text-xs text-[#60716D]">
              Formula: Opening + Advances + Cash Collected − Cash Purchases − Remittances = Expected Custody. Variances stay flagged as unresolved exceptions.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              setAdvanceModal({
                open: true,
                staffId: state.staff[0]?.id ?? '',
                amountRupees: '1000',
                source: 'office_cash',
                notes: 'Working cash float',
              })
            }
            className="rounded-lg bg-[#087A58] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#066247]"
          >
            + Issue Staff Advance
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {state.staff.map((st) => {
            const expectedPaise = getStaffCustodyBalance(state, st.id);
            const lastRecon = state.reconciliations.find((r) => r.staffId === st.id);
            return (
              <div key={st.id} className="rounded-xl border border-[#DBE5E0] bg-[#F7F9F8]/60 p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#172C28]">{st.name}</div>
                    <div className="text-xs text-[#60716D]">Zone {st.zone} • {st.vehicleType}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[#60716D]">Expected Custody</div>
                    <div className="text-lg font-bold tabular-nums text-[#087A58]">
                      {formatINR(expectedPaise)}
                    </div>
                  </div>
                </div>

                {lastRecon && (
                  <div
                    className={`rounded border px-2.5 py-1.5 text-[11px] ${
                      lastRecon.status === 'balanced'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                        : 'border-red-200 bg-red-50 text-red-900'
                    }`}
                  >
                    Last Reconciliation ({lastRecon.date}): Counted {formatINR(lastRecon.countedCashPaise)} • Variance{' '}
                    <strong>{formatINR(lastRecon.variancePaise)}</strong> ({lastRecon.status.replace(/_/g, ' ')})
                  </div>
                )}

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setAdvanceModal({
                        open: true,
                        staffId: st.id,
                        amountRupees: '1000',
                        source: 'office_cash',
                        notes: `Float advance for ${st.name}`,
                      })
                    }
                    className="flex-1 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5 text-xs font-medium hover:bg-[#F7F9F8]"
                  >
                    Issue Advance
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setReconModal({
                        open: true,
                        staffId: st.id,
                        staffName: st.name,
                        expectedPaise,
                        remitRupees: paiseToRupeesInput(expectedPaise),
                        countedRupees: '0',
                        notes: 'End-of-shift custody check',
                      })
                    }
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#15352D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#087A58]"
                  >
                    <Scale className="h-3.5 w-3.5" /> Reconcile / Remit
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Merchant Payable Credit Settlement */}
      <section className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
        <div className="border-b border-[#DBE5E0] pb-2.5">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-[#172C28]">
            <Store className="h-4 w-4 text-[#087A58]" /> Merchant Payable Subledger &amp; Credit Settlements
          </h2>
          <p className="text-xs text-[#60716D]">
            Partial or full settlement clears Merchant Payable without re-recording the underlying purchase.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
              <tr>
                <th className="px-3 py-2">Merchant</th>
                <th className="px-3 py-2">Credit Terms</th>
                <th className="px-3 py-2 text-right">Outstanding Payable</th>
                <th className="px-3 py-2 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBE5E0]">
              {state.merchants.map((m) => {
                const bal = getMerchantPayableBalance(state, m.id);
                return (
                  <tr key={m.id}>
                    <td className="px-3 py-2.5 font-medium text-[#172C28]">
                      {m.name} <span className="text-[#60716D]">(Zone {m.zone})</span>
                    </td>
                    <td className="px-3 py-2.5 text-[#60716D]">
                      {m.terms.creditAllowed ? `Credit (${m.terms.dueDays}d)` : 'Cash/UPI on pickup'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-bold tabular-nums">
                      <span className={bal > 0 ? 'text-[#B45309]' : 'text-[#60716D]'}>
                        {formatINR(bal)}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-right">
                      {bal > 0 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setSettleModal({
                              open: true,
                              merchantId: m.id,
                              merchantName: m.name,
                              outstandingPaise: bal,
                              amountRupees: paiseToRupeesInput(bal),
                              mode: 'office_cash',
                              referenceNo: `MSET-${m.zone}`,
                              notes: 'Merchant credit settlement',
                            })
                          }
                          className="rounded-lg bg-[#087A58] px-3 py-1 text-xs font-semibold text-white hover:bg-[#066247]"
                        >
                          Settle Payable
                        </button>
                      ) : (
                        <span className="text-[#60716D]">Settled</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Advance Modal */}
      <Modal
        open={advanceModal.open}
        onClose={() => setAdvanceModal((m) => ({ ...m, open: false }))}
        title="Issue Staff Cash Advance"
        subtitle="Posts Dr Staff Cash Custody / Cr Office Cash (or Bank)"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Staff Member</label>
            <select
              value={advanceModal.staffId}
              onChange={(e) => setAdvanceModal((m) => ({ ...m, staffId: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              {state.staff.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (Zone {s.zone})
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Amount (₹)</label>
              <input
                type="number"
                value={advanceModal.amountRupees}
                onChange={(e) => setAdvanceModal((m) => ({ ...m, amountRupees: e.target.value }))}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Source Account</label>
              <select
                value={advanceModal.source}
                onChange={(e) =>
                  setAdvanceModal((m) => ({
                    ...m,
                    source: e.target.value as 'office_cash' | 'office_bank',
                  }))
                }
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="office_cash">Office Cash</option>
                <option value="office_bank">Office Bank</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Notes</label>
            <input
              type="text"
              value={advanceModal.notes}
              onChange={(e) => setAdvanceModal((m) => ({ ...m, notes: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAdvanceModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const amt = rupeesToPaise(advanceModal.amountRupees);
                issueStaffAdvanceAction(
                  advanceModal.staffId,
                  amt,
                  advanceModal.source,
                  advanceModal.notes
                );
                setFeedback(`Issued ${formatINR(amt)} advance to staff custody.`);
                setAdvanceModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Issue Advance
            </button>
          </div>
        </div>
      </Modal>

      {/* Reconcile Custody Modal */}
      <Modal
        open={reconModal.open}
        onClose={() => setReconModal((m) => ({ ...m, open: false }))}
        title={`Reconcile Custody — ${reconModal.staffName}`}
        subtitle="Remit cash to Office Cash and compare remaining counted cash"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="rounded-lg bg-[#F7F9F8] border border-[#DBE5E0] p-3 text-xs flex justify-between">
            <span>Expected Staff Custody:</span>
            <strong className="text-[#087A58]">{formatINR(reconModal.expectedPaise)}</strong>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Cash Remitted Now (₹)</label>
              <input
                type="number"
                value={reconModal.remitRupees}
                onChange={(e) => setReconModal((m) => ({ ...m, remitRupees: e.target.value }))}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Remaining Counted Cash (₹)</label>
              <input
                type="number"
                value={reconModal.countedRupees}
                onChange={(e) => setReconModal((m) => ({ ...m, countedRupees: e.target.value }))}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Notes</label>
            <input
              type="text"
              value={reconModal.notes}
              onChange={(e) => setReconModal((m) => ({ ...m, notes: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setReconModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const remit = rupeesToPaise(reconModal.remitRupees);
                const counted = rupeesToPaise(reconModal.countedRupees);
                reconcileStaffCustodyAction(reconModal.staffId, counted, remit, reconModal.notes);
                setFeedback(`Custody reconciliation saved for ${reconModal.staffName}.`);
                setReconModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Save Reconciliation
            </button>
          </div>
        </div>
      </Modal>

      {/* Settle Merchant Payable Modal */}
      <Modal
        open={settleModal.open}
        onClose={() => setSettleModal((m) => ({ ...m, open: false }))}
        title={`Settle Payable — ${settleModal.merchantName}`}
        subtitle={`Outstanding Payable: ${formatINR(settleModal.outstandingPaise)} (Partial or Full allowed)`}
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">Settlement Amount (₹)</label>
              <input
                type="number"
                value={settleModal.amountRupees}
                onChange={(e) => setSettleModal((m) => ({ ...m, amountRupees: e.target.value }))}
                className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Payment Mode</label>
              <select
                value={settleModal.mode}
                onChange={(e) =>
                  setSettleModal((m) => ({
                    ...m,
                    mode: e.target.value as 'office_cash' | 'bank_upi',
                  }))
                }
                className="w-full rounded-lg border border-[#DBE5E0] px-2.5 py-2 text-xs"
              >
                <option value="office_cash">Office Cash</option>
                <option value="bank_upi">Bank / UPI Transfer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Receipt / Reference No</label>
            <input
              type="text"
              value={settleModal.referenceNo}
              onChange={(e) => setSettleModal((m) => ({ ...m, referenceNo: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setSettleModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                const amt = rupeesToPaise(settleModal.amountRupees);
                settleMerchantPayableAction(
                  settleModal.merchantId,
                  amt,
                  settleModal.mode,
                  settleModal.referenceNo,
                  settleModal.notes
                );
                setFeedback(`Settled ${formatINR(amt)} to ${settleModal.merchantName}.`);
                setSettleModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white"
            >
              Post Settlement
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
