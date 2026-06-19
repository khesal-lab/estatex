'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Users, LayoutDashboard, Newspaper, ShieldAlert, Inbox, Ticket, CalendarClock, MessageSquare, Wallet } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/language-context';

export default function AdminSidebar() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const navItems = [
    { href: '/admin', icon: LayoutDashboard, label: t('admin.sidebar.dashboard') },
    { href: '/admin/properties', icon: Home, label: t('admin.sidebar.properties') },
    { href: '/admin/users', icon: Users, label: t('admin.sidebar.users') },
    { href: '/admin/content', icon: Newspaper, label: t('admin.sidebar.pages') },
    { href: '/admin/vouchers', icon: Ticket, label: t('admin.sidebar.vouchers') },
    { href: '/admin/billing', icon: Wallet, label: 'Billing Plans' },
    { href: '/admin/whatsapp', icon: MessageSquare, label: t('admin.sidebar.whatsapp') },
    { href: '/admin/support', icon: Inbox, label: t('admin.support.page_title') },
    { href: '/admin/visits', icon: CalendarClock, label: t('admin.visits.page_title') },
  ];

  return (
    <aside className="hidden w-64 flex-col border-r bg-background md:flex">
      <div className="flex h-full max-h-screen flex-col gap-2">
        <div className="flex h-16 items-center border-b px-6">
          <Link href="/admin" className="flex items-center gap-2 font-semibold">
            <ShieldAlert className="h-6 w-6 text-primary" />
            <span>{t('admin.sidebar.panel_title')}</span>
          </Link>
        </div>
        <div className="flex-1 overflow-auto py-4">
          <nav className="grid items-start px-4 text-sm font-medium">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-lg px-3 py-2 text-muted-foreground transition-all hover:text-primary',
                  (pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href))) && 'bg-muted text-primary'
                )}
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </aside>
  );
}
