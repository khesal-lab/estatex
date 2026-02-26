
'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

export default function Footer() {
  const { t } = useLanguage();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full py-12 border-t bg-card/50">
      <div className="container mx-auto px-4">
        <div className="flex flex-col items-center gap-8 text-center">
          
          {/* Navigation Links - Stacked vertically for better organization */}
          <div className="flex flex-col gap-4 text-sm font-medium">
            <Link href="/privacy-policy" className="hover:text-primary transition-colors">
              {t('footer.privacy_policy')}
            </Link>
            <Link href="/terms" className="hover:text-primary transition-colors">
              {t('footer.terms_of_service')}
            </Link>
            <Link href="/about" className="hover:text-primary transition-colors">
              {t('header.menu.about')}
            </Link>
          </div>

          {/* Copyright Section - Fixed redundancy */}
          <div className="flex flex-col items-center gap-2 text-muted-foreground">
            <div className="flex items-center gap-1 text-sm font-semibold tracking-wider" dir="ltr">
              <span>©</span>
              <span>{currentYear}</span>
              <span className="text-primary">MAKANX</span>
            </div>
            <p className="text-xs opacity-70">
              {t('footer.all_rights_reserved')}
            </p>
          </div>

        </div>
      </div>
    </footer>
  );
}
