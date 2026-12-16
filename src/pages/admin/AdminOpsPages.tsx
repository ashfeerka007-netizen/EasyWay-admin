import { useMemo, useState } from 'react';
import { AlertTriangle, Download, Lock, RotateCcw, ShieldAlert, Trash2, Unlock } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getProfitAndLoss } from '../../services/accountingService';
import {
  computeOperationalReports,
  computeOverviewMetrics,
  exportCsvDownload,
} from '../../services/reportsService';
import { useAppStore } from '../../store/useAppStore';
import { formatINR, formatISTDateTime, paiseToRupeesInput } from '../../utils/format';

export function ReportsPage() {
  const { state } = useAppStore();
  const canSeeFinance = state.activeRole === 'admin' || state.settings.officeFinanceAccess;

  const ops = useMemo(() => computeOperationalReports(state), [state]);
  const overview = useMemo(() => computeOverviewMetrics(state), [state]);
  const pnl = useMemo(() => getProfitAndLoss(state), [state]);

  const categoryChartData = Object.entries(ops.byCategory).map(([category, v]) => ({
    category,
    orders: v.orders,
    actualSpendRupees: Math.round(v.actualSpendPaise / 100),
  }));

  const handleExportSummary = () => {
    exportCsvDownload(
      'easyway-operational-report.csv',
      ['Staff', 'Total Orders', 'Completed', 'On-Time %', 'Custody Balance (₹)', 'Latest Variance (₹)'],
      ops.staffStats.map((s) => [
        s.staff.name,
        s.totalOrders,
        s.completedOrders,
        `${s.onTimePercent}%`,
        paiseToRupeesInput(s.custodyBalancePaise),
        paiseToRupeesInput(s.latestVariancePaise),
      ])
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-[#172C28]">
            Operational &amp; Financial Reports
          </h2>
          <p className="text-xs text-[#60716D]">
            All figures derive strictly from current repository state. Estimated order pipeline is reported separately from realised accounting postings.
          </p>
        </div>
        <button
          type="button"
          onClick={handleExportSummary}
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs font-semibold hover:bg-[#F7F9F8]"
        >
          <Download className="h-4 w-4" /> Export Staff &amp; Ops CSV
        </button>
      </div>

      {/* Separation of Estimates vs Realised Postings */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
          <div className="text-xs text-[#60716D]">Open Estimated Pipeline (Unposted)</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{formatINR(overview.estimatedPipelinePaise)}</div>
        </div>
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
          <div className="text-xs text-[#60716D]">Avg Fulfilment Duration</div>
          <div className="mt-1 text-xl font-bold tabular-nums">{ops.avgFulfilmentMinutes} min</div>
        </div>
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-4">
          <div className="text-xs text-[#60716D]">On-Time Completion Rate</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-[#15803D]">{overview.onTimeRatePercent}%</div>
        </div>
        {canSeeFinance && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
            <div className="text-xs text-[#15352D]">Realised Fee Income (Ledger)</div>
            <div className="mt-1 text-xl font-bold tabular-nums text-[#087A58]">{formatINR(pnl.totalIncomePaise)}</div>
            <div className="text-[11px] text-[#60716D]">Net Surplus: {formatINR(pnl.netProfitPaise)}</div>
          </div>
        )}
      </div>

      {/* Category Chart & Collections */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5">
          <h3 className="text-sm font-semibold text-[#172C28]">Orders by Merchant Category</h3>
          <div className="mt-3 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryChartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#DBE5E0" vertical={false} />
                <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="orders" fill="#087A58" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#172C28]">
            Gross Collections by Payment Method
          </h3>
          <div className="space-y-2 text-xs">
            {Object.entries(ops.collectionsByMethod).length === 0 ? (
              <p className="text-[#60716D]">No receipts recorded yet.</p>
            ) : (
              Object.entries(ops.collectionsByMethod).map(([method, vals]) => (
                <div key={method} className="flex justify-between rounded border border-[#DBE5E0] bg-[#F7F9F8] p-2.5">
                  <span className="font-medium uppercase">{method}</span>
                  <div className="text-right tabular-nums">
                    <div className="font-semibold text-[#15803D]">Verified: {formatINR(vals.verifiedPaise)}</div>
                    {vals.pendingPaise > 0 && (
                      <div className="text-[#B45309]">Pending: {formatINR(vals.pendingPaise)}</div>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Staff Performance & Custody Table */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white overflow-hidden">
        <div className="border-b border-[#DBE5E0] px-5 py-3 text-sm font-semibold text-[#172C28]">
          Staff Delivery Performance &amp; Settlement Variance
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
              <tr>
                <th className="px-4 py-2.5">Executive</th>
                <th className="px-4 py-2.5">Total Assigned</th>
                <th className="px-4 py-2.5">Completed</th>
                <th className="px-4 py-2.5">On-Time %</th>
                {canSeeFinance && <th className="px-4 py-2.5 text-right">Custody Held</th>}
                {canSeeFinance && <th className="px-4 py-2.5 text-right">Latest Variance</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#DBE5E0]">
              {ops.staffStats.map((row) => (
                <tr key={row.staff.id}>
                  <td className="px-4 py-2.5 font-medium">{row.staff.name}</td>
                  <td className="px-4 py-2.5">{row.totalOrders}</td>
                  <td className="px-4 py-2.5">{row.completedOrders}</td>
                  <td className="px-4 py-2.5">{row.onTimePercent}%</td>
                  {canSeeFinance && (
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatINR(row.custodyBalancePaise)}
                    </td>
                  )}
                  {canSeeFinance && (
                    <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                      {formatINR(row.latestVariancePaise)}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ActivityLogPage() {
  const { state } = useAppStore();
  const [filter, setFilter] = useState('');

  const filtered = state.auditEvents.filter((e) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return (
      e.entityRef.toLowerCase().includes(q) ||
      e.eventType.toLowerCase().includes(q) ||
      e.actorName.toLowerCase().includes(q) ||
      (e.newValue ?? '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#172C28]">
              Append-Only Audit &amp; Activity Log ({state.auditEvents.length})
            </h2>
            <p className="text-xs text-[#60716D]">
              Local demo audit events cannot be edited or deleted in the UI.
            </p>
          </div>
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filter by ref, event, or actor..."
            className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] px-3 py-1.5 text-xs"
          />
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] text-amber-900">
          <ShieldAlert className="h-4 w-4 shrink-0" />
          <span>
            Local demo audit log is non-tamper-proof in browser storage; production requires server-enforced append-only database audit tables.
          </span>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#DBE5E0] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#DBE5E0] bg-[#F7F9F8] font-semibold uppercase text-[#60716D]">
            <tr>
              <th className="px-4 py-2.5">Time (IST)</th>
              <th className="px-4 py-2.5">Ref</th>
              <th className="px-4 py-2.5">Event</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Details / Reason</th>
              <th className="px-4 py-2.5">Correlation</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#DBE5E0]">
            {filtered.map((ev) => (
              <tr key={ev.id} className="hover:bg-[#F7F9F8]">
                <td className="px-4 py-2.5 whitespace-nowrap text-[#60716D]">
                  {formatISTDateTime(ev.timestamp)}
                </td>
                <td className="px-4 py-2.5 font-mono font-semibold text-[#087A58]">{ev.entityRef}</td>
                <td className="px-4 py-2.5 font-medium">{ev.eventType}</td>
                <td className="px-4 py-2.5">{ev.actorName}</td>
                <td className="px-4 py-2.5 text-[#60716D]">
                  {ev.previousValue && <span>{ev.previousValue} → </span>}
                  {ev.newValue}
                  {ev.reason && <div className="text-[11px] text-[#172C28]">Reason: {ev.reason}</div>}
                </td>
                <td className="px-4 py-2.5 font-mono text-[10px] text-[#60716D]">{ev.correlationId}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const {
    state,
    updateSettingsAction,
    togglePeriodLockAction,
    clearTransactionsAction,
    resetAllDataAction,
  } = useAppStore();
  const s = state.settings;

  const [businessName, setBusinessName] = useState(s.businessName);
  const [supportPhone, setSupportPhone] = useState(s.supportPhone);
  const [batchMaxKm, setBatchMaxKm] = useState(String(s.batchMaxDistanceKm));
  const [maxCapacity, setMaxCapacity] = useState(String(s.defaultMaxCapacityPerStaff));
  const [etaBuffer, setEtaBuffer] = useState(String(s.defaultEtaBufferMinutes));
  const [officeFinanceAccess, setOfficeFinanceAccess] = useState(s.officeFinanceAccess);
  const [savedMsg, setSavedMsg] = useState(false);
  const [confirmAction, setConfirmAction] = useState<'none' | 'tx' | 'all'>('none');
  const [resetDoneMsg, setResetDoneMsg] = useState<string | null>(null);

  const handleSave = () => {
    updateSettingsAction({
      businessName,
      supportPhone,
      batchMaxDistanceKm: Math.max(0.5, Number.parseFloat(batchMaxKm) || 3.0),
      defaultMaxCapacityPerStaff: Math.max(1, Number.parseInt(maxCapacity, 10) || 3),
      defaultEtaBufferMinutes: Math.max(0, Number.parseInt(etaBuffer, 10) || 8),
      officeFinanceAccess,
    });
    setSavedMsg(true);
    setTimeout(() => setSavedMsg(false), 2000);
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
        <h2 className="text-base font-semibold text-[#172C28]">
          Workspace, Dispatch Policy &amp; Permissions
        </h2>

        {savedMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            Settings saved and logged to audit trail.
          </div>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">Business Name</label>
            <input
              type="text"
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Support Contact Phone</label>
            <input
              type="text"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Proposed Batch Distance Threshold (km)
            </label>
            <input
              type="number"
              step="0.1"
              value={batchMaxKm}
              onChange={(e) => setBatchMaxKm(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">
              Max Active Orders per Staff (Proposed)
            </label>
            <input
              type="number"
              value={maxCapacity}
              onChange={(e) => setMaxCapacity(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Default ETA Buffer (minutes)</label>
            <input
              type="number"
              value={etaBuffer}
              onChange={(e) => setEtaBuffer(e.target.value)}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            />
          </div>
          <div className="flex items-center pt-5">
            <label className="flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={officeFinanceAccess}
                onChange={(e) => setOfficeFinanceAccess(e.target.checked)}
                className="accent-[#087A58]"
              />
              Grant Office/Dispatcher role access to Finance &amp; Accounts
            </label>
          </div>
        </div>

        <div className="rounded-lg border border-[#DBE5E0] bg-[#F7F9F8] p-3 text-xs text-[#60716D]">
          <strong>Same-Route Policy:</strong> {s.proposedSameRoutePolicyNote}
        </div>

        <button
          type="button"
          onClick={handleSave}
          className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white hover:bg-[#066247]"
        >
          Save Settings
        </button>
      </div>

      {/* Fiscal Periods */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-3">
        <h3 className="text-sm font-semibold text-[#172C28]">Accounting Fiscal Periods</h3>
        <div className="space-y-2 text-xs">
          {state.periods.map((p) => (
            <div key={p.id} className="flex items-center justify-between rounded-lg border border-[#DBE5E0] p-3">
              <div>
                <div className="font-semibold text-[#172C28]">{p.name}</div>
                <div className="text-[#60716D]">
                  {p.startDate} to {p.endDate}
                </div>
              </div>
              <button
                type="button"
                onClick={() => togglePeriodLockAction(p.id)}
                className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-medium ${
                  p.locked
                    ? 'border-red-200 bg-red-50 text-red-700'
                    : 'border-emerald-200 bg-emerald-50 text-[#15803D]'
                }`}
              >
                {p.locked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                {p.locked ? 'Locked (Click to Unlock)' : 'Open (Click to Lock)'}
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Data Management & Reset */}
      <div className="rounded-xl border border-red-200 bg-white p-5 space-y-4">
        <div>
          <h3 className="text-sm font-semibold text-[#172C28]">Data Management &amp; Reset</h3>
          <p className="text-xs text-[#60716D]">
            Clear operational transactions while retaining your directory, or perform a full factory reset to a fresh empty workspace.
          </p>
        </div>

        {resetDoneMsg && (
          <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-900">
            {resetDoneMsg}
          </div>
        )}

        <div className="flex flex-wrap gap-3 text-xs">
          <button
            type="button"
            onClick={() => setConfirmAction('tx')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-4 py-2 font-semibold text-[#172C28] hover:bg-[#F7F9F8]"
          >
            <RotateCcw className="h-4 w-4 text-[#D97706]" /> Clear Transactions Only
          </button>
          <button
            type="button"
            onClick={() => setConfirmAction('all')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-red-50 px-4 py-2 font-semibold text-red-700 hover:bg-red-100"
          >
            <Trash2 className="h-4 w-4" /> Reset All Data (Fresh Workspace)
          </button>
        </div>

        {confirmAction !== 'none' && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-xs">
            <div className="flex items-center gap-2 font-medium text-red-900">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <span>
                {confirmAction === 'all'
                  ? 'This will delete ALL customers, merchants, staff, orders, and accounting vouchers.'
                  : 'This will delete all orders, trips, receipts, and vouchers while keeping merchants, customers, and staff.'}
              </span>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction('none')}
                className="rounded-lg border border-[#DBE5E0] bg-white px-3 py-1.5 font-medium"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (confirmAction === 'all') {
                    await resetAllDataAction();
                    setResetDoneMsg('All data cleared. Workspace is completely fresh.');
                  } else {
                    await clearTransactionsAction();
                    setResetDoneMsg('Transactions cleared. Directory and settings preserved.');
                  }
                  setConfirmAction('none');
                }}
                className="rounded-lg bg-red-600 px-3.5 py-1.5 font-semibold text-white hover:bg-red-700"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
