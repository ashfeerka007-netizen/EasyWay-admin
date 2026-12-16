import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Eye, Plus, Search, Store, XCircle } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import {
  OrderStatusChip,
  PaymentStatusChip,
  PunctualityChip,
} from '../../components/ui/StatusChip';
import { computePunctuality } from '../../services/dispatchService';
import { computeFinalCustomerTotal, getLatestEstimate } from '../../services/orderService';
import { useAppStore } from '../../store/useAppStore';
import { formatINR, formatISTTime, formatWindowIST, toISTDateKey } from '../../utils/format';

export function OrdersListPage() {
  const { state, confirmDraftOrderAction, transitionOrderStatusAction } = useAppStore();
  const [searchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>(searchParams.get('status') ?? 'all');
  const [quickFilter, setQuickFilter] = useState<string>(searchParams.get('filter') ?? 'all');
  const [zoneFilter, setZoneFilter] = useState<string>('all');
  const [merchantSplitFilter, setMerchantSplitFilter] = useState<'all' | 'single' | 'multi'>('all');
  const [cancelOrderId, setCancelOrderId] = useState<string | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    return state.orders.filter((o) => {
      const cust = state.customers.find((c) => c.id === o.customerId);
      const staff = state.staff.find((s) => s.id === o.assignedStaffId);
      const merchantNames = o.merchantRequests
        .map((mr) => state.merchants.find((m) => m.id === mr.merchantId)?.name ?? '')
        .join(' ')
        .toLowerCase();

      if (q) {
        const hay = [
          o.orderRef,
          cust?.name ?? '',
          cust?.phone ?? '',
          merchantNames,
          staff?.name ?? '',
          o.zone,
          toISTDateKey(o.createdAt),
          o.status,
          o.paymentStatus,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (zoneFilter !== 'all' && o.zone !== zoneFilter) return false;

      if (merchantSplitFilter === 'single' && o.merchantRequests.length !== 1) return false;
      if (merchantSplitFilter === 'multi' && o.merchantRequests.length < 2) return false;

      if (quickFilter === 'active') {
        if (!['Assigned', 'Pickup in progress', 'Items collected', 'Out for delivery'].includes(o.status)) {
          return false;
        }
      } else if (quickFilter === 'delayed') {
        const p = computePunctuality(o, state.virtualNowISO);
        if (['Closed', 'Delivered', 'Cancelled'].includes(o.status) || (p !== 'Delayed' && p !== 'At risk')) {
          return false;
        }
      } else if (quickFilter === 'exceptions') {
        const hasPending = state.receipts.some(
          (r) => r.orderId === o.id && (r.status === 'pending_verification' || r.status === 'rejected')
        );
        const hasStatusEx = ['Hold', 'Delivery failed'].includes(o.status) || o.paymentStatus === 'Discrepancy' || o.paymentStatus === 'Reported';
        if (!hasPending && !hasStatusEx) return false;
      }

      return true;
    });
  }, [
    state.orders,
    state.customers,
    state.staff,
    state.merchants,
    state.receipts,
    state.virtualNowISO,
    query,
    statusFilter,
    zoneFilter,
    merchantSplitFilter,
    quickFilter,
  ]);

  const handleConfirmCancel = () => {
    if (!cancelOrderId || !cancelReason.trim()) return;
    transitionOrderStatusAction(cancelOrderId, 'Cancelled', cancelReason.trim());
    setCancelOrderId(null);
    setCancelReason('');
  };

  return (
    <div className="space-y-4">
      {/* Filter Bar */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#60716D]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search order ref, customer, phone, merchant, staff, zone, date..."
              className="w-full rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] py-2 pl-9 pr-3 text-sm"
            />
          </div>

          <Link
            to="/admin/orders/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-4 py-2 text-sm font-semibold text-white hover:bg-[#066247]"
          >
            <Plus className="h-4 w-4" /> New order
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5"
          >
            <option value="all">All Statuses</option>
            <option value="Draft">Draft</option>
            <option value="Confirmed">Confirmed</option>
            <option value="Assigned">Assigned</option>
            <option value="Pickup in progress">Pickup in progress</option>
            <option value="Items collected">Items collected</option>
            <option value="Out for delivery">Out for delivery</option>
            <option value="Delivered">Delivered</option>
            <option value="Closed">Closed</option>
            <option value="Hold">Hold</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <select
            value={merchantSplitFilter}
            onChange={(e) => setMerchantSplitFilter(e.target.value as 'all' | 'single' | 'multi')}
            className="rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5"
          >
            <option value="all">Single &amp; Multi-Merchant</option>
            <option value="single">Single Merchant Only</option>
            <option value="multi">Multi-Merchant Only</option>
          </select>

          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5"
          >
            <option value="all">All Zones</option>
            <option value="A">Zone A</option>
            <option value="B">Zone B</option>
            <option value="C">Zone C</option>
            <option value="D">Zone D</option>
            <option value="E">Zone E</option>
          </select>

          <select
            value={quickFilter}
            onChange={(e) => setQuickFilter(e.target.value)}
            className="rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1.5"
          >
            <option value="all">All Views</option>
            <option value="active">Active Deliveries</option>
            <option value="delayed">Delayed / At Risk</option>
            <option value="exceptions">Exceptions / Pending Verification</option>
          </select>

          {(statusFilter !== 'all' || quickFilter !== 'all' || zoneFilter !== 'all' || merchantSplitFilter !== 'all' || query) && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
                setQuickFilter('all');
                setZoneFilter('all');
                setMerchantSplitFilter('all');
              }}
              className="rounded-lg border border-[#DBE5E0] px-2.5 py-1.5 font-medium text-[#60716D] hover:text-[#172C28]"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block overflow-x-auto rounded-xl border border-[#DBE5E0] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="sticky top-0 border-b border-[#DBE5E0] bg-[#F7F9F8] text-xs font-semibold uppercase tracking-wide text-[#60716D]">
            <tr>
              <th className="px-4 py-3">Order Ref</th>
              <th className="px-4 py-3">Customer &amp; Zone</th>
              <th className="px-4 py-3">Merchants</th>
              <th className="px-4 py-3">Status &amp; Punctuality</th>
              <th className="px-4 py-3">Payment Status</th>
              <th className="px-4 py-3 text-right">Estimate</th>
              <th className="px-4 py-3 text-right">Final Total</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DBE5E0]">
            {filteredOrders.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-10 text-center text-sm text-[#60716D]">
                  No orders match your filters.
                </td>
              </tr>
            )}
            {filteredOrders.map((order) => {
              const cust = state.customers.find((c) => c.id === order.customerId);
              const staff = state.staff.find((s) => s.id === order.assignedStaffId);
              const est = getLatestEstimate(order);
              const hasFinal = order.actualBills.length > 0 || typeof order.finalCustomerTotalPaise === 'number';
              const finalTotal = computeFinalCustomerTotal(order);
              const punctuality = computePunctuality(order, state.virtualNowISO);

              return (
                <tr key={order.id} className="hover:bg-[#F7F9F8]/70">
                  <td className="px-4 py-3 align-top">
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="font-semibold text-[#087A58] hover:underline"
                    >
                      {order.orderRef}
                    </Link>
                    <div className="text-[11px] text-[#60716D]">
                      {order.source === 'whatsapp' ? 'WhatsApp' : 'Phone'} • {formatISTTime(order.createdAt)}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="font-medium text-[#172C28]">{cust?.name ?? 'Unknown'}</div>
                    <div className="text-xs text-[#60716D]">
                      Zone {order.zone} • {staff ? staff.name : 'Unassigned'}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="flex items-center gap-1 text-xs font-medium text-[#172C28]">
                      <Store className="h-3.5 w-3.5 text-[#60716D]" />
                      {order.merchantRequests.length} shop{order.merchantRequests.length > 1 ? 's' : ''}
                    </div>
                    <div className="max-w-[180px] truncate text-[11px] text-[#60716D]">
                      {order.merchantRequests
                        .map((mr) => state.merchants.find((m) => m.id === mr.merchantId)?.name)
                        .join(', ')}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top space-y-1">
                    <div>
                      <OrderStatusChip status={order.status} />
                    </div>
                    <div>
                      <PunctualityChip status={punctuality} />
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <PaymentStatusChip status={order.paymentStatus} />
                    <div className="mt-1 text-[11px] text-[#60716D]">
                      ETA: {formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO)}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top text-right tabular-nums text-xs">
                    <div className="font-medium text-[#60716D]">{formatINR(est.totalPaise)}</div>
                    <div className="text-[10px] text-[#60716D]">v{order.currentEstimateVersion} Est.</div>
                  </td>
                  <td className="px-4 py-3 align-top text-right tabular-nums">
                    {hasFinal ? (
                      <div className="font-semibold text-[#172C28]">{formatINR(finalTotal)}</div>
                    ) : (
                      <span className="text-xs text-[#60716D]">Pending bills</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {order.status === 'Draft' && (
                        <button
                          type="button"
                          onClick={() => confirmDraftOrderAction(order.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#087A58] px-2.5 py-1 text-xs font-medium text-white hover:bg-[#066247]"
                        >
                          <Check className="h-3.5 w-3.5" /> Confirm
                        </button>
                      )}
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1 text-xs font-medium text-[#172C28] hover:bg-[#F7F9F8]"
                      >
                        <Eye className="h-3.5 w-3.5" /> Open
                      </Link>
                      {!['Closed', 'Cancelled', 'Delivered'].includes(order.status) && (
                        <button
                          type="button"
                          onClick={() => setCancelOrderId(order.id)}
                          className="rounded-lg border border-red-200 p-1 text-red-600 hover:bg-red-50"
                          title="Cancel order"
                        >
                          <XCircle className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile Card List (360px - 767px) */}
      <div className="space-y-3 md:hidden">
        {filteredOrders.map((order) => {
          const cust = state.customers.find((c) => c.id === order.customerId);
          const est = getLatestEstimate(order);
          return (
            <Link
              key={order.id}
              to={`/admin/orders/${order.id}`}
              className="block rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold text-[#087A58]">{order.orderRef}</span>
                <OrderStatusChip status={order.status} />
              </div>
              <div className="text-sm font-medium text-[#172C28]">
                {cust?.name} • Zone {order.zone}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#60716D]">
                <PaymentStatusChip status={order.paymentStatus} />
                <span className="font-semibold text-[#172C28]">Est. {formatINR(est.totalPaise)}</span>
              </div>
            </Link>
          );
        })}
      </div>

      {/* Cancel Order Reason Modal */}
      <Modal
        open={Boolean(cancelOrderId)}
        onClose={() => setCancelOrderId(null)}
        title="Cancel Order"
        subtitle="Cancellation requires a logged reason"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-4">
          <textarea
            value={cancelReason}
            onChange={(e) => setCancelReason(e.target.value)}
            rows={3}
            placeholder="e.g., Customer cancelled via WhatsApp before pickup"
            className="w-full rounded-lg border border-[#DBE5E0] p-2.5 text-sm"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelOrderId(null)}
              className="rounded-lg border border-[#DBE5E0] px-4 py-2 text-sm"
            >
              Keep Order
            </button>
            <button
              type="button"
              disabled={!cancelReason.trim()}
              onClick={handleConfirmCancel}
              className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            >
              Confirm Cancellation
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
