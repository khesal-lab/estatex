'use client';

import { useAdmin } from '@/hooks/use-admin';
import { useRouter, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Loader2, ShieldAlert, Menu, Home, Users, LayoutDashboard, Newspaper, Inbox, Ticket, CalendarClock, ChevronLeft } from 'lucide-react';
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
    <div className="flex min-h-screen bg-muted/40 relative">
      <AdminSidebar />
      
      <div className="flex flex-1 flex-col">
        {/* Mobile Navigation Trigger - Floating Action Button */}
        <div className="md:hidden fixed bottom-24 end-6 z-50">
          <Sheet open={isMobileMenuOpen} onOpenChange={setIsMobileMenuOpen}>
            <SheetTrigger asChild>
              <Button size="icon" className="h-14 w-14 rounded-full shadow-2xl border-4 border-background animate-in fade-in zoom-in duration-300">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Toggle Admin Menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[350px]">
              <SheetHeader className="border-b pb-4">
                <SheetTitle className="flex items-center gap-2 text-primary">
                  <ShieldAlert className="h-6 w-6" />
                  {t('admin.sidebar.panel_title')}
                </SheetTitle>
              </SheetHeader>
              <nav className="mt-6 flex flex-col gap-1">
                {navItems.map((item) => {
                  const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={cn(
                        'flex items-center gap-4 rounded-xl px-4 py-4 text-sm font-semibold transition-all active:scale-95',
                        isActive 
                          ? 'bg-primary text-primary-foreground shadow-md' 
                          : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                      )}
                    >
                      <item.icon className={cn("h-5 w-5", isActive ? "text-primary-foreground" : "text-primary/70")} />
                      {item.label}
                    </Link>
                  );
                })}
                <div className="mt-8 pt-6 border-t">
                   <Button variant="outline" className="w-full justify-start gap-2" asChild>
                      <Link href="/">
                        <ChevronLeft className="h-4 w-4" />
                        {t('admin.dashboard.go_to_site')}
                      </Link>
                   </Button>
                </div>
              </nav>
            </SheetContent>
          </Sheet>
        </div>

        {/* Admin Header Title for Mobile */}
        <div className="md:hidden p-4 bg-background border-b flex items-center justify-between sticky top-16 z-20">
           <span className="font-bold text-primary flex items-center gap-2">
              <ShieldAlert className="h-4 w-4" />
              {activeNavItem?.label || t('admin.sidebar.dashboard')}
           </span>
        </div>
        
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
