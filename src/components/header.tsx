'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Menu, Home, Star, Info, LogIn, Building2, Handshake, Landmark } from 'lucide-react';
import Link from 'next/link';
import { useUser } from '@/firebase';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Separator } from './ui/separator';
import { LanguageSwitcher } from './language-switcher';

const menuItems = [
  { href: '/co-construction', icon: Handshake, label: 'مشارکت در ساخت' },
  { href: '/pre-sale', icon: Building2, label: 'پیش فروش' },
  { href: '/special-projects', icon: Landmark, label: 'پروژه‌های ویژه' },
  { href: '/offers', icon: Star, label: 'آفرها' },
  { href: '/about', icon: Info, label: 'درباره ما' },
];

export default function Header() {
  const { user } = useUser();

  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/80 backdrop-blur-sm">
      <div className="container flex h-16 items-center justify-between px-4 mx-auto">
        <Link href="/" className="flex items-center gap-2 text-xl font-bold text-primary">
          <Home className="h-6 w-6" />
          <span>SmartEstate</span>
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher />
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
                <span className="sr-only">باز کردن منو</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[300px] sm:w-[320px]">
              <SheetHeader>
                  <SheetTitle className="sr-only">منو</SheetTitle>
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
                          <span className="font-semibold">ورود / ثبت نام</span>
                          <span className="text-sm text-muted-foreground">برای دسترسی به امکانات وارد شوید</span>
                      </div>
                  </Link>
                )}
              </SheetHeader>
              <Separator className="my-4" />
              <nav className="flex flex-col gap-2">
                {menuItems.map((item) => (
                  <Link
                    key={item.label}
                    href={item.href}
                    className="flex items-center gap-3 rounded-lg px-3 py-3 text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
                  >
                    <item.icon className="h-5 w-5" />
                    <span>{item.label}</span>
                  </Link>
                ))}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
