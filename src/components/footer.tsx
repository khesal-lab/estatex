'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

export default function Footer() {
  const { t } = useLanguage();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full py-12 border-t bg-card/50">
      <div className="container mx-auto px-4">
        <div className="flex flex-col items-center gap-6 text-sm text-muted-foreground text-center">
          {/* Vertical stacked links as seen in the image */}
          <div className="flex flex-col gap-3">
            <Link href="/privacy-policy" className="hover:text-primary transition-colors font-medium">
              {t('footer.privacy_policy')}
            </Link>
            <Link href="/terms" className="hover:text-primary transition-colors font-medium">
              {t('footer.terms_of_service')}
            </Link>
            <Link href="/about" className="hover:text-primary transition-colors font-medium">
              {t('header.menu.about')}
            </Link>
          </div>
          
          <div className="pt-4 border-t border-muted w-full max-w-xs mx-auto">
            <p dir="ltr">
              © {currentYear} MakanX. {t('footer.all_rights_reserved')}
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}
