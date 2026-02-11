'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Map, PlusCircle, User } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/language-context';

export default function BottomNav() {
  const pathname = usePathname();
  const { t } = useLanguage();

  const navItems = [
    { href: '/', icon: Home, labelKey: 'nav.home' },
    { href: '/map', icon: Map, labelKey: 'nav.map' },
    { href: '/add', icon: PlusCircle, labelKey: 'nav.add', isCentral: true },
    { href: '/profile', icon: User, labelKey: 'nav.profile' },
  ];

  return (
     <nav className="fixed bottom-4 inset-x-0 z-50 h-16 drop-shadow-lg">
      <div className="max-w-sm mx-auto h-full rounded-full bg-card/95 backdrop-blur-sm border">
        <div className="grid h-full grid-cols-4 mx-auto font-medium">
          {navItems.map((item) => {
            const isActive = pathname === item.href;
            const label = t(item.labelKey);

            if (item.isCentral) {
              return (
                <div key={item.href} className="flex items-center justify-center -mt-4">
                  <Link href={item.href} className="group">
                    <div className="flex items-center justify-center w-16 h-16 bg-primary text-primary-foreground rounded-full shadow-lg group-hover:bg-primary/90 transition-colors">
                      <item.icon className="w-8 h-8" />
                      <span className="sr-only">{label}</span>
                    </div>
                  </Link>
                </div>
              );
            }
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'inline-flex flex-col items-center justify-center px-5 hover:bg-muted/50 group rounded-full',
                  isActive ? 'text-primary' : 'text-muted-foreground'
                )}
              >
                <item.icon className="w-6 h-6 mb-1" />
                <span className="text-xs">{label}</span>
              </Link>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
