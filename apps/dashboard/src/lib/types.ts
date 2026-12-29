/** What the API answers with. The routes are listed in apps/api/README.md. */
export type BookingStatus =
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'IN_SERVICE'
  | 'AWAITING_APPROVAL'
  | 'READY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'NO_SHOW';
export type Approval = 'INCLUDED' | 'PENDING' | 'APPROVED' | 'REJECTED';
export type ItemKind = 'SERVICE' | 'PART' | 'LABOUR';
export type ServiceKind =
  'PERIODIC' | 'OIL' | 'BRAKES' | 'AIR_CONDITIONING' | 'BATTERY' | 'TIRES' | 'OTHER';
export type TicketStatus = 'NEW' | 'IN_PROGRESS' | 'WAITING_CUSTOMER' | 'RESOLVED';
export type PaymentMethod = 'CASH' | 'CARD' | 'WALLET' | 'BANK_TRANSFER';
export type OtpMethod = 'WHATSAPP' | 'FIREBASE_SMS' | 'EMAIL';
export type Permission =
  | 'bookings.view'
  | 'bookings.manage'
  | 'work_orders.view'
  | 'work_orders.update'
  | 'customers.view'
  | 'customers.follow_up'
  | 'campaigns.manage'
  | 'vehicles.change_identity'
  | 'stock.view'
  | 'stock.move'
  | 'stock.adjust'
  | 'stock.view_cost'
  | 'invoices.view'
  | 'invoices.issue'
  | 'invoices.discount'
  | 'tickets.open'
  | 'tickets.reply'
  | 'reports.view'
  | 'catalog.manage'
  | 'settings.manage'
  | 'staff.manage';

/** Parts of the system that each center switches on for itself. */
export type Feature =
  'check_in' | 'item_photos' | 'declined_follow_up' | 'campaigns' | 'recalls' | 'documents';

export interface Named {
  id: string;
  nameAr: string;
  nameEn: string;
}
export interface Person {
  id: string;
  name: string;
}
export interface Contact {
  id: string;
  name: string | null;
  phone: string | null;
}

export interface Me extends Person {
  email: string;
  mustChangePassword: boolean;
  /** branchId null = every branch */
  access: { branchId: string | null; permissions: Permission[] }[];
  features: Feature[];
}

export interface Branch extends Named {
  capacity: number;
}
export interface OpenHours {
  weekday: number;
  opensMinute: number;
  closesMinute: number;
}
export interface ManagedBranch extends Branch {
  addressAr: string;
  addressEn: string;
  phone: string | null;
  active: boolean;
  hours: OpenHours[];
}

export interface CarModel {
  id: string;
  make: string;
  name: string;
  yearFrom: number;
  yearTo: number | null;
  active: boolean;
}
export interface Vehicle {
  id: string;
  model: { id: string; make: string; name: string };
  year: number;
  plate: string;
  chassisNumber: string;
  engineNumber: string | null;
  odometer: number;
  verified: boolean;
  licenceEndsOn: string | null;
  insuranceEndsOn: string | null;
}
export interface FullVehicle extends Vehicle {
  engines: {
    number: string;
    fittedAt: string;
    fittedOdometer: number;
    removedAt: string | null;
    removedOdometer: number | null;
    fittedElsewhere: boolean;
  }[];
}
export interface Customer extends Contact {
  phoneVerified: boolean;
  email: string | null;
  emailVerified: boolean;
  /** Agreed to get offers. */
  marketing: boolean;
  vehicles: FullVehicle[];
}
export interface History {
  visits: {
    deliveredAt: string;
    odometer: number | null;
    engineNumber: string | null;
    branch: { nameAr: string };
    items: { kind: ItemKind; nameAr: string; quantity: number }[];
    invoice: { id: string; number: string; total: number } | null;
  }[];
  warranties: {
    id: string;
    kind: ItemKind;
    nameAr: string;
    endsOn: string;
    valid: boolean;
  }[];
}

export interface Item {
  id: string;
  kind: ItemKind;
  nameAr: string;
  reason: string;
  quantity: number;
  unitPrice: number;
  total: number;
  warrantyDays: number;
  warrantyEndsOn: string | null;
  approval: Approval;
}
export interface Booking {
  id: string;
  number: number;
  status: BookingStatus;
  startsAt: string;
  endsAt: string;
  expectedTotal: number;
  branch: Named;
  vehicle: Vehicle;
  services: (Named & { price: number; durationMinutes: number })[];
  visit: { total: number; items: Item[] } | null;
  workOrderId: string | null;
  madeByStaff: boolean;
  customer: Contact & { phoneVerified: boolean };
}
export interface Slot {
  startsAt: string;
  available: boolean;
}
export interface Photo {
  id: string;
  caption: string;
}
export type DamagePlace =
  'FRONT' | 'BACK' | 'RIGHT' | 'LEFT' | 'ROOF' | 'GLASS' | 'WHEELS' | 'INTERIOR';
export interface Inspection {
  /** In eighths of a tank. */
  fuel: number;
  damages: { place: DamagePlace; note: string }[];
  belongings: string;
  confirmedAt: string | null;
  /** At the desk instead of in the app. */
  confirmedHere: boolean;
  photos: Photo[];
}
export interface WorkOrder {
  id: string;
  number: number;
  status: BookingStatus;
  branch: Named;
  vehicle: Vehicle;
  engineNumber: string | null;
  odometer: number | null;
  arrivedAt: string;
  notes: string;
  technician: Person | null;
  /** null for people who may not see customers */
  customer: Contact | null;
  items: (Item & {
    partId: string | null;
    reserved: number;
    issued: number;
    unitCost?: number | null;
    photos: Photo[];
    recallId: string | null;
  })[];
  total: number;
  /** From a campaign. It is already off the total. */
  offer: { titleAr: string; percent: number; discount: number } | null;
  photos: Photo[];
  inspection: Inspection | null;
  recalls: { id: string; titleAr: string; bodyAr: string }[];
  invoice: { id: string; number: string; balance: number } | null;
}

export interface InvoiceSummary {
  id: string;
  number: string;
  issuedAt: string;
  bookingNumber: number;
  branch: Named;
  plate: string;
  total: number;
  credited: number;
  paid: number;
  balance: number;
  customer: Contact;
}
export interface Invoice extends InvoiceSummary {
  business: { nameAr: string; taxNumber: string | null };
  vehicle: {
    make: string;
    model: string;
    year: number;
    chassisNumber: string;
    engineNumber: string | null;
    odometer: number | null;
  };
  items: Pick<Item, 'kind' | 'nameAr' | 'quantity' | 'unitPrice' | 'total' | 'warrantyEndsOn'>[];
  subtotal: number;
  discount: number;
  vat: { rate: number; beforeVat: number; amount: number } | null;
  payments: { method: PaymentMethod; amount: number; refund: boolean; receivedAt: string }[];
  creditNotes: { number: string; amount: number; reason: string; issuedAt: string }[];
  issuedBy: string;
}

export interface Warehouse extends Named {
  kind: 'MAIN' | 'BRANCH';
  branchId: string | null;
}
export interface StockRow {
  partId: string;
  sku: string;
  barcode: string | null;
  nameAr: string;
  salePrice: number;
  onHand: number;
  reserved: number;
  available: number;
  alertAt: number;
  low: boolean;
  averageCost?: number;
}
export interface Part extends Named {
  sku: string;
  barcode: string | null;
  salePrice: number;
  warrantyDays: number;
  modelIds: string[];
}
export interface PartRequest {
  itemId: string;
  partId: string;
  sku: string;
  nameAr: string;
  quantity: number;
  inStock: boolean;
  bookingNumber: number;
  technician: string | null;
  vehicle: { plate: string; model: string };
}
export interface Purchase {
  id: string;
  supplier: Person;
  supplierNumber: string;
  receivedAt: string;
  items: { partId: string; nameAr: string; quantity: number; unitCost?: number | null }[];
}
export interface Movement {
  id: string;
  kind: string;
  onHandDelta: number;
  reservedDelta: number;
  onHandAfter: number;
  reason: string;
  createdAt: string;
  staff: string | null;
  bookingNumber: number | null;
}

export interface TicketSummary {
  id: string;
  number: number;
  subject: string;
  status: TicketStatus;
  bookingNumber: number | null;
  createdAt: string;
  branch: Named | null;
  customer: Contact;
  assignee: Person | null;
  workOrderId: string | null;
  stars: number | null;
  dueAt: string | null;
  late: boolean;
}
export interface Ticket extends TicketSummary {
  messages: {
    id: string;
    staff: string | null;
    internal: boolean;
    body: string;
    photos: number;
    createdAt: string;
  }[];
}

export interface Service extends Named {
  kind: ServiceKind;
  descriptionAr: string;
  descriptionEn: string;
  durationMinutes: number;
  warrantyDays: number;
  visible: boolean;
  price: number;
  exceptions: { modelId: string | null; branchId: string | null; price: number }[];
  rules: { modelId: string | null; everyKm: number | null; everyMonths: number | null }[];
}

export interface StaffMember extends Person {
  email: string;
  phone: string | null;
  active: boolean;
  lastLoginAt: string | null;
  roles: { roleId: string; nameAr: string; branch: Named | null }[];
}
export interface Role extends Named {
  locked: boolean;
  permissions: Permission[];
  people: number;
}

export interface Report {
  branches: (Named & {
    bookings: { total: number; delivered: number; cancelled: number; noShow: number };
    invoices: number;
    revenue: number;
    partsCost?: number;
    rating: { average: number; count: number } | null;
  })[];
  topServices: { nameAr: string; count: number }[];
}

export interface Business {
  nameAr: string;
  nameEn: string;
  vatRegistered: boolean;
  vatRate: number;
  taxNumber: string | null;
  ticketReplyHours: number;
  remindBeforeKm: number;
  remindBeforeDays: number;
  features: Feature[];
  followUpDays: number;
}
export interface OtpSettings {
  primary: OtpMethod | null;
  fallback: OtpMethod | null;
  channels: {
    method: OtpMethod;
    ready: boolean;
    verifiedAt: string | null;
    config: Record<string, unknown> | null;
    pending: Record<string, unknown> | null;
  }[];
}

/** Every filter narrows the list. */
export interface Audience {
  modelIds?: string[];
  yearFrom?: number;
  yearTo?: number;
  odometerFrom?: number;
  odometerTo?: number;
  serviceDue?: boolean;
  warrantyEndsWithin?: number;
  branchIds?: string[];
  visitsFrom?: number;
  visitsTo?: number;
  lastVisitFrom?: number;
  lastVisitTo?: number;
  didServiceId?: string;
  notServiceId?: string;
  declined?: boolean;
  joinedWithin?: number;
  spentFrom?: number;
  spentTo?: number;
  starsFrom?: number;
  starsTo?: number;
  notCalledFor?: number;
  skipBooked?: boolean;
}
export type CallOutcome = 'WILL_BOOK' | 'NO_ANSWER' | 'NOT_INTERESTED' | 'WRONG_NUMBER' | 'OTHER';
export interface AudiencePerson extends Contact {
  agreed: boolean;
  inApp: boolean;
  spent: number;
  stars: number | null;
  cars: {
    id: string;
    plate: string;
    model: string;
    year: number;
    odometer: number;
    visits: number;
    lastVisitAt: string | null;
  }[];
  lastCall: { at: string; outcome: CallOutcome; note: string; by: string } | null;
}
export interface AudienceResult {
  total: number;
  reachable: number;
  notAgreed: number;
  notInApp: number;
  tooSoon: number;
  people: AudiencePerson[];
}
export interface Campaign {
  id: string;
  name: string;
  audience: Audience;
  titleAr: string;
  bodyAr: string;
  offerPercent: number | null;
  offerDays: number;
  repeats: boolean;
  repeatDays: number;
  quietDays: number;
  status: 'DRAFT' | 'RUNNING' | 'ENDED';
  createdAt: string;
  startedAt: string | null;
  service: Named | null;
  createdBy: string;
  results: { sent: number; read: number; booked: number; revenue: number; offersUsed: number };
}
export interface Recall {
  id: string;
  titleAr: string;
  bodyAr: string;
  active: boolean;
  createdAt: string;
  yearFrom: number | null;
  yearTo: number | null;
  /** How many the maker listed. Zero means every car of the models. */
  chassisNumbers: number;
  models: { id: string; make: string; name: string }[];
}
export interface RecallSummary extends Recall {
  cars: number;
  fixed: number;
}
export interface FullRecall extends Recall {
  vehicles: {
    id: string;
    plate: string;
    chassisNumber: string;
    model: string;
    year: number;
    customer: Contact | null;
    told: boolean;
    fixedAt: string | null;
    bookedFor: string | null;
  }[];
}
export interface ProfitReport {
  branches: (Named & {
    partsSales: number;
    workSales: number;
    discounts: number;
    vat: number;
    credited: number;
    partsCost: number;
    profit: number;
  })[];
  parts: {
    sku: string;
    nameAr: string;
    quantity: number;
    sales: number;
    cost: number;
    profit: number;
  }[];
}
export interface SlowParts {
  count: number;
  value: number;
  parts: {
    partId: string;
    sku: string;
    nameAr: string;
    warehouseAr: string;
    onHand: number;
    value: number;
    lastOutAt: string | null;
    since: string;
  }[];
}
