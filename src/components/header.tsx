'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { MoreVertical, Star, Info, LogIn, Building2, Handshake, Landmark, ShieldAlert, FileText, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/firebase/provider';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Separator } from './ui/separator';
import { LanguageSwitcher } from './language-switcher';
import { useLanguage } from '@/context/language-context';
import { useAdmin } from '@/hooks/use-admin';
import { Stories } from './stories';
import Image from 'next/image';


export default function Header() {
  const { user } = useUser();
  const { t } = useLanguage();
  const { isAdmin } = useAdmin();

  const menuItems = [
    { href: '/co-construction', icon: Handshake, labelKey: 'header.menu.co_construction' },
    { href: '/pre-sale', icon: Building2, labelKey: 'header.menu.pre_sale' },
    { href: '/special-projects', icon: Landmark, labelKey: 'header.menu.special_projects' },
    { href: '/offers', icon: Star, labelKey: 'header.menu.offers' },
    { href: '/about', icon: Info, labelKey: 'header.menu.about' },
  ];

  const legalItems = [
    { href: '/privacy-policy', icon: ShieldCheck, labelKey: 'footer.privacy_policy' },
    { href: '/terms', icon: FileText, labelKey: 'footer.terms_of_service' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur-sm">
      <div className="container flex h-16 items-center justify-between px-4 mx-auto">
        <Link href="/" className="flex items-center gap-2">
          <Image src="/logo.png?v=3" alt="MakanX Logo" width={40} height={50} priority />
        </Link>
        <div className="flex items-center gap-1 rounded-full bg-card/90 backdrop-blur-sm border shadow-sm px-1 py-1">
          <Stories />
          <div className="h-6 w-px bg-border mx-1" />
          <LanguageSwitcher />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 rounded-full hover:bg-muted/80">
                <MoreVertical className="h-5 w-5 text-muted-foreground" />
                <span className="sr-only">{t('header.open_menu')}</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[320px] flex flex-col">
              <SheetHeader>
                  <SheetTitle className="sr-only">Menu</SheetTitle>
                {user ? (
                  <Link href="/profile" className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
                      <Avatar className="h-12 w-12">
                          <AvatarImage src={user.photoURL || undefined} alt={user.displayName || 'User'} />
                          <AvatarFallback>{user.displayName?.[0]}</AvatarFallback>
                      </Avatar>
                      <div className="flex flex-col">
                          <span className="font-semibold">{user.displayName}</span>
                          <span className="text-sm text-muted-foreground">{user.email}</span>
                      </div>
                  </Link>
                ) : (
                  <Link href="/profile" className="flex items-center gap-3 p-4 bg-muted/50 rounded-lg">
                      <div className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary">
                          <LogIn className="h-6 w-6 text-muted-foreground"/>
                      </div>
                      <div className="flex flex-col">
                          <span className="font-semibold">{t('header.profile.login')}</span>
                          <span className="text-sm text-muted-foreground">{t('header.profile.login_prompt')}</span>
                      </div>
                  </Link>
                )}
              </SheetHeader>
              <Separator className="my-4" />
              <nav className="flex flex-col gap-2 flex-1">
                {isAdmin && (
                  <Link
                    href="/admin"
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-primary transition-all bg-primary/10 hover:bg-primary/20"
                  >
                    <ShieldAlert className="h-5 w-5" />
                    <span>Admin Panel</span>
                  </Link>
                )}
                {menuItems.map((item) => (
                  <Link
                    key={item.labelKey}
                    href={item.href}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                  >
                    <item.icon className="h-5 w-5" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                ))}
                
                <Separator className="my-2" />
                <p className="px-3 text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">
                  {t('footer.legal')}
                </p>
                {legalItems.map((item) => (
                  <Link
                    key={item.labelKey}
                    href={item.href}
                    className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                  >
                    <item.icon className="h-4 w-4" />
                    <span>{t(item.labelKey)}</span>
                  </Link>
                ))}
              </nav>
              <div className="mt-auto pt-4 border-t text-center">
                <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} MakanX</p>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
