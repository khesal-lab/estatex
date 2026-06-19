'use client';

import { useAdmin } from '@/hooks/use-admin';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, ShieldAlert, Menu, Home, Users, LayoutDashboard, Newspaper, Inbox, Ticket, CalendarClock, ChevronLeft, ChevronRight, MessageSquare, Wallet } from 'lucide-react';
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
  const { t, language } = useLanguage();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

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
    <div className="flex min-h-screen bg-muted/40 relative">
      {/* Desktop Sidebar */}
      <AdminSidebar />
      
      <div className="flex flex-1 flex-col">
        {/* Mobile Header - Integrated with Menu Trigger */}
        <div className="md:hidden sticky top-16 z-30 flex items-center justify-between bg-background border-b px-4 py-3 shadow-sm">
           <div className="flex items-center gap-2">
              <div className="bg-primary/10 p-1.5 rounded-lg">
                <ShieldAlert className="h-5 w-5 text-primary" />
              </div>
              <span className="font-bold text-sm text-primary tracking-tight">
                {activeNavItem?.label || t('admin.sidebar.dashboard')}
              </span>
           </div>

           <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-muted">
                  <Menu className="h-6 w-6 text-muted-foreground" />
                  <span className="sr-only">Open Admin Menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side={language === 'fa' || language === 'ar' ? 'right' : 'left'} className="w-[280px] p-0">
                <SheetHeader className="p-6 border-b text-start">
                  <SheetTitle className="flex items-center gap-2 text-primary">
                    <ShieldAlert className="h-6 w-6" />
                    {t('admin.sidebar.panel_title')}
                  </SheetTitle>
                </SheetHeader>
                <nav className="flex flex-col gap-1 p-4">
                  {navItems.map((item) => {
                    const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
                    return (
                      <Link
                        key={item.href}
                        href={item.href}
                        className={cn(
                          'flex items-center justify-between rounded-xl px-4 py-3 text-sm font-semibold transition-all',
                          isActive 
                            ? 'bg-primary text-primary-foreground shadow-md' 
                            : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                        )}
                      >
                        <div className="flex items-center gap-3">
                          <item.icon className={cn("h-5 w-5", isActive ? "text-primary-foreground" : "text-primary/70")} />
                          {item.label}
                        </div>
                        {isActive && <ChevronRight className={cn("h-4 w-4", language === 'fa' || language === 'ar' ? "rotate-180" : "")} />}
                      </Link>
                    );
                  })}
                  <div className="mt-6 pt-6 border-t px-2">
                     <Button variant="outline" className="w-full justify-start gap-2 h-11 rounded-xl" asChild>
                        <Link href="/">
                          <ChevronLeft className={cn("h-4 w-4", language === 'fa' || language === 'ar' ? "rotate-180" : "")} />
                          {t('admin.dashboard.go_to_site')}
                        </Link>
                     </Button>
                  </div>
                </nav>
              </SheetContent>
           </Sheet>
        </div>
        
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
