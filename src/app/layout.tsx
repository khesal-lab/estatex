import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import BottomNav from '@/components/bottom-nav';
import Header from '@/components/header';
import { FirebaseClientProvider } from '@/firebase/client-provider';
import { LanguageProvider } from '@/context/language-context';
import { LanguageWrapper } from '@/components/language-wrapper';

export const metadata: Metadata = {
  title: 'SmartEstate',
  description: 'A modern real estate application.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fa" dir="rtl">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-body antialiased bg-background">
        <FirebaseClientProvider>
          <LanguageProvider>
            <LanguageWrapper>
              <div className="flex min-h-screen flex-col">
                <Header />
                <main className="flex-1 pb-24">{children}</main>
              </div>
              <BottomNav />
              <Toaster />
            </LanguageWrapper>
          </LanguageProvider>
        </FirebaseClientProvider>
      </body>
    </html>
  );
}
