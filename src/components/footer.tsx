'use client';

import Link from 'next/link';
import { useLanguage } from '@/context/language-context';

export default function Footer() {
  const { t } = useLanguage();
  const currentYear = new Date().getFullYear();

  return (
    <footer className="w-full py-8 border-t bg-card/50">
      <div className="container mx-auto px-4">
        <div className="flex flex-col items-center gap-4 text-sm text-muted-foreground text-center">
          <div className="flex flex-wrap justify-center items-center gap-x-6 gap-y-2 mb-2">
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
            <p dir="ltr">
              © {currentYear} MakanX. {t('footer.all_rights_reserved')}
            </p>
        </div>
      </div>
    </footer>
  );
}
