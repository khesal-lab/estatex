'use client';

import { useAdmin } from '@/hooks/use-admin';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, ShieldAlert, Menu, Home, Users, LayoutDashboard, Newspaper, Inbox, Ticket, CalendarClock } from 'lucide-react';
import AdminSidebar from '@/components/admin/admin-sidebar';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/language-context';

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAdmin, isUserLoading } = useAdmin();
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useLanguage();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const navItems = [
    { href: '/admin', icon: LayoutDashboard, label: t('admin.sidebar.dashboard') },
    { href: '/admin/properties', icon: Home, label: t('admin.sidebar.properties') },
    { href: '/admin/users', icon: Users, label: t('admin.sidebar.users') },
    { href: '/admin/content', icon: Newspaper, label: t('admin.sidebar.pages') },
    { href: '/admin/vouchers', icon: Ticket, label: t('admin.sidebar.vouchers') },
    { href: '/admin/support', icon: Inbox, label: t('admin.support.page_title') },
    { href: '/admin/visits', icon: CalendarClock, label: t('admin.visits.page_title') },
  ];

  useEffect(() => {
    if (!isUserLoading && !isAdmin) {
      router.replace('/');
    }
  }, [isAdmin, isUserLoading, router]);

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false);
  }, [pathname]);

  if (isUserLoading) {
    return (
      <div className="flex h-screen w-full items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin" />
      </div>
    );
  }

  if (!isAdmin) {
    return (
        <div className="flex h-screen w-full items-center justify-center bg-background p-4">
            <div className="flex flex-col items-center gap-4 rounded-lg border bg-card p-8 text-center text-destructive">
                <ShieldAlert className="h-16 w-16" />
                <h1 className="text-2xl font-bold">Access Denied</h1>
                <p className="text-card-foreground">You do not have permission to view this page.</p>
            </div>
        </div>
    );
  }

  const activeNavItem = navItems.find(item => 
    pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href))
  );

  return (
    <div className="flex min-h-screen bg-muted/40">
      <AdminSidebar />
      <div className="flex flex-1 flex-col">
        {/* Admin Mobile Header - Only visible on small screens */}
        <header className="flex h-14 items-center gap-4 border-b bg-background px-4 md:hidden sticky top-16 z-30">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9">
                <Menu className="h-5 w-5" />
                <span className="sr-only">Toggle Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[280px] sm:w-[320px]">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 text-primary">
                  <ShieldAlert className="h-5 w-5" />
                  {t('admin.sidebar.panel_title')}
                </SheetTitle>
              </SheetHeader>
              <nav className="mt-8 flex flex-col gap-1">
                {navItems.map((item) => (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 rounded-lg px-3 py-3 text-sm font-medium transition-all',
                      (pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href))) 
                        ? 'bg-primary/10 text-primary' 
                        : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                    )}
                  >
                    <item.icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
          <div className="flex-1 text-sm font-bold truncate text-primary/80">
            {activeNavItem?.label || t('admin.sidebar.dashboard')}
          </div>
        </header>
        
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
