// Core domain types for Easy Way Operations, Delivery & Accounts Demo (SRS v1.0)
// All monetary values are stored in integer paise (100 paise = ₹1.00).

export type Paise = number;

export type Role = 'admin' | 'office' | 'staff';

export type Permission =
  | 'orders:read'
  | 'orders:write'
  | 'dispatch:manage'
  | 'merchants:manage'
  | 'customers:manage'
  | 'staff:manage'
  | 'finance:read'
  | 'finance:post'
  | 'reports:read'
  | 'settings:manage'
  | 'audit:read';

export interface User {
  id: string;
  name: string;
  role: Role;
  staffId?: string;
  title: string;
  permissions: Permission[];
}

export type ZoneId = 'A' | 'B' | 'C' | 'D' | 'E';

export interface Zone {
  id: ZoneId;
  name: string;
  locality: string;
  defaultDeliveryChargePaise: Paise;
  baseTravelMinutes: number;
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  landmark: string;
  zone: ZoneId;
  fictionalPin: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  whatsappName?: string;
  addresses: Address[];
  internalNotes: string;
  createdAt: string;
}

export type MerchantCategory =
  | 'groceries'
  | 'fish'
  | 'meat'
  | 'restaurant'
  | 'bakery'
  | 'vegetables'
  | 'other';

export interface MerchantTerms {
  creditAllowed: boolean;
  dueDays: number;
  commissionRateBps: number; // basis points (e.g. 500 = 5%), illustrative only
  preferredPaymentMode: 'cash' | 'upi' | 'credit';
  notes: string;
}

export interface OfferNote {
  id: string;
  merchantId: string;
  title: string;
  details: string;
  validUntil?: string;
  createdAt: string;
  createdBy: string;
}

export interface Merchant {
  id: string;
  name: string;
  category: MerchantCategory;
  phone: string;
  address: string;
  zone: ZoneId;
  openingHours: string;
  active: boolean;
  terms: MerchantTerms;
  lastOfferNote?: string;
  offerNotes: OfferNote[];
}

export interface Staff {
  id: string;
  name: string;
  phone: string;
  vehicleType: 'Two-wheeler' | 'Auto' | 'EV Scooter';
  vehicleNumber: string;
  zone: ZoneId;
  available: boolean;
  maxActiveOrders: number;
  openingCustodyPaise: Paise;
  joinedAt: string;
}

export type OrderLifecycleStatus =
  | 'Draft'
  | 'Confirmed'
  | 'Assigned'
  | 'Pickup in progress'
  | 'Items collected'
  | 'Out for delivery'
  | 'Delivered'
  | 'Closed'
  | 'Hold'
  | 'Cancelled'
  | 'Delivery failed';

export type MerchantRequestStatus =
  | 'Pending confirmation'
  | 'Ready/Collecting'
  | 'Collected'
  | 'Partial'
  | 'Unavailable'
  | 'Cancelled';

export type TripStatus =
  | 'Planned'
  | 'Assigned'
  | 'Accepted'
  | 'In progress'
  | 'Completed';

export type PaymentStatus =
  | 'Estimated/Not due'
  | 'Due'
  | 'Reported'
  | 'Verified/Settled'
  | 'Discrepancy'
  | 'Refund pending';

export type PunctualityStatus =
  | 'On track'
  | 'At risk'
  | 'Delayed'
  | 'Completed late';

export type ItemUnit = 'kg' | 'g' | 'pcs' | 'pack' | 'L' | 'custom';

export type SubstitutionPreference = 'ask_customer' | 'allow_similar' | 'no_substitution';

export type ItemChecklistStatus = 'pending' | 'collected' | 'partial' | 'unavailable';

export interface OrderItem {
  id: string;
  orderId: string;
  merchantId: string;
  name: string;
  quantity: number;
  unit: ItemUnit;
  customUnit?: string;
  estimatedUnitRatePaise: Paise;
  estimatedLineTotalPaise: Paise;
  actualQuantity?: number;
  actualUnitRatePaise?: Paise;
  actualLineTotalPaise?: Paise;
  notes?: string;
  substitutionPreference: SubstitutionPreference;
  checklistStatus: ItemChecklistStatus;
  substitutionNote?: string;
}

export type FundingSource =
  | 'staff_custody'
  | 'office_cash'
  | 'office_bank'
  | 'merchant_credit'
  | 'staff_out_of_pocket';

export interface ActualBill {
  id: string;
  orderId: string;
  merchantRequestId: string;
  merchantId: string;
  billNumber: string;
  amountPaise: Paise;
  fundingSource: FundingSource;
  attachmentId?: string;
  notes?: string;
  recordedBy: string;
  recordedAt: string;
  postedVoucherId?: string;
}

export interface MerchantRequest {
  id: string;
  orderId: string;
  merchantId: string;
  status: MerchantRequestStatus;
  availabilityNote?: string;
  readyBy?: string;
  estimatedSubtotalPaise: Paise;
  actualBillId?: string;
  collectedAt?: string;
  lastMessageSentAt?: string;
}

export type DeliveryPricingRule = 'zone' | 'fixed' | 'distance' | 'manual';

export interface Charge {
  deliveryRule: DeliveryPricingRule;
  deliveryChargePaise: Paise;
  serviceChargePaise: Paise;
  markupPaise: Paise;
  discountPaise: Paise;
  overrideReason?: string;
}

export interface EstimateVersion {
  version: number;
  createdAt: string;
  createdBy: string;
  itemsSubtotalPaise: Paise;
  charges: Charge;
  totalPaise: Paise;
  reason?: string;
  itemSnapshots: Array<{
    itemId: string;
    name: string;
    quantity: number;
    unit: string;
    merchantId: string;
    estimatedLineTotalPaise: Paise;
  }>;
}

export interface Approval {
  id: string;
  orderId: string;
  type: 'substitution' | 'price_change' | 'discount' | 'route_override' | 'refund' | 'closure_override';
  description: string;
  previousAmountPaise?: Paise;
  newAmountPaise?: Paise;
  contactedCustomerBy: string;
  approved: boolean;
  reason: string;
  timestamp: string;
}

export interface StatusEvent {
  id: string;
  entityType: 'order' | 'merchant_request' | 'trip' | 'payment';
  entityId: string;
  fromStatus: string;
  toStatus: string;
  changedBy: string;
  changedAt: string;
  reason?: string;
}

export interface ETARevision {
  id: string;
  orderId: string;
  previousStartISO: string;
  previousEndISO: string;
  newStartISO: string;
  newEndISO: string;
  reason: string;
  revisedBy: string;
  revisedAt: string;
}

export type MessageType =
  | 'merchant_purchase'
  | 'customer_ack'
  | 'customer_approval'
  | 'customer_eta_delay'
  | 'customer_out_for_delivery'
  | 'customer_final_receipt'
  | 'offer_note_share';

export interface MessageEvent {
  id: string;
  orderId?: string;
  merchantId?: string;
  type: MessageType;
  recipientLabel: string;
  recipientMaskedContact: string;
  bodyText: string;
  initiatedBy: string;
  initiatedAt: string;
  sentAt?: string;
  status: 'previewed' | 'sent';
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  category: 'whatsapp_source' | 'merchant_bill' | 'payment_proof' | 'delivery_proof';
  uploadedBy: string;
  uploadedAt: string;
}

export type TrackingTokenState = 'active' | 'expired' | 'revoked';

export interface TrackingToken {
  token: string;
  orderId: string;
  state: TrackingTokenState;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface Order {
  id: string;
  orderRef: string;
  customerId: string;
  addressId: string;
  zone: ZoneId;
  source: 'whatsapp' | 'telephone';
  sourceMessageText: string;
  sourceAttachmentId?: string;
  status: OrderLifecycleStatus;
  paymentStatus: PaymentStatus;
  specialInstructions: string;
  handlingNeeds: string[];
  items: OrderItem[];
  merchantRequests: MerchantRequest[];
  estimateVersions: EstimateVersion[];
  currentEstimateVersion: number;
  charges: Charge;
  finalMerchantTotalPaise?: Paise;
  finalCustomerTotalPaise?: Paise;
  actualBills: ActualBill[];
  approvals: Approval[];
  assignedTripId?: string;
  assignedStaffId?: string;
  promisedWindowStartISO: string;
  promisedWindowEndISO: string;
  promisedDeadlineISO: string;
  currentEtaStartISO: string;
  currentEtaEndISO: string;
  completedAt?: string;
  deliveryAck?: {
    method: 'remarks' | 'demo_otp';
    remarks: string;
    demoOtp?: string;
    recordedBy: string;
    recordedAt: string;
  };
  trackingToken: string;
  revenueRecognisedVoucherId?: string;
  discountRecognisedVoucherId?: string;
  holdReason?: string;
  cancelReason?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface TripStop {
  id: string;
  tripId: string;
  orderId: string;
  type: 'pickup' | 'drop';
  merchantId?: string;
  zone: ZoneId;
  label: string;
  sequence: number;
  plannedArrivalISO: string;
  actualArrivalISO?: string;
  completedAt?: string;
}

export interface Assignment {
  id: string;
  tripId: string;
  staffId: string;
  assignedBy: string;
  assignedAt: string;
  routeOverrideReason?: string;
  reassignedFromStaffId?: string;
  reason?: string;
}

export interface Trip {
  id: string;
  tripRef: string;
  staffId: string;
  status: TripStatus;
  orderIds: string[];
  stops: TripStop[];
  assignments: Assignment[];
  routeOverrideDocumented: boolean;
  routeOverrideReason?: string;
  acceptedAt?: string;
  startedAt?: string;
  completedAt?: string;
  createdAt: string;
}

export type PaymentMethod = 'cash' | 'upi' | 'bank_transfer' | 'prepayment_applied';

export type ReceiptStatus = 'pending_verification' | 'verified' | 'rejected' | 'refunded';

export interface ReceiptAllocation {
  id: string;
  receiptId: string;
  orderId: string;
  amountPaise: Paise;
}

export interface Receipt {
  id: string;
  receiptRef: string;
  orderId: string;
  customerId: string;
  method: PaymentMethod;
  amountPaise: Paise;
  status: ReceiptStatus;
  externalReference?: string;
  collectedByStaffId?: string;
  attachmentId?: string;
  notes?: string;
  recordedBy: string;
  recordedAt: string;
  verifiedBy?: string;
  verifiedAt?: string;
  postedVoucherId?: string;
  allocations: ReceiptAllocation[];
}

// Double-entry accounting entities
export type AccountType = 'asset' | 'liability' | 'income' | 'expense' | 'equity';

export interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: 'debit' | 'credit';
  isSystem: boolean;
  description: string;
}

export interface FiscalPeriod {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  locked: boolean;
}

export type VoucherType =
  | 'opening'
  | 'receipt'
  | 'payment'
  | 'contra'
  | 'journal'
  | 'purchase_settlement'
  | 'adjustment'
  | 'reversal'
  | 'refund';

export type VoucherStatus = 'draft' | 'posted' | 'reversed';

export interface VoucherLine {
  id: string;
  accountId: string;
  debitPaise: Paise;
  creditPaise: Paise;
  narration?: string;
  orderId?: string;
  merchantId?: string;
  staffId?: string;
}

export interface Voucher {
  id: string;
  voucherRef: string;
  type: VoucherType;
  status: VoucherStatus;
  date: string;
  postingDate: string;
  periodId: string;
  narration: string;
  idempotencyKey: string;
  orderId?: string;
  merchantId?: string;
  staffId?: string;
  paymentReference?: string;
  createdBy: string;
  approvedBy?: string;
  createdAt: string;
  postedAt?: string;
  reversedByVoucherId?: string;
  reversesVoucherId?: string;
  reversalReason?: string;
  lines: VoucherLine[];
}

export interface StaffCustody {
  id: string;
  staffId: string;
  type: 'advance' | 'remittance' | 'expense';
  amountPaise: Paise;
  voucherId: string;
  notes: string;
  recordedBy: string;
  recordedAt: string;
}

export interface MerchantSettlement {
  id: string;
  settlementRef: string;
  merchantId: string;
  amountPaise: Paise;
  paymentMode: 'office_cash' | 'bank_upi';
  referenceNo: string;
  voucherId: string;
  notes?: string;
  settledBy: string;
  settledAt: string;
}

export interface Reconciliation {
  id: string;
  type: 'staff_custody';
  staffId: string;
  date: string;
  expectedCashPaise: Paise;
  countedCashPaise: Paise;
  variancePaise: Paise; // counted - expected (negative = shortage, positive = excess)
  remittedPaise: Paise;
  carryForwardPaise: Paise;
  status: 'balanced' | 'exception_unresolved' | 'resolved';
  notes: string;
  approvedBy: string;
  createdAt: string;
}

export interface AuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  entityRef: string;
  eventType: string;
  actorRole: Role;
  actorName: string;
  timestamp: string;
  previousValue?: string;
  newValue?: string;
  reason?: string;
  correlationId: string;
}

export interface MessageTemplates {
  merchantPurchase: string;
  customerAck: string;
  customerApproval: string;
  customerEtaDelay: string;
  customerOutForDelivery: string;
  customerFinalReceipt: string;
}

export interface AppSettings {
  businessName: string;
  tagline: string;
  supportPhone: string;
  supportWhatsAppLabel: string;
  localityLabel: string;
  timezone: 'Asia/Kolkata';
  operatingHours: string;
  defaultEtaBufferMinutes: number;
  batchMaxDistanceKm: number;
  defaultMaxCapacityPerStaff: number;
  proposedSameRoutePolicyNote: string;
  fixedDeliveryChargePaise: Paise;
  perKmRatePaise: Paise;
  defaultServiceChargePaise: Paise;
  accountingPolicyNote: string;
  taxConfigurationStatus: string;
  officeFinanceAccess: boolean;
  privacyRetentionDays: number;
  zones: Zone[];
  templates: MessageTemplates;
}

export interface RouteFixtureEntry {
  from: ZoneId;
  to: ZoneId;
  distanceKm: number;
  travelMinutes: number;
  samePracticalRoute: boolean;
  note: string;
}

export interface DemoState {
  seedMode: 'standard' | 'golden';
  virtualNowISO: string;
  activeRole: Role;
  activeStaffId: string;
  simulatedDelayMinutes: number;
  nextOrderSeq: number;
  nextTripSeq: number;
  nextVoucherSeq: number;
  nextReceiptSeq: number;
  nextSettlementSeq: number;
  settings: AppSettings;
  users: User[];
  customers: Customer[];
  merchants: Merchant[];
  staff: Staff[];
  orders: Order[];
  trips: Trip[];
  receipts: Receipt[];
  accounts: Account[];
  periods: FiscalPeriod[];
  vouchers: Voucher[];
  staffCustodyEvents: StaffCustody[];
  merchantSettlements: MerchantSettlement[];
  reconciliations: Reconciliation[];
  statusEvents: StatusEvent[];
  etaRevisions: ETARevision[];
  messageEvents: MessageEvent[];
  trackingTokens: TrackingToken[];
  attachments: Attachment[];
  auditEvents: AuditEvent[];
}
