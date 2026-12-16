import { DEFAULT_CHART_OF_ACCOUNTS } from '../services/accountingService';
import type { AppSettings, DemoState, FiscalPeriod, User } from '../types/domain';

export function createFreshSettings(): AppSettings {
  return {
    businessName: 'Easy Way',
    tagline: 'Operations, Delivery & Accounts Workspace',
    supportPhone: '',
    supportWhatsAppLabel: 'Easy Way Dispatch Desk',
    localityLabel: 'Local Service Area',
    timezone: 'Asia/Kolkata',
    operatingHours: '07:00 AM – 09:30 PM IST',
    defaultEtaBufferMinutes: 8,
    batchMaxDistanceKm: 3.0,
    defaultMaxCapacityPerStaff: 3,
    proposedSameRoutePolicyNote:
      'Batching beyond 3.0 km is allowed only when destinations lie on the same practical arterial route, no material detour is added, every promised deadline remains feasible, and dispatcher documents approval.',
    fixedDeliveryChargePaise: 6000,
    perKmRatePaise: 2000,
    defaultServiceChargePaise: 1000,
    accountingPolicyNote:
      'Agency Model: Merchant purchases pass through Order Settlement Clearing and are not recorded as revenue. Delivery & service fees are recognised upon fulfilment; approved discounts post to Discounts & Allowances.',
    taxConfigurationStatus: 'Pending confirmation (GST invoicing disabled)',
    officeFinanceAccess: false,
    privacyRetentionDays: 90,
    zones: [
      {
        id: 'A',
        name: 'Zone A',
        locality: 'Primary Zone',
        defaultDeliveryChargePaise: 6000,
        baseTravelMinutes: 10,
      },
      {
        id: 'B',
        name: 'Zone B',
        locality: 'Adjacent Zone',
        defaultDeliveryChargePaise: 6000,
        baseTravelMinutes: 12,
      },
      {
        id: 'C',
        name: 'Zone C',
        locality: 'Extended Zone',
        defaultDeliveryChargePaise: 7000,
        baseTravelMinutes: 16,
      },
      {
        id: 'D',
        name: 'Zone D',
        locality: 'Outer Zone',
        defaultDeliveryChargePaise: 9000,
        baseTravelMinutes: 22,
      },
      {
        id: 'E',
        name: 'Zone E',
        locality: 'Corridor Zone',
        defaultDeliveryChargePaise: 8000,
        baseTravelMinutes: 18,
      },
    ],
    templates: {
      merchantPurchase:
        'Easy Way Purchase Request {{orderRef}} for {{merchantName}} (Pickup: {{window}}): {{items}}',
      customerAck:
        'Order {{orderRef}} confirmed. Est. Total: {{estimate}} (final based on actual shop bills). ETA: {{eta}}. Track: {{trackingUrl}}',
      customerApproval:
        'Order {{orderRef}} update: {{reason}}. Revised estimate: {{estimate}}. Please reply to confirm.',
      customerEtaDelay:
        'Order {{orderRef}} ETA revised to {{eta}}. Reason: {{reason}}.',
      customerOutForDelivery:
        'Order {{orderRef}} is out for delivery! Expected arrival: {{eta}}. Amount: {{finalTotal}}.',
      customerFinalReceipt:
        'Order {{orderRef}} delivered. Final total: {{finalTotal}}. Thank you for choosing Easy Way!',
    },
  };
}

export function createFreshUsers(): User[] {
  return [
    {
      id: 'usr_admin',
      name: 'Admin',
      role: 'admin',
      title: 'Operations & Finance Admin',
      permissions: [
        'orders:read',
        'orders:write',
        'dispatch:manage',
        'merchants:manage',
        'customers:manage',
        'staff:manage',
        'finance:read',
        'finance:post',
        'reports:read',
        'settings:manage',
        'audit:read',
      ],
    },
    {
      id: 'usr_office',
      name: 'Office Dispatcher',
      role: 'office',
      title: 'Office Dispatcher',
      permissions: [
        'orders:read',
        'orders:write',
        'dispatch:manage',
        'merchants:manage',
        'customers:manage',
        'staff:manage',
        'reports:read',
      ],
    },
    {
      id: 'usr_staff',
      name: 'Delivery Staff',
      role: 'staff',
      title: 'Delivery Executive',
      permissions: ['orders:read'],
    },
  ];
}

export function createFreshPeriods(): FiscalPeriod[] {
  return [
    {
      id: 'per_active_open',
      name: 'Active Operational Period (Open)',
      startDate: '2025-01-01',
      endDate: '2030-12-31',
      locked: false,
    },
  ];
}

/**
 * Creates a completely fresh, empty workspace with zero test orders,
 * zero test customers, zero test merchants, zero test staff, and zero transactions.
 */
export function createFreshWorkspaceState(): DemoState {
  return {
    seedMode: 'standard',
    virtualNowISO: new Date().toISOString(),
    activeRole: 'admin',
    activeStaffId: '',
    simulatedDelayMinutes: 0,
    nextOrderSeq: 1001,
    nextTripSeq: 101,
    nextVoucherSeq: 1,
    nextReceiptSeq: 1,
    nextSettlementSeq: 1,
    settings: createFreshSettings(),
    users: createFreshUsers(),
    customers: [],
    merchants: [],
    staff: [],
    orders: [],
    trips: [],
    receipts: [],
    accounts: DEFAULT_CHART_OF_ACCOUNTS,
    periods: createFreshPeriods(),
    vouchers: [],
    staffCustodyEvents: [],
    merchantSettlements: [],
    reconciliations: [],
    statusEvents: [],
    etaRevisions: [],
    messageEvents: [],
    trackingTokens: [],
    attachments: [],
    auditEvents: [],
  };
}
