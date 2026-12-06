import type { Metadata } from 'next';
import './globals.css';
import { Toaster } from '@/components/ui/toaster';
import BottomNav from '@/components/bottom-nav';
import Header from '@/components/header';
import Footer from '@/components/footer';
import { FirebaseProvider } from '@/firebase/provider';
import { LanguageProvider } from '@/context/language-context';
import { LanguageWrapper } from '@/components/language-wrapper';
import { Suspense } from 'react';

export const metadata: Metadata = {
  title: 'MakanX',
  description: 'The smart way to find your next place.',
  icons: {
    apple: '/logo.png',
  },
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
        <FirebaseProvider>
          <LanguageProvider>
            <LanguageWrapper>
              <div className="flex min-h-screen flex-col">
                <Header />
                <main className="flex-1 pb-28">
                  {children}
                  <Footer />
                </main>
              </div>
              <Suspense fallback={null}>
                <BottomNav />
              </Suspense>
              <Toaster />
            </LanguageWrapper>
          </LanguageProvider>
        </FirebaseProvider>
      </body>
    </html>
  );
}
