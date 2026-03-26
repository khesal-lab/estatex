'use client';

import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetClose,
} from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { useLanguage, type Currency } from '@/context/language-context';
import { Label } from './ui/label';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Separator } from './ui/separator';
import { useRouter, usePathname, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';
import { Coins, Settings2, SlidersHorizontal } from 'lucide-react';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './ui/select';

const CURRENCIES: (Currency | 'original')[] = ['original', 'toman', 'lira', 'usd', 'eur', 'aed', 'rub'];

export function FilterSheet({ open, onOpenChange }: { open: boolean, onOpenChange: (open: boolean) => void }) {
  const { t, preferredCurrency, setPreferredCurrency } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const transactionType = searchParams.get('transactionType') || 'all';

  const createQueryString = useCallback(
    (name: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString());
      if (value === 'all') {
        params.delete(name);
      } else {
        params.set(name, value);
      }
      return params.toString();
    },
    [searchParams]
  );

  const handleTransactionTypeChange = (value: string) => {
    const queryString = createQueryString('transactionType', value);
    router.push(pathname + '?' + queryString);
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="rounded-t-[2rem] max-h-[90vh] overflow-y-auto">
        <SheetHeader className="mb-6">
          <SheetTitle className="flex items-center gap-2 text-2xl">
            <Settings2 className="h-6 w-6 text-primary" />
            {t('nav.filter')}
          </SheetTitle>
          <SheetDescription>{t('filter.description')}</SheetDescription>
        </SheetHeader>
        
        <div className="space-y-8 py-4">
            {/* Transaction Type Section */}
            <div className='space-y-4'>
                <Label className="text-sm font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <SlidersHorizontal className="h-4 w-4" />
                  {t('add_property_form.label_transaction_type')}
                </Label>
                <RadioGroup 
                  value={transactionType} 
                  onValueChange={handleTransactionTypeChange} 
                  className="flex flex-wrap gap-4"
                >
                    <div className="flex items-center space-x-2 rtl:space-x-reverse bg-muted/30 px-4 py-2 rounded-full border border-transparent hover:border-primary/20 transition-all cursor-pointer has-[:checked]:bg-primary/10 has-[:checked]:border-primary/40">
                        <RadioGroupItem value="all" id="all" />
                        <Label htmlFor="all" className="cursor-pointer font-bold">{t('filter.all')}</Label>
                    </div>
                    <div className="flex items-center space-x-2 rtl:space-x-reverse bg-muted/30 px-4 py-2 rounded-full border border-transparent hover:border-primary/20 transition-all cursor-pointer has-[:checked]:bg-primary/10 has-[:checked]:border-primary/40">
                        <RadioGroupItem value="sale" id="sale" />
                        <Label htmlFor="sale" className="cursor-pointer font-bold">{t('add_property_form.label_sale')}</Label>
                    </div>
                    <div className="flex items-center space-x-2 rtl:space-x-reverse bg-muted/30 px-4 py-2 rounded-full border border-transparent hover:border-primary/20 transition-all cursor-pointer has-[:checked]:bg-primary/10 has-[:checked]:border-primary/40">
                        <RadioGroupItem value="rent" id="rent" />
                        <Label htmlFor="rent" className="cursor-pointer font-bold">{t('add_property_form.label_rent')}</Label>
                    </div>
                </RadioGroup>
            </div>

            <Separator className="opacity-50" />

            {/* Global Currency Section */}
            <div className='space-y-4'>
                <Label className="text-sm font-black uppercase tracking-widest text-muted-foreground flex items-center gap-2">
                  <Coins className="h-4 w-4" />
                  {t('filter.currency_setting_label')}
                </Label>
                <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
                  {t('filter.currency_setting_desc')}
                </p>
                <Select 
                  value={preferredCurrency} 
                  onValueChange={(v) => setPreferredCurrency(v as any)}
                >
                  <SelectTrigger className="w-full h-12 rounded-2xl border-primary/10 shadow-sm focus:ring-primary/20">
                    <SelectValue placeholder={t('add_property_form.select_placeholder')} />
                  </SelectTrigger>
                  <SelectContent className="rounded-2xl">
                    {CURRENCIES.map(c => (
                      <SelectItem key={c} value={c} className="rounded-xl my-1">
                        {c === 'original' ? t('filter.currency_original') : t(`currencies.${c}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
            </div>

            <Separator />
            
             <div className="text-center text-muted-foreground p-4 bg-muted/20 rounded-2xl italic border border-dashed">
                <p className="text-xs">{t('filter.more_filters_soon')}</p>
            </div>
        </div>

        <SheetFooter className="mt-8">
          <SheetClose asChild>
            <Button type="button" size="lg" className='w-full rounded-2xl h-14 font-black text-lg shadow-xl shadow-primary/20'>
              {t('filter.apply_filters')}
            </Button>
          </SheetClose>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
