import type { AuditEvent, DemoState } from '../types/domain';
import { makeId } from '../utils/format';

export function getActiveActorName(state: DemoState): string {
  if (state.activeRole === 'admin') return 'Admin';
  if (state.activeRole === 'office') return 'Office Dispatcher';
  const staffMember = state.staff.find((s) => s.id === state.activeStaffId);
  return staffMember ? `${staffMember.name} (Delivery Staff)` : 'Delivery Staff';
}

export interface AppendAuditParams {
  entityType: string;
  entityId: string;
  entityRef: string;
  eventType: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  correlationId?: string;
}

export function createAuditEvent(state: DemoState, params: AppendAuditParams): AuditEvent {
  return {
    id: makeId('aud'),
    entityType: params.entityType,
    entityId: params.entityId,
    entityRef: params.entityRef,
    eventType: params.eventType,
    actorRole: state.activeRole,
    actorName: getActiveActorName(state),
    timestamp: state.virtualNowISO,
    previousValue: params.previousValue,
    newValue: params.newValue,
    reason: params.reason,
    correlationId: params.correlationId ?? makeId('corr'),
  };
}

export function withAudit(state: DemoState, params: AppendAuditParams): DemoState {
  const event = createAuditEvent(state, params);
  return {
    ...state,
    auditEvents: [event, ...state.auditEvents],
  };
}
