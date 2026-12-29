import { allows, allowsEverywhere } from './session-context';
import type { Feature, Me, Permission } from './types';

export interface PageLink {
  path: string;
  title: string;
  icon: string;
  /** One of these is enough. */
  needs: Permission[];
  /** Belongs to the whole center, so one branch is not enough. */
  everywhere?: boolean;
  /** Hidden until the center switches it on. */
  feature?: Feature;
}

/** The side menu. Someone who may see none of a page's data never sees its link. */
export const pages: PageLink[] = [
  {
    path: '/bookings',
    title: 'المواعيد',
    icon: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    needs: ['bookings.view'],
  },
  {
    path: '/work-orders',
    title: 'أوامر الشغل',
    icon: 'M14.5 6.5a4 4 0 0 0-5.2 5.2L4 17l3 3 5.3-5.3a4 4 0 0 0 5.2-5.2L15 12l-3-3z',
    needs: ['work_orders.view', 'work_orders.update'],
  },
  {
    path: '/customers',
    title: 'العملاء والعربيات',
    icon: 'M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 0 1 0 7M18 15c2.5.7 4 2.5 4 6',
    needs: ['customers.view'],
  },
  {
    path: '/marketing',
    title: 'التسويق والمتابعة',
    icon: 'M4 10v4h3l8 4V6l-8 4zM18 9a4 4 0 0 1 0 6',
    needs: ['customers.follow_up', 'campaigns.manage'],
    everywhere: true,
    feature: 'campaigns',
  },
  {
    path: '/recalls',
    title: 'الاستدعاء',
    icon: 'M12 4l9 16H3zM12 10v4M12 17h.01',
    needs: ['campaigns.manage'],
    everywhere: true,
    feature: 'recalls',
  },
  {
    path: '/stock',
    title: 'المخزن',
    icon: 'M12 3l8 4v10l-8 4-8-4V7zM4 7l8 4 8-4M12 11v10',
    needs: ['stock.view'],
  },
  {
    path: '/invoices',
    title: 'الفواتير',
    icon: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
    needs: ['invoices.view'],
  },
  {
    path: '/tickets',
    title: 'الشكاوى',
    icon: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
    needs: ['tickets.reply', 'tickets.open'],
  },
  {
    path: '/reports',
    title: 'التقارير',
    icon: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
    needs: ['reports.view'],
  },
  {
    path: '/services',
    title: 'الخدمات والأسعار',
    icon: 'M4 12V4h8l8 8-8 8zM8 8h.01',
    needs: ['catalog.manage'],
  },
  {
    path: '/branches',
    title: 'الفروع والمواعيد',
    icon: 'M12 21c4-5 7-8 7-11a7 7 0 0 0-14 0c0 3 3 6 7 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    needs: ['settings.manage'],
  },
  {
    path: '/staff',
    title: 'الموظفين والأدوار',
    icon: 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6zM9 12l2 2 4-4',
    needs: ['staff.manage'],
  },
  {
    path: '/settings',
    title: 'الإعدادات',
    icon: 'M4 7h10M18 7h2M4 17h2M10 17h10M16 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
    needs: ['settings.manage'],
  },
];

export const pagesFor = (me: Me): PageLink[] =>
  pages.filter(
    ({ needs, everywhere, feature }) =>
      (!feature || me.features.includes(feature)) &&
      needs.some((p) => (everywhere ? allowsEverywhere(me, p) : allows(me, p))),
  );
