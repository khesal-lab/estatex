'use client';

import { useEffect, useState, useCallback } from 'react';
import { useLanguage } from '@/context/language-context';
import { useUser } from '@/firebase/provider';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Loader2, Check, Sparkles, Languages, MessageCircle, Map as MapIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useRouter } from 'next/navigation';
import { useToast } from '@/hooks/use-toast';
import type { BillingPlan } from '@/lib/billing/types';

declare global {
  interface Window {
    LemonSqueezy?: {
      Setup?: (options?: Record<string, any>) => void;
      Url?: { Open: (url: string) => void };
    };
  }
}

export function PricingTable() {
  const { t, language, formatPrice } = useLanguage();
  const { user } = useUser();
  const router = useRouter();
  const { toast } = useToast();
  const [plans, setPlans] = useState<(BillingPlan & { id: string, checkoutUrl?: string })[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [checkoutPlanId, setCheckoutPlanId] = useState<string | null>(null);
  const [isOverlayReady, setIsOverlayReady] = useState(false);

  // Robust Lemon Squeezy Event Handler for popup actions
  const handleLemonSqueezyEvent = useCallback((eventData: any) => {
    if (eventData.event === 'Checkout.Success') {
      toast({ title: t('pricing.payment_success_toast') || 'Payment successful! Updating credits...' });
      // Reload page after a delay to show updated credits
      setTimeout(() => window.location.reload(), 3000);
    }
  }, [t, toast]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const initLemon = () => {
      if (window.LemonSqueezy?.Url?.Open) {
        window.LemonSqueezy.Setup({
          eventHandler: handleLemonSqueezyEvent
        });
        setIsOverlayReady(true);
      }
    };

    if (window.LemonSqueezy) {
      initLemon();
    } else {
      const script = document.createElement('script');
      script.src = 'https://app.lemonsqueezy.com/js/lemon.js';
      script.async = true;
      script.onload = initLemon;
      document.body.appendChild(script);
      return () => {
        script.remove();
      };
    }
  }, [handleLemonSqueezyEvent]);

  useEffect(() => {
    const fetchPlans = async () => {
      try {
        const response = await fetch('/api/billing/plans');
        const data = await response.json();
        if (data.ok) {
          setPlans(data.plans);
        }
      } catch (error) {
        console.error('Failed to fetch billing plans:', error);
      } finally {
        setIsLoading(false);
      }
    };
    fetchPlans();
  }, []);

  const handlePurchase = async (plan: BillingPlan & { id: string, checkoutUrl?: string }) => {
    if (!user) {
      toast({ title: t('profile.login_card_title'), description: t('header.profile.login_prompt') });
      router.push('/profile');
      return;
    }

    if (plan.priceCents === 0) {
      toast({ title: t('pricing.current_plan') });
      return;
    }

    try {
      setCheckoutPlanId(plan.id);
      const idToken = await user.getIdToken();
      const response = await fetch('/api/billing/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: 'Bearer ' + idToken,
        },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await response.json();
      if (!response.ok || !data?.url) {
        throw new Error(data?.error || 'CHECKOUT_FAILED');
      }

      // Important: Update LemonSqueezy setup before opening
      if (isOverlayReady && window.LemonSqueezy?.Url?.Open) {
        window.LemonSqueezy.Setup({
          eventHandler: handleLemonSqueezyEvent
        });
        toast({ title: t('pricing.opening_checkout_overlay') });
        window.LemonSqueezy.Url.Open(String(data.url));
      } else {
        toast({ title: t('pricing.redirecting_checkout') });
        window.location.href = String(data.url);
      }
    } catch (error: any) {
      toast({
        variant: 'destructive',
        title: 'Payment Error',
        description: error?.message || 'Cannot create checkout session.',
      });
    } finally {
      setCheckoutPlanId(null);
    }
  };

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
        <p className="text-muted-foreground animate-pulse">{t('pricing.loading_plans')}</p>
      </div>
    );
  }

  const features = [
    { icon: Sparkles, text: t('pricing.feature_ai_analysis') },
    { icon: Languages, text: t('pricing.feature_multilingual') },
    { icon: MessageCircle, text: t('pricing.feature_whatsapp') },
    { icon: MapIcon, text: t('pricing.feature_map') },
  ];

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-8 w-full max-w-6xl mx-auto px-4">
      {plans.map((plan) => {
        const isPro = plan.id === 'pro';
        const isCurrent = (user as any)?.billing?.planId === plan.id;
        const isFree = plan.priceCents === 0;
        const buttonContent = checkoutPlanId === plan.id
          ? <Loader2 className="h-4 w-4 animate-spin" />
          : isCurrent && !isFree
            ? t('pricing.current_plan')
            : t('pricing.buy_now');
        
        return (
          <Card key={plan.id} className={cn(
            "relative flex flex-col overflow-hidden transition-all duration-300 hover:shadow-2xl hover:-translate-y-2 border-primary/10",
            isPro && "ring-2 ring-primary shadow-xl scale-105 z-10 md:scale-110",
            isCurrent && "bg-muted/30"
          )}>
            {isPro && (
              <div className="absolute top-0 right-0 left-0 bg-primary text-white text-[10px] font-black uppercase tracking-widest py-1.5 text-center">
                Most Popular
              </div>
            )}
            
            <CardHeader className={cn("text-center pb-2", isPro ? "pt-8" : "pt-6")}>
              <CardTitle className="text-2xl font-black">{t(`pricing.${plan.id}_plan_name`)}</CardTitle>
              <CardDescription className="font-bold text-primary/80">
                {t('pricing.monthly_credits').replace('{count}', plan.monthlyIncludedCredits.toString())}
              </CardDescription>
            </CardHeader>
            
            <CardContent className="flex-1 flex flex-col items-center space-y-6">
              <div className="text-center">
                <span className="text-5xl font-black tracking-tighter">
                  {isFree ? t('pricing.free_price') : formatPrice(plan.priceCents / 100, 'usd')}
                </span>
                {plan.durationMonths > 0 && (
                  <p className="text-xs text-muted-foreground mt-2 font-bold uppercase opacity-70">
                    {t('pricing.duration').replace('{months}', plan.durationMonths.toString())}
                  </p>
                )}
              </div>

              <div className="w-full space-y-3 pt-6 border-t">
                <p className="text-xs font-black text-muted-foreground uppercase tracking-wider mb-4">
                  {t('pricing.included_features')}
                </p>
                {features.map((feature, i) => (
                  <div key={i} className="flex items-center gap-3 text-sm">
                    <div className="h-5 w-5 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                      <Check className="h-3 w-3 text-primary" strokeWidth={3} />
                    </div>
                    <span className="font-medium opacity-80">{feature.text}</span>
                  </div>
                ))}
              </div>
            </CardContent>

            <CardFooter className="pt-6">
              <Button 
                onClick={() => handlePurchase(plan)}
                className={cn(
                  "w-full h-12 rounded-xl font-black text-base transition-all active:scale-95",
                  isPro ? "bg-primary shadow-lg shadow-primary/20" : "bg-card border-2 border-primary/20 text-primary hover:bg-primary hover:text-white"
                )}
                disabled={(isCurrent && !isFree) || checkoutPlanId === plan.id}
              >
                {buttonContent}
              </Button>
            </CardFooter>
          </Card>
        );
      })}
    </div>
  );
}
