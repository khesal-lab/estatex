'use client';

import { PricingTable } from '@/components/billing/pricing-table';
import { useLanguage } from '@/context/language-context';
import { Sparkles, ShieldCheck, Zap } from 'lucide-react';

export default function PricingPage() {
  const { t } = useLanguage();

  return (
    <div className="container mx-auto py-16 px-4 space-y-16 animate-in fade-in slide-in-from-bottom-4 duration-700">
      {/* Hero Section */}
      <div className="text-center space-y-6 max-w-3xl mx-auto">
        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 text-primary text-xs font-black uppercase tracking-widest">
          <Zap className="h-4 w-4" />
          MakanX Pro
        </div>
        <h1 className="text-4xl md:text-6xl font-black tracking-tight text-primary">
          {t('pricing.page_title')}
        </h1>
        <p className="text-xl text-muted-foreground leading-relaxed">
          {t('pricing.page_description')}
        </p>
      </div>

      {/* Pricing Grid */}
      <PricingTable />

      {/* Trust Badges */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 pt-12 border-t max-w-5xl mx-auto text-center">
        <div className="space-y-3">
          <div className="bg-muted w-12 h-12 rounded-full flex items-center justify-center mx-auto">
            <ShieldCheck className="text-primary h-6 w-6" />
          </div>
          <h3 className="font-bold">Secure Payment</h3>
          <p className="text-sm text-muted-foreground">Encrypted processing via Lemon Squeezy</p>
        </div>
        <div className="space-y-3">
          <div className="bg-muted w-12 h-12 rounded-full flex items-center justify-center mx-auto">
            <Sparkles className="text-primary h-6 w-6" />
          </div>
          <h3 className="font-bold">AI Powered</h3>
          <p className="text-sm text-muted-foreground">Expert analysis and instant translations</p>
        </div>
        <div className="space-y-3">
          <div className="bg-muted w-12 h-12 rounded-full flex items-center justify-center mx-auto">
            <Zap className="text-primary h-6 w-6" />
          </div>
          <h3 className="font-bold">Cancel Anytime</h3>
          <p className="text-sm text-muted-foreground">No hidden fees or long-term contracts</p>
        </div>
      </div>
    </div>
  );
}
