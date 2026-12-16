import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  RefreshCw,
  Route,
  ShieldAlert,
  Truck,
  XCircle,
} from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { OrderStatusChip, PunctualityChip, TripStatusChip } from '../../components/ui/StatusChip';
import {
  computePunctuality,
  evaluateBatchEligibility,
  ROUTE_FIXTURES,
} from '../../services/dispatchService';
import { useAppStore } from '../../store/useAppStore';
import { addMinutesISO, formatISTTime } from '../../utils/format';

export function DispatchPage() {
  const {
    state,
    assignOrdersToStaffAction,
    reassignTripStaffAction,
    reorderTripStopsAction,
    reviseOrderEtaAction,
  } = useAppStore();

  const [selectedOrderIds, setSelectedOrderIds] = useState<string[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState<string>(
    state.staff.find((s) => s.available)?.id ?? state.staff[0]?.id ?? ''
  );
  const [routeOverrideReason, setRouteOverrideReason] = useState('');
  const [manualDistanceEvidence, setManualDistanceEvidence] = useState('');
  const [dispatchFeedback, setDispatchFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(
    null
  );

  // Reassign & ETA modals
  const [reassignModal, setReassignModal] = useState<{
    open: boolean;
    tripId: string;
    newStaffId: string;
    reason: string;
  }>({ open: false, tripId: '', newStaffId: '', reason: '' });

  const [etaModal, setEtaModal] = useState<{
    open: boolean;
    orderId: string;
    shiftMinutes: number;
    reason: string;
  }>({ open: false, orderId: '', shiftMinutes: 20, reason: '' });

  const unassignedOrders = useMemo(
    () => state.orders.filter((o) => o.status === 'Confirmed'),
    [state.orders]
  );

  const activeTrips = useMemo(
    () => state.trips.filter((t) => t.status !== 'Completed'),
    [state.trips]
  );

  const eligibility = useMemo(() => {
    if (selectedOrderIds.length === 0 || !selectedStaffId) return null;
    return evaluateBatchEligibility(state, selectedStaffId, selectedOrderIds, {
      routeOverrideReason,
      manualDistanceEvidence,
      allowOverridePrompt: true,
    });
  }, [state, selectedStaffId, selectedOrderIds, routeOverrideReason, manualDistanceEvidence]);

  const toggleOrderSelection = (oid: string) => {
    setDispatchFeedback(null);
    setSelectedOrderIds((prev) =>
      prev.includes(oid) ? prev.filter((x) => x !== oid) : [...prev, oid]
    );
  };

  const handleAssignTrip = () => {
    if (!selectedStaffId || selectedOrderIds.length === 0) return;
    setDispatchFeedback(null);
    try {
      assignOrdersToStaffAction(selectedStaffId, selectedOrderIds, {
        routeOverrideReason: routeOverrideReason.trim() || undefined,
        manualDistanceEvidence: manualDistanceEvidence.trim() || undefined,
      });
      setSelectedOrderIds([]);
      setRouteOverrideReason('');
      setManualDistanceEvidence('');
      setDispatchFeedback({ type: 'ok', msg: 'Trip assigned and ETAs updated.' });
    } catch (err) {
      setDispatchFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const moveStop = (tripId: string, stopIndex: number, dir: -1 | 1) => {
    const trip = state.trips.find((t) => t.id === tripId);
    if (!trip) return;
    const ids = trip.stops.map((s) => s.id);
    const targetIdx = stopIndex + dir;
    if (targetIdx < 0 || targetIdx >= ids.length) return;
    const copy = [...ids];
    const tmp = copy[stopIndex];
    copy[stopIndex] = copy[targetIdx];
    copy[targetIdx] = tmp;
    try {
      reorderTripStopsAction(tripId, copy);
      setDispatchFeedback({ type: 'ok', msg: `Stop order updated for ${trip.tripRef}.` });
    } catch (err) {
      setDispatchFeedback({
        type: 'err',
        msg: err instanceof Error ? err.message : String(err),
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#DBE5E0] bg-white p-4">
        <div>
          <h2 className="text-base font-semibold text-[#172C28]">
            Route-Aware Dispatch &amp; Batch Planner
          </h2>
          <p className="text-xs text-[#60716D]">
            Batch limit: {state.settings.batchMaxDistanceKm} km simulated road threshold (proposed policy) • Max {state.settings.defaultMaxCapacityPerStaff} active orders/staff.
          </p>
        </div>
        <div className="text-xs text-[#60716D]">
          Deterministic local fixture matrix (no fake GPS claims)
        </div>
      </div>

      {dispatchFeedback && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-medium ${
            dispatchFeedback.type === 'ok'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-red-200 bg-red-50 text-red-800'
          }`}
        >
          {dispatchFeedback.msg}
        </div>
      )}

      {/* Main 3-Column Dispatch Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 1. Unassigned Queue */}
        <div className="xl:col-span-4 rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
          <div className="flex items-center justify-between border-b border-[#DBE5E0] pb-2.5">
            <h3 className="text-sm font-semibold text-[#172C28]">
              Unassigned Confirmed ({unassignedOrders.length})
            </h3>
            {selectedOrderIds.length > 0 && (
              <button
                type="button"
                onClick={() => setSelectedOrderIds([])}
                className="text-xs text-[#60716D] hover:underline"
              >
                Clear ({selectedOrderIds.length})
              </button>
            )}
          </div>

          {unassignedOrders.length === 0 ? (
            <p className="py-6 text-center text-xs text-[#60716D]">
              All confirmed orders are currently assigned.
            </p>
          ) : (
            <div className="space-y-2.5">
              {unassignedOrders.map((ord) => {
                const cust = state.customers.find((c) => c.id === ord.customerId);
                const checked = selectedOrderIds.includes(ord.id);
                const punct = computePunctuality(ord, state.virtualNowISO);
                return (
                  <label
                    key={ord.id}
                    className={`block cursor-pointer rounded-xl border p-3 transition ${
                      checked
                        ? 'border-[#087A58] bg-[#087A58]/5'
                        : 'border-[#DBE5E0] bg-white hover:bg-[#F7F9F8]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleOrderSelection(ord.id)}
                          className="h-4 w-4 accent-[#087A58]"
                        />
                        <Link
                          to={`/admin/orders/${ord.id}`}
                          onClick={(e) => e.stopPropagation()}
                          className="text-sm font-semibold text-[#087A58] hover:underline"
                        >
                          {ord.orderRef}
                        </Link>
                        <span className="rounded border border-[#DBE5E0] bg-white px-1.5 py-0.5 text-[11px] font-semibold">
                          Zone {ord.zone}
                        </span>
                      </div>
                      <PunctualityChip status={punct} />
                    </div>
                    <div className="mt-1.5 pl-6 text-xs text-[#60716D] space-y-0.5">
                      <div className="font-medium text-[#172C28]">{cust?.name}</div>
                      <div>
                        {ord.merchantRequests.length} shop(s):{' '}
                        {ord.merchantRequests
                          .map((mr) => {
                            const m = state.merchants.find((x) => x.id === mr.merchantId);
                            return `${m?.name} (Z-${m?.zone})`;
                          })
                          .join(', ')}
                      </div>
                      <div>
                        Deadline: <strong className="text-[#172C28]">{formatISTTime(ord.promisedDeadlineISO)}</strong>
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        {/* 2. Staff Selector & Batch Eligibility Matrix */}
        <div className="xl:col-span-5 rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-4">
          <div className="border-b border-[#DBE5E0] pb-2.5">
            <h3 className="text-sm font-semibold text-[#172C28]">
              Staff Workload &amp; Batch Feasibility Check
            </h3>
            <p className="text-xs text-[#60716D]">
              Select delivery staff and one or more confirmed orders to evaluate route matrix.
            </p>
          </div>

          {/* Staff Cards */}
          {state.staff.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#DBE5E0] bg-[#F7F9F8] p-4 text-center text-xs text-[#60716D]">
              No delivery staff configured.{' '}
              <Link to="/admin/staff" className="font-semibold text-[#087A58] underline">
                Add staff in Directory
              </Link>
            </div>
          ) : (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {state.staff.map((st) => {
              const activeCount = state.trips
                .filter((t) => t.staffId === st.id && t.status !== 'Completed')
                .reduce((sum, t) => sum + t.orderIds.length, 0);
              const selected = selectedStaffId === st.id;
              return (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => setSelectedStaffId(st.id)}
                  className={`rounded-xl border p-2.5 text-left text-xs transition ${
                    selected
                      ? 'border-[#087A58] bg-[#087A58]/5 ring-1 ring-[#087A58]'
                      : 'border-[#DBE5E0] bg-white hover:bg-[#F7F9F8]'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold text-[#172C28]">
                    <span>{st.name}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] ${
                        st.available
                          ? 'bg-emerald-50 text-emerald-700'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {st.available ? 'Available' : 'Unavailable'}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-[#60716D]">
                    Base Zone {st.zone} • {st.vehicleType} • Active: {activeCount}/{st.maxActiveOrders}
                  </div>
                </button>
              );
            })}
          </div>
          )}

          {/* Eligibility Result */}
          {!eligibility ? (
            <div className="rounded-xl border border-dashed border-[#DBE5E0] bg-[#F7F9F8] p-5 text-center text-xs text-[#60716D]">
              Check one or more unassigned orders on the left to compute route distances, stop order, and deadline feasibility.
            </div>
          ) : (
            <div className="space-y-3">
              {/* Summary Status */}
              <div
                className={`rounded-xl border p-3 text-xs ${
                  eligibility.eligible &&
                  !eligibility.requiresOverrideConfirmation &&
                  !eligibility.requiresManualDistanceEvidence
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                    : eligibility.blockReasons.length > 0
                      ? 'border-red-200 bg-red-50 text-red-900'
                      : 'border-amber-200 bg-amber-50 text-amber-900'
                }`}
              >
                <div className="flex items-center gap-1.5 font-semibold">
                  {eligibility.blockReasons.length > 0 ? (
                    <>
                      <XCircle className="h-4 w-4" /> Batch Blocked
                    </>
                  ) : eligibility.requiresOverrideConfirmation ? (
                    <>
                      <ShieldAlert className="h-4 w-4" /> Conditional Same-Route Approval Required
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Batch Eligible &amp; Feasible
                    </>
                  )}
                </div>
                {eligibility.blockReasons.map((r, i) => (
                  <div key={i} className="mt-1 pl-5">
                    • {r}
                  </div>
                ))}
                {eligibility.warnings.map((w, i) => (
                  <div key={i} className="mt-1 pl-5 text-amber-800">
                    ⚠ {w}
                  </div>
                ))}
              </div>

              {/* Pairwise Distance Matrix */}
              {eligibility.matrix.length > 0 && (
                <div className="rounded-lg border border-[#DBE5E0] p-3 space-y-2">
                  <div className="text-xs font-semibold text-[#172C28]">
                    Pairwise Simulated Road Matrix
                  </div>
                  {eligibility.matrix.map((cell, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-[#DBE5E0] bg-[#F7F9F8] px-2.5 py-1.5 text-[11px]"
                    >
                      <span className="font-medium text-[#172C28]">
                        {cell.orderARef} (Z-{cell.zoneA}) ↔ {cell.orderBRef} (Z-{cell.zoneB})
                      </span>
                      <span
                        className={`font-semibold ${
                          cell.status === 'within_threshold'
                            ? 'text-[#15803D]'
                            : cell.status === 'conditional_same_route'
                              ? 'text-[#B45309]'
                              : 'text-red-700'
                        }`}
                      >
                        {cell.distanceKm !== null ? `${cell.distanceKm} km` : 'Unknown'} •{' '}
                        {cell.samePracticalRoute ? 'Same route' : 'Not same route'}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              {/* Conditional Override / Manual Evidence Inputs */}
              {eligibility.requiresOverrideConfirmation && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1.5">
                  <label className="block text-xs font-semibold text-amber-900">
                    Documented Dispatcher Same-Route Confirmation *
                  </label>
                  <input
                    type="text"
                    value={routeOverrideReason}
                    onChange={(e) => setRouteOverrideReason(e.target.value)}
                    placeholder="e.g., Both stops on Edappally-Aluva Metro arterial road; no detour"
                    className="w-full rounded-lg border border-amber-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {eligibility.requiresManualDistanceEvidence && (
                <div className="rounded-lg border border-red-200 bg-red-50 p-3 space-y-1.5">
                  <label className="block text-xs font-semibold text-red-900">
                    Verified Manual Distance Evidence (Required for Unknown Route Pair) *
                  </label>
                  <input
                    type="text"
                    value={manualDistanceEvidence}
                    onChange={(e) => setManualDistanceEvidence(e.target.value)}
                    placeholder="e.g., Verified local shortcut 2.4 km via Seaport link"
                    className="w-full rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              )}

              {/* Planned Stop Sequence */}
              <div className="rounded-lg border border-[#DBE5E0] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold text-[#172C28]">
                  <span>Planned Stop Sequence (Pickups → Drops)</span>
                  <span className="text-[#60716D]">~{eligibility.estimatedTotalTravelMinutes} min travel</span>
                </div>
                {eligibility.plannedStops.map((ps, idx) => (
                  <div key={idx} className="flex items-center justify-between text-[11px] py-1 border-t border-[#DBE5E0]/60 first:border-t-0">
                    <span className={ps.feasible ? 'text-[#172C28]' : 'text-red-700 font-semibold'}>
                      {idx + 1}. {ps.label} (Z-{ps.zone})
                    </span>
                    <span className="tabular-nums text-[#60716D]">
                      ETA {formatISTTime(ps.plannedArrivalISO)}
                    </span>
                  </div>
                ))}
              </div>

              <button
                type="button"
                disabled={
                  eligibility.blockReasons.length > 0 ||
                  (eligibility.requiresOverrideConfirmation && !routeOverrideReason.trim()) ||
                  (eligibility.requiresManualDistanceEvidence && !manualDistanceEvidence.trim())
                }
                onClick={handleAssignTrip}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#087A58] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#066247] disabled:opacity-50"
              >
                <Truck className="h-4 w-4" />
                Confirm &amp; Assign Trip to {state.staff.find((s) => s.id === selectedStaffId)?.name}
              </button>
            </div>
          )}
        </div>

        {/* 3. Schematic Corridor Map (Network-Independent Fixture) */}
        <div className="xl:col-span-3 rounded-xl border border-[#DBE5E0] bg-white p-4 space-y-3">
          <div className="border-b border-[#DBE5E0] pb-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#172C28]">
              <Route className="h-4 w-4 text-[#087A58]" /> Corridor Schematic
            </h3>
            <p className="text-[11px] text-[#60716D]">
              Internal zone distance fixture (no live GPS or map tile dependency)
            </p>
          </div>

          <svg viewBox="0 0 260 220" className="w-full rounded-lg border border-[#DBE5E0] bg-[#F7F9F8]">
            {/* Edges */}
            <line x1="80" y1="110" x2="155" y2="110" stroke="#087A58" strokeWidth="2.5" />
            <line x1="155" y1="110" x2="215" y2="155" stroke="#087A58" strokeWidth="2.5" />
            <line x1="80" y1="110" x2="215" y2="155" stroke="#087A58" strokeWidth="1.8" strokeDasharray="4 3" />
            <line x1="80" y1="110" x2="65" y2="38" stroke="#D97706" strokeWidth="2.5" />
            <line x1="80" y1="110" x2="45" y2="180" stroke="#B91C1C" strokeWidth="2" strokeDasharray="3 3" />

            {/* Edge labels */}
            <text x="115" y="103" fontSize="9" fill="#15352D" textAnchor="middle">1.8 km</text>
            <text x="192" y="128" fontSize="9" fill="#15352D" textAnchor="middle">2.2 km</text>
            <text x="148" y="150" fontSize="9" fill="#60716D" textAnchor="middle">2.6 km</text>
            <text x="95" y="72" fontSize="9" fill="#B45309" textAnchor="middle">4.0 km (same)</text>
            <text x="42" y="152" fontSize="9" fill="#B91C1C" textAnchor="middle">4.2 km</text>

            {/* Zone Nodes */}
            {[
              { id: 'A', x: 80, y: 110, fill: '#087A58' },
              { id: 'B', x: 155, y: 110, fill: '#087A58' },
              { id: 'C', x: 215, y: 155, fill: '#087A58' },
              { id: 'E', x: 65, y: 38, fill: '#D97706' },
              { id: 'D', x: 45, y: 180, fill: '#B91C1C' },
            ].map((n) => (
              <g key={n.id}>
                <circle cx={n.x} cy={n.y} r="15" fill={n.fill} />
                <text x={n.x} y={n.y + 4} fontSize="11" fontWeight="bold" fill="#FFFFFF" textAnchor="middle">
                  {n.id}
                </text>
              </g>
            ))}
          </svg>

          <div className="space-y-1 text-[11px] text-[#60716D]">
            {ROUTE_FIXTURES.slice(0, 5).map((r, i) => (
              <div key={i} className="flex justify-between border-b border-[#DBE5E0]/50 pb-1">
                <span>
                  {r.from} ↔ {r.to}
                </span>
                <span className="font-medium text-[#172C28]">
                  {r.distanceKm} km ({r.samePracticalRoute ? 'Same route' : 'Blocked'})
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Active Trips & Stop Sequence Board */}
      <div className="rounded-xl border border-[#DBE5E0] bg-white p-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#172C28]">
          Active Trips &amp; Stop Execution Board ({activeTrips.length})
        </h3>

        {activeTrips.length === 0 ? (
          <p className="text-xs text-[#60716D]">No active trips currently in progress.</p>
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {activeTrips.map((trip) => {
              const staff = state.staff.find((s) => s.id === trip.staffId);
              return (
                <div key={trip.id} className="rounded-xl border border-[#DBE5E0] bg-[#F7F9F8]/60 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-[#172C28]">{trip.tripRef}</span>
                      <TripStatusChip status={trip.status} />
                      <span className="text-xs text-[#60716D]">• {staff?.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setReassignModal({
                          open: true,
                          tripId: trip.id,
                          newStaffId:
                            state.staff.find((s) => s.available && s.id !== trip.staffId)?.id ??
                            trip.staffId,
                          reason: '',
                        })
                      }
                      className="inline-flex items-center gap-1 rounded border border-[#DBE5E0] bg-white px-2.5 py-1 text-[11px] font-medium hover:bg-[#F7F9F8]"
                    >
                      <RefreshCw className="h-3 w-3" /> Reassign
                    </button>
                  </div>

                  {trip.routeOverrideDocumented && (
                    <div className="rounded border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] text-amber-900">
                      Same-route override: {trip.routeOverrideReason}
                    </div>
                  )}

                  {/* Orders in Trip */}
                  <div className="flex flex-wrap gap-2">
                    {trip.orderIds.map((oid) => {
                      const ord = state.orders.find((o) => o.id === oid);
                      if (!ord) return null;
                      const p = computePunctuality(ord, state.virtualNowISO);
                      return (
                        <div
                          key={oid}
                          className="flex items-center gap-1.5 rounded-lg border border-[#DBE5E0] bg-white px-2.5 py-1 text-xs"
                        >
                          <Link
                            to={`/admin/orders/${ord.id}`}
                            className="font-semibold text-[#087A58] hover:underline"
                          >
                            {ord.orderRef}
                          </Link>
                          <OrderStatusChip status={ord.status} />
                          <PunctualityChip status={p} />
                          <button
                            type="button"
                            onClick={() =>
                              setEtaModal({ open: true, orderId: ord.id, shiftMinutes: 20, reason: '' })
                            }
                            className="ml-1 text-[11px] text-[#60716D] underline hover:text-[#172C28]"
                          >
                            Revise ETA
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Stops with Reordering */}
                  <div className="space-y-1.5">
                    {trip.stops.map((stp, idx) => (
                      <div
                        key={stp.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-[#DBE5E0] bg-white px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-medium text-[#172C28]">
                            {stp.sequence}. {stp.label}
                          </span>
                          <span className="ml-2 text-[11px] text-[#60716D]">
                            {stp.completedAt
                              ? `Done ${formatISTTime(stp.completedAt)}`
                              : `Planned ${formatISTTime(stp.plannedArrivalISO)}`}
                          </span>
                        </div>
                        {!stp.completedAt && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => moveStop(trip.id, idx, -1)}
                              disabled={idx === 0}
                              className="rounded border border-[#DBE5E0] p-1 disabled:opacity-40"
                              title="Move up"
                            >
                              <ArrowUp className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => moveStop(trip.id, idx, 1)}
                              disabled={idx === trip.stops.length - 1}
                              className="rounded border border-[#DBE5E0] p-1 disabled:opacity-40"
                              title="Move down"
                            >
                              <ArrowDown className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Reassign Staff Modal */}
      <Modal
        open={reassignModal.open}
        onClose={() => setReassignModal((m) => ({ ...m, open: false }))}
        title="Reassign Trip Staff"
        subtitle="Explicit confirmation and reason required"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div>
            <label className="mb-1 block text-xs font-medium">New Delivery Staff</label>
            <select
              value={reassignModal.newStaffId}
              onChange={(e) => setReassignModal((m) => ({ ...m, newStaffId: e.target.value }))}
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            >
              {state.staff
                .filter((s) => s.available)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Zone {s.zone})
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Reassignment Reason *</label>
            <input
              type="text"
              value={reassignModal.reason}
              onChange={(e) => setReassignModal((m) => ({ ...m, reason: e.target.value }))}
              placeholder="e.g., Original staff delayed at previous stop"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReassignModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!reassignModal.reason.trim()}
              onClick={() => {
                reassignTripStaffAction(
                  reassignModal.tripId,
                  reassignModal.newStaffId,
                  reassignModal.reason
                );
                setReassignModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Confirm Reassignment
            </button>
          </div>
        </div>
      </Modal>

      {/* Revise ETA Modal */}
      <Modal
        open={etaModal.open}
        onClose={() => setEtaModal((m) => ({ ...m, open: false }))}
        title="Revise Order ETA"
        subtitle="Original promised window is always preserved for punctuality tracking"
        maxWidthClass="max-w-md"
      >
        <div className="space-y-3 text-sm">
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-900">
            <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>Revising ETA logs an ETARevision event and updates the public tracking window.</span>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Shift ETA Forward (minutes)</label>
            <input
              type="number"
              value={etaModal.shiftMinutes}
              onChange={(e) =>
                setEtaModal((m) => ({ ...m, shiftMinutes: Number(e.target.value) || 0 }))
              }
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Reason for Delay / ETA Change *</label>
            <input
              type="text"
              value={etaModal.reason}
              onChange={(e) => setEtaModal((m) => ({ ...m, reason: e.target.value }))}
              placeholder="e.g., Heavy rain near Edappally junction"
              className="w-full rounded-lg border border-[#DBE5E0] px-3 py-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEtaModal((m) => ({ ...m, open: false }))}
              className="rounded-lg border border-[#DBE5E0] px-3 py-2 text-xs"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!etaModal.reason.trim()}
              onClick={() => {
                const ord = state.orders.find((o) => o.id === etaModal.orderId);
                if (ord) {
                  reviseOrderEtaAction(
                    ord.id,
                    addMinutesISO(ord.currentEtaStartISO, etaModal.shiftMinutes),
                    addMinutesISO(ord.currentEtaEndISO, etaModal.shiftMinutes),
                    etaModal.reason
                  );
                }
                setEtaModal((m) => ({ ...m, open: false }));
              }}
              className="rounded-lg bg-[#087A58] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Save ETA Update
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
