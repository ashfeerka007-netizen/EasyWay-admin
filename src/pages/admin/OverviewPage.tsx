import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  IndianRupee,
  Plus,
  Scale,
  ShoppingBag,
  Truck,
  Wallet,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { OrderStatusChip, PunctualityChip } from '../../components/ui/StatusChip';
import { computeOverviewMetrics, getUrgentDispatchQueue } from '../../services/reportsService';
import { useAppStore } from '../../store/useAppStore';
import { formatINR, formatISTTime, formatWindowIST, toISTDateKey } from '../../utils/format';

export function OverviewPage() {
  const { state } = useAppStore();
  const navigate = useNavigate();
  const [selectedDate, setSelectedDate] = useState<string>(toISTDateKey(state.virtualNowISO));

  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;
  const metrics = useMemo(
    () => computeOverviewMetrics(state, selectedDate || undefined),
    [state, selectedDate]
  );
  const urgentQueue = useMemo(() => getUrgentDispatchQueue(state), [state]);

  const pipelineChartData = useMemo(() => {
    const stages = [
      'Draft',
      'Confirmed',
      'Assigned',
      'Pickup in progress',
      'Out for delivery',
      'Delivered',
      'Closed',
    ];
    return stages.map((st) => ({
      stage: st === 'Pickup in progress' ? 'Pickup' : st === 'Out for delivery' ? 'Delivering' : st,
      count: state.orders.filter((o) => o.status === st).length,
    }));
  }, [state.orders]);

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-[#172C28]">
            Dispatch &amp; Financial Control Room
          </h2>
          <p className="text-xs text-[#60716D]">
            Live metrics derived strictly from local repository state and posted double-entry vouchers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] px-2.5 py-1.5 text-xs">
            <span className="text-[#60716D]">Date:</span>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="bg-transparent font-medium text-[#172C28] focus:outline-none"
            />
          </div>
          <Link
            to="/admin/orders/new"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#087A58] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
          >
            <Plus className="h-4 w-4" /> Create order
          </Link>
          <Link
            to="/admin/dispatch"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172C28] hover:bg-[#F7F9F8]"
          >
            <Truck className="h-4 w-4 text-[#087A58]" /> Open dispatch
          </Link>
          {canSeeFinance && (
            <Link
              to="/admin/reconciliation"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-3.5 py-2 text-xs font-semibold text-[#172C28] hover:bg-[#F7F9F8]"
            >
              <Scale className="h-4 w-4 text-[#D97706]" /> Reconcile cash
            </Link>
          )}
        </div>
      </div>

      {/* Fresh Workspace Quick Onboarding */}
      {state.orders.length === 0 &&
        (state.merchants.length === 0 || state.customers.length === 0 || state.staff.length === 0) && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 space-y-2.5">
            <div className="text-sm font-semibold text-[#15352D]">
              Fresh Workspace Ready — Set Up Your Directory
            </div>
            <p className="text-xs text-[#60716D]">
              No test data is loaded. Add your partner merchants, customers, delivery staff, and optional opening cash voucher to begin operations:
            </p>
            <div className="flex flex-wrap gap-2 text-xs">
              <Link
                to="/admin/merchants"
                className="rounded-lg border border-[#087A58] bg-white px-3 py-1.5 font-semibold text-[#087A58] hover:bg-emerald-50"
              >
                1. Add Merchants ({state.merchants.length})
              </Link>
              <Link
                to="/admin/customers"
                className="rounded-lg border border-[#087A58] bg-white px-3 py-1.5 font-semibold text-[#087A58] hover:bg-emerald-50"
              >
                2. Add Customers ({state.customers.length})
              </Link>
              <Link
                to="/admin/staff"
                className="rounded-lg border border-[#087A58] bg-white px-3 py-1.5 font-semibold text-[#087A58] hover:bg-emerald-50"
              >
                3. Add Delivery Staff ({state.staff.length})
              </Link>
              {canSeeFinance && (
                <Link
                  to="/admin/accounts"
                  className="rounded-lg border border-[#DBE5E0] bg-white px-3 py-1.5 font-semibold text-[#172C28] hover:bg-[#F7F9F8]"
                >
                  4. Post Opening Cash Balance
                </Link>
              )}
            </div>
          </div>
        )}

      {/* Operational KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <button
          type="button"
          onClick={() => navigate('/admin/orders')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#087A58]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>Orders Today</span>
            <ShoppingBag className="h-4 w-4 text-[#087A58]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#172C28]">
            {metrics.ordersTodayCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">{state.orders.length} total orders</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/orders?status=Draft')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#087A58]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>To Confirm</span>
            <Clock className="h-4 w-4 text-[#60716D]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#172C28]">
            {metrics.toConfirmCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">Draft estimates</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/dispatch')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#087A58]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>Unassigned</span>
            <Truck className="h-4 w-4 text-[#2563EB]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#2563EB]">
            {metrics.unassignedCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">Ready for dispatch</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/orders?filter=active')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#087A58]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>Active Deliveries</span>
            <Truck className="h-4 w-4 text-[#087A58]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#172C28]">
            {metrics.activeDeliveriesCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">Pickup to drop</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/orders?filter=delayed')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#D97706]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>Delayed / At Risk</span>
            <AlertTriangle className="h-4 w-4 text-[#D97706]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#B45309]">
            {metrics.delayedOrAtRiskCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">Requires ETA action</div>
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/orders?status=Closed')}
          className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left transition hover:border-[#087A58]"
        >
          <div className="flex items-center justify-between text-xs text-[#60716D]">
            <span>Completed</span>
            <CheckCircle2 className="h-4 w-4 text-[#15803D]" />
          </div>
          <div className="mt-2 text-2xl font-bold tabular-nums text-[#15803D]">
            {metrics.completedCount}
          </div>
          <div className="mt-1 text-[11px] text-[#60716D]">
            {metrics.onTimeRatePercent}% on-time rate
          </div>
        </button>
      </div>

      {/* Financial KPI Cards (Admin or Permitted Office) */}
      {canSeeFinance && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
            <div className="text-xs text-[#60716D]">Verified Collections (Gross)</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#172C28]">
              {formatINR(metrics.verifiedCollectionsPaise)}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">Gross cash + verified UPI</div>
          </div>

          <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
            <div className="text-xs text-[#60716D]">Actual Merchant Purchases</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#172C28]">
              {formatINR(metrics.actualMerchantPurchasesPaise)}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">Pass-through (not revenue)</div>
          </div>

          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="flex items-center justify-between text-xs font-medium text-[#15352D]">
              <span>Realised Fee Income</span>
              <IndianRupee className="h-3.5 w-3.5 text-[#087A58]" />
            </div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#087A58]">
              {formatINR(metrics.realisedRevenuePaise)}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">
              Open estimate pipeline: {formatINR(metrics.estimatedPipelinePaise)}
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('/admin/reconciliation')}
            className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left hover:border-[#087A58]"
          >
            <div className="text-xs text-[#60716D]">Merchant Payable</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#172C28]">
              {formatINR(metrics.outstandingMerchantPayablePaise)}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">Credit due to shops</div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/reconciliation')}
            className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left hover:border-[#087A58]"
          >
            <div className="flex items-center justify-between text-xs text-[#60716D]">
              <span>Staff Cash Custody</span>
              <Wallet className="h-3.5 w-3.5 text-[#087A58]" />
            </div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#172C28]">
              {formatINR(metrics.totalStaffCashCustodyPaise)}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">Ledger custody held</div>
          </button>

          <button
            type="button"
            onClick={() => navigate('/admin/orders?filter=exceptions')}
            className="rounded-xl border border-[#DBE5E0] bg-white p-4 text-left hover:border-[#D97706]"
          >
            <div className="text-xs text-[#60716D]">Payment Exceptions</div>
            <div className="mt-1.5 text-xl font-bold tabular-nums text-[#B45309]">
              {metrics.paymentExceptionsCount}
            </div>
            <div className="mt-1 text-[11px] text-[#60716D]">Pending UPI / variances</div>
          </button>
        </div>
      )}

      {/* Middle Section: Urgent Dispatch Queue & Pipeline Chart */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        {/* Urgent Dispatch Queue */}
        <div className="xl:col-span-2 rounded-xl border border-[#DBE5E0] bg-white">
          <div className="flex items-center justify-between border-b border-[#DBE5E0] px-5 py-3.5">
            <div>
              <h3 className="text-sm font-semibold text-[#172C28]">Urgent Dispatch &amp; Active Queue</h3>
              <p className="text-xs text-[#60716D]">Prioritized by delay, risk, and unassigned status</p>
            </div>
            <Link
              to="/admin/dispatch"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#087A58] hover:underline"
            >
              Manage Dispatch <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {urgentQueue.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#60716D]">
              No active orders in queue. Click <strong>New order</strong> to enter a WhatsApp request.
            </div>
          ) : (
            <div className="divide-y divide-[#DBE5E0]">
              {urgentQueue.slice(0, 6).map(({ order, punctuality, issue }) => {
                const staff = state.staff.find((s) => s.id === order.assignedStaffId);
                return (
                  <div
                    key={order.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 hover:bg-[#F7F9F8]"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/admin/orders/${order.id}`}
                          className="text-sm font-semibold text-[#087A58] hover:underline"
                        >
                          {order.orderRef}
                        </Link>
                        <span className="rounded border border-[#DBE5E0] bg-[#F7F9F8] px-1.5 py-0.5 text-[11px] font-medium">
                          Zone {order.zone}
                        </span>
                        <OrderStatusChip status={order.status} />
                        <PunctualityChip status={punctuality as 'On track' | 'At risk' | 'Delayed' | 'Completed late'} />
                      </div>
                      <div className="text-xs text-[#60716D]">
                        {issue} • Exec: <strong className="text-[#172C28]">{staff?.name ?? 'Unassigned'}</strong>
                      </div>
                    </div>

                    <div className="text-right text-xs">
                      <div className="font-medium text-[#172C28]">
                        ETA {formatWindowIST(order.currentEtaStartISO, order.currentEtaEndISO)}
                      </div>
                      <div className="text-[#60716D]">
                        Deadline: {formatISTTime(order.promisedDeadlineISO)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Order Pipeline Chart */}
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#172C28]">Order Pipeline by Stage</h3>
          <p className="mb-4 text-xs text-[#60716D]">Current distribution across lifecycle states</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={pipelineChartData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DBE5E0" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 11, fill: '#60716D' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#60716D' }} />
                <Tooltip
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #DBE5E0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" fill="#087A58" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Activity Timeline */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white">
        <div className="flex items-center justify-between border-b border-[#DBE5E0] px-5 py-3.5">
          <h3 className="text-sm font-semibold text-[#172C28]">Recent Operational &amp; Audit Activity</h3>
          <Link
            to="/admin/activity"
            className="text-xs font-semibold text-[#087A58] hover:underline"
          >
            View full log
          </Link>
        </div>
        <div className="divide-y divide-[#DBE5E0]">
          {state.auditEvents.slice(0, 6).map((ev) => (
            <div key={ev.id} className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="rounded bg-[#F7F9F8] px-2 py-0.5 font-mono text-[11px] font-medium text-[#15352D] border border-[#DBE5E0]">
                  {ev.entityRef}
                </span>
                <span className="font-medium text-[#172C28]">{ev.eventType.replace(/_/g, ' ')}</span>
                {ev.newValue && <span className="truncate text-[#60716D]">— {ev.newValue}</span>}
              </div>
              <div className="text-[#60716D] tabular-nums">
                {ev.actorName} • {formatISTTime(ev.timestamp)}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
