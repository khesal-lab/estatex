'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Home, Map, PlusCircle, User, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useLanguage } from '@/context/language-context';
import { useState, Suspense } from 'react';
import { FilterSheet } from './filter-sheet';

export default function BottomNav() {
  const pathname = usePathname();
  const { t } = useLanguage();
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  const navItems = [
    { href: '/', icon: Home, labelKey: 'nav.home' },
    { href: '/map', icon: Map, labelKey: 'nav.map' },
    { href: '/add', icon: PlusCircle, labelKey: 'nav.add' },
    { href: '#', icon: SlidersHorizontal, labelKey: 'nav.filter', action: () => setIsFilterOpen(true) },
    { href: '/profile', icon: User, labelKey: 'nav.profile' },
  ];

  return (
    <>
      <nav className="fixed bottom-6 inset-x-0 z-50 h-16 pointer-events-none">
        <div className="max-w-sm md:max-w-md mx-auto h-full rounded-full bg-card/95 backdrop-blur-md border shadow-2xl pointer-events-auto px-2">
          <div className="grid h-full grid-cols-5 mx-auto font-medium">
            {navItems.map((item) => {
              const isActive = item.href !== '#' && pathname === item.href;
              const label = t(item.labelKey);

              return (
                <Link
                  key={item.labelKey}
                  href={item.href}
                  onClick={(e) => {
                    if (item.href === '#') e.preventDefault();
                    if (item.action) item.action();
                  }}
                  className={cn(
                    'inline-flex flex-col items-center justify-center px-1 hover:bg-muted/50 group rounded-full transition-all duration-200',
                    isActive ? 'text-primary scale-110' : 'text-muted-foreground',
                    item.href === '#' && 'cursor-pointer'
                  )}
                >
                  <item.icon className={cn("w-5 h-5 mb-1", isActive && "fill-primary/10")} />
                  <span className="text-[10px] sm:text-xs font-semibold">{label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      </nav>
      <Suspense fallback={null}>
        <FilterSheet open={isFilterOpen} onOpenChange={setIsFilterOpen} />
      </Suspense>
    </>
  );
}
