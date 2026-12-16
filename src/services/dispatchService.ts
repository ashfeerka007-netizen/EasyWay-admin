import type {
  Assignment,
  DemoState,
  ETARevision,
  Order,
  PunctualityStatus,
  RouteFixtureEntry,
  Trip,
  TripStop,
  ZoneId,
} from '../types/domain';
import { addMinutesISO, diffMinutes, formatDocRef, makeId } from '../utils/format';
import { createAuditEvent, getActiveActorName } from './auditService';
import { canTransitionOrder } from './orderService';

export const ROUTE_FIXTURES: RouteFixtureEntry[] = [
  {
    from: 'A',
    to: 'B',
    distanceKm: 1.8,
    travelMinutes: 8,
    samePracticalRoute: true,
    note: 'Direct NH-66 corridor via Edappally North',
  },
  {
    from: 'A',
    to: 'C',
    distanceKm: 2.6,
    travelMinutes: 12,
    samePracticalRoute: true,
    note: 'Kakkanad link road via Seaport-Airport stretch',
  },
  {
    from: 'B',
    to: 'C',
    distanceKm: 2.2,
    travelMinutes: 10,
    samePracticalRoute: true,
    note: 'Palarivattom bypass link',
  },
  {
    from: 'A',
    to: 'D',
    distanceKm: 4.2,
    travelMinutes: 20,
    samePracticalRoute: false,
    note: 'Opposite direction across railway gate — separate route',
  },
  {
    from: 'A',
    to: 'E',
    distanceKm: 4.0,
    travelMinutes: 16,
    samePracticalRoute: true,
    note: 'Straight arterial road along Metro corridor (same practical route)',
  },
  {
    from: 'B',
    to: 'D',
    distanceKm: 4.9,
    travelMinutes: 23,
    samePracticalRoute: false,
    note: 'Cross-town detour required',
  },
  {
    from: 'C',
    to: 'D',
    distanceKm: 3.9,
    travelMinutes: 19,
    samePracticalRoute: false,
    note: 'Separate feeder branch',
  },
  {
    from: 'B',
    to: 'E',
    distanceKm: 3.6,
    travelMinutes: 15,
    samePracticalRoute: true,
    note: 'Continues along Metro corridor',
  },
  {
    from: 'C',
    to: 'E',
    distanceKm: 4.4,
    travelMinutes: 21,
    samePracticalRoute: false,
    note: 'Requires back-tracking to highway junction',
  },
  // Note: D <-> E intentionally omitted to demonstrate unknown-distance blocking unless verified evidence is entered.
];

export function lookupRoutePair(
  from: ZoneId,
  to: ZoneId
): { distanceKm: number; travelMinutes: number; samePracticalRoute: boolean; note: string } | null {
  if (from === to) {
    return {
      distanceKm: 0.7,
      travelMinutes: 4,
      samePracticalRoute: true,
      note: 'Within same local zone',
    };
  }
  const hit = ROUTE_FIXTURES.find(
    (r) => (r.from === from && r.to === to) || (r.from === to && r.to === from)
  );
  if (!hit) return null;
  return {
    distanceKm: hit.distanceKm,
    travelMinutes: hit.travelMinutes,
    samePracticalRoute: hit.samePracticalRoute,
    note: hit.note,
  };
}

export function computePunctuality(order: Order, virtualNowISO: string): PunctualityStatus {
  if (order.status === 'Closed' || order.status === 'Delivered') {
    const doneAt = order.completedAt ?? order.updatedAt;
    return new Date(doneAt).getTime() > new Date(order.promisedDeadlineISO).getTime()
      ? 'Completed late'
      : 'On track';
  }
  if (order.status === 'Cancelled') return 'On track';
  const nowMs = new Date(virtualNowISO).getTime();
  const deadlineMs = new Date(order.promisedDeadlineISO).getTime();
  const etaEndMs = new Date(order.currentEtaEndISO).getTime();

  if (nowMs > deadlineMs) return 'Delayed';
  if (etaEndMs > deadlineMs) return 'At risk';
  return 'On track';
}

export function getEtaRemainingMinutes(order: Order, virtualNowISO: string): number {
  const diff = diffMinutes(virtualNowISO, order.currentEtaEndISO);
  return Math.max(0, diff); // Never show negative ETA
}

export interface PairwiseMatrixCell {
  orderAId: string;
  orderARef: string;
  zoneA: ZoneId;
  orderBId: string;
  orderBRef: string;
  zoneB: ZoneId;
  distanceKm: number | null;
  travelMinutes: number | null;
  samePracticalRoute: boolean;
  status: 'within_threshold' | 'conditional_same_route' | 'blocked_distance' | 'blocked_unknown';
  note: string;
}

export interface BatchEligibilityResult {
  eligible: boolean;
  requiresOverrideConfirmation: boolean;
  requiresManualDistanceEvidence: boolean;
  blockReasons: string[];
  warnings: string[];
  matrix: PairwiseMatrixCell[];
  plannedStops: Array<{
    orderId: string;
    orderRef: string;
    type: 'pickup' | 'drop';
    merchantId?: string;
    zone: ZoneId;
    label: string;
    plannedArrivalISO: string;
    deadlineISO: string;
    feasible: boolean;
  }>;
  estimatedTotalTravelMinutes: number;
}

export function evaluateBatchEligibility(
  state: DemoState,
  staffId: string,
  candidateOrderIds: string[],
  options?: {
    routeOverrideReason?: string;
    manualDistanceEvidence?: string;
    allowOverridePrompt?: boolean;
  }
): BatchEligibilityResult {
  const blockReasons: string[] = [];
  const warnings: string[] = [];
  const matrix: PairwiseMatrixCell[] = [];

  const staff = state.staff.find((s) => s.id === staffId);
  if (!staff) {
    return {
      eligible: false,
      requiresOverrideConfirmation: false,
      requiresManualDistanceEvidence: false,
      blockReasons: ['Selected delivery staff not found.'],
      warnings: [],
      matrix: [],
      plannedStops: [],
      estimatedTotalTravelMinutes: 0,
    };
  }

  if (!staff.available) {
    blockReasons.push(`${staff.name} is currently marked unavailable.`);
  }

  const uniqueCandidateIds = Array.from(new Set(candidateOrderIds));
  if (uniqueCandidateIds.length === 0) {
    blockReasons.push('Select at least one order to assign.');
  }

  // Find active trips/orders already held by this staff
  const activeStaffTrips = state.trips.filter(
    (t) => t.staffId === staffId && t.status !== 'Completed'
  );
  const existingStaffOrderIds = activeStaffTrips.flatMap((t) => t.orderIds);

  // Check duplicate active assignment in OTHER staff's trips
  for (const oid of uniqueCandidateIds) {
    const existingTrip = state.trips.find(
      (t) => t.status !== 'Completed' && t.orderIds.includes(oid)
    );
    if (existingTrip) {
      blockReasons.push(
        `Order ${state.orders.find((o) => o.id === oid)?.orderRef ?? oid} is already in active trip ${existingTrip.tripRef}.`
      );
    }
  }

  const combinedOrderIds = Array.from(new Set([...existingStaffOrderIds, ...uniqueCandidateIds]));
  const combinedOrders = combinedOrderIds
    .map((id) => state.orders.find((o) => o.id === id))
    .filter((o): o is Order => Boolean(o));

  const maxCap = Math.min(staff.maxActiveOrders, state.settings.defaultMaxCapacityPerStaff);
  if (combinedOrders.length > maxCap) {
    blockReasons.push(
      `Staff capacity exceeded (${combinedOrders.length} active orders > max ${maxCap} for ${staff.name}).`
    );
  }

  // Validate order states & merchant readiness
  for (const ord of combinedOrders) {
    if (uniqueCandidateIds.includes(ord.id) && ord.status !== 'Confirmed') {
      blockReasons.push(`Order ${ord.orderRef} is "${ord.status}" — only Confirmed orders can be dispatched.`);
    }
    const unavailableReq = ord.merchantRequests.find(
      (mr) => mr.status === 'Unavailable' || mr.status === 'Cancelled'
    );
    if (unavailableReq) {
      blockReasons.push(`Order ${ord.orderRef} has an unavailable/cancelled merchant request.`);
    }
    const pendingReq = ord.merchantRequests.filter((mr) => mr.status === 'Pending confirmation');
    if (pendingReq.length > 0) {
      warnings.push(
        `${ord.orderRef}: ${pendingReq.length} merchant request(s) still pending shop confirmation.`
      );
    }
  }

  let requiresOverrideConfirmation = false;
  let requiresManualDistanceEvidence = false;
  const maxKm = state.settings.batchMaxDistanceKm;

  // Pairwise zone matrix (destinations + merchant pickup zones)
  for (let i = 0; i < combinedOrders.length; i++) {
    for (let j = i + 1; j < combinedOrders.length; j++) {
      const a = combinedOrders[i];
      const b = combinedOrders[j];
      const pair = lookupRoutePair(a.zone, b.zone);

      if (!pair) {
        requiresManualDistanceEvidence = true;
        const hasEvidence = Boolean(options?.manualDistanceEvidence?.trim());
        matrix.push({
          orderAId: a.id,
          orderARef: a.orderRef,
          zoneA: a.zone,
          orderBId: b.id,
          orderBRef: b.orderRef,
          zoneB: b.zone,
          distanceKm: null,
          travelMinutes: null,
          samePracticalRoute: false,
          status: 'blocked_unknown',
          note: 'Unknown route pair distance — requires verified manual evidence.',
        });
        if (!hasEvidence) {
          blockReasons.push(
            `Unknown distance between ${a.orderRef} (Zone ${a.zone}) and ${b.orderRef} (Zone ${b.zone}). Enter verified manual evidence to proceed.`
          );
        }
        continue;
      }

      if (pair.distanceKm <= maxKm) {
        matrix.push({
          orderAId: a.id,
          orderARef: a.orderRef,
          zoneA: a.zone,
          orderBId: b.id,
          orderBRef: b.orderRef,
          zoneB: b.zone,
          distanceKm: pair.distanceKm,
          travelMinutes: pair.travelMinutes,
          samePracticalRoute: pair.samePracticalRoute,
          status: 'within_threshold',
          note: pair.note,
        });
      } else if (pair.samePracticalRoute) {
        requiresOverrideConfirmation = true;
        const hasReason = Boolean(options?.routeOverrideReason?.trim());
        matrix.push({
          orderAId: a.id,
          orderARef: a.orderRef,
          zoneA: a.zone,
          orderBId: b.id,
          orderBRef: b.orderRef,
          zoneB: b.zone,
          distanceKm: pair.distanceKm,
          travelMinutes: pair.travelMinutes,
          samePracticalRoute: true,
          status: 'conditional_same_route',
          note: `${pair.note} (${pair.distanceKm} km > ${maxKm} km threshold; conditional same-route approval).`,
        });
        if (!hasReason && !options?.allowOverridePrompt) {
          blockReasons.push(
            `${a.orderRef} (Zone ${a.zone}) to ${b.orderRef} (Zone ${b.zone}) is ${pair.distanceKm} km (> ${maxKm} km) on same practical route — documented dispatcher confirmation required.`
          );
        }
      } else {
        matrix.push({
          orderAId: a.id,
          orderARef: a.orderRef,
          zoneA: a.zone,
          orderBId: b.id,
          orderBRef: b.orderRef,
          zoneB: b.zone,
          distanceKm: pair.distanceKm,
          travelMinutes: pair.travelMinutes,
          samePracticalRoute: false,
          status: 'blocked_distance',
          note: `${pair.distanceKm} km > ${maxKm} km and NOT on same practical route (${pair.note}).`,
        });
        blockReasons.push(
          `Blocked: ${a.orderRef} (Zone ${a.zone}) & ${b.orderRef} (Zone ${b.zone}) are ${pair.distanceKm} km apart and not on the same practical route.`
        );
      }
    }
  }

  // Build ordered pickup -> drop stop sequence and compute travel/deadline feasibility
  const plannedStops: BatchEligibilityResult['plannedStops'] = [];
  let cursorTimeISO = addMinutesISO(state.virtualNowISO, 5); // dispatch handoff/accept wait
  let currentZone: ZoneId = staff.zone;
  let totalTravelMin = 0;

  // All pickups first (grouped cleanly by order/zone), then drops sorted by earliest deadline
  const pickupStops: Array<{
    order: Order;
    merchantId: string;
    zone: ZoneId;
    label: string;
  }> = [];

  for (const ord of combinedOrders) {
    for (const mr of ord.merchantRequests) {
      const m = state.merchants.find((x) => x.id === mr.merchantId);
      pickupStops.push({
        order: ord,
        merchantId: mr.merchantId,
        zone: m?.zone ?? ord.zone,
        label: `Pickup: ${m?.name ?? 'Merchant'} (${ord.orderRef})`,
      });
    }
  }

  for (const p of pickupStops) {
    const leg = lookupRoutePair(currentZone, p.zone);
    const travel = leg ? leg.travelMinutes : 15;
    totalTravelMin += travel;
    cursorTimeISO = addMinutesISO(cursorTimeISO, travel + 6); // travel + 6 min shop collection
    currentZone = p.zone;
    plannedStops.push({
      orderId: p.order.id,
      orderRef: p.order.orderRef,
      type: 'pickup',
      merchantId: p.merchantId,
      zone: p.zone,
      label: p.label,
      plannedArrivalISO: cursorTimeISO,
      deadlineISO: p.order.promisedDeadlineISO,
      feasible: new Date(cursorTimeISO).getTime() <= new Date(p.order.promisedDeadlineISO).getTime(),
    });
  }

  const dropOrders = [...combinedOrders].sort(
    (a, b) => new Date(a.promisedDeadlineISO).getTime() - new Date(b.promisedDeadlineISO).getTime()
  );

  for (const ord of dropOrders) {
    const customer = state.customers.find((c) => c.id === ord.customerId);
    const leg = lookupRoutePair(currentZone, ord.zone);
    const travel = leg ? leg.travelMinutes : 15;
    totalTravelMin += travel;
    cursorTimeISO = addMinutesISO(
      cursorTimeISO,
      travel + state.settings.defaultEtaBufferMinutes
    );
    currentZone = ord.zone;

    const feasible =
      new Date(cursorTimeISO).getTime() <= new Date(ord.promisedDeadlineISO).getTime();
    if (!feasible) {
      blockReasons.push(
        `Deadline infeasible for ${ord.orderRef}: predicted arrival ${new Date(cursorTimeISO).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} exceeds promised deadline.`
      );
    }

    plannedStops.push({
      orderId: ord.id,
      orderRef: ord.orderRef,
      type: 'drop',
      zone: ord.zone,
      label: `Drop: ${customer?.name ?? 'Customer'} — Zone ${ord.zone} (${ord.orderRef})`,
      plannedArrivalISO: cursorTimeISO,
      deadlineISO: ord.promisedDeadlineISO,
      feasible,
    });
  }

  return {
    eligible: blockReasons.length === 0,
    requiresOverrideConfirmation,
    requiresManualDistanceEvidence,
    blockReasons,
    warnings,
    matrix,
    plannedStops,
    estimatedTotalTravelMinutes: totalTravelMin,
  };
}

export function assignOrdersToStaff(
  state: DemoState,
  staffId: string,
  orderIds: string[],
  options?: {
    routeOverrideReason?: string;
    manualDistanceEvidence?: string;
  }
): { state: DemoState; trip: Trip } {
  const evalResult = evaluateBatchEligibility(state, staffId, orderIds, options);
  if (!evalResult.eligible) {
    throw new Error(evalResult.blockReasons[0] ?? 'Batch assignment blocked.');
  }

  const staff = state.staff.find((s) => s.id === staffId)!;
  const now = state.virtualNowISO;
  const tripId = makeId('trp');
  const seq = state.nextTripSeq;
  const tripRef = formatDocRef('TRP', seq, 4);

  const stops: TripStop[] = evalResult.plannedStops.map((ps, index) => ({
    id: makeId('stp'),
    tripId,
    orderId: ps.orderId,
    type: ps.type,
    merchantId: ps.merchantId,
    zone: ps.zone,
    label: ps.label,
    sequence: index + 1,
    plannedArrivalISO: ps.plannedArrivalISO,
  }));

  const assignment: Assignment = {
    id: makeId('asgn'),
    tripId,
    staffId,
    assignedBy: getActiveActorName(state),
    assignedAt: now,
    routeOverrideReason: options?.routeOverrideReason,
  };

  const trip: Trip = {
    id: tripId,
    tripRef,
    staffId,
    status: 'Assigned',
    orderIds: [...orderIds],
    stops,
    assignments: [assignment],
    routeOverrideDocumented: Boolean(options?.routeOverrideReason?.trim()),
    routeOverrideReason: options?.routeOverrideReason,
    createdAt: now,
  };

  const etaRevisions: ETARevision[] = [];
  const statusEvents = [...state.statusEvents];
  const auditEvents = [...state.auditEvents];

  const updatedOrders = state.orders.map((ord) => {
    if (!orderIds.includes(ord.id)) return ord;
    const dropStop = stops.find((s) => s.orderId === ord.id && s.type === 'drop');
    const predictedEndISO = dropStop
      ? addMinutesISO(dropStop.plannedArrivalISO, 5)
      : ord.currentEtaEndISO;
    const predictedStartISO = dropStop
      ? addMinutesISO(dropStop.plannedArrivalISO, -10)
      : ord.currentEtaStartISO;

    if (predictedEndISO !== ord.currentEtaEndISO) {
      etaRevisions.push({
        id: makeId('eta'),
        orderId: ord.id,
        previousStartISO: ord.currentEtaStartISO,
        previousEndISO: ord.currentEtaEndISO,
        newStartISO: predictedStartISO,
        newEndISO: predictedEndISO,
        reason: `Dispatched on ${tripRef} to ${staff.name}`,
        revisedBy: getActiveActorName(state),
        revisedAt: now,
      });
    }

    statusEvents.unshift({
      id: makeId('stev'),
      entityType: 'order',
      entityId: ord.id,
      fromStatus: ord.status,
      toStatus: 'Assigned',
      changedBy: getActiveActorName(state),
      changedAt: now,
      reason: `Assigned to ${staff.name} (${tripRef})`,
    });

    auditEvents.unshift(
      createAuditEvent(state, {
        entityType: 'order',
        entityId: ord.id,
        entityRef: ord.orderRef,
        eventType: 'order_assigned',
        previousValue: ord.status,
        newValue: `Assigned -> ${staff.name} (${tripRef})`,
        reason: options?.routeOverrideReason,
      })
    );

    return {
      ...ord,
      status: 'Assigned' as const,
      assignedTripId: tripId,
      assignedStaffId: staffId,
      currentEtaStartISO: predictedStartISO,
      currentEtaEndISO: predictedEndISO,
      updatedAt: now,
    };
  });

  auditEvents.unshift(
    createAuditEvent(state, {
      entityType: 'trip',
      entityId: tripId,
      entityRef: tripRef,
      eventType: 'trip_assigned',
      newValue: `${staff.name} (${orderIds.length} order${orderIds.length > 1 ? 's' : ''})`,
      reason: options?.routeOverrideReason ?? options?.manualDistanceEvidence,
    })
  );

  return {
    state: {
      ...state,
      nextTripSeq: seq + 1,
      trips: [trip, ...state.trips],
      orders: updatedOrders,
      etaRevisions: [...etaRevisions, ...state.etaRevisions],
      statusEvents,
      auditEvents,
    },
    trip,
  };
}

export function reassignTripStaff(
  state: DemoState,
  tripId: string,
  newStaffId: string,
  reason: string
): DemoState {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found.');
  if (trip.status === 'Completed') throw new Error('Cannot reassign a completed trip.');
  if (!reason.trim()) throw new Error('Reassignment reason is required.');
  const newStaff = state.staff.find((s) => s.id === newStaffId);
  if (!newStaff || !newStaff.available) throw new Error('Target staff is unavailable.');

  const prevStaff = state.staff.find((s) => s.id === trip.staffId);
  const now = state.virtualNowISO;

  const updatedTrip: Trip = {
    ...trip,
    staffId: newStaffId,
    status: 'Assigned',
    assignments: [
      ...trip.assignments,
      {
        id: makeId('asgn'),
        tripId,
        staffId: newStaffId,
        assignedBy: getActiveActorName(state),
        assignedAt: now,
        reassignedFromStaffId: trip.staffId,
        reason,
      },
    ],
  };

  const updatedOrders = state.orders.map((o) =>
    trip.orderIds.includes(o.id)
      ? { ...o, assignedStaffId: newStaffId, updatedAt: now }
      : o
  );

  const audit = createAuditEvent(state, {
    entityType: 'trip',
    entityId: trip.id,
    entityRef: trip.tripRef,
    eventType: 'trip_reassigned',
    previousValue: prevStaff?.name ?? trip.staffId,
    newValue: newStaff.name,
    reason,
  });

  return {
    ...state,
    trips: state.trips.map((t) => (t.id === tripId ? updatedTrip : t)),
    orders: updatedOrders,
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function reorderTripStops(
  state: DemoState,
  tripId: string,
  orderedStopIds: string[]
): DemoState {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found.');
  if (orderedStopIds.length !== trip.stops.length) {
    throw new Error('Stop list mismatch.');
  }

  const reordered = orderedStopIds.map((id, idx) => {
    const s = trip.stops.find((st) => st.id === id);
    if (!s) throw new Error('Stop not found.');
    return { ...s, sequence: idx + 1 };
  });

  // Validate every order's pickups precede its drop
  for (const oid of trip.orderIds) {
    const pickups = reordered.filter((s) => s.orderId === oid && s.type === 'pickup');
    const drop = reordered.find((s) => s.orderId === oid && s.type === 'drop');
    if (drop && pickups.some((p) => p.sequence > drop.sequence)) {
      throw new Error('Invalid sequence: an order pickup cannot occur after its drop.');
    }
  }

  // Recompute planned arrival times
  const staff = state.staff.find((s) => s.id === trip.staffId);
  let cursor = state.virtualNowISO;
  let prevZone: ZoneId = staff?.zone ?? 'A';
  const stopsWithTimes = reordered.map((s) => {
    const leg = lookupRoutePair(prevZone, s.zone);
    const travel = leg ? leg.travelMinutes : 12;
    cursor = addMinutesISO(cursor, travel + (s.type === 'pickup' ? 6 : 4));
    prevZone = s.zone;
    return { ...s, plannedArrivalISO: cursor };
  });

  const now = state.virtualNowISO;
  const updatedOrders = state.orders.map((ord) => {
    if (!trip.orderIds.includes(ord.id)) return ord;
    const dropStop = stopsWithTimes.find((s) => s.orderId === ord.id && s.type === 'drop');
    if (!dropStop) return ord;
    return {
      ...ord,
      currentEtaStartISO: addMinutesISO(dropStop.plannedArrivalISO, -8),
      currentEtaEndISO: addMinutesISO(dropStop.plannedArrivalISO, 6),
      updatedAt: now,
    };
  });

  const audit = createAuditEvent(state, {
    entityType: 'trip',
    entityId: trip.id,
    entityRef: trip.tripRef,
    eventType: 'trip_stops_reordered',
    newValue: stopsWithTimes.map((s) => s.label).join(' -> '),
  });

  return {
    ...state,
    trips: state.trips.map((t) => (t.id === tripId ? { ...t, stops: stopsWithTimes } : t)),
    orders: updatedOrders,
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function reviseOrderEta(
  state: DemoState,
  orderId: string,
  newStartISO: string,
  newEndISO: string,
  reason: string
): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!reason.trim()) throw new Error('ETA revision reason is required.');
  if (new Date(newEndISO).getTime() <= new Date(newStartISO).getTime()) {
    throw new Error('ETA window end must be after start.');
  }

  const now = state.virtualNowISO;
  const rev: ETARevision = {
    id: makeId('eta'),
    orderId: order.id,
    previousStartISO: order.currentEtaStartISO,
    previousEndISO: order.currentEtaEndISO,
    newStartISO,
    newEndISO,
    reason,
    revisedBy: getActiveActorName(state),
    revisedAt: now,
  };

  const updatedOrder: Order = {
    ...order,
    currentEtaStartISO: newStartISO,
    currentEtaEndISO: newEndISO,
    updatedAt: now,
  };

  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'eta_revised',
    previousValue: `${order.currentEtaStartISO}..${order.currentEtaEndISO}`,
    newValue: `${newStartISO}..${newEndISO}`,
    reason,
  });

  return {
    ...state,
    orders: state.orders.map((o) => (o.id === orderId ? updatedOrder : o)),
    etaRevisions: [rev, ...state.etaRevisions],
    auditEvents: [audit, ...state.auditEvents],
  };
}

// Delivery staff trip lifecycle actions
export function staffAcceptTrip(state: DemoState, tripId: string): DemoState {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found.');
  if (trip.status !== 'Assigned') {
    throw new Error(`Trip cannot be accepted from status "${trip.status}".`);
  }
  const now = state.virtualNowISO;
  const audit = createAuditEvent(state, {
    entityType: 'trip',
    entityId: trip.id,
    entityRef: trip.tripRef,
    eventType: 'trip_accepted',
    previousValue: 'Assigned',
    newValue: 'Accepted',
  });
  return {
    ...state,
    trips: state.trips.map((t) =>
      t.id === tripId ? { ...t, status: 'Accepted', acceptedAt: now } : t
    ),
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function staffStartTrip(state: DemoState, tripId: string): DemoState {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found.');
  if (trip.status !== 'Accepted' && trip.status !== 'Assigned') {
    throw new Error(`Trip cannot start from status "${trip.status}".`);
  }

  const now = state.virtualNowISO;
  const statusEvents = [...state.statusEvents];
  const updatedOrders = state.orders.map((ord) => {
    if (!trip.orderIds.includes(ord.id)) return ord;
    if (!canTransitionOrder(ord.status, 'Pickup in progress')) return ord;
    statusEvents.unshift({
      id: makeId('stev'),
      entityType: 'order',
      entityId: ord.id,
      fromStatus: ord.status,
      toStatus: 'Pickup in progress',
      changedBy: getActiveActorName(state),
      changedAt: now,
      reason: `Trip ${trip.tripRef} started`,
    });
    return {
      ...ord,
      status: 'Pickup in progress' as const,
      updatedAt: now,
    };
  });

  const audit = createAuditEvent(state, {
    entityType: 'trip',
    entityId: trip.id,
    entityRef: trip.tripRef,
    eventType: 'trip_started',
    previousValue: trip.status,
    newValue: 'In progress',
  });

  return {
    ...state,
    trips: state.trips.map((t) =>
      t.id === tripId
        ? { ...t, status: 'In progress', acceptedAt: t.acceptedAt ?? now, startedAt: now }
        : t
    ),
    orders: updatedOrders,
    statusEvents,
    auditEvents: [audit, ...state.auditEvents],
  };
}

export function staffCompleteStopAndAdvanceOrder(
  state: DemoState,
  tripId: string,
  stopId: string,
  deliveryAck?: {
    method: 'remarks' | 'demo_otp';
    remarks: string;
    demoOtp?: string;
  }
): DemoState {
  const trip = state.trips.find((t) => t.id === tripId);
  if (!trip) throw new Error('Trip not found.');
  const stop = trip.stops.find((s) => s.id === stopId);
  if (!stop) throw new Error('Stop not found.');

  const now = state.virtualNowISO;
  const order = state.orders.find((o) => o.id === stop.orderId);
  if (!order) throw new Error('Order for stop not found.');

  if (stop.type === 'drop') {
    // Ensure all pickup stops for this order are completed first
    const incompletePickups = trip.stops.filter(
      (s) => s.orderId === order.id && s.type === 'pickup' && !s.completedAt
    );
    if (incompletePickups.length > 0) {
      throw new Error('Cannot complete drop before all merchant pickups for this order are collected.');
    }
    if (!deliveryAck?.remarks.trim()) {
      throw new Error('Delivery acknowledgement remarks are required.');
    }
  }

  const updatedStops = trip.stops.map((s) =>
    s.id === stopId ? { ...s, actualArrivalISO: s.actualArrivalISO ?? now, completedAt: now } : s
  );

  let updatedOrder = { ...order, updatedAt: now };
  const statusEvents = [...state.statusEvents];
  const auditEvents = [...state.auditEvents];

  if (stop.type === 'pickup' && stop.merchantId) {
    updatedOrder.merchantRequests = updatedOrder.merchantRequests.map((mr) =>
      mr.merchantId === stop.merchantId
        ? { ...mr, status: 'Collected' as const, collectedAt: now }
        : mr
    );
    const allCollected = updatedOrder.merchantRequests.every(
      (mr) => mr.status === 'Collected' || mr.status === 'Partial' || mr.status === 'Cancelled'
    );
    if (allCollected && canTransitionOrder(updatedOrder.status, 'Items collected')) {
      statusEvents.unshift({
        id: makeId('stev'),
        entityType: 'order',
        entityId: updatedOrder.id,
        fromStatus: updatedOrder.status,
        toStatus: 'Items collected',
        changedBy: getActiveActorName(state),
        changedAt: now,
        reason: 'All shop pickups completed',
      });
      updatedOrder.status = 'Items collected';
    }
    auditEvents.unshift(
      createAuditEvent(state, {
        entityType: 'stop',
        entityId: stop.id,
        entityRef: updatedOrder.orderRef,
        eventType: 'pickup_stop_completed',
        newValue: stop.label,
      })
    );
  }

  if (stop.type === 'drop' && deliveryAck) {
    if (
      updatedOrder.status !== 'Out for delivery' &&
      updatedOrder.status !== 'Items collected'
    ) {
      throw new Error(`Cannot mark delivered from status "${updatedOrder.status}".`);
    }
    statusEvents.unshift({
      id: makeId('stev'),
      entityType: 'order',
      entityId: updatedOrder.id,
      fromStatus: updatedOrder.status,
      toStatus: 'Delivered',
      changedBy: getActiveActorName(state),
      changedAt: now,
      reason: `Delivered (${deliveryAck.method}): ${deliveryAck.remarks}`,
    });
    updatedOrder = {
      ...updatedOrder,
      status: 'Delivered',
      paymentStatus:
        updatedOrder.paymentStatus === 'Estimated/Not due' ? 'Due' : updatedOrder.paymentStatus,
      completedAt: now,
      deliveryAck: {
        method: deliveryAck.method,
        remarks: deliveryAck.remarks,
        demoOtp: deliveryAck.demoOtp,
        recordedBy: getActiveActorName(state),
        recordedAt: now,
      },
    };
    auditEvents.unshift(
      createAuditEvent(state, {
        entityType: 'order',
        entityId: updatedOrder.id,
        entityRef: updatedOrder.orderRef,
        eventType: 'order_delivered',
        newValue: `Delivered (${deliveryAck.method})`,
        reason: deliveryAck.remarks,
      })
    );
  }

  const allStopsCompleted = updatedStops.every((s) => Boolean(s.completedAt));
  const updatedTrip: Trip = {
    ...trip,
    stops: updatedStops,
    status: allStopsCompleted ? 'Completed' : 'In progress',
    completedAt: allStopsCompleted ? now : trip.completedAt,
  };

  return {
    ...state,
    trips: state.trips.map((t) => (t.id === tripId ? updatedTrip : t)),
    orders: state.orders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o)),
    statusEvents,
    auditEvents,
  };
}

export function staffBeginDeliveryPhase(state: DemoState, orderId: string): DemoState {
  const order = state.orders.find((o) => o.id === orderId);
  if (!order) throw new Error('Order not found.');
  if (!canTransitionOrder(order.status, 'Out for delivery')) {
    throw new Error(`Order "${order.orderRef}" cannot move to Out for delivery from "${order.status}".`);
  }
  const now = state.virtualNowISO;
  const statusEvent = {
    id: makeId('stev'),
    entityType: 'order' as const,
    entityId: order.id,
    fromStatus: order.status,
    toStatus: 'Out for delivery',
    changedBy: getActiveActorName(state),
    changedAt: now,
    reason: 'Staff departed for customer delivery',
  };
  const audit = createAuditEvent(state, {
    entityType: 'order',
    entityId: order.id,
    entityRef: order.orderRef,
    eventType: 'order_out_for_delivery',
    previousValue: order.status,
    newValue: 'Out for delivery',
  });
  return {
    ...state,
    orders: state.orders.map((o) =>
      o.id === orderId
        ? {
            ...o,
            status: 'Out for delivery',
            paymentStatus: o.paymentStatus === 'Estimated/Not due' ? 'Due' : o.paymentStatus,
            updatedAt: now,
          }
        : o
    ),
    statusEvents: [statusEvent, ...state.statusEvents],
    auditEvents: [audit, ...state.auditEvents],
  };
}
