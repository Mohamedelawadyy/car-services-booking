/**
 * Everything a role can allow. A permission counts only in the branches that
 * the role was given for.
 */
export const PERMISSIONS = [
  'bookings.view',
  'bookings.manage',
  /** Every work order of the branch. Without it, only one's own. */
  'work_orders.view',
  'work_orders.update',
  'customers.view',
  /** Lists of customers to call, and what they said. */
  'customers.follow_up',
  /** Messages and offers to many customers, and recalls. In every branch only. */
  'campaigns.manage',
  /** Correct a chassis or engine number, change an engine, move a car. */
  'vehicles.change_identity',
  'stock.view',
  /** Issue, receive and transfer. */
  'stock.move',
  'stock.adjust',
  'stock.view_cost',
  'invoices.view',
  /** Issue an invoice and take the payment. */
  'invoices.issue',
  /** Discounts and credit notes. */
  'invoices.discount',
  'tickets.open',
  /** See the branch's complaints and answer them. */
  'tickets.reply',
  'reports.view',
  /** Services, prices, parts' sale prices and warranties. */
  'catalog.manage',
  /** Branches, business details and the confirmation code. */
  'settings.manage',
  'staff.manage',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const isPermission = (value: string): value is Permission =>
  (PERMISSIONS as readonly string[]).includes(value);

export const GENERAL_MANAGER = 'general_manager';

interface DefaultRole {
  key: string;
  nameAr: string;
  nameEn: string;
  permissions: Permission[];
}

/** Created for every new buyer. All but the first can be edited afterwards. */
export const DEFAULT_ROLES: DefaultRole[] = [
  // Locked, and always allowed everything: see StaffAccess.
  { key: GENERAL_MANAGER, nameAr: 'مدير عام', nameEn: 'General manager', permissions: [] },
  {
    key: 'branch_manager',
    nameAr: 'مدير فرع',
    nameEn: 'Branch manager',
    permissions: [
      'bookings.view',
      'bookings.manage',
      'work_orders.view',
      'work_orders.update',
      'customers.view',
      'vehicles.change_identity',
      'stock.view',
      'stock.move',
      'stock.adjust',
      'stock.view_cost',
      'invoices.view',
      'invoices.issue',
      'invoices.discount',
      'tickets.open',
      'tickets.reply',
      'reports.view',
    ],
  },
  {
    key: 'reception',
    nameAr: 'استقبال',
    nameEn: 'Reception',
    permissions: [
      'bookings.view',
      'bookings.manage',
      'work_orders.view',
      'work_orders.update',
      'customers.view',
      'stock.view',
      'invoices.view',
      'invoices.issue',
      'tickets.open',
    ],
  },
  {
    key: 'technician',
    nameAr: 'فني',
    nameEn: 'Technician',
    permissions: ['work_orders.update', 'stock.view'],
  },
  {
    key: 'storekeeper',
    nameAr: 'أمين مخزن',
    nameEn: 'Storekeeper',
    permissions: ['stock.view', 'stock.move'],
  },
  {
    key: 'accountant',
    nameAr: 'حسابات',
    nameEn: 'Accountant',
    permissions: [
      'bookings.view',
      'work_orders.view',
      'customers.view',
      'stock.view',
      'stock.view_cost',
      'invoices.view',
      'invoices.issue',
      'invoices.discount',
      'reports.view',
    ],
  },
  {
    key: 'customer_service',
    nameAr: 'خدمة عملاء',
    nameEn: 'Customer service',
    permissions: [
      'bookings.view',
      'work_orders.view',
      'customers.view',
      'invoices.view',
      'tickets.open',
      'tickets.reply',
      'customers.follow_up',
    ],
  },
  {
    key: 'marketing',
    nameAr: 'تسويق',
    nameEn: 'Marketing',
    permissions: ['customers.view', 'customers.follow_up', 'campaigns.manage'],
  },
];
